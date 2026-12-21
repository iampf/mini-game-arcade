"""Member system: optional login, pure stdlib.

SQLite storage (file next to app.py, survives deploys because the
deploy workflow only uploads app.py/auth.py and static/).
Passwords: PBKDF2-HMAC-SHA256 with per-user salt.
Sessions: random token in an HttpOnly cookie, only its hash is stored.
Playing never requires login; members get cross-device best scores.
"""

import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get("ARCADE_DB_PATH", os.path.join(BASE_DIR, "arcade.db"))
SESSION_DAYS = 30
USERNAME_RE = re.compile(r"^[A-Za-z0-9_\u4e00-\u9fff]{2,24}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute(
        "CREATE TABLE IF NOT EXISTS users ("
        " id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL,"
        " email TEXT UNIQUE NOT NULL, pw_hash TEXT NOT NULL,"
        " created_at INTEGER NOT NULL)"
    )
    conn.execute(
        "CREATE TABLE IF NOT EXISTS sessions ("
        " token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL,"
        " expires_at INTEGER NOT NULL)"
    )
    conn.execute(
        "CREATE TABLE IF NOT EXISTS scores ("
        " user_id INTEGER NOT NULL, game_id TEXT NOT NULL,"
        " score REAL NOT NULL, updated_at INTEGER NOT NULL,"
        " PRIMARY KEY (user_id, game_id))"
    )
    return conn


def _hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), bytes.fromhex(salt), 200_000
    ).hex()
    return f"{salt}${digest}"


def _check_password(password, stored):
    salt, _ = stored.split("$", 1)
    return hmac.compare_digest(_hash_password(password, salt), stored)


