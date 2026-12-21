# 啵啵小遊戲所 mini-game-arcade

一堆小遊戲的集合網站，部署在 PythonAnywhere 免費帳號，由 GitHub Actions 自動 CI/CD。
所有遊戲共用同一個 repo、同一個網站，不用一個遊戲開一個 repo。

## 目前的遊戲

- 🫧 **捏泡泡紙**：點按或拖曳連捏，四種材質（經典透明／櫻花粉／薄荷綠／金箔）音色不同，隨時換新紙
- 🌈 **矽膠推泡泡**：Pop It 推入推出
- ⌨️ **機械鍵盤**：點按或敲實體鍵盤
- 🎛️ **開關板**：把煩惱、加班、星期一全部關掉，加一顆舒壓大紅鈕
- ⚡ **反應速度**：變綠就點，挑戰最佳紀錄（存在瀏覽器裡）
- 🐹 **打地鼠**：30 秒打冒頭的地鼠，速度越來越快
- 👆 **點擊速度**：10 秒狂點，測 CPS
- 🃏 **記憶翻牌**：找出 8 對相同圖案，步數越少越好
- 🎡 **幸運轉盤**：不知道吃什麼就轉一下

首頁選遊戲，網址是 `#/遊戲id`（例如 `#/bubble`），可以分享單一遊戲的連結。

## 架構

```
app.py                  純標準函式庫 WSGI，通用供應 static/（新增遊戲不用改後端）
static/
  index.html            外殼頁面
  css/base.css          共用樣式（首頁、工具列）
  js/shell.js           首頁列表 + hash 路由 + 遊戲掛載/卸載
  js/games.js           遊戲註冊表
  js/audio.js           共用音效（WebAudio 即時合成，無音檔）
  games/<id>/game.js    每個遊戲一個模組
  games/<id>/style.css  該遊戲自己的樣式（切換時自動載入/移除）
pythonanywhere_wsgi.py  WSGI 入口範本，部署時自動代入使用者名稱
.github/workflows/      push 到 main → 測試 → 遞迴上傳 static/ → reload → 健康檢查
```

### 新增一個遊戲（3 步）

1. 建資料夾 `static/games/<id>/`，寫 `game.js`（和可選的 `style.css`）。
   模組格式：`export default { mount(root, ctx) { ...; return cleanupFn; } }`
   - `root`：遊戲要畫進去的容器
   - `ctx.audio.play("pop")`：共用音效（pop / popit / key / toggle / bigRed / ding / buzz）
   - `ctx.storage.get/set`：以遊戲 id 為命名空間的 localStorage（存最佳紀錄等）
   - 回傳的 cleanup 會在切換遊戲時被呼叫（移除全域事件監聽、清 timer）
2. 在 `static/js/games.js` 的 `GAMES` 加一筆（id、title、emoji、desc、tag、load）。
3. Push。CI 會檢查所有 JS 語法，CD 會把整個 `static/` 遞迴上傳，不用改 workflow。

## 一次性設定（帳號主人親自做）

1. GitHub 建 repo `mini-game-arcade`（Private 即可），不要勾 README/.gitignore（保持空 repo）
2. [pythonanywhere.com](https://www.pythonanywhere.com) 註冊免費 Beginner 帳號（username 用 `snackgames`，網址就是 `snackgames.pythonanywhere.com`（SEO 的 canonical/sitemap 已照這個網址寫好）），完成信箱驗證
3. PythonAnywhere → Web → Add a new web app → Manual configuration → Python 3.12（其他先不用改，WSGI 檔會由部署流程上傳）
4. PythonAnywhere → Account → API Token → 產生 token
5. GitHub repo → Settings → Secrets and variables → Actions，新增四個 secrets（token 只放這裡，不要貼到聊天或程式碼）：
   - `PA_USERNAME`：PythonAnywhere 使用者名稱
   - `PA_API_TOKEN`：上一步的 token
   - `PA_DOMAIN`：`使用者名稱.pythonanywhere.com`
   - `PA_HOST`：`www.pythonanywhere.com`（EU 帳號用 `eu.pythonanywhere.com`）

之後每次 push 到 `main` 就自動測試＋部署。

## 每月維持

免費帳號的 web app 每個月會到期停用（2026 年起由 3 個月改為 1 個月），
檔案不會被刪，登入 PythonAnywhere → Web → 點「Run until 1 month from today」
即可延長。API 沒有延長到期的功能，這一步必須登入網頁點按鈕。

## 本機執行

```bash
python3 app.py          # http://127.0.0.1:8000
python3 -m unittest discover -s tests -v
```

## 會員系統（可選登入）

- 不登入也能玩全部遊戲；右上角「登入」可註冊/登入會員
- 後端 `auth.py`：SQLite 儲存、PBKDF2 密碼雜湊、HttpOnly session cookie
- 登入後遊戲可透過 `ctx.saveScore()` 把最佳紀錄同步到伺服器，跨裝置保存
- 資料庫檔 `arcade.db` 在專案目錄，部署上傳不會覆蓋它；已列入 .gitignore
- 上線後記得在 PythonAnywhere Web 分頁開啟 Force HTTPS

## SEO

- 每款遊戲有獨立網址 `/play/<id>`，伺服器端注入專屬 title/description/canonical/OG
- 首頁有 JSON-LD 結構化資料、noscript 遊戲連結清單
- `/robots.txt` 與 `/sitemap.xml` 已備好（網址以 snackgames.pythonanywhere.com 為準）
- 上線後可到 Google Search Console 提交 sitemap 加速收錄
