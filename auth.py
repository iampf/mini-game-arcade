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
    # 第一方輕量分析：只存事件/path/UTM/匿名 session，不存 IP 或個資。
    conn.execute(
        "CREATE TABLE IF NOT EXISTS events ("
        " id INTEGER PRIMARY KEY, event TEXT NOT NULL, path TEXT NOT NULL,"
        " utm_source TEXT NOT NULL DEFAULT '',"
        " utm_medium TEXT NOT NULL DEFAULT '',"
        " utm_campaign TEXT NOT NULL DEFAULT '',"
        " session_id TEXT NOT NULL DEFAULT '',"
        " created_at INTEGER NOT NULL)"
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


# ---------- 柏青哥無限模式防刷分（見 ANTI-CHEAT.md） ----------
import base64 as _b64

def _pk_tables(conn):
    conn.execute("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)")
    conn.execute(
        "CREATE TABLE IF NOT EXISTS pk_runs ("
        " sid TEXT PRIMARY KEY, name TEXT NOT NULL, guest INTEGER NOT NULL,"
        " seed TEXT NOT NULL, started_at INTEGER NOT NULL, last_at INTEGER NOT NULL,"
        " seq INTEGER NOT NULL DEFAULT 0, shots INTEGER NOT NULL DEFAULT 0,"
        " score INTEGER NOT NULL DEFAULT 0, balls INTEGER NOT NULL DEFAULT 0,"
        " jackpots INTEGER NOT NULL DEFAULT 0, fever INTEGER NOT NULL DEFAULT 0,"
        " chain TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open',"
        " ip TEXT NOT NULL DEFAULT '', wshots INTEGER NOT NULL DEFAULT 0)")
    cols = [r[1] for r in conn.execute("PRAGMA table_info(pk_runs)")]
    if "wshots" not in cols:  # 倍率珠：加權發射數（舊 DB 遷移）
        conn.execute("ALTER TABLE pk_runs ADD COLUMN wshots INTEGER NOT NULL DEFAULT 0")
    conn.execute(
        "CREATE TABLE IF NOT EXISTS pk_scores ("
        " name TEXT PRIMARY KEY, guest INTEGER NOT NULL, balls INTEGER NOT NULL,"
        " best INTEGER NOT NULL, fever INTEGER NOT NULL, updated_at INTEGER NOT NULL)")

def _pk_secret(conn):
    env = os.environ.get("ARCADE_SECRET")
    if env:
        return env.encode()
    row = conn.execute("SELECT v FROM kv WHERE k='pk_secret'").fetchone()
    if row:
        return row[0].encode()
    secret = secrets.token_hex(32)
    conn.execute("INSERT INTO kv (k, v) VALUES ('pk_secret', ?)", (secret,))
    conn.commit()
    return secret.encode()

def _b64u(raw):
    return _b64.urlsafe_b64encode(raw).decode().rstrip("=")

def _pk_token(conn, payload):
    body = _b64u(json.dumps(payload, separators=(",", ":")).encode())
    sig = hmac.new(_pk_secret(conn), body.encode(), hashlib.sha256).hexdigest()
    return body + "." + sig

def _pk_verify(conn, token):
    try:
        body, sig = str(token).split(".", 1)
    except ValueError:
        return None
    expect = hmac.new(_pk_secret(conn), body.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expect):
        return None
    try:
        return json.loads(_b64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
    except (ValueError, UnicodeDecodeError):
        return None

def _pk_handle(environ, start_response, conn, path, method):
    _pk_tables(conn)
    now = int(time.time())
    ip = environ.get("HTTP_X_FORWARDED_FOR", environ.get("REMOTE_ADDR", ""))[:64]
    if path == "/api/pk/run/start" and method == "POST":
        data = _read_json(environ)
        user = _current_user(environ, conn)
        if user:
            name, guest = user["username"], 0
        else:
            name = re.sub(r"[^\w\u4e00-\u9fff -]", "", str(data.get("name", "")))[:24].strip() or "訪客"
            guest = 1
        recent = conn.execute(
            "SELECT COUNT(*) c FROM pk_runs WHERE ip=? AND started_at>?",
            (ip, now - 3600)).fetchone()["c"]
        if recent >= 30:
            return _json(start_response, "429 Too Many Requests", {"error": "rate limited"})
        sid = secrets.token_hex(16)
        seed = secrets.token_hex(16)
        conn.execute(
            "INSERT INTO pk_runs (sid,name,guest,seed,started_at,last_at,chain,ip)"
            " VALUES (?,?,?,?,?,?,?,?)",
            (sid, name, guest, seed, now, now, seed, ip))
        conn.commit()
        token = _pk_token(conn, {"sid": sid, "name": name, "guest": guest,
                                  "seed": seed, "iat": now, "exp": now + 6 * 3600})
        return _json(start_response, "200 OK",
                     {"token": token, "seed": seed, "name": name, "guest": bool(guest)})
    if path == "/api/pk/leaderboard" and method == "GET":
        rows = conn.execute(
            "SELECT name,guest,balls,best,fever FROM pk_scores"
            " ORDER BY best DESC LIMIT 50").fetchall()
        return _json(start_response, "200 OK", {"rows": [
            {"name": r["name"], "guest": bool(r["guest"]), "balls": r["balls"],
             "best": r["best"], "fever": r["fever"], "verified": True} for r in rows]})
    if path in ("/api/pk/run/checkpoint", "/api/pk/run/finish") and method == "POST":
        data = _read_json(environ)
        payload = _pk_verify(conn, data.get("token", ""))
        if not payload or payload.get("exp", 0) < now:
            return _json(start_response, "401 Unauthorized", {"error": "bad token"})
        run = conn.execute("SELECT * FROM pk_runs WHERE sid=?",
                           (payload["sid"],)).fetchone()
        if run is None or run["status"] != "open":
            return _json(start_response, "409 Conflict", {"error": "run closed"})
        def flag(reason):
            conn.execute("UPDATE pk_runs SET status='flagged' WHERE sid=?", (run["sid"],))
            conn.commit()
            return _json(start_response, "422 Unprocessable Entity",
                         {"error": "flagged", "reason": reason})
        try:
            seq = int(data["seq"]); shots = int(data["shots"]); score = int(data["score"])
            wshots = int(data.get("wshots", shots))  # 倍率加權發射數（舊客戶端缺省=shots）
            balls = int(data["balls"]); jackpots = int(data["jackpots"]); fever = int(data["fever"])
        except (KeyError, TypeError, ValueError):
            return flag("bad fields")
        digest = str(data.get("digest", ""))[:128]
        chain = hashlib.sha256(
            f"{run['chain']}|{seq}|{shots}|{score}|{digest}".encode()).hexdigest()
        if seq != run["seq"] + 1:
            return flag("seq")
        if not hmac.compare_digest(chain, str(data.get("chain", ""))):
            return flag("chain")
        if min(shots, wshots, score, balls, jackpots, fever) < 0:
            return flag("negative")
        d_shots, d_score = shots - run["shots"], score - run["score"]
        d_wshots = wshots - run["wshots"]
        d_jack = jackpots - run["jackpots"]
        if d_shots < 0 or d_wshots < 0 or d_score < 0 or d_jack < 0 or fever < run["fever"]:
            return flag("not monotonic")
        elapsed = now - run["started_at"]
        if shots > elapsed * 5 + 30:  # 機台發射上限 4/秒（倍率不改變發射顆數）
            return flag("shot rate")
        if wshots > shots * 30 or wshots > elapsed * 5 * 30 + 900:  # 最高 30 倍
            return flag("wshot rate")
        # 得分上限同步乘倍率：以加權發射數計（30 倍時每發上限同乘 30）
        if d_score > d_wshots * 90 + d_jack * 3000 * 30 + 500:
            return flag("score delta")
        # 餘額上限：開局/補充/任務/簽到 + 闖關獎勵累積（約 13 萬）+ 本局得分
        if balls > 200000 + score:
            return flag("balls bound")
        if jackpots > shots // 20 + 5 or fever > jackpots + 1:
            return flag("jackpot bound")
        finish = path.endswith("finish")
        conn.execute(
            "UPDATE pk_runs SET seq=?,shots=?,wshots=?,score=?,balls=?,jackpots=?,fever=?,"
            "chain=?,last_at=?,status=? WHERE sid=?",
            (seq, shots, wshots, score, balls, jackpots, fever, chain, now,
             "finished" if finish else "open", run["sid"]))
        conn.execute(
            "INSERT INTO pk_scores (name,guest,balls,best,fever,updated_at)"
            " VALUES (?,?,?,?,?,?) ON CONFLICT(name) DO UPDATE SET"
            " balls=MAX(balls,excluded.balls), best=MAX(best,excluded.best),"
            " fever=MAX(fever,excluded.fever), guest=excluded.guest,"
            " updated_at=excluded.updated_at",
            (run["name"], run["guest"], balls, score, fever, now))
        conn.commit()
        return _json(start_response, "200 OK", {"ok": True, "verified": True})
    return None

def handle(environ, start_response):
    """Return a WSGI response for /api/* paths, or None if not ours."""
    path = environ.get("PATH_INFO", "")
    if not path.startswith("/api/"):
        return None
    method = environ.get("REQUEST_METHOD", "GET")
    conn = _db()
    try:
        if path.startswith("/api/pk/"):
            resp = _pk_handle(environ, start_response, conn, path, method)
            if resp is not None:
                return resp
        if path == "/api/track" and method == "POST":
            data = _read_json(environ)
            event = str(data.get("event", ""))
            if event not in ("pageview", "game_start", "share"):
                return _json(start_response, "400 Bad Request",
                             {"error": "unknown event"})
            def clean(key, limit=120):
                return re.sub(r"[^\w\-./ ]", "",
                              str(data.get(key, "")))[:limit]
            session_id = re.sub(r"[^A-Za-z0-9-]", "",
                                str(data.get("session_id", "")))[:64]
            conn.execute(
                "INSERT INTO events (event, path, utm_source, utm_medium,"
                " utm_campaign, session_id, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?)",
                (event, clean("path") or "/", clean("utm_source", 64),
                 clean("utm_medium", 64), clean("utm_campaign", 64),
                 session_id, int(time.time())),
            )
            conn.commit()
            return _json(start_response, "200 OK", {"ok": True})

        if path == "/api/stats" and method == "GET":
            if _current_user(environ, conn) is None:
                return _json(start_response, "401 Unauthorized",
                             {"error": "請先登入"})
            since = int(time.time()) - 30 * 86400
            def counts(column):
                return {r["k"]: r["c"] for r in conn.execute(
                    f"SELECT {column} AS k, COUNT(*) AS c FROM events"
                    " WHERE created_at >= ? GROUP BY k ORDER BY c DESC"
                    " LIMIT 50", (since,))}
            return _json(start_response, "200 OK", {
                "days": 30,
                "by_event": counts("event"),
                "by_path": counts("path"),
                "by_utm_source": counts("utm_source"),
                "sessions": conn.execute(
                    "SELECT COUNT(DISTINCT session_id) AS c FROM events"
                    " WHERE created_at >= ? AND session_id != ''",
                    (since,)).fetchone()["c"],
            })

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
