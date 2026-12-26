"""啵啵小遊戲所 — pure-stdlib WSGI app.

- Serves static/ generically: adding a mini game needs no backend change.
- /play/<id> serves the shell with per-game SEO title/description/canonical.
- /api/* is the optional member system (see auth.py); playing is free
  without login.
Runs on a PythonAnywhere free (Beginner) account with zero installs.
"""

import html
import mimetypes
import os
import re

import auth
import base64

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.realpath(os.path.join(BASE_DIR, "static"))
SITE = "https://snackgames.pythonanywhere.com"

# SEO metadata per game; keep in sync with static/js/games.js.
GAME_META = {
    "bubble": ("捏泡泡紙", "線上捏泡泡紙，點按或拖曳連捏，四種材質音色不同，隨時換一張新紙。"),
    "popit": ("矽膠推泡泡", "線上 Pop It 矽膠推泡泡，推入推出，彩虹一整片舒壓。"),
    "keyboard": ("機械鍵盤", "線上機械鍵盤，點按或敲實體鍵盤，青軸感音效。"),
    "switches": ("開關板", "舒壓開關板，把煩惱、加班、星期一全部關掉。"),
    "reaction": ("反應速度", "反應速度測試，畫面變綠立刻點，挑戰你的最佳毫秒紀錄。"),
    "whack": ("打地鼠", "線上打地鼠，30 秒打冒頭的地鼠，速度越來越快。"),
    "clickspeed": ("點擊速度", "點擊速度測試，10 秒狂點，看你的 CPS 有多高。"),
    "memory": ("記憶翻牌", "記憶翻牌遊戲，找出 8 對相同圖案，步數越少越好。"),
    "wheel": ("幸運轉盤", "幸運轉盤，不知道吃什麼就交給轉盤決定。"),
    "pachinko": ("柏青哥 Pachinko", "線上柏青哥：闖關 20 關挑戰 3D 魔王、無限模式排行榜、蓄力發射鋼珠觸發轉輪與 Fever 大獎，3D 角色與 Roguelike 升級，不用下載不用登入就能玩。"),
}


def _respond(start_response, status, body, content_type):
    start_response(
        status,
        [("Content-Type", content_type),
         ("Content-Length", str(len(body))),
         ("Cache-Control", "no-cache")],
    )
    return [body]


def _index_with_meta(game_id=None):
    with open(os.path.join(STATIC_DIR, "index.html"), encoding="utf-8") as f:
        page = f.read()
    if game_id and game_id in GAME_META:
        title, desc = GAME_META[game_id]
        full_title = f"{title}｜啵啵小遊戲所"
        url = f"{SITE}/play/{game_id}"
        page = re.sub(r"<title>.*?</title>",
                      f"<title>{html.escape(full_title)}</title>",
                      page, count=1)
        # 逐一替換每個 meta，避免只換到第一個 content=。
        replacements = [
            (r'<meta name="description" content="[^"]*">',
             f'<meta name="description" content="{html.escape(desc)}">'),
            (r'<link rel="canonical" href="[^"]*">',
             f'<link rel="canonical" href="{url}">'),
            (r'<meta property="og:title" content="[^"]*">',
             f'<meta property="og:title" content="{html.escape(full_title)}">'),
            (r'<meta property="og:description" content="[^"]*">',
             f'<meta property="og:description" content="{html.escape(desc)}">'),
            (r'<meta property="og:url" content="[^"]*">',
             f'<meta property="og:url" content="{url}">'),
            (r'<meta name="twitter:title" content="[^"]*">',
             f'<meta name="twitter:title" content="{html.escape(full_title)}">'),
            (r'<meta name="twitter:description" content="[^"]*">',
             f'<meta name="twitter:description" content="{html.escape(desc)}">'),
        ]
        for pattern, repl in replacements:
            page = re.sub(pattern, lambda _m, r=repl: r, page, count=1)
    return page.encode("utf-8")


def application(environ, start_response):
    path = environ.get("PATH_INFO", "/")

    api_response = auth.handle(environ, start_response)
    if api_response is not None:
        return api_response

    if path == "/healthz":
        return _respond(start_response, "200 OK", b"ok",
                        "text/plain; charset=utf-8")

    # 分享圖/圖示：PNG 以 base64 文字檔存在 static/（snapshot push 只支援
    # UTF-8，二進位 PNG 無法批次推送），在此解碼供應；本機 static/ 另有
    # 原始 PNG 供預覽。解碼失敗就落回一般靜態檔流程。
    if path in ("/og-image.png", "/icon-512.png"):
        b64_path = os.path.join(STATIC_DIR, path.lstrip("/") + ".b64")
        try:
            with open(b64_path, encoding="ascii") as f:
                body = base64.b64decode(f.read())
        except (OSError, ValueError):
            body = None
        if body:
            start_response("200 OK", [
                ("Content-Type", "image/png"),
                ("Content-Length", str(len(body))),
                ("Cache-Control", "public, max-age=604800"),
            ])
            return [body]

    if path in ("/", ""):
        return _respond(start_response, "200 OK", _index_with_meta(),
                        "text/html; charset=utf-8")

    m = re.match(r"^/play/([a-z0-9-]+)/?$", path)
    if m:
        if m.group(1) not in GAME_META:
            return _respond(start_response, "404 Not Found",
                            "404 Not Found".encode("utf-8"),
                            "text/plain; charset=utf-8")
        return _respond(start_response, "200 OK",
                        _index_with_meta(m.group(1)),
                        "text/html; charset=utf-8")

    if path in ("/robots.txt", "/sitemap.xml"):
        path = path  # served from static/ below

    # Resolve inside static/ only; block path traversal.
    filepath = os.path.realpath(os.path.join(STATIC_DIR, path.lstrip("/")))
    if not filepath.startswith(STATIC_DIR + os.sep) or not os.path.isfile(filepath):
        return _respond(start_response, "404 Not Found",
                        "404 Not Found".encode("utf-8"),
                        "text/plain; charset=utf-8")

    with open(filepath, "rb") as f:
        body = f.read()

    content_type = mimetypes.guess_type(filepath)[0] or "application/octet-stream"
    if filepath.endswith(".js"):
        content_type = "text/javascript"
    if filepath.endswith(".webmanifest"):
        content_type = "application/manifest+json"
    if content_type.startswith("text/") or content_type == "application/xml":
        content_type += "; charset=utf-8"

    return _respond(start_response, "200 OK", body, content_type)


if __name__ == "__main__":
    from wsgiref.simple_server import make_server

    port = int(os.environ.get("PORT", "8000"))
    print(f"Serving on http://127.0.0.1:{port}")
    make_server("127.0.0.1", port, application).serve_forever()