def _token_hash(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _json(start_response, status, payload, extra_headers=None):
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    headers = [("Content-Type", "application/json; charset=utf-8"),
               ("Content-Length", str(len(body))),
               ("Cache-Control", "no-store")]
    if extra_headers:
        headers += extra_headers
    start_response(status, headers)
    return [body]


def _read_json(environ):
    try:
        length = int(environ.get("CONTENT_LENGTH") or 0)
    except ValueError:
        length = 0
    if length <= 0 or length > 65536:
        return {}
    try:
        return json.loads(environ["wsgi.input"].read(length) or b"{}")
    except (ValueError, UnicodeDecodeError):
        return {}


def _session_cookie(token, environ, max_age):
    secure = environ.get("HTTP_X_FORWARDED_PROTO") == "https" or \
        environ.get("wsgi.url_scheme") == "https"
    parts = [f"session={token}", "Path=/", "HttpOnly", "SameSite=Lax",
             f"Max-Age={max_age}"]
    if secure:
        parts.append("Secure")
    return ("Set-Cookie", "; ".join(parts))


def _current_user(environ, conn):
    cookie = environ.get("HTTP_COOKIE", "")
    token = None
    for part in cookie.split(";"):
        part = part.strip()
        if part.startswith("session="):
            token = part[len("session="):]
    if not token:
        return None
    row = conn.execute(
        "SELECT u.id, u.username, u.email FROM sessions s"
        " JOIN users u ON u.id = s.user_id"
        " WHERE s.token_hash = ? AND s.expires_at > ?",
        (_token_hash(token), int(time.time())),
    ).fetchone()
    return row


def _start_session(conn, user_id, environ):
    token = secrets.token_urlsafe(32)
    conn.execute(
        "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
        (_token_hash(token), user_id, int(time.time()) + SESSION_DAYS * 86400),
    )
    conn.commit()
    return _session_cookie(token, environ, SESSION_DAYS * 86400)


def handle(environ, start_response):
    """Return a WSGI response for /api/* paths, or None if not ours."""
    path = environ.get("PATH_INFO", "")
    if not path.startswith("/api/"):
        return None
    method = environ.get("REQUEST_METHOD", "GET")
    conn = _db()
    try:
        if path == "/api/register" and method == "POST":
            data = _read_json(environ)
            username = str(data.get("username", "")).strip()
            email = str(data.get("email", "")).strip().lower()
            password = str(data.get("password", ""))
            if not USERNAME_RE.match(username):
                return _json(start_response, "400 Bad Request",
                             {"error": "帳號需 2–24 字（英數字、底線或中文）"})
            if not EMAIL_RE.match(email):
                return _json(start_response, "400 Bad Request",
                             {"error": "Email 格式不正確"})
            if len(password) < 8:
                return _json(start_response, "400 Bad Request",
                             {"error": "密碼至少 8 個字元"})
            try:
                cur = conn.execute(
                    "INSERT INTO users (username, email, pw_hash, created_at)"
                    " VALUES (?, ?, ?, ?)",
                    (username, email, _hash_password(password), int(time.time())),
                )
                conn.commit()
            except sqlite3.IntegrityError:
                return _json(start_response, "409 Conflict",
                             {"error": "帳號或 Email 已被註冊"})
            cookie = _start_session(conn, cur.lastrowid, environ)
            return _json(start_response, "201 Created",
                         {"username": username}, [cookie])

        if path == "/api/login" and method == "POST":
            data = _read_json(environ)
            ident = str(data.get("username", "")).strip()
            password = str(data.get("password", ""))
            row = conn.execute(
                "SELECT * FROM users WHERE username = ? OR email = ?",
                (ident, ident.lower()),
            ).fetchone()
            if row is None or not _check_password(password, row["pw_hash"]):
                return _json(start_response, "401 Unauthorized",
                             {"error": "帳號或密碼不正確"})
            cookie = _start_session(conn, row["id"], environ)
            return _json(start_response, "200 OK",
                         {"username": row["username"]}, [cookie])

        if path == "/api/logout" and method == "POST":
            cookie = environ.get("HTTP_COOKIE", "")
            for part in cookie.split(";"):
                part = part.strip()
                if part.startswith("session="):
                    conn.execute("DELETE FROM sessions WHERE token_hash = ?",
                                 (_token_hash(part[len("session="):]),))
                    conn.commit()
            return _json(start_response, "200 OK", {"ok": True},
                         [_session_cookie("", environ, 0)])

        if path == "/api/me" and method == "GET":
            user = _current_user(environ, conn)
            if user is None:
                return _json(start_response, "200 OK", {"username": None})
            scores = {
                r["game_id"]: r["score"]
                for r in conn.execute(
                    "SELECT game_id, score FROM scores WHERE user_id = ?",
                    (user["id"],))
            }
            return _json(start_response, "200 OK",
                         {"username": user["username"], "scores": scores})

        if path == "/api/scores" and method == "POST":
            user = _current_user(environ, conn)
            if user is None:
                return _json(start_response, "401 Unauthorized",
                             {"error": "請先登入"})
            data = _read_json(environ)
            game_id = str(data.get("game_id", ""))[:64]
            try:
                score = float(data.get("score"))
            except (TypeError, ValueError):
                return _json(start_response, "400 Bad Request",
                             {"error": "score 必須是數字"})
            if not game_id:
                return _json(start_response, "400 Bad Request",
                             {"error": "缺少 game_id"})
            # Keep the best (lowest-or-highest is game-specific; store latest
            # best by caller convention: caller sends only improvements,
            # server keeps the minimum for reaction-style, so store as-is
            # when better-or-equal handling is done client-side. Here we
            # simply upsert the provided value.)
            conn.execute(
                "INSERT INTO scores (user_id, game_id, score, updated_at)"
                " VALUES (?, ?, ?, ?)"
                " ON CONFLICT(user_id, game_id) DO UPDATE SET"
                " score = excluded.score, updated_at = excluded.updated_at",
                (user["id"], game_id, score, int(time.time())),
            )
            conn.commit()
            return _json(start_response, "200 OK", {"ok": True})

        return _json(start_response, "404 Not Found", {"error": "not found"})
    finally:
        conn.close()
