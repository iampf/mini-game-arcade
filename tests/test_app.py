import io
import json
import os
import sys
import tempfile
import unittest

# Point the member DB at a temp file before importing the app.
_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp.close()
os.environ["ARCADE_DB_PATH"] = _tmp.name

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app import application  # noqa: E402


def call(path, method="GET", payload=None, cookie=None):
    status = {}
    body_bytes = json.dumps(payload).encode() if payload is not None else b""

    def start_response(s, headers):
        status["s"] = s
        status["h"] = dict(headers)

    environ = {
        "PATH_INFO": path,
        "REQUEST_METHOD": method,
        "CONTENT_LENGTH": str(len(body_bytes)),
        "wsgi.input": io.BytesIO(body_bytes),
    }
    if cookie:
        environ["HTTP_COOKIE"] = cookie
    body = b"".join(application(environ, start_response))
    return status["s"], status["h"], body


class TestApp(unittest.TestCase):
    def test_healthz(self):
        status, _, body = call("/healthz")
        self.assertTrue(status.startswith("200"))
        self.assertEqual(body, b"ok")

    def test_index_seo(self):
        status, headers, body = call("/")
        self.assertTrue(status.startswith("200"))
        text = body.decode("utf-8")
        self.assertIn("啵啵小遊戲所", text)
        self.assertIn('rel="canonical"', text)
        self.assertIn("og:title", text)
        self.assertIn("application/ld+json", text)

    def test_play_page_seo(self):
        status, _, body = call("/play/bubble")
        self.assertTrue(status.startswith("200"))
        text = body.decode("utf-8")
        self.assertIn("捏泡泡紙｜啵啵小遊戲所", text)
        self.assertIn("https://snackgames.pythonanywhere.com/play/bubble", text)
        status, _, _ = call("/play/nope")
        self.assertTrue(status.startswith("404"))

    def test_robots_and_sitemap(self):
        for path in ("/robots.txt", "/sitemap.xml"):
            status, _, body = call(path)
            self.assertTrue(status.startswith("200"), path)
            self.assertIn(b"snackgames.pythonanywhere.com", body)

    def test_game_modules_served_generically(self):
        for path in ("/games/bubble/game.js", "/games/whack/game.js",
                     "/js/shell.js", "/css/base.css"):
            status, _, body = call(path)
            self.assertTrue(status.startswith("200"), path)
            self.assertGreater(len(body), 100, path)

    def test_404_and_traversal_blocked(self):
        for path in ("/nope", "/../app.py", "/games/../../auth.py"):
            status, _, _ = call(path)
            self.assertTrue(status.startswith("404"), path)


class TestSeoShareAnalytics(unittest.TestCase):
    def test_home_mentions_pachinko_and_og_image(self):
        _, _, body = call("/")
        text = body.decode("utf-8")
        self.assertIn("柏青哥闖關 20 關", text)
        self.assertIn(
            'property="og:image" '
            'content="https://snackgames.pythonanywhere.com/og-image.png"',
            text)
        self.assertIn('name="twitter:image"', text)
        self.assertIn('rel="manifest"', text)
        self.assertIn('id="share-btn"', text)

    def test_play_page_full_meta_replacement(self):
        _, _, body = call("/play/pachinko")
        text = body.decode("utf-8")
        self.assertIn("<title>柏青哥 Pachinko｜啵啵小遊戲所</title>", text)
        self.assertIn(
            'property="og:title" content="柏青哥 Pachinko｜啵啵小遊戲所"',
            text)
        self.assertIn("闖關 20 關挑戰 3D 魔王", text)
        self.assertIn(
            'property="og:url" '
            'content="https://snackgames.pythonanywhere.com/play/pachinko"',
            text)
        self.assertIn(
            'rel="canonical" '
            'href="https://snackgames.pythonanywhere.com/play/pachinko"',
            text)
        self.assertIn('name="twitter:title"', text)
        self.assertIn('name="twitter:description"', text)
        # 首頁描述不應殘留在遊戲頁的 description/OG 裡。
        self.assertNotIn("免費線上小遊戲集合，不用下載", text)

    def test_og_image_and_manifest_served(self):
        status, headers, body = call("/og-image.png")
        self.assertTrue(status.startswith("200"))
        self.assertEqual(headers["Content-Type"], "image/png")
        self.assertTrue(body.startswith(b"\x89PNG"))
        self.assertGreater(len(body), 10000)
        status, headers, body = call("/manifest.webmanifest")
        self.assertTrue(status.startswith("200"))
        self.assertIn("manifest+json", headers["Content-Type"])
        self.assertEqual(json.loads(body)["name"], "啵啵小遊戲所")

    def test_track_and_stats_requires_login(self):
        status, _, _ = call("/api/track", "POST", {
            "event": "pageview", "path": "/play/pachinko",
            "utm_source": "share", "utm_medium": "web",
            "utm_campaign": "site_share", "session_id": "test-session"})
        self.assertTrue(status.startswith("200"))
        status, _, _ = call("/api/track", "POST", {"event": "bogus"})
        self.assertTrue(status.startswith("400"))
        status, _, _ = call("/api/stats")
        self.assertTrue(status.startswith("401"))
        # 登入後可看彙總（沿用 TestAuth 建立的帳號需先登入）。
        status, headers, body = call(
            "/api/login", "POST",
            {"username": "tester", "password": "password123"})
        if not status.startswith("200"):
            status, headers, body = call(
                "/api/register", "POST",
                {"username": "statuser", "email": "s@example.com",
                 "password": "password123"})
        cookie = headers["Set-Cookie"].split(";")[0]
        status, _, body = call("/api/stats", cookie=cookie)
        self.assertTrue(status.startswith("200"), body)
        stats = json.loads(body)
        self.assertGreaterEqual(stats["by_event"].get("pageview", 0), 1)
        self.assertGreaterEqual(stats["by_utm_source"].get("share", 0), 1)


class TestAuth(unittest.TestCase):
    def test_register_login_me_scores_logout(self):
        status, headers, body = call(
            "/api/register", "POST",
            {"username": "tester", "email": "t@example.com",
             "password": "password123"})
        self.assertTrue(status.startswith("201"), body)
        cookie = headers["Set-Cookie"].split(";")[0]
        self.assertIn("HttpOnly", headers["Set-Cookie"])

        # Duplicate registration rejected.
        status, _, _ = call(
            "/api/register", "POST",
            {"username": "tester", "email": "x@example.com",
             "password": "password123"})
        self.assertTrue(status.startswith("409"))

        # Wrong password rejected.
        status, _, _ = call(
            "/api/login", "POST",
            {"username": "tester", "password": "wrong-password"})
        self.assertTrue(status.startswith("401"))

        # Me + scores while logged in.
        status, _, body = call("/api/me", cookie=cookie)
        self.assertEqual(json.loads(body)["username"], "tester")
        status, _, _ = call("/api/scores", "POST",
                            {"game_id": "reaction", "score": 231},
                            cookie=cookie)
        self.assertTrue(status.startswith("200"))
        status, _, body = call("/api/me", cookie=cookie)
        self.assertEqual(json.loads(body)["scores"]["reaction"], 231)

        # Scores require login; anonymous play still fine.
        status, _, _ = call("/api/scores", "POST",
                            {"game_id": "reaction", "score": 100})
        self.assertTrue(status.startswith("401"))
        status, _, body = call("/api/me")
        self.assertIsNone(json.loads(body)["username"])

        # Logout invalidates the session.
        call("/api/logout", "POST", {}, cookie=cookie)
        status, _, body = call("/api/me", cookie=cookie)
        self.assertIsNone(json.loads(body)["username"])


if __name__ == "__main__":
    unittest.main()
