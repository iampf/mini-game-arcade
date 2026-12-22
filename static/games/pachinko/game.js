// 柏青哥 Pachinko — Canvas 物理、帳號存檔、排行榜、主題切換、Fever 大獎。
//
// 資料層（Data Layer）：目前用 localStorage 保存多帳號存檔與排行榜。
// 未來要換 Firebase / Supabase 時，只需替換下方 DB 物件的
// load()/save() 實作（改成 async 讀寫雲端），遊戲邏輯不用動。
// 密碼以 SHA-256 雜湊儲存，僅為前端示範用途，正式上線請改後端驗證。

const DB_KEY = "pachinko:db:v1";
const SESSION_KEY = "pachinko:session:v1";

const DB = {
  load() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* ignore */ }
    return { users: {} };
  },
  save(db) {
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { /* ignore */ }
  },
};

async function hashPassword(pw) {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("pachinko:" + pw));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch (e) {
    let h = 0; // 非安全環境 fallback（示範用）
    for (const c of pw) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return "weak:" + h.toString(16);
  }
}

const BOTS = [
  { name: "鋼珠大師・阿哲", balls: 1280, best: 860, fever: 7 },
  { name: "霓虹小櫻", balls: 940, best: 720, fever: 5 },
  { name: "昭和老爹", balls: 760, best: 540, fever: 4 },
  { name: "星塵旅人", balls: 430, best: 390, fever: 2 },
  { name: "新手小啵", balls: 180, best: 150, fever: 1 },
];

const THEMES = {
  cyber: { label: "賽博龐克霓虹", bg: ["#0b0620", "#1b0f3a", "#0a1a33"], neon: "#00f5ff", neon2: "#ff2ea6", pin: "#9be7ff", ball: "#e8fbff", accent: "#ffe74c" },
  showa: { label: "經典日式昭和", bg: ["#2b1408", "#4a2410", "#1d0d05"], neon: "#ffb347", neon2: "#ff5a3c", pin: "#ffd9a0", ball: "#fff3d6", accent: "#ffcf5c" },
  cosmic: { label: "宇宙星空", bg: ["#020617", "#0b1030", "#160b2e"], neon: "#8b7bff", neon2: "#3ee6c4", pin: "#cfd8ff", ball: "#ffffff", accent: "#ffd166" },
  custom: { label: "自訂上傳", bg: ["#101418", "#1a2129", "#0c0f13"], neon: "#4aa8c7", neon2: "#ffb347", pin: "#e6f2f8", ball: "#ffffff", accent: "#ffe74c" },
};

export default {
  mount(root, ctx) {
    root.innerHTML = `
    <div class="pk-wrap">
      <div class="pk-main">
        <div class="pk-machine" id="pk-machine">
      <div class="pk-hud">
        <span class="pk-player">👤 <b id="pk-name">訪客</b></span>
        <span class="pk-stat">鋼珠 <b id="pk-balls">100</b></span>
        <span class="pk-stat">最高分 <b id="pk-best">0</b></span>
        <span class="pk-stat" id="pk-fever-state">通常時・通常發射</span>
        <span class="pk-actions">
          <button id="pk-rank-btn">🏆 排行榜</button>
          <button id="pk-refill">補充鋼珠</button>
          <button id="pk-account-btn">切換帳號 / 登出</button>
        </span>
      </div>

          <div class="pk-stage">
          <canvas id="pk-canvas" width="480" height="720"></canvas>
          <div class="pk-banner" id="pk-banner" hidden>FEVER!</div>
          </div>
        <aside class="pk-side pk-console">
          <label>主題背景
            <select id="pk-theme">
              ${Object.entries(THEMES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("")}
            </select>
          </label>
          <div id="pk-custom-box" hidden>
            <label>上傳背景照片<input type="file" id="pk-upload" accept="image/*"></label>
            <label>背景暗度<input type="range" id="pk-dark" min="0" max="90" value="55"></label>
            <label>模糊度<input type="range" id="pk-blur" min="0" max="12" value="2"></label>
          </div>
          <label>中間角色
            <select id="pk-character">
              <option value="trex">🦖 咆哮暴龍</option>
              <option value="dragon">🐉 火龍</option>
              <option value="cat">🐱 招財貓</option>
              <option value="robot">🤖 機器人</option>
              <option value="bubble">🫧 泡泡</option>
            </select>
          </label>
          <label class="pk-row"><input type="checkbox" id="pk-mute"> 靜音</label>
          <div class="pk-dials">
            <div class="pk-dial">
              <div class="pk-knob" id="pk-speed-knob" title="拖曳旋轉或滾輪調整發射速度">
                <div class="pk-knob-mark"></div><div class="pk-knob-cap"></div>
              </div>
              <div class="pk-dial-label">發射速度</div>
              <div class="pk-dial-value" id="pk-speed-value">1.6 顆/秒</div>
            </div>
            <div class="pk-dial">
              <div class="pk-knob" id="pk-power-knob" title="拖曳旋轉或滾輪調整力道">
                <div class="pk-knob-mark"></div><div class="pk-knob-cap"></div>
              </div>
              <div class="pk-dial-label">力道</div>
              <div class="pk-dial-value" id="pk-power-value">42%</div>
            </div>
          </div>
          <div class="pk-dial-hint">全自動發射（右側出珠）・速度轉到 0 暫停・通常力道瞄準啟動口，Fever 轉滿全力走左通道</div>
        </aside>
        </div>
      </div>

      <div class="pk-modal" id="pk-auth" hidden>
        <div class="pk-box">
          <h3>🎰 柏青哥登入</h3>
          <form id="pk-auth-form">
            <label>帳號名稱<input name="username" required maxlength="20" autocomplete="username"></label>
            <label>密碼<input name="password" type="password" required minlength="4" autocomplete="current-password"></label>
            <p class="pk-error" id="pk-auth-error"></p>
            <button class="pk-primary" type="submit">登入 / 註冊</button>
          </form>
          <p class="hint">新帳號自動註冊並送 100 顆鋼珠；存檔保存在這台裝置。</p>
          <button id="pk-guest">先以訪客玩</button>
        </div>
      </div>

      <div class="pk-modal" id="pk-rank" hidden>
        <div class="pk-box pk-rank-box">
          <button class="pk-close" id="pk-rank-close">✕</button>
          <h3>🏆 排行榜</h3>
          <div class="pk-tabs">
            <button data-tab="balls" class="active">目前鋼珠數</button>
            <button data-tab="best">歷史最高分</button>
            <button data-tab="fever">最大連莊數</button>
          </div>
          <ol class="pk-rank-list" id="pk-rank-list"></ol>
          <p class="pk-my-rank" id="pk-my-rank"></p>
          <button id="pk-reset-board" class="pk-danger">清除示範資料 / 重置本機榜單</button>
        </div>
      </div>
    </div>`;

    const $ = (id) => root.querySelector("#" + id);
    const canvas = $("pk-canvas");
    const g = canvas.getContext("2d");
    const W = 480, H = 720;

    /* ---------- 帳號與存檔 ---------- */
    let db = DB.load();
    let customImg = null;
    let me = null; // { name, balls, best, feverMax, theme, customBg, dark, blur }
    let sessionScore = 0; // 本次連續得分（算歷史最高單次）

    function saveMe() {
      if (!me || me.guest) return;
      db.users[me.name] = { ...db.users[me.name], balls: me.balls, best: me.best,
        feverMax: me.feverMax, theme: me.theme, customBg: me.customBg || null,
        dark: me.dark, blur: me.blur, character: me.character || "trex" };
      DB.save(db);
    }
    function applyMe() {
      $("pk-name").textContent = me ? me.name : "訪客";
      $("pk-balls").textContent = me ? me.balls : 0;
      $("pk-best").textContent = me ? me.best : 0;
      $("pk-theme").value = me ? me.theme : "cyber";
      $("pk-character").value = (me && me.character) || "trex";
      $("pk-custom-box").hidden = !me || me.theme !== "custom";
      if (me) { $("pk-dark").value = me.dark; $("pk-blur").value = me.blur; loadCustomBg(); }
    }
    async function login(name, password) {
      const hash = await hashPassword(password);
      const existing = db.users[name];
      if (existing && existing.pw !== hash) throw new Error("密碼不正確");
      if (!existing) {
        db.users[name] = { pw: hash, balls: 100, best: 0, feverMax: 0,
          theme: "cyber", customBg: null, dark: 55, blur: 2 };
        DB.save(db);
      }
      const u = db.users[name];
      me = { name, balls: u.balls, best: u.best, feverMax: u.feverMax,
        theme: u.theme || "cyber", customBg: u.customBg, dark: u.dark ?? 55, blur: u.blur ?? 2 };
      try { localStorage.setItem(SESSION_KEY, name); } catch (e) { /* ignore */ }
      sessionScore = 0;
      applyMe();
    }
    function guest() {
      me = { name: "訪客", guest: true, balls: 100, best: 0, feverMax: 0,
        theme: "cyber", customBg: null, dark: 55, blur: 2 };
      applyMe();
    }

    $("pk-auth-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target).entries());
      try {
        await login(String(data.username).trim(), String(data.password));
        $("pk-auth").hidden = true;
        $("pk-auth-error").textContent = "";
      } catch (err) {
        $("pk-auth-error").textContent = err.message;
      }
    });
    $("pk-guest").addEventListener("click", () => { guest(); $("pk-auth").hidden = true; });
    $("pk-account-btn").addEventListener("click", () => {
      saveMe();
      try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
      $("pk-auth").hidden = false;
    });
    $("pk-refill").addEventListener("click", () => {
      if (!me) return;
      if (me.balls > 0) { flash("還有鋼珠，先打完再補"); return; }
      me.balls += 100; saveMe(); applyMe(); flash("救濟金 +100 顆");
    });

    // 還原上次登入
    const lastUser = (() => { try { return localStorage.getItem(SESSION_KEY); } catch (e) { return null; } })();
    if (lastUser && db.users[lastUser]) {
      const u = db.users[lastUser];
      me = { name: lastUser, balls: u.balls, best: u.best, feverMax: u.feverMax,
        theme: u.theme || "cyber", customBg: u.customBg, dark: u.dark ?? 55, blur: u.blur ?? 2 };
      applyMe();
    } else {
      guest();
      $("pk-auth").hidden = false;
    }

    /* ---------- 排行榜 ---------- */
    let rankTab = "balls";
    function rankRows() {
      const rows = BOTS.map((b) => ({ ...b, bot: true }));
      for (const [name, u] of Object.entries(db.users)) {
        rows.push({ name, balls: u.balls, best: u.best, fever: u.feverMax, bot: false });
      }
      if (me && me.guest) rows.push({ name: "訪客（你）", balls: me.balls, best: me.best, fever: me.feverMax, bot: false });
      rows.sort((a, b) => b[rankTab] - a[rankTab]);
      return rows;
    }
    function renderRank() {
      saveMe();
      const rows = rankRows();
      const medals = ["👑", "🥈", "🥉"];
      const myName = me ? (me.guest ? "訪客（你）" : me.name) : "";
      $("pk-rank-list").innerHTML = rows.slice(0, 10).map((r, i) =>
        `<li class="${r.name === myName ? "me" : ""}">
           <span class="pk-rank-no">${medals[i] || i + 1}</span>
           <span class="pk-rank-name">${r.name}${r.bot ? ' <em>Bot</em>' : ""}</span>
           <b>${r[rankTab]}</b>
         </li>`).join("");
      const myIdx = rows.findIndex((r) => r.name === myName);
      $("pk-my-rank").textContent = myIdx >= 0
        ? `你的目前排名：第 ${myIdx + 1} 名（${rows[myIdx][rankTab]}）` : "";
    }
    $("pk-rank-btn").addEventListener("click", () => { renderRank(); $("pk-rank").hidden = false; });
    $("pk-rank-close").addEventListener("click", () => { $("pk-rank").hidden = true; });
    root.querySelectorAll(".pk-tabs button").forEach((btn) =>
      btn.addEventListener("click", () => {
        root.querySelectorAll(".pk-tabs button").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        rankTab = btn.dataset.tab;
        renderRank();
      }));
    $("pk-reset-board").addEventListener("click", () => {
      if (!confirm("確定清除本機所有帳號存檔與榜單？")) return;
      db = { users: {} }; DB.save(db);
      try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
      guest(); renderRank();
    });

    /* ---------- 主題與自訂背景 ---------- */
    function loadCustomBg() {
      customImg = null;
      if (me && me.customBg) {
        const img = new Image();
        img.onload = () => { customImg = img; };
        img.src = me.customBg;
      }
    }
    $("pk-character").addEventListener("change", (e) => {
      if (me) { me.character = e.target.value; saveMe(); }
    });
    $("pk-theme").addEventListener("change", (e) => {
      if (!me) return;
      me.theme = e.target.value;
      $("pk-custom-box").hidden = me.theme !== "custom";
      saveMe();
    });
    $("pk-upload").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file || !me) return;
      const reader = new FileReader();
      reader.onload = () => {
        // 縮圖後存 localStorage，避免爆容量
        const img = new Image();
        img.onload = () => {
          const c = document.createElement("canvas");
          const scale = Math.min(1, 720 / img.width);
          c.width = img.width * scale; c.height = img.height * scale;
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          me.customBg = c.toDataURL("image/jpeg", 0.72);
          loadCustomBg(); saveMe();
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
    $("pk-dark").addEventListener("input", (e) => { if (me) { me.dark = +e.target.value; saveMe(); } });
    $("pk-blur").addEventListener("input", (e) => { if (me) { me.blur = +e.target.value; saveMe(); } });

    /* ---------- 音效（Web Audio 合成） ---------- */
    let actx = null;
    function tone(freq, dur, type = "sine", gain = 0.08, slide = 0) {
      if ($("pk-mute").checked) return;
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        const o = actx.createOscillator(), gn = actx.createGain();
        o.type = type; o.frequency.value = freq;
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), actx.currentTime + dur);
        gn.gain.setValueAtTime(gain, actx.currentTime);
        gn.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
        o.connect(gn).connect(actx.destination);
        o.start(); o.stop(actx.currentTime + dur);
      } catch (e) { /* ignore */ }
    }
    const sfx = {
      launch: () => tone(220, 0.18, "square", 0.05, 520),
      pin: () => tone(1800 + Math.random() * 1400, 0.05, "triangle", 0.03),
      score: () => { tone(880, 0.12, "sine", 0.07); setTimeout(() => tone(1320, 0.16, "sine", 0.07), 70); },
      fever: () => [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => tone(f, 0.22, "square", 0.06), i * 110)),
    };

    /* ---------- 實機盤面（鏡像版：右側發射） ----------
       通常發射：力道約 42%，鋼珠沿右軌道上弧、從盤面中間偏右落下，
             經釘子與風車，最後瞄準液晶下方的啟動口。
       進啟動口：+3 顆並進行一次抽選（結果在進洞瞬間決定），
             液晶老虎機滾輪只是演出；保留最多 4 個（保留玉）。
       大當：三個數字相同，畫面指示全力發射，力道轉滿，
             鋼珠走左側通道進大入賞口，每顆 +15，
             每回合進 10 顆換下一回合。奇數大當進 RUSH（ST），
             偶數大當進時短，左側電鬱金香開啟。
       操作：全自動發射，左滾輪=速度（0-4 顆/秒），右滾輪=力道。 */
    const BALL_R = 6, PIN_R = 2.6;
    const LCD = { x: 124, y: 138, w: 232, h: 212 };
    const HESO = { x: W / 2, y: 448, w: 46 };
    const ATTACKER = { x: 88, y: 612, w: 96 }; // 鏡像後在左側：全力發射走左通道進大入賞口
    const pins = [];
    // 密集釘陣：避開液晶與右側通道，間距 34px > 珠徑 12px
    for (let row = 0; row < 17; row++) {
      const y = 86 + row * 34;
      const offset = row % 2 ? 17 : 0;
      for (let x = 58 + offset; x <= W - 58; x += 34) {
        if (x > LCD.x - 16 && x < LCD.x + LCD.w + 16 && y > LCD.y - 14 && y < LCD.y + LCD.h + 26) continue;
        if (y > 400 && Math.abs(x - W / 2) < 52) continue; // 舞台/啟動口上方留空
        if (x < 72 && y > 330) continue; // 左側全力通道（大入賞口上方留空）
        pins.push({ x, y });
      }
    }
    // 命釘（啟動口兩側的關鍵釘）
    pins.push({ x: HESO.x - 30, y: 414 }, { x: HESO.x + 30, y: 414 },
              { x: HESO.x - 44, y: 392 }, { x: HESO.x + 44, y: 392 });
    const windmills = [{ x: 84, y: 318, a: 0, v: 0 }, { x: 396, y: 318, a: 0, v: 0 }];
    const tulips = [{ x: 88, y: 532 }, { x: 392, y: 532 }];
    const generalPockets = [
      { x: 418, y: 612, w: 40, pay: 5 }, { x: 330, y: 628, w: 44, pay: 5 },
      { x: 240, y: 628, w: 44, pay: 10 }, { x: 162, y: 612, w: 40, pay: 5 },
    ];

    let balls = [], sparks = [], floaters = [], confetti = [], pocketFlashes = [];
    let feverTextT = 0;
    let power = 0.42, fireRate = 1.6, lastFire = 0; // 全自動發射：速度 0-4 顆/秒（0=停）
    let mode = "normal"; // normal | fever | rush | jitan
    let feverRounds = 0, feverRoundBalls = 0, feverTotal = 0;
    let stSpinsLeft = 0, chain = 0;
    let shake = 0;
    const holds = []; // 保留玉（最多 4）
    let spin = null;  // { result, reach, t, dur, digits, reels:[{from,to,stopAt}] }
    const reelPos = [6, 6, 6]; // 老虎機滾輪連續位移，待機停 7-7-7 後緩慢捲動
    const REEL_ORDER = [0.42, 0.68, 0.97]; // 停輪順序：左 → 右 → 中
    let lcdMsg = "通常發射瞄準啟動口！";
    let lcdFace = "🫧";

    function flash(text) {
      const b = $("pk-banner");
      b.textContent = text; b.hidden = false;
      clearTimeout(flash._t);
      flash._t = setTimeout(() => { b.hidden = true; }, 1800);
    }
    function setModeLabel() {
      const label = { normal: "通常時・通常發射", fever: `大當中・全力！ ${feverRounds}R`,
        rush: `RUSH 剩 ${stSpinsLeft} 次・全力`, jitan: `時短 剩 ${stSpinsLeft} 次・全力` }[mode];
      $("pk-fever-state").textContent = label;
      $("pk-machine").classList.toggle("fever", mode === "fever" || mode === "rush");
    }

    // 發射軌道（鏡像版）：右側直軌上行 → 繞頂部圓弧 → 沿頂部通道向左橫移 →
    // 從上方落入盤面。力道決定落點：通常力道落在正中間偏右上方，
    // 全力落在左側通道進大入賞口；力道太小爬不到頂會滾回退珠。
    const RAIL = { x: W - 34, topY: 128, cx: W - 116, cy: 128, r: 82, startY: H - 64 };
    const RAIL_VERT = RAIL.startY - RAIL.topY;
    const RAIL_ARC = Math.PI / 2 * RAIL.r;
    function railPos(sDist) {
      if (sDist < RAIL_VERT) return { x: RAIL.x, y: RAIL.startY - sDist };
      if (sDist < RAIL_VERT + RAIL_ARC) {
        const a = -(sDist - RAIL_VERT) / RAIL.r; // 0 → -π/2（頂點）
        return { x: RAIL.cx + Math.cos(a) * RAIL.r, y: RAIL.cy + Math.sin(a) * RAIL.r };
      }
      return { x: RAIL.cx - (sDist - RAIL_VERT - RAIL_ARC), y: RAIL.cy - RAIL.r };
    }
    function fire() {
      if (!me || me.balls <= 0) {
        lastFire = performance.now();
        if (lastFire - (fire._warn || 0) > 3000) { flash("沒鋼珠了，按補充鋼珠"); fire._warn = lastFire; }
        return;
      }
      me.balls--; saveMe(); applyMe();
      balls.push({
        x: RAIL.x, y: RAIL.startY, vx: 0, vy: 0,
        rail: true, railS: 0, railV: 760 + power * 1050,
        exitX: 342 - power * 235, // 通常≈243（中間偏右）、全力≈107（左通道）
        trail: [], slowTime: 0, done: false,
      });
      sfx.launch();
      lastFire = performance.now();
    }
    function stepRail(b, dt) {
      const onClimb = b.railS < RAIL_VERT + RAIL_ARC * 0.7;
      b.railV -= (onClimb ? 840 : 90) * dt; // 上行受重力減速，頂部通道只剩摩擦
      b.railS += b.railV * dt;
      if (b.railV <= 0 && b.railS < RAIL_VERT + RAIL_ARC) {
        // 爬不到頂：沿軌道滾回發射區退珠
        b.railS -= 320 * dt;
        const pos = railPos(Math.max(0, b.railS));
        b.x = pos.x; b.y = pos.y;
        if (b.railS <= 0) { b.done = true; b.y = H + 40; me.balls++; saveMe(); applyMe(); }
        return;
      }
      const pos = railPos(b.railS);
      b.x = pos.x; b.y = pos.y;
      if (b.x <= b.exitX && b.railS > RAIL_VERT + RAIL_ARC) {
        // 從頂部通道落下進入盤面
        b.rail = false;
        b.vx = power > 0.8 ? -60 : 70 + Math.random() * 50; // 通常落下時帶向右分速（鏡像）
        b.vy = 26;
      }
    }
    function award(n, label, fx, fy) {
      me.balls += n;
      sessionScore += n;
      if (sessionScore > me.best) me.best = sessionScore;
      saveMe(); applyMe();
      sfx.score();
      if (fx !== undefined) {
        floaters.push({ x: fx, y: fy, text: "+" + n, life: 1 });
        pocketFlashes.push({ x: fx, y: fy + 10, life: 1 });
      }
      if (label) flash(`${label} +${n}`);
    }

    /* 抽選：進啟動口瞬間決定，液晶演出只是呈現結果 */
    function drawLottery() {
      const odds = mode === "rush" ? 30 : 99; // 實機約 1/319，這裡調成好玩的 1/99
      const hit = Math.random() < 1 / odds;
      const digit = 1 + Math.floor(Math.random() * 9);
      if (hit) return { hit: true, digits: [digit, digit, digit], reach: true };
      const reach = Math.random() < 0.22;
      if (reach) {
        let third = 1 + Math.floor(Math.random() * 9);
        if (third === digit) third = digit % 9 + 1;
        return { hit: false, digits: [digit, digit, third], reach: true };
      }
      return { hit: false, digits: [digit, 1 + Math.floor(Math.random() * 9), 1 + Math.floor(Math.random() * 9)], reach: false };
    }
    function startSpin(result) {
      const dur = result.reach ? 4.2 : 2.2;
      // 每輪捲動位移：快速轉多圈再減速，終點對齊結果數字（不跳字）
      const reels = result.digits.map((d, i) => {
        const from = reelPos[i];
        const travel = (i === 2 && result.reach) ? 21 : 11 + i * 4;
        let to = from + travel;
        to += ((d - 1 - Math.floor(to)) % 9 + 9) % 9; // 對齊 floor(to)%9+1 === d
        if (to - from < travel) to += 9;
        return { from, to, stopAt: dur * REEL_ORDER[i] };
      });
      spin = { ...result, t: 0, dur, reels };
      lcdFace = result.reach ? "😲" : "🫧";
      lcdMsg = result.reach ? "聽牌了！" : "抽選中…";
      if (mode === "rush" || mode === "jitan") {
        stSpinsLeft--;
        setModeLabel();
      }
    }
    function onHeso() {
      award(3, null, HESO.x, HESO.y - 8);
      const result = drawLottery();
      if (spin) {
        if (holds.length < 4) holds.push(result);
        // 保留滿了再進洞就浪費，這是實機的止打時機
      } else startSpin(result);
    }
    function finishSpin() {
      const wasHit = spin.hit, digit = spin.digits[0];
      spin = null;
      if (wasHit) {
        chain++;
        if (chain > me.feverMax) me.feverMax = chain;
        mode = "fever";
        feverRounds = digit % 2 === 1 ? 10 : 5;
        feverRoundBalls = 0; feverTotal = 0;
        shake = 18; sfx.fever(); feverTextT = 2.6;
        for (let i = 0; i < 130; i++) {
          const a = Math.random() * Math.PI * 2, v = 130 + Math.random() * 380;
          confetti.push({ x: W / 2, y: 300, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 190,
            rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 14, life: 1.4 + Math.random(),
            color: ["#ffd700","#ff4081","#00e5ff","#76ff03","#ff9100"][i % 5] });
        }
        lcdFace = "🎉"; lcdMsg = `大獎！${digit}${digit}${digit} 全力發射！`;
        flash(`🎉 大當 ${digit}${digit}${digit}！力道轉滿全力！`);
        saveMe(); applyMe();
      } else {
        lcdFace = "🫧"; lcdMsg = mode === "normal" ? "通常發射瞄準啟動口！" : "繼續全力發射！";
        if ((mode === "rush" || mode === "jitan") && stSpinsLeft <= 0 && holds.length === 0) {
          mode = "normal"; chain = 0;
          lcdMsg = "回到通常時…通常發射";
          flash("回到通常時，力道調回通常");
        }
      }
      setModeLabel();
      if (holds.length) startSpin(holds.shift());
    }
    function endFever() {
      const digit = feverRounds >= 10 ? 7 : 4;
      if (feverRounds >= 10) {
        mode = "rush"; stSpinsLeft = 50;
        lcdMsg = "進入 RUSH！繼續全力發射";
        flash(`🔥 RUSH！本次大當共 +${feverTotal} 顆`);
      } else {
        mode = "jitan"; stSpinsLeft = 30;
        lcdMsg = "進入時短！全力發射";
        flash(`時短！本次大當共 +${feverTotal} 顆`);
      }
      setModeLabel();
    }

    /* ---------- 物理 ---------- */
    function step(dt) {
      const GRAV = 980;
      for (const wm of windmills) { wm.a += wm.v * dt; wm.v *= (1 - 1.6 * dt); }
      for (const b of balls) {
        if (b.rail) { stepRail(b, dt); b.trail.push({x:b.x,y:b.y}); if (b.trail.length>8) b.trail.shift(); continue; }
        b.vy += GRAV * dt;
        b.vx *= (1 - 0.1 * dt);
        b.x += b.vx * dt; b.y += b.vy * dt;
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 8) b.trail.shift();

        // 機台邊框硬性夾限：鋼珠絕不跑出框外
        if (b.x < BALL_R + 18) { b.x = BALL_R + 18; b.vx = Math.abs(b.vx) * 0.7; }
        if (b.x > W - BALL_R - 18) { b.x = W - BALL_R - 18; b.vx = -Math.abs(b.vx) * 0.7; }
        if (b.y < BALL_R + 34) { b.y = BALL_R + 34; b.vy = Math.abs(b.vy) * 0.55; }
        // 液晶外框碰撞
        if (b.x > LCD.x - BALL_R && b.x < LCD.x + LCD.w + BALL_R &&
            b.y > LCD.y - BALL_R && b.y < LCD.y + LCD.h + BALL_R) {
          const left = Math.abs(b.x - (LCD.x - BALL_R)), right = Math.abs(b.x - (LCD.x + LCD.w + BALL_R));
          const top = Math.abs(b.y - (LCD.y - BALL_R));
          if (top < left && top < right && b.vy > 0) { b.y = LCD.y - BALL_R; b.vy = -Math.abs(b.vy) * 0.3; b.vx = (b.x < W / 2 ? -1 : 1) * (150 + Math.random() * 70); }
          else if (left < right) { b.x = LCD.x - BALL_R; b.vx = -Math.abs(b.vx) * 0.6; }
          else { b.x = LCD.x + LCD.w + BALL_R; b.vx = Math.abs(b.vx) * 0.6; }
        }
        // 中央役物：分流從頂部正中間落下的鋼珠
        {
          const dx = b.x - W / 2, dy = b.y - 118, d = Math.hypot(dx, dy);
          if (d < BALL_R + 15 && d > 0.1) {
            const nx = dx / d, ny = dy / d;
            b.x = W / 2 + nx * (BALL_R + 15); b.y = 118 + ny * (BALL_R + 15);
            const dot = b.vx * nx + b.vy * ny;
            if (dot < 0) { b.vx -= 1.8 * dot * nx; b.vy -= 1.8 * dot * ny; b.vx = (Math.random() < 0.62 ? 110 : -95); sfx.pin(); } // 役物略偏向右分流（鏡像）
          }
        }
        // 舞台：液晶下方斜面把球導向啟動口
        if (b.y > 392 && b.y < 448 && Math.abs(b.x - W / 2) < 92 && b.vy > 0) {
          b.vx += (W / 2 - b.x) * 3.4 * dt;
        }
        // 釘子
        for (const pin of pins) {
          const dx = b.x - pin.x, dy = b.y - pin.y;
          const d2 = dx * dx + dy * dy, min = BALL_R + PIN_R;
          if (d2 < min * min && d2 > 0.01) {
            const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
            b.x = pin.x + nx * min; b.y = pin.y + ny * min;
            const dot = b.vx * nx + b.vy * ny;
            if (dot < 0) {
              b.vx -= 1.7 * dot * nx; b.vy -= 1.7 * dot * ny;
              b.vx += (Math.random() - 0.5) * 22;
              if (Math.abs(dot) > 110) { sfx.pin(); sparks.push({ x: pin.x, y: pin.y, life: 1 }); }
            }
          }
        }
        // 風車：葉片踢球
        for (const wm of windmills) {
          const dx = b.x - wm.x, dy = b.y - wm.y, d = Math.hypot(dx, dy);
          if (d < 26 && d > 1) {
            wm.v += (b.vx * -dy / d + b.vy * dx / d) * 0.02;
            b.vx += (-dy / d) * 90 + (dx / d) * 40;
            b.vy += (dx / d) * 40 - 30;
            b.x = wm.x + dx / d * 27; b.y = wm.y + dy / d * 27;
            sfx.pin();
          }
        }
        // 防卡珠
        const speed = Math.hypot(b.vx, b.vy);
        if (speed < 24 && b.y < 560) {
          b.slowTime += dt;
          if (b.slowTime > 2) { b.vx += (Math.random() - 0.5) * 180; b.vy -= 70; b.slowTime = 0; }
        } else b.slowTime = 0;

        // 入賞判定
        if (!b.done) {
          if (Math.abs(b.x - HESO.x) < HESO.w / 2 && b.y > HESO.y && b.y < HESO.y + 26) {
            b.done = true; b.y = H + 40; onHeso();
          } else if (mode === "fever" && Math.abs(b.x - ATTACKER.x) < ATTACKER.w / 2 &&
                     b.y > ATTACKER.y - 8 && b.y < ATTACKER.y + 30) {
            b.done = true; b.y = H + 40;
            feverTotal += 15; award(15, null, ATTACKER.x, ATTACKER.y - 10);
            if (++feverRoundBalls >= 10) {
              feverRoundBalls = 0;
              if (--feverRounds <= 0) endFever();
              else { flash(`第 ${feverRounds} 回合`); setModeLabel(); }
            }
          } else {
            const tulipOpen = (mode === "rush" || mode === "jitan") ||
              Math.sin(performance.now() / 1400) > 0.55;
            for (const t of tulips) {
              const w = tulipOpen ? 46 : 24;
              if (Math.abs(b.x - t.x) < w / 2 && b.y > t.y && b.y < t.y + 24) {
                b.done = true; b.y = H + 40;
                if (t.x < W / 2 && (mode === "rush" || mode === "jitan")) { award(1, null, t.x, t.y - 16); onHeso(); } // 左側電鬱金香（全力通道側）
                else award(10, "鬱金香", t.x, t.y - 16);
              }
            }
            for (const p of generalPockets) {
              if (!b.done && Math.abs(b.x - p.x) < p.w / 2 && b.y > p.y && b.y < p.y + 24) {
                b.done = true; b.y = H + 40; award(p.pay, null, p.x, p.y - 8);
              }
            }
          }
        }
      }
      balls = balls.filter((b) => b.y < H + 30);
      sparks = sparks.filter((s) => (s.life -= dt * 3.2) > 0);
      floaters = floaters.filter((f) => { f.y -= 42 * dt; return (f.life -= dt * 0.9) > 0; });
      pocketFlashes = pocketFlashes.filter((f) => (f.life -= dt * 2.4) > 0);
      confetti = confetti.filter((c) => {
        c.vy += 620 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt;
        return (c.life -= dt * 0.55) > 0 && c.y < H + 20;
      });
      if (feverTextT > 0) feverTextT -= dt;
      if (spin) {
        spin.t += dt;
        spin.reels.forEach((r, i) => {
          const p = Math.min(1, spin.t / r.stopAt);
          // easeOutQuart：起步快、尾段慢；聽牌最後一輪尾段更拖，製造懸念
          const ease = (i === 2 && spin.reach)
            ? 1 - Math.pow(1 - p, 5)
            : 1 - Math.pow(1 - p, 4);
          reelPos[i] = r.from + (r.to - r.from) * ease;
        });
        if (spin.t >= spin.dur) finishSpin();
      } else {
        // 待機：三輪緩慢捲動（錯開速度），不凍結
        reelPos[0] += dt * 0.22; reelPos[1] += dt * 0.3; reelPos[2] += dt * 0.26;
      }
    }

    /* 中間角色：可更換，暴龍會持續咆哮（縮放+震動+聲波+吼字） */
    const CHARACTERS = {
      trex: { emoji: "🦖", roar: "吼——！", roars: true },
      dragon: { emoji: "🐉", roar: "嗷——！", roars: true },
      cat: { emoji: "🐱", roar: "喵！", roars: false },
      robot: { emoji: "🤖", roar: "嗶嗶！", roars: false },
      bubble: { emoji: "🫧", roar: "", roars: false },
    };
    function drawCharacter(now) {
      const ch = CHARACTERS[(me && me.character) || "trex"] || CHARACTERS.trex;
      const excited = spin && spin.reach || mode === "fever" || mode === "rush";
      const roarCycle = (now % 2400) / 2400;
      const roaring = ch.roars && (excited || roarCycle < 0.32);
      const cx = W / 2, cy = LCD.y + 50 + Math.sin(now / 380) * 3; // 縮小上移，不擋下方滾輪數字
      g.save();
      g.translate(cx, cy);
      if (roaring) {
        const pulse = 1 + Math.sin(now / 55) * 0.07;
        g.scale(pulse, pulse);
        g.translate((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3);
        // 聲波
        g.strokeStyle = "rgba(255,231,76,.9)"; g.lineWidth = 3;
        for (let i = 0; i < 3; i++) {
          const r = 26 + ((now / 6 + i * 17) % 50);
          g.globalAlpha = Math.max(0, 1 - r / 110);
          g.beginPath(); g.arc(20, -6, r, -0.7, 0.7); g.stroke();
          g.beginPath(); g.arc(-20, -6, r, Math.PI - 0.7, Math.PI + 0.7); g.stroke();
        }
        g.globalAlpha = 1;
      }
      if (!three) { // Three 可用時改由 3D 模型呈現，避免重疊
        g.font = "50px sans-serif"; g.textAlign = "center";
        g.fillText(ch.emoji, 0, 18);
      }
      if (roaring && ch.roar) {
        g.font = "bold 16px sans-serif"; g.fillStyle = "#ffe74c";
        g.shadowColor = "#ff5722"; g.shadowBlur = 12;
        g.fillText(ch.roar, 0, -30);
        g.shadowBlur = 0;
      }
      g.restore();
    }

    /* 吃角子老虎機滾輪：三個直式窗格，數字條連續捲動（reelPos 位移驅動）
       窗格在液晶下半部（LCD.y+126 起），角色縮小在上方，互不遮擋 */
    const REEL = { top: LCD.y + 126, w: 56, h: 78, cell: 39, gap: 64 };
    function drawReels(now, theme) {
      const housingW = REEL.gap * 2 + REEL.w + 20;
      const hx = W / 2 - housingW / 2, hy = REEL.top - 7;
      g.save();
      // 外殼：深色金屬框 + 投影
      g.shadowColor = "rgba(0,0,0,.65)"; g.shadowBlur = 14; g.shadowOffsetY = 4;
      const shell = g.createLinearGradient(hx, hy, hx, hy + REEL.h + 14);
      shell.addColorStop(0, "#4a5878"); shell.addColorStop(0.45, "#141c33"); shell.addColorStop(1, "#2c3a5c");
      g.fillStyle = shell;
      g.beginPath(); g.roundRect(hx, hy, housingW, REEL.h + 14, 14); g.fill();
      g.shadowBlur = 0; g.shadowOffsetY = 0;
      g.strokeStyle = theme.accent; g.lineWidth = 2;
      g.beginPath(); g.roundRect(hx, hy, housingW, REEL.h + 14, 14); g.stroke();
      // 外殼螺絲
      for (const [sx, sy] of [[hx + 9, hy + 9], [hx + housingW - 9, hy + 9],
                              [hx + 9, hy + REEL.h + 5], [hx + housingW - 9, hy + REEL.h + 5]]) {
        const sg = g.createRadialGradient(sx - 1, sy - 1, 0.5, sx, sy, 4);
        sg.addColorStop(0, "#fff"); sg.addColorStop(1, "#4a5568");
        g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, 3.4, 0, Math.PI * 2); g.fill();
      }
      const centerY = REEL.top + REEL.h / 2;
      for (let i = 0; i < 3; i++) {
        const cx = W / 2 + (i - 1) * REEL.gap;
        const x = cx - REEL.w / 2;
        // 窗格底：米白數字條 + 圓柱弧面明暗（左右暗、中間亮）
        g.save();
        g.beginPath(); g.roundRect(x, REEL.top, REEL.w, REEL.h, 9); g.clip();
        const strip = g.createLinearGradient(x, 0, x + REEL.w, 0);
        strip.addColorStop(0, "#cfc4a8"); strip.addColorStop(0.22, "#fffdf4");
        strip.addColorStop(0.5, "#ffffff"); strip.addColorStop(0.78, "#fff6e0");
        strip.addColorStop(1, "#c9bb9c");
        g.fillStyle = strip; g.fillRect(x, REEL.top, REEL.w, REEL.h);
        // 數字條：連續位移捲動，中央格為讀取數字
        const pos = reelPos[i], base = Math.floor(pos), frac = pos - base;
        g.textAlign = "center"; g.textBaseline = "middle";
        for (let k = -2; k <= 2; k++) {
          const d = ((base + k) % 9 + 9) % 9 + 1;
          const y = centerY + (k + frac) * REEL.cell;
          g.font = "bold 34px sans-serif";
          g.fillStyle = d === 7 ? "#d32f2f" : "#1a2a6b";
          g.fillText(String(d), cx, y + 1);
          // 格線
          g.strokeStyle = "rgba(90,80,60,.35)"; g.lineWidth = 1;
          g.beginPath(); g.moveTo(x + 3, y + REEL.cell / 2); g.lineTo(x + REEL.w - 3, y + REEL.cell / 2); g.stroke();
        }
        // 上下漸層遮罩（滾輪弧面陰影）
        const mask = g.createLinearGradient(0, REEL.top, 0, REEL.top + REEL.h);
        mask.addColorStop(0, "rgba(10,8,20,.88)"); mask.addColorStop(0.28, "rgba(10,8,20,0)");
        mask.addColorStop(0.72, "rgba(10,8,20,0)"); mask.addColorStop(1, "rgba(10,8,20,.88)");
        g.fillStyle = mask; g.fillRect(x, REEL.top, REEL.w, REEL.h);
        // 玻璃反光斜紋
        g.fillStyle = "rgba(255,255,255,.16)";
        g.beginPath();
        g.moveTo(x + 8, REEL.top + REEL.h); g.lineTo(x + 26, REEL.top);
        g.lineTo(x + 38, REEL.top); g.lineTo(x + 20, REEL.top + REEL.h);
        g.closePath(); g.fill();
        g.restore();
        // 窗格金屬邊框 + 內陰影
        const frame = g.createLinearGradient(x, REEL.top, x, REEL.top + REEL.h);
        frame.addColorStop(0, "#e8edf2"); frame.addColorStop(0.5, "#7d8aa0"); frame.addColorStop(1, "#dbe2ea");
        g.strokeStyle = frame; g.lineWidth = 3;
        g.beginPath(); g.roundRect(x, REEL.top, REEL.w, REEL.h, 9); g.stroke();
        g.strokeStyle = "rgba(0,0,0,.45)"; g.lineWidth = 1.4;
        g.beginPath(); g.roundRect(x + 2.5, REEL.top + 2.5, REEL.w - 5, REEL.h - 5, 7); g.stroke();
      }
      // 中央讀取線 + 兩側三角指示
      g.strokeStyle = "rgba(229,57,53,.85)"; g.lineWidth = 2;
      g.shadowColor = "#e53935"; g.shadowBlur = 6;
      g.beginPath(); g.moveTo(hx + 6, centerY); g.lineTo(hx + housingW - 6, centerY); g.stroke();
      g.shadowBlur = 0;
      g.fillStyle = "#e53935";
      for (const dir of [-1, 1]) {
        const tx = W / 2 + dir * (housingW / 2 - 2);
        g.beginPath();
        g.moveTo(tx, centerY); g.lineTo(tx - dir * 11, centerY - 7); g.lineTo(tx - dir * 11, centerY + 7);
        g.closePath(); g.fill();
      }
      g.restore();
      g.textBaseline = "alphabetic";
    }

    /* ---------- 繪圖：機台外觀 ---------- */
    function draw(now) {
      const theme = THEMES[me ? me.theme : "cyber"];
      g.save();
      if (shake > 0) {
        g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        shake *= 0.88; if (shake < 0.4) shake = 0;
      }
      // 機台框體
      const frame = g.createLinearGradient(0, 0, W, H);
      frame.addColorStop(0, theme.bg[1]); frame.addColorStop(0.5, theme.bg[0]); frame.addColorStop(1, theme.bg[2]);
      g.fillStyle = frame; g.fillRect(-20, -20, W + 40, H + 40);
      if (me && me.theme === "custom" && customImg) {
        g.save();
        g.filter = `blur(${me.blur}px) brightness(${1 - me.dark / 100})`;
        const s = Math.max(W / customImg.width, H / customImg.height);
        g.drawImage(customImg, (W - customImg.width * s) / 2, (H - customImg.height * s) / 2,
          customImg.width * s, customImg.height * s);
        g.restore();
      }
      // 頂部燈飾拱門
      for (let i = 0; i < 11; i++) {
        const x = 36 + i * ((W - 72) / 10), y = 26 + Math.sin(i / 10 * Math.PI) * -8;
        const on = Math.sin(now / 160 + i * 1.3) > 0;
        g.beginPath(); g.arc(x, y + 8, 7, 0, Math.PI * 2);
        g.fillStyle = on ? theme.accent : theme.neon2;
        g.shadowColor = g.fillStyle; g.shadowBlur = on ? 16 : 4;
        g.fill(); g.shadowBlur = 0;
      }
      // 盤面材質：深色漆面漸層 + 菱格暗紋 + 裝飾光環 + 暗角
      const panel = g.createRadialGradient(W/2, 330, 60, W/2, 380, 520);
      panel.addColorStop(0, theme.bg[1]); panel.addColorStop(0.55, theme.bg[0]); panel.addColorStop(1, "#05070f");
      g.fillStyle = panel; g.fillRect(14, 76, W - 28, H - 110);
      g.save();
      g.beginPath(); g.rect(14, 76, W - 28, H - 110); g.clip();
      g.strokeStyle = "rgba(255,255,255,.045)"; g.lineWidth = 1;
      for (let i = -20; i < 40; i++) {
        g.beginPath(); g.moveTo(i * 28, 76); g.lineTo(i * 28 + 300, H - 34); g.stroke();
        g.beginPath(); g.moveTo(i * 28, 76); g.lineTo(i * 28 - 300, H - 34); g.stroke();
      }
      for (const [rx, ry, rr] of [[W/2, 212, 196],[W/2, 212, 168],[84, 520, 90],[396, 520, 90]]) {
        g.strokeStyle = theme.neon; g.globalAlpha = 0.14; g.lineWidth = 10;
        g.beginPath(); g.arc(rx, ry, rr, 0, Math.PI * 2); g.stroke();
        g.globalAlpha = 1;
      }
      const vig = g.createRadialGradient(W/2, 380, 240, W/2, 380, 560);
      vig.addColorStop(0, "rgba(0,0,0,0)"); vig.addColorStop(1, "rgba(0,0,0,.5)");
      g.fillStyle = vig; g.fillRect(14, 76, W - 28, H - 110);
      g.restore();
      // 立體金屬外框
      const metal = g.createLinearGradient(0, 0, W, H);
      metal.addColorStop(0, "#8d99ae"); metal.addColorStop(0.25, "#e8edf2");
      metal.addColorStop(0.5, "#5c677d"); metal.addColorStop(0.75, "#dbe2ea"); metal.addColorStop(1, "#7d8597");
      g.strokeStyle = metal; g.lineWidth = 16;
      g.shadowColor = "rgba(0,0,0,.65)"; g.shadowBlur = 18;
      g.strokeRect(12, 74, W - 24, H - 106);
      g.shadowBlur = 0;
      g.strokeStyle = theme.neon; g.lineWidth = 2.5;
      g.shadowColor = theme.neon; g.shadowBlur = 10;
      g.strokeRect(21, 83, W - 42, H - 124);
      g.shadowBlur = 0;
      // 螺絲
      for (const [sx, sy] of [[18,80],[W-18,80],[18,H-38],[W-18,H-38]]) {
        const sg = g.createRadialGradient(sx-1.5, sy-1.5, 0.5, sx, sy, 5);
        sg.addColorStop(0, "#fff"); sg.addColorStop(1, "#4a5568");
        g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, 4.5, 0, Math.PI*2); g.fill();
        g.strokeStyle = "rgba(0,0,0,.5)"; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(sx-3, sy); g.lineTo(sx+3, sy); g.stroke();
      }
      // 左右跑馬燈 LED 燈條
      const feverLights = mode === "fever" || mode === "rush";
      for (let i = 0; i < 22; i++) {
        const y = 96 + i * ((H - 150) / 21);
        for (const x of [9, W - 9]) {
          const hue = feverLights ? (now / 4 + i * 24) % 360 : null;
          const breathe = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(now / 700 + i * 0.7));
          g.beginPath(); g.arc(x, y, 3.6, 0, Math.PI * 2);
          g.fillStyle = feverLights ? `hsl(${hue} 100% 62%)` : theme.neon;
          g.globalAlpha = feverLights ? 1 : breathe;
          g.shadowColor = g.fillStyle; g.shadowBlur = feverLights ? 14 : 8;
          g.fill(); g.shadowBlur = 0; g.globalAlpha = 1;
        }
      }
      // 盤面玻璃區
      g.strokeStyle = theme.neon; g.lineWidth = 3;
      g.shadowColor = theme.neon; g.shadowBlur = mode === "fever" ? 24 : 10;
      g.strokeRect(14, 76, W - 28, H - 110);
      g.shadowBlur = 0;
      // 右軌道與左通道（鏡像）
      // 金屬發射軌道：右直軌 + 頂部圓弧 + 頂部橫向通道（雙管 + 高光）
      for (const [off, col, lw] of [[-9,"#8b98ab",5],[9,"#8b98ab",5],[-9,"rgba(255,255,255,.9)",1.6],[9,"rgba(255,255,255,.55)",1.6]]) {
        g.strokeStyle = col; g.lineWidth = lw;
        g.beginPath();
        g.moveTo(RAIL.x + off, H - 40);
        g.lineTo(RAIL.x + off, RAIL.topY);
        g.arc(RAIL.cx, RAIL.cy, RAIL.r + off, 0, -Math.PI / 2, true);
        g.lineTo(58, RAIL.cy - RAIL.r - off);
        g.stroke();
      }
      // 通道末端擋板
      g.strokeStyle = "#8b98ab"; g.lineWidth = 5;
      g.beginPath(); g.moveTo(58, RAIL.cy - RAIL.r - 12); g.lineTo(58, RAIL.cy - RAIL.r + 12); g.stroke();
      g.strokeStyle = "rgba(220,235,245,.75)"; g.lineWidth = 3;
      g.beginPath(); g.moveTo(46, 330); g.lineTo(46, ATTACKER.y); g.stroke();
      const plate = g.createLinearGradient(0, 38, 0, 72);
      plate.addColorStop(0, "#2a3550"); plate.addColorStop(0.5, "#0d1424"); plate.addColorStop(1, "#1c2740");
      g.fillStyle = plate;
      g.beginPath(); g.roundRect(W/2 - 128, 38, 256, 34, 17); g.fill();
      g.strokeStyle = theme.accent; g.lineWidth = 2; g.stroke();
      g.font = "bold 20px sans-serif"; g.textAlign = "center";
      g.lineWidth = 4; g.strokeStyle = "#000000"; g.strokeText("柏青哥 PACHINKO", W / 2, 62);
      g.fillStyle = "#ffd75e"; g.fillText("柏青哥 PACHINKO", W / 2, 62);
      g.font = "bold 14px sans-serif"; g.lineWidth = 4; g.strokeStyle = "rgba(0,0,0,.85)";
      g.strokeText("◀ Fever 全力", 82, 104); g.strokeText("通常發射 ▶", W - 82, 104);
      g.fillStyle = mode !== "normal" ? theme.accent : "rgba(255,255,255,.55)";
      g.fillText("◀ Fever 全力", 82, 104);
      g.fillStyle = mode === "normal" ? theme.accent : "rgba(255,255,255,.55)";
      g.fillText("通常發射 ▶", W - 82, 104);

      // 液晶演出畫面
      const lcdGrad = g.createLinearGradient(LCD.x, LCD.y, LCD.x, LCD.y + LCD.h);
      lcdGrad.addColorStop(0, "#2b4acb"); lcdGrad.addColorStop(0.55, "#16256e"); lcdGrad.addColorStop(1, "#0b1030");
      g.fillStyle = lcdGrad;
      g.beginPath(); g.roundRect(LCD.x, LCD.y, LCD.w, LCD.h, 16); g.fill();
      g.save();
      g.beginPath(); g.roundRect(LCD.x, LCD.y, LCD.w, LCD.h, 16); g.clip();
      // 液晶場景：光暈、星點、底部波浪
      const glow = g.createRadialGradient(W/2, LCD.y + 48, 8, W/2, LCD.y + 48, 130);
      glow.addColorStop(0, "rgba(255,240,180,.55)"); glow.addColorStop(1, "rgba(255,240,180,0)");
      g.fillStyle = glow; g.fillRect(LCD.x, LCD.y, LCD.w, LCD.h);
      g.fillStyle = "rgba(255,255,255,.8)";
      for (let i = 0; i < 26; i++) {
        const sx = LCD.x + ((i * 67) % LCD.w), sy = LCD.y + ((i * 41) % 150);
        g.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(now / 600 + i));
        g.beginPath(); g.arc(sx, sy, 1.6, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
      g.fillStyle = "rgba(64,196,255,.35)";
      g.beginPath(); g.moveTo(LCD.x, LCD.y + LCD.h);
      for (let x = 0; x <= LCD.w; x += 8)
        g.lineTo(LCD.x + x, LCD.y + LCD.h - 22 + Math.sin(x / 26 + now / 420) * 7);
      g.lineTo(LCD.x + LCD.w, LCD.y + LCD.h); g.closePath(); g.fill();
      g.restore();
      // 液晶金屬邊框
      const lcdFrame = g.createLinearGradient(LCD.x, LCD.y, LCD.x + LCD.w, LCD.y + LCD.h);
      lcdFrame.addColorStop(0, "#eef3f8"); lcdFrame.addColorStop(0.5, theme.neon2); lcdFrame.addColorStop(1, "#7d8aa0");
      g.strokeStyle = lcdFrame; g.lineWidth = 5;
      g.beginPath(); g.roundRect(LCD.x, LCD.y, LCD.w, LCD.h, 16); g.stroke();
      // 中央役物（金色分流器）
      const orn = g.createRadialGradient(W/2 - 5, 112, 2, W/2, 118, 17);
      orn.addColorStop(0, "#fff8d6"); orn.addColorStop(0.55, "#ffd700"); orn.addColorStop(1, "#b8860b");
      g.fillStyle = orn;
      g.shadowColor = "#ffd700"; g.shadowBlur = 14;
      g.beginPath(); g.arc(W/2, 118, 15, 0, Math.PI * 2); g.fill();
      g.shadowBlur = 0;
      g.fillStyle = "#7b4d00"; g.font = "bold 15px sans-serif";
      g.fillText("★", W/2, 124);
      drawCharacter(now);
      drawReels(now, theme);
      g.fillStyle = "#ffe74c"; g.font = "bold 16px sans-serif";
      g.fillText(lcdMsg, W / 2, LCD.y + 214);
      // 保留玉燈
      for (let i = 0; i < 4; i++) {
        g.beginPath(); g.arc(W / 2 - 45 + i * 30, LCD.y + LCD.h + 20, 9, 0, Math.PI * 2);
        g.fillStyle = i < holds.length ? theme.accent : "rgba(255,255,255,.18)";
        g.shadowColor = theme.accent; g.shadowBlur = i < holds.length ? 12 : 0;
        g.fill(); g.shadowBlur = 0;
      }
      g.fillStyle = "rgba(255,255,255,.65)"; g.font = "11px sans-serif";
      g.fillText("保留", W / 2 + 78, LCD.y + LCD.h + 24);

      // 釘子：徑向漸層 + 投影的立體金屬釘（sprite 快取）
      if (!draw._pinSprite || draw._pinColor !== theme.pin) {
        const c = document.createElement("canvas"); c.width = c.height = 16;
        const cg = c.getContext("2d");
        cg.fillStyle = "rgba(0,0,0,.35)";
        cg.beginPath(); cg.ellipse(9, 10, 4.4, 3.4, 0, 0, Math.PI * 2); cg.fill();
        const pg = cg.createRadialGradient(6, 6, 0.5, 8, 8, 5);
        pg.addColorStop(0, "#ffffff"); pg.addColorStop(0.45, theme.pin); pg.addColorStop(1, "#3d4756");
        cg.fillStyle = pg;
        cg.beginPath(); cg.arc(8, 8, 4.2, 0, Math.PI * 2); cg.fill();
        cg.fillStyle = "rgba(255,255,255,.95)";
        cg.beginPath(); cg.arc(6.4, 6.2, 1.3, 0, Math.PI * 2); cg.fill();
        draw._pinSprite = c; draw._pinColor = theme.pin;
      }
      for (const pin of pins) g.drawImage(draw._pinSprite, pin.x - 8, pin.y - 8);
      // 風車
      for (const wm of windmills) {
        g.save(); g.translate(wm.x, wm.y); g.rotate(wm.a);
        g.fillStyle = theme.neon2;
        for (let i = 0; i < 4; i++) {
          g.rotate(Math.PI / 2);
          g.beginPath(); g.ellipse(13, 0, 13, 6, 0, 0, Math.PI * 2); g.fill();
        }
        g.restore();
        g.beginPath(); g.arc(wm.x, wm.y, 5, 0, Math.PI * 2);
        g.fillStyle = "#fff"; g.fill();
      }
      // 火花
      for (const s of sparks) {
        g.globalAlpha = s.life; g.fillStyle = theme.accent;
        g.beginPath(); g.arc(s.x, s.y, 6 * s.life + 2, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;

      // 啟動口（ヘソ）
      const hesoGrad = g.createLinearGradient(0, HESO.y, 0, HESO.y + 24);
      hesoGrad.addColorStop(0, "#ffe082"); hesoGrad.addColorStop(0.5, theme.neon2); hesoGrad.addColorStop(1, "#8e24aa");
      g.fillStyle = hesoGrad; g.strokeStyle = theme.accent; g.lineWidth = 2;
      g.shadowColor = theme.neon2; g.shadowBlur = 12;
      g.beginPath(); g.roundRect(HESO.x - HESO.w / 2, HESO.y, HESO.w, 24, 8); g.fill(); g.stroke();
      g.shadowBlur = 0;
      g.fillStyle = "rgba(0,0,0,.55)";
      g.beginPath(); g.ellipse(HESO.x, HESO.y + 9, 11, 5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#fff"; g.font = "bold 12px sans-serif";
      g.fillText("啟動口", HESO.x, HESO.y + 40);
      // 鬱金香（チューリップ）
      const tulipOpen = (mode === "rush" || mode === "jitan") || Math.sin(now / 1400) > 0.55;
      for (const t of tulips) {
        const w = tulipOpen ? 46 : 24;
        g.strokeStyle = theme.accent; g.lineWidth = 4;
        g.beginPath();
        g.moveTo(t.x - w / 2, t.y - 12); g.lineTo(t.x - 12, t.y + 14);
        g.lineTo(t.x + 12, t.y + 14); g.lineTo(t.x + w / 2, t.y - 12);
        g.stroke();
        g.fillStyle = "rgba(255,255,255,.7)"; g.font = "11px sans-serif";
        g.fillText("🌷+10", t.x, t.y + 34);
      }
      // 一般入賞口
      for (const p of generalPockets) {
        const pg2 = g.createLinearGradient(0, p.y, 0, p.y + 24);
        pg2.addColorStop(0, "rgba(70,90,120,.9)"); pg2.addColorStop(1, "rgba(8,12,24,.95)");
        g.fillStyle = pg2; g.strokeStyle = theme.neon; g.lineWidth = 2;
        g.beginPath(); g.roundRect(p.x - p.w / 2, p.y, p.w, 24, 8); g.fill(); g.stroke();
        g.fillStyle = "#fff"; g.font = "bold 12px sans-serif";
        g.fillText("+" + p.pay, p.x, p.y + 16);
      }
      // 大入賞口（アタッカー）
      const atkOpen = mode === "fever";
      g.fillStyle = atkOpen ? theme.accent : "rgba(0,0,0,.55)";
      g.strokeStyle = atkOpen ? "#fff" : "rgba(255,255,255,.35)"; g.lineWidth = 3;
      g.shadowColor = theme.accent; g.shadowBlur = atkOpen ? 22 : 0;
      g.beginPath(); g.roundRect(ATTACKER.x - ATTACKER.w / 2, ATTACKER.y, ATTACKER.w, 30, 10);
      g.fill(); g.stroke(); g.shadowBlur = 0;
      g.fillStyle = atkOpen ? "#7b1fa2" : "rgba(255,255,255,.6)";
      g.font = "bold 14px sans-serif";
      g.fillText(atkOpen ? "大入賞口 +15" : "大入賞口", ATTACKER.x, ATTACKER.y + 20);
      g.fillStyle = "rgba(255,255,255,.5)"; g.font = "11px sans-serif";
      g.fillText("回收口", 360, H - 12);

      // 洞口閃光圈
      for (const f of pocketFlashes) {
        g.globalAlpha = f.life;
        g.strokeStyle = theme.accent; g.lineWidth = 3;
        g.shadowColor = theme.accent; g.shadowBlur = 16;
        g.beginPath(); g.arc(f.x, f.y, 12 + (1 - f.life) * 30, 0, Math.PI * 2); g.stroke();
        g.shadowBlur = 0;
      }
      g.globalAlpha = 1;
      // Fever 大入賞口指引箭頭
      if (mode === "fever") {
        const bob = Math.sin(now / 180) * 6;
        g.fillStyle = theme.accent; g.font = "bold 26px sans-serif";
        g.shadowColor = theme.accent; g.shadowBlur = 14;
        g.fillText("▼", ATTACKER.x, ATTACKER.y - 26 + bob);
        g.fillText("▼", ATTACKER.x - 44, ATTACKER.y - 26 - bob);
        g.fillText("▼", ATTACKER.x + 44, ATTACKER.y - 26 - bob);
        g.shadowBlur = 0;
      }
      // 鋼珠：鉻金屬徑向漸層 + 高光 + 投影
      for (const b of balls) {
        b.trail.forEach((t, i) => {
          g.globalAlpha = (i / b.trail.length) * 0.35;
          g.fillStyle = (mode === "fever" || mode === "rush") ? "#ffd700" : theme.neon;
          g.beginPath(); g.arc(t.x, t.y, BALL_R * 0.7, 0, Math.PI * 2); g.fill();
        });
        g.globalAlpha = 1;
        g.fillStyle = "rgba(0,0,0,.35)";
        g.beginPath(); g.ellipse(b.x + 2, b.y + 3, BALL_R * 0.9, BALL_R * 0.7, 0, 0, Math.PI * 2); g.fill();
        const bg = g.createRadialGradient(b.x - 2.4, b.y - 2.6, 0.6, b.x, b.y, BALL_R);
        bg.addColorStop(0, "#ffffff"); bg.addColorStop(0.35, theme.ball);
        bg.addColorStop(0.75, "#9fb2c8"); bg.addColorStop(1, "#46536a");
        g.fillStyle = bg;
        g.beginPath(); g.arc(b.x, b.y, BALL_R, 0, Math.PI * 2); g.fill();
        g.fillStyle = "rgba(255,255,255,.95)";
        g.beginPath(); g.arc(b.x - 2.2, b.y - 2.6, 1.7, 0, Math.PI * 2); g.fill();
      }
      // 浮動得分文字
      g.font = "bold 19px sans-serif"; g.textAlign = "center";
      for (const f of floaters) {
        g.globalAlpha = Math.max(0, f.life);
        g.fillStyle = "#ffe74c";
        g.shadowColor = "#ff9100"; g.shadowBlur = 10;
        g.fillText(f.text, f.x, f.y);
        g.shadowBlur = 0;
      }
      g.globalAlpha = 1;
      // 彩帶粒子
      for (const c of confetti) {
        g.save(); g.translate(c.x, c.y); g.rotate(c.rot);
        g.globalAlpha = Math.min(1, c.life);
        g.fillStyle = c.color;
        g.fillRect(-4, -2, 8, 4);
        g.restore();
      }
      g.globalAlpha = 1;
      // 玻璃斜向反光
      const glass = g.createLinearGradient(0, 0, W, H);
      glass.addColorStop(0, "rgba(255,255,255,.04)");
      glass.addColorStop(0.28, "rgba(255,255,255,.01)");
      glass.addColorStop(0.45, "rgba(255,255,255,0)");
      glass.addColorStop(0.72, "rgba(255,255,255,.02)");
      glass.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = glass;
      g.beginPath();
      g.moveTo(60, 76); g.lineTo(230, 76); g.lineTo(90, H - 34); g.lineTo(14, H - 34);
      g.closePath(); g.fill();
      // FEVER 巨大發光字（縮放彈跳）
      if (feverTextT > 0) {
        const t = 2.6 - feverTextT;
        const scale = t < 0.35 ? 0.4 + (t / 0.35) * 0.75 : 1.15 - Math.min(0.15, (t - 0.35) * 0.3);
        g.save();
        g.translate(W / 2, 330); g.scale(scale, scale);
        g.globalAlpha = Math.min(1, feverTextT);
        g.font = "bold 40px sans-serif"; g.textAlign = "center";
        g.fillStyle = "#ffd700";
        g.shadowColor = "#ff4081"; g.shadowBlur = 30;
        g.fillText("★ FEVER! ★", 0, 0);
        g.font = "bold 24px sans-serif"; g.fillStyle = "#fff";
        g.fillText("大獎模式", 0, 38);
        g.restore();
        g.globalAlpha = 1;
      }
      g.restore();
    }

    /* ---------- 輸入：雙滾輪（左=發射速度、右=力道）+ 全自動發射 ----------
       鋼珠由右側軌道發射；速度 0=暫停，通常力道約 42% 瞄準啟動口，
       Fever/RUSH/時短把力道轉滿走左通道進大入賞口/電鬱金香。 */
    function setPower(p) {
      power = Math.max(0, Math.min(1, p));
      $("pk-power-knob").style.transform = `rotate(${-120 + power * 240}deg)`;
      $("pk-power-value").textContent =
        `${Math.round(power * 100)}%${power > 0.8 ? " 全力" : power < 0.55 ? " 通常" : ""}`;
    }
    function setSpeed(v) {
      fireRate = Math.max(0, Math.min(4, v));
      $("pk-speed-knob").style.transform = `rotate(${-120 + fireRate / 4 * 240}deg)`;
      $("pk-speed-value").textContent = fireRate <= 0.01 ? "暫停" : `${fireRate.toFixed(1)} 顆/秒`;
    }
    setPower(power); setSpeed(fireRate);
    const onKeyDown = (e) => {
      if (!$("pk-auth").hidden || !$("pk-rank").hidden) return;
      if (e.code === "ArrowLeft") { setPower(power - 0.05); e.preventDefault(); }
      if (e.code === "ArrowRight") { setPower(power + 0.05); e.preventDefault(); }
      if (e.code === "ArrowUp") { setSpeed(fireRate + 0.2); e.preventDefault(); }
      if (e.code === "ArrowDown") { setSpeed(fireRate - 0.2); e.preventDefault(); }
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        setSpeed(fireRate > 0.01 ? 0 : 1.6); // 空白鍵暫停/恢復自動發射
      }
    };
    window.addEventListener("keydown", onKeyDown);
    // 滑鼠滾輪：在機台上滾動調整力道（往上滾=轉緊=力道大）
    const onWheel = (e) => {
      if (!$("pk-auth").hidden || !$("pk-rank").hidden) return;
      e.preventDefault();
      setPower(power + (e.deltaY < 0 ? 0.035 : -0.035));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    $("pk-machine").addEventListener("wheel", onWheel, { passive: false });
    // 雙滾輪：各自拖曳旋轉 + 滾輪微調（觸控拖曳同 pointer 事件）
    function bindDial(id, get, set, range, wheelStep) {
      const el = $(id);
      let drag = null;
      el.addEventListener("pointerdown", (e) => {
        const r = el.getBoundingClientRect();
        drag = { cx: r.left + r.width / 2, cy: r.top + r.height / 2,
          last: Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) };
        el.setPointerCapture && e.pointerId !== undefined && el.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      el.addEventListener("pointermove", (e) => {
        if (!drag) return;
        const a = Math.atan2(e.clientY - drag.cy, e.clientX - drag.cx);
        let d = a - drag.last;
        if (d > Math.PI) d -= Math.PI * 2;
        if (d < -Math.PI) d += Math.PI * 2;
        drag.last = a;
        set(get() + d / (240 * Math.PI / 180) * range); // 順時針轉大，240° 對應全範圍
      });
      const endDrag = () => { drag = null; };
      el.addEventListener("pointerup", endDrag);
      el.addEventListener("pointercancel", endDrag);
      el.addEventListener("wheel", (e) => {
        e.preventDefault(); e.stopPropagation();
        set(get() + (e.deltaY < 0 ? wheelStep : -wheelStep));
      }, { passive: false });
    }
    bindDial("pk-speed-knob", () => fireRate, setSpeed, 4, 0.2);
    bindDial("pk-power-knob", () => power, setPower, 1, 0.035);

    /* ---------- Three.js 3D 渲染層 ----------
       物理與遊戲邏輯不變（2D 座標），渲染改用 WebGL：
       盤面/LCD 以原 2D 繪圖作為貼圖，釘子、鋼珠、軌道、LED、
       中央役物改為真正的 3D 物件（金屬材質 + 環境光 + 陰影）。
       CDN 載入失敗時自動退回 2D Canvas。 */
    let three = null;
    const to3D = (x, y, z = 0) => [(x - W / 2) * 0.01, (H / 2 - y) * 0.01, z];
    async function initThree() {
      try {
        const THREE = await import("https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js");
        const machine = $("pk-machine");
        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.toneMapping = THREE.ACESFilmicToneMapping; // 電影感色調，避免高光死白
        renderer.toneMappingExposure = 0.82;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        renderer.localClippingEnabled = true; // 角色裁切平面（不擋滾輪數字）
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.domElement.style.cssText = "width:100%;height:auto;display:block;border-radius:18px;touch-action:none;cursor:pointer";
        canvas.parentElement.insertBefore(renderer.domElement, canvas);
        canvas.style.display = "none";
        const resize = () => {
          const w = machine.clientWidth || 480;
          renderer.setSize(w, w * H / W, false);
        };
        resize();
        window.addEventListener("resize", resize);

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x070a18);
        const camera = new THREE.PerspectiveCamera(38, W / H, 0.1, 100);
        camera.position.set(0, 0.15, 11.4);
        camera.lookAt(0, 0, 0);

        scene.add(new THREE.AmbientLight(0xffffff, 0.55));
        const key = new THREE.DirectionalLight(0xffffff, 1.6);
        key.position.set(3.5, 5, 6);
        key.castShadow = true;
        key.shadow.mapSize.set(1024, 1024);
        scene.add(key);
        const rim = new THREE.PointLight(0x00e5ff, 6, 30);
        rim.position.set(-4, 2, 4);
        scene.add(rim);
        const rim2 = new THREE.PointLight(0xff2ea6, 5, 30);
        rim2.position.set(4, -2, 4);
        scene.add(rim2);

        // 盤面貼圖（原 2D 繪圖）
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        // 盤面貼圖用 Basic：不受燈光/IBL 洗白，標題與 LCD 維持原色（代價：不再接角色陰影）
        const board = new THREE.Mesh(
          new THREE.PlaneGeometry(W * 0.01, H * 0.01),
          new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })
        );
        scene.add(board);
        // 機台立體外框
        const frameMat = new THREE.MeshStandardMaterial({ color: 0x9aa7ba, roughness: 0.28, metalness: 0.92 });
        const mkBar = (w, h, x, y) => {
          const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.34), frameMat);
          m.position.set(x, y, 0.1); m.castShadow = true; scene.add(m); return m;
        };
        mkBar(W * 0.01 + 0.24, 0.18, 0, H * 0.005 + 0.02);
        mkBar(W * 0.01 + 0.24, 0.18, 0, -H * 0.005 - 0.02);
        mkBar(0.18, H * 0.01 + 0.24, -W * 0.005 - 0.02, 0);
        mkBar(0.18, H * 0.01 + 0.24, W * 0.005 + 0.02, 0);
        // 不放玻璃罩：透明面在角色前方（z=0.42 > 角色 0.36）會霧化身體下半部

        // 3D 釘子（InstancedMesh）
        const pinGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.16, 10);
        pinGeo.rotateX(Math.PI / 2);
        const pinMat = new THREE.MeshStandardMaterial({ color: 0xd7e6f5, roughness: 0.22, metalness: 0.95 });
        const pinMesh = new THREE.InstancedMesh(pinGeo, pinMat, pins.length);
        const dummy = new THREE.Object3D();
        pins.forEach((pin, i) => {
          const [x, y] = to3D(pin.x, pin.y);
          dummy.position.set(x, y, 0.1);
          dummy.updateMatrix();
          pinMesh.setMatrixAt(i, dummy.matrix);
        });
        pinMesh.castShadow = true;
        scene.add(pinMesh);

        // 金屬發射軌道（TubeGeometry 沿實際路徑）
        const railPts = [];
        for (let sDist = 0; sDist <= RAIL_VERT + RAIL_ARC + 300; sDist += 18) {
          const p = railPos(sDist);
          const [x, y] = to3D(p.x, p.y);
          railPts.push(new THREE.Vector3(x, y, 0.16));
        }
        const railCurve = new THREE.CatmullRomCurve3(railPts);
        const railMesh = new THREE.Mesh(
          new THREE.TubeGeometry(railCurve, 90, 0.045, 10),
          new THREE.MeshStandardMaterial({ color: 0xc9d6e4, roughness: 0.18, metalness: 0.96 })
        );
        railMesh.castShadow = true;
        scene.add(railMesh);

        // 中央金色役物
        const ornMesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 28, 20),
          new THREE.MeshStandardMaterial({ color: 0xffd700, roughness: 0.16, metalness: 1, emissive: 0x664d00 })
        );
        { const [x, y] = to3D(W / 2, 118); ornMesh.position.set(x, y, 0.2); }
        ornMesh.castShadow = true;
        scene.add(ornMesh);

        // 風車
        const wmMeshes = windmills.map((wm) => {
          const grp = new THREE.Group();
          const bladeMat = new THREE.MeshStandardMaterial({ color: 0xff2ea6, roughness: 0.35, metalness: 0.4, emissive: 0x55002e });
          for (let i = 0; i < 4; i++) {
            const blade = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), bladeMat);
            blade.scale.set(1.25, 0.55, 0.35);
            const holder = new THREE.Group();
            blade.position.x = 0.15;
            holder.add(blade);
            holder.rotation.z = i * Math.PI / 2;
            grp.add(holder);
          }
          const [x, y] = to3D(wm.x, wm.y);
          grp.position.set(x, y, 0.16);
          scene.add(grp);
          return grp;
        });

        // LED 燈條
        const ledGeo = new THREE.SphereGeometry(0.038, 10, 8);
        const ledMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x00e5ff, emissiveIntensity: 1.0 });
        const ledMesh = new THREE.InstancedMesh(ledGeo, ledMat, 44);
        let li = 0;
        for (let i = 0; i < 22; i++) {
          const y = 96 + i * ((H - 150) / 21);
          for (const x of [9, W - 9]) {
            const [px, py] = to3D(x, y);
            dummy.position.set(px, py, 0.3);
            dummy.updateMatrix();
            ledMesh.setMatrixAt(li++, dummy.matrix);
          }
        }
        scene.add(ledMesh);

        // 鋼珠池（鉻金屬球）
        const ballGeo = new THREE.SphereGeometry(BALL_R * 0.01, 24, 18);
        const ballMat = new THREE.MeshStandardMaterial({ color: 0xf2f7fc, roughness: 0.08, metalness: 1 });
        const ballPool = [];
        for (let i = 0; i < 48; i++) {
          const m = new THREE.Mesh(ballGeo, ballMat);
          m.castShadow = true;
          m.visible = false;
          scene.add(m);
          ballPool.push(m);
        }
        /* ---------- 3D 寫實中間角色 ----------
           基本幾何體組裝的頭/上半身：拉長頭骨、可開合下顎、上下尖牙、
           眉骨與眼睛、鼻孔、頸部，皮膚用 Canvas 程序鱗片紋理（map+bump）。
           五種角色共用骨架，換配色/角/耳/天線/材質區分。 */
        /* 皮膚程序紋理（512px）：斑駁底色 + 大小不一鱗片 + 皺褶暗線，
           同步產生 bump（鱗片/皺褶高度）與 roughness（濕潤區較光滑）三張圖。 */
        function skinTextures(base, dark, light, stripe) {
          const N = 1024;
          const mk = () => { const c = document.createElement("canvas"); c.width = c.height = N; return [c, c.getContext("2d")]; };
          const [cMap, x] = mk(), [cBump, xb] = mk(), [cRough, xr] = mk();
          let seed = 1234567;
          const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
          x.fillStyle = base; x.fillRect(0, 0, N, N); // 不透明底，杜絕 alpha 半透明
          const grad = x.createLinearGradient(0, 0, 0, N);
          grad.addColorStop(0, light); grad.addColorStop(0.5, base); grad.addColorStop(1, dark);
          x.fillStyle = grad; x.fillRect(0, 0, N, N);
          xb.fillStyle = "#808080"; xb.fillRect(0, 0, N, N);
          xr.fillStyle = "#a8a8a8"; xr.fillRect(0, 0, N, N); // 基礎 roughness ~0.66
          // 大面積斑駁（深橄欖/褐色雲斑）
          for (let i = 0; i < 170; i++) {
            const bx = rnd() * N, by = rnd() * N, br = 40 + rnd() * 190;
            const g = x.createRadialGradient(bx, by, 0, bx, by, br);
            const tone = ["38,34,18","112,96,58","74,86,62","52,46,30"][Math.floor(rnd()*4)];
            g.addColorStop(0, `rgba(${tone},${0.10 + rnd() * 0.20})`);
            g.addColorStop(1, `rgba(${tone},0)`);
            x.fillStyle = g; x.beginPath(); x.arc(bx, by, br, 0, 7); x.fill();
          }
          // 濕潤高光區：roughness 圖上較暗（更光滑）+ 顏色圖微亮
          for (let i = 0; i < 46; i++) {
            const bx = rnd() * N, by = rnd() * N, br = 18 + rnd() * 60;
            const g = xr.createRadialGradient(bx, by, 0, bx, by, br);
            g.addColorStop(0, "rgba(70,70,70,.55)"); g.addColorStop(1, "rgba(70,70,70,0)");
            xr.fillStyle = g; xr.beginPath(); xr.arc(bx, by, br, 0, 7); xr.fill();
            x.fillStyle = "rgba(255,248,225,.05)";
            x.beginPath(); x.arc(bx, by, br * 0.7, 0, 7); x.fill();
          }
          // 鱗片：列高與鱗寬隨機變化，邊緣暗線 + 上緣受光
          let y = -10;
          while (y < N + 20) {
            const rowH = (13 + (y / N) * 17) * (0.8 + rnd() * 0.5);
            let cx = -20 - rnd() * 20;
            while (cx < N + 20) {
              const w = (15 + (y / N) * 22) * (0.75 + rnd() * 0.6), r = w * (0.62 + rnd() * 0.25);
              const tone = rnd();
              x.beginPath(); x.arc(cx, y, r, 0.08 * Math.PI, 0.92 * Math.PI);
              x.fillStyle = tone < 0.5 ? `rgba(0,0,0,${0.05 + rnd() * 0.15})`
                                       : `rgba(255,244,210,${0.03 + rnd() * 0.09})`;
              x.fill();
              x.strokeStyle = "rgba(12,10,5,.5)"; x.lineWidth = 1.8; x.stroke();
              x.beginPath(); x.arc(cx - r * 0.25, y + r * 0.28, r * 0.45, 0.25 * Math.PI, 0.75 * Math.PI);
              x.strokeStyle = "rgba(255,252,235,.10)"; x.lineWidth = 1.6; x.stroke();
              xb.beginPath(); xb.arc(cx, y, r, 0.08 * Math.PI, 0.92 * Math.PI);
              xb.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.3})`; xb.fill();
              xb.strokeStyle = "rgba(0,0,0,.85)"; xb.lineWidth = 2.4; xb.stroke();
              cx += w;
            }
            y += rowH;
          }
          // 皺褶暗線（不規則曲線，顏色+bump 同步）
          for (let i = 0; i < 42; i++) {
            const sx = rnd() * N, sy = rnd() * N, len = 40 + rnd() * 130, ang = rnd() * Math.PI;
            for (const [ctx, style, lw] of [[x, "rgba(10,8,4,.38)", 2.2], [xb, "rgba(0,0,0,.8)", 3]]) {
              ctx.strokeStyle = style; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(sx, sy);
              ctx.quadraticCurveTo(sx + Math.cos(ang) * len * 0.5 + (rnd() - 0.5) * 26,
                                   sy + Math.sin(ang) * len * 0.5 + (rnd() - 0.5) * 26,
                                   sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
              ctx.stroke();
            }
          }
          // 細噪點
          for (let i = 0; i < 5200; i++) {
            x.fillStyle = rnd() < 0.5 ? "rgba(0,0,0,.20)" : "rgba(255,246,220,.12)";
            x.fillRect(rnd() * N, rnd() * N, 1.7, 1.7);
          }
          // 毛孔：細密凹點（bump 高度圖為主，顏色圖微暗）
          for (let i = 0; i < 9000; i++) {
            const px = rnd() * N, py = rnd() * N, pr = 0.8 + rnd() * 2.2;
            xb.fillStyle = "rgba(0,0,0,.55)";
            xb.beginPath(); xb.arc(px, py, pr, 0, 7); xb.fill();
            x.fillStyle = "rgba(0,0,0,.16)";
            x.beginPath(); x.arc(px, py, pr, 0, 7); x.fill();
          }
          // 疤痕：暗色不規則細線（淺色會在吻部形成白線）
          for (let i = 0; i < 6; i++) {
            const sx = rnd() * N, sy = rnd() * N, len = 60 + rnd() * 160, ang = rnd() * Math.PI;
            for (const [ctx, style, lw] of [[x, "rgba(62,50,32,.5)", 2.2], [xb, "rgba(0,0,0,.7)", 3.4]]) {
              ctx.strokeStyle = style; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(sx, sy);
              ctx.quadraticCurveTo(sx + Math.cos(ang) * len * 0.5 + (rnd() - 0.5) * 34,
                                   sy + Math.sin(ang) * len * 0.5 + (rnd() - 0.5) * 34,
                                   sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
              ctx.stroke();
            }
          }
          if (stripe) { // 貓的虎斑
            x.fillStyle = "rgba(90,45,10,.4)";
            for (let i = 0; i < 7; i++) x.fillRect(i * 160 + 28, 0, 40, N);
          }
          const toTex = (c, srgb) => {
            const t = new THREE.CanvasTexture(c);
            t.wrapS = t.wrapT = THREE.RepeatWrapping;
            t.repeat.set(2, 2);
            t.anisotropy = 4;
            if (srgb) t.colorSpace = THREE.SRGBColorSpace;
            return t;
          };
          // 高度圖 Sobel 轉 normalMap（比 bump 立體感強得多）
          const cNorm = document.createElement("canvas"); cNorm.width = cNorm.height = N;
          const xn = cNorm.getContext("2d");
          const hData = xb.getImageData(0, 0, N, N).data;
          const nImg = xn.createImageData(N, N);
          const hAt = (hx, hy) => hData[(((hy + N) % N) * N + ((hx + N) % N)) * 4] / 255;
          const strength = 2.2;
          for (let hy = 0; hy < N; hy++) for (let hx = 0; hx < N; hx++) {
            const dx = (hAt(hx + 1, hy - 1) + 2 * hAt(hx + 1, hy) + hAt(hx + 1, hy + 1))
                     - (hAt(hx - 1, hy - 1) + 2 * hAt(hx - 1, hy) + hAt(hx - 1, hy + 1));
            const dy = (hAt(hx - 1, hy + 1) + 2 * hAt(hx, hy + 1) + hAt(hx + 1, hy + 1))
                     - (hAt(hx - 1, hy - 1) + 2 * hAt(hx, hy - 1) + hAt(hx + 1, hy - 1));
            let nx = -dx * strength, ny = dy * strength, nz = 1;
            const inv = 1 / Math.hypot(nx, ny, nz);
            const o = (hy * N + hx) * 4;
            nImg.data[o] = (nx * inv * 0.5 + 0.5) * 255;
            nImg.data[o + 1] = (ny * inv * 0.5 + 0.5) * 255;
            nImg.data[o + 2] = (nz * inv * 0.5 + 0.5) * 255;
            nImg.data[o + 3] = 255;
          }
          xn.putImageData(nImg, 0, 0);
          return { map: toTex(cMap, true), normalMap: toTex(cNorm),
                   bumpMap: toTex(cBump), roughnessMap: toTex(cRough) };
        }
        // 琥珀虹膜紋理（放射紋 + 外圈暗環）
        function irisTexture(hex) {
          const c = document.createElement("canvas"); c.width = c.height = 128;
          const x = c.getContext("2d");
          const col = "#" + hex.toString(16).padStart(6, "0");
          const g = x.createRadialGradient(64, 64, 6, 64, 64, 64);
          g.addColorStop(0, "#1a0e02"); g.addColorStop(0.34, col);
          g.addColorStop(0.78, col); g.addColorStop(0.96, "#140a02"); g.addColorStop(1, "#000");
          x.fillStyle = g; x.fillRect(0, 0, 128, 128);
          let seed = 98765;
          const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
          for (let i = 0; i < 240; i++) { // 虹膜放射纖維
            const a = rnd() * Math.PI * 2, r0 = 20 + rnd() * 8, r1 = 44 + rnd() * 16;
            x.strokeStyle = rnd() < 0.5 ? "rgba(0,0,0,.4)" : "rgba(255,230,170,.35)";
            x.lineWidth = 1;
            x.beginPath();
            x.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0);
            x.lineTo(64 + Math.cos(a) * r1, 64 + Math.sin(a) * r1);
            x.stroke();
          }
          const t = new THREE.CanvasTexture(c);
          t.colorSpace = THREE.SRGBColorSpace;
          return t;
        }
        // 牙齒象牙紋理：微黃漸層 + 裂紋 + 牙根暗色
        function toothTexture() {
          const c = document.createElement("canvas"); c.width = 128; c.height = 256;
          const x = c.getContext("2d");
          const g = x.createLinearGradient(0, 0, 0, 256);
          g.addColorStop(0, "#d9c69c"); g.addColorStop(0.55, "#c9b586"); g.addColorStop(1, "#8f7448");
          x.fillStyle = g; x.fillRect(0, 0, 128, 256);
          let seed = 13579;
          const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
          for (let i = 0; i < 26; i++) { // 裂紋
            x.strokeStyle = `rgba(110,88,50,${0.25 + rnd() * 0.3})`; x.lineWidth = 1;
            const sx = rnd() * 128, sy = rnd() * 200;
            x.beginPath(); x.moveTo(sx, sy);
            x.lineTo(sx + (rnd() - 0.5) * 22, sy + 26 + rnd() * 60); x.stroke();
          }
          for (let i = 0; i < 300; i++) {
            x.fillStyle = rnd() < 0.5 ? "rgba(120,96,55,.18)" : "rgba(255,250,235,.16)";
            x.fillRect(rnd() * 128, rnd() * 256, 2, 2);
          }
          const t = new THREE.CanvasTexture(c);
          t.colorSpace = THREE.SRGBColorSpace;
          return t;
        }
        function buildCharacter(kind) {
          const conf = {
            trex:   { skin: ["#5c5a36", "#2e2c1a", "#82804f"], belly: 0x55543c, eye: 0xc97e16,
                      snout: 1.48, headW: 0.94, teeth: 1.2, extras: "bumps", scale: 1.0 },
            dragon: { skin: ["#7e2a22", "#471410", "#a84a34"], belly: 0xc99a5b, eye: 0xff7a1a,
                      snout: 1.34, headW: 0.96, teeth: 1.12, extras: "horns", scale: 1.05 },
            cat:    { skin: ["#c98a4b", "#8a5a28", "#e8b878"], belly: 0xf2e2c4, eye: 0x3f7a3a,
                      snout: 0.45, headW: 1.12, teeth: 0.55, extras: "ears", stripe: true, scale: 1 },
            robot:  { skin: null, belly: 0x39424f, eye: 0x22d8ff,
                      snout: 0.55, headW: 1.05, teeth: 0.6, extras: "antenna", metal: true, scale: 1 },
            bubble: { skin: null, belly: 0xbfeaff, eye: 0x123a55,
                      snout: 0.3, headW: 1.15, teeth: 0, extras: "bubbles", glassy: true, scale: 1 },
          }[kind];
          const grp = new THREE.Group();
          let skinMat;
          if (conf.metal) {
            skinMat = new THREE.MeshStandardMaterial({ color: 0x9fb2c4, roughness: 0.32, metalness: 0.92, transparent: false, opacity: 1, depthWrite: true });
          } else if (conf.glassy) {
            skinMat = new THREE.MeshPhysicalMaterial({ color: 0x9fdcff, roughness: 0.05, metalness: 0,
              transparent: true, opacity: 0.42, depthWrite: true, clearcoat: 1 });
          } else {
            // 濕潤皮膚：clearcoat 薄層 + roughness 貼圖控制濕區
            skinMat = new THREE.MeshPhysicalMaterial({
              ...skinTextures(conf.skin[0], conf.skin[1], conf.skin[2], conf.stripe),
              normalScale: new THREE.Vector2(0.9, 0.9), bumpScale: 0.25,
              roughness: 0.95, metalness: 0, envMapIntensity: 0.2,
              transparent: false, opacity: 1, depthWrite: true,
              clearcoat: 0.25, clearcoatRoughness: 0.46,
            });
          }
          const bellyMat = new THREE.MeshPhysicalMaterial({
            ...(kind === "trex" ? skinTextures("#6e6c4c", "#3c3a26", "#8f8c64") : {}),
            color: kind === "trex" ? 0xa8a58c : conf.belly, roughness: 0.85,
            metalness: conf.metal ? 0.8 : 0, clearcoat: conf.metal ? 0 : 0.18, clearcoatRoughness: 0.55,
            transparent: false, opacity: 1, depthWrite: true,
            envMapIntensity: 0.18 });
          const mouthMat = new THREE.MeshPhysicalMaterial({ color: 0x38070d, roughness: 0.38,
            transparent: false, opacity: 1, depthWrite: true,
            clearcoat: 0.8, clearcoatRoughness: 0.25, emissive: 0x120103, emissiveIntensity: 0.5 });
          const gumMat = new THREE.MeshPhysicalMaterial({ color: 0x4a0e16, roughness: 0.42,
            transparent: false, opacity: 1, depthWrite: true,
            clearcoat: 0.7, clearcoatRoughness: 0.3 });
          const tongueMat = new THREE.MeshPhysicalMaterial({ color: 0x57121e, roughness: 0.28,
            transparent: false, opacity: 1, depthWrite: true,
            clearcoat: 1, clearcoatRoughness: 0.18 });
          const toothMat = new THREE.MeshPhysicalMaterial({
            color: conf.metal ? 0xd7e6f5 : 0xc9b586,
            map: conf.metal ? null : toothTexture(),
            roughness: 0.65, metalness: conf.metal ? 0.9 : 0, envMapIntensity: 0.1,
            transparent: false, opacity: 1, depthWrite: true,
            clearcoat: 0.1, clearcoatRoughness: 0.5 });
          const add = (parent, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => {
            const m = new THREE.Mesh(geo, mat);
            m.position.set(x, y, z); m.scale.set(sx, sy, sz);
            m.castShadow = true;
            parent.add(m);
            return m;
          };
          // 程序 sculpt：頂點噪聲位移打破完美球面（頭骨/頸部等有機形體）
          const sculpt = (geo, amp, freq, phase) => {
            const pos = geo.attributes.position, v = new THREE.Vector3();
            for (let i = 0; i < pos.count; i++) {
              v.fromBufferAttribute(pos, i);
              const n = Math.sin(v.x * freq + phase) * Math.sin(v.y * freq * 1.31 + phase * 2)
                      + 0.6 * Math.sin(v.z * freq * 1.73 + v.x * freq * 0.7)
                      + 0.35 * Math.sin((v.x + v.y + v.z) * freq * 2.9 + phase);
              v.addScaledVector(v.clone().normalize(), n * amp);
              pos.setXYZ(i, v.x, v.y, v.z);
            }
            geo.computeVertexNormals();
            return geo;
          };
          const organic = !conf.metal && !conf.glassy;
          const S = (r, rough = 0) => {
            const g = new THREE.SphereGeometry(r, 40, 28);
            return organic && rough ? sculpt(g, rough, 9 / Math.max(r, 0.1), r * 37) : g;
          };
          let seed = 24680;
          const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

          // 頸部斜接：頭往前探、頸往後下斜，肩部寬闊藏入液晶下緣，只露頭頸肩
          const neckGeo = new THREE.CylinderGeometry(0.34, 0.62, 1.5, 28, 6);
          if (organic) sculpt(neckGeo, 0.016, 7, 3.1);
          const neck = add(grp, neckGeo, skinMat, 0, -0.72, -0.42);
          neck.rotation.x = 0.52;
          add(grp, S(0.42, 0.014), skinMat, 0, -0.34, -0.36, kind === "trex" ? 1.20 : 1.08, 0.92, 0.98); // 頸根肌肉
          add(grp, S(0.36), bellyMat, 0, -0.95, -0.16, 0.78, 1.30, 0.56); // 喉部深橄欖灰，下移藏入液晶下緣
          add(grp, S(0.55, 0.02), skinMat, 0, -1.46, -0.55, kind === "trex" ? 1.60 : 1.45, 0.85, 1.0); // 肩部（藏入下緣）
          // 頸部皮膚皺褶環（多道，咆哮時縮放繃緊）
          const neckFolds = [];
          for (let i = 0; i < 5; i++) {
            const fold = add(grp, new THREE.TorusGeometry(0.375 + i * 0.038, 0.030 - i * 0.002, 10, 30), skinMat,
              0, -0.44 - i * 0.20, -0.24 - i * 0.085, 1, 1, 0.84);
            fold.rotation.x = Math.PI / 2 - 0.52;
            fold.userData.baseScale = fold.scale.clone();
            neckFolds.push(fold);
          }
          // 頭顱：加大頭骨、顳部稜線、顴骨與咬肌
          const head = new THREE.Group();
          head.position.set(0, 0.16, 0.10); // 頭往前探
          if (kind === "trex") head.scale.setScalar(0.92); // 頭骨相對頸肩縮小約 8%
          grp.add(head);
          add(head, S(0.52, 0.016), skinMat, 0, 0.12, -0.24, conf.headW, 0.96, 1.32);
          add(head, S(0.44, 0.015), skinMat, 0, 0.08, -0.52, 1.12 * conf.headW, 0.98, 0.92); // 頭骨後部加寬
          add(head, S(0.34, 0.012), skinMat, 0, 0.36, -0.34, 0.78 * conf.headW, 0.62, 1.08); // 頭頂骨嵴
          for (const side of [-1, 1]) {
            add(head, S(0.34, 0.013), skinMat, side * 0.38 * conf.headW, -0.12, -0.08, 0.70, 1.05, 1.22); // 咬肌隆起
            const cheek = add(head, S(0.20, 0.010), skinMat, side * 0.40 * conf.headW, 0.06, 0.10, 0.55, 0.7, 1.5); // 顴骨
            cheek.rotation.y = side * 0.35;
            const temple = add(head, S(0.18, 0.010), skinMat, side * 0.34 * conf.headW, 0.34, -0.18, 0.6, 0.75, 1.6); // 顳稜
            temple.rotation.y = side * 0.2;
          }
          // 上吻部：兩段收窄（吻基寬、吻端窄長）+ 鼻樑骨
          const snoutZ = 0.34 * conf.snout;
          add(head, S(0.35, 0.013), skinMat, 0, 0.03, snoutZ, 0.74 * conf.headW, 0.74, 1.38 * conf.snout);
          add(head, S(0.25, 0.011), skinMat, 0, -0.01, snoutZ + 0.38 * conf.snout, 0.58 * conf.headW, 0.64, 1.32 * conf.snout);
          const noseSkinMat = skinMat.clone(); // 鼻樑同皮膚但幾乎無 clearcoat，避免稜線高光白線
          if ("clearcoat" in noseSkinMat) { noseSkinMat.clearcoat = 0.04; noseSkinMat.clearcoatRoughness = 0.7; }
          noseSkinMat.transparent = conf.glassy; noseSkinMat.depthWrite = true;
          add(head, S(0.20, 0.010), noseSkinMat, 0, 0.26, snoutZ + 0.18, 0.48, 0.56, 2.05 * conf.snout); // 鼻樑隆起
          add(head, S(0.13, 0.008), noseSkinMat, 0, 0.30, snoutZ + 0.52 * conf.snout, 0.62, 0.5, 1.1); // 鼻端隆起
          // 鼻孔：深陷暗色裂縫
          const noseMat = new THREE.MeshStandardMaterial({ color: 0x0d0a06, roughness: 0.95, transparent: false, depthWrite: true });
          const nostrilWings = [];
          for (const side of [-1, 1]) {
            const nostril = add(head, S(0.052), noseMat, side * 0.085, 0.16, snoutZ + 0.58 * conf.snout, 0.72, 0.5, 1.8);
            nostril.rotation.y = side * 0.3;
            const wing = add(head, S(0.080, 0.006), skinMat, side * 0.105, 0.215, snoutZ + 0.52 * conf.snout, 0.82, 0.52, 1.55); // 鼻翼
            wing.userData.baseScale = wing.scale.clone();
            nostrilWings.push(wing);
            const wingSide = add(head, S(0.062, 0.005), skinMat, side * 0.135, 0.13, snoutZ + 0.54 * conf.snout, 0.55, 0.62, 1.4);
            wingSide.userData.baseScale = wingSide.scale.clone();
            nostrilWings.push(wingSide);
          }
          if (kind === "cat") add(head, S(0.055), tongueMat, 0, 0.10, snoutZ + 0.30, 1.25, 0.7, 0.7);
          // 眉脊 + 深陷眼窩 + 琥珀虹膜眼球 + 眼皮褶
          const eyeMat = new THREE.MeshPhysicalMaterial({ map: irisTexture(conf.eye), roughness: 0.05,
            transparent: false, opacity: 1, depthWrite: true,
            clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.5,
            emissive: conf.eye, emissiveIntensity: conf.metal ? 1.6 : 0.10 });
          const socketMat = new THREE.MeshStandardMaterial({ color: 0x171208, roughness: 0.95, transparent: false, depthWrite: true });
          const eyelids = [];
          for (const side of [-1, 1]) {
            const brow = add(head, S(0.21, 0.010), skinMat, side * 0.32 * conf.headW, 0.38, 0.14, 1.08, 0.58, 1.55);
            brow.rotation.set(0.15, side * 0.25, -side * 0.38);
            add(head, S(0.115), socketMat, side * 0.33 * conf.headW, 0.235, 0.27, 1, 0.92, 0.62); // 眼窩凹陷
            const eyeball = add(head, S(0.082), eyeMat, side * 0.335 * conf.headW, 0.24, 0.315);
            eyeball.rotation.y = side * 0.55; // 虹膜朝外前方
            add(head, S(0.036), noseMat, side * 0.368 * conf.headW, 0.24, 0.378, 0.5, 1.3, 0.35); // 瞳孔
            const hl = add(head, S(0.018), new THREE.MeshBasicMaterial({ color: 0xffffff }),
              side * 0.355 * conf.headW, 0.285, 0.385);
            hl.castShadow = false;
            if (organic) for (let bi = 0; bi < 3; bi++) // 眉上角質突起
              add(head, new THREE.ConeGeometry(0.030, 0.085, 7), skinMat,
                side * (0.27 + bi * 0.07) * conf.headW, 0.50 - bi * 0.02, 0.20 - bi * 0.11);
            // 上眼皮：半球殼覆蓋眼球上緣（眨眼動畫用）
            const lid = add(head, new THREE.SphereGeometry(0.098, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
              skinMat, side * 0.335 * conf.headW, 0.252, 0.312, 1, 0.9, 1);
            lid.rotation.set(0.55, 0, -side * 0.18);
            lid.userData.baseRotX = 0.55;
            eyelids.push(lid);
            const lidFold = add(head, new THREE.TorusGeometry(0.095, 0.016, 8, 24, Math.PI * 0.9),
              skinMat, side * 0.335 * conf.headW, 0.27, 0.33);
            lidFold.rotation.set(0.35, side * 0.4, side > 0 ? 0.15 : Math.PI - 0.15);
          }
          // 口腔深處（暗紅喉嚨）+ 上牙齦
          add(head, S(0.31), mouthMat, 0, -0.12, snoutZ - 0.10, 0.80, 0.66, 1.45 * conf.snout);
          add(head, S(0.30), gumMat, 0, -0.155, snoutZ + 0.10, 0.86 * conf.headW, 0.34, 1.35 * conf.snout);
          // 上排尖牙：象牙色、大小不一、微向後彎
          const toothGeo = new THREE.ConeGeometry(0.060, 0.19, 9); // 牙根再加粗
          toothGeo.translate(0, 0.095, 0); // 樞紐在牙根、牙尖朝 +Y，旋轉決定朝向
          const nTeeth = conf.teeth ? 12 : 0; // 數量減少約 1/3
          if (nTeeth) {
            const upper = new THREE.InstancedMesh(toothGeo, toothMat, nTeeth);
            for (let i = 0; i < nTeeth; i++) {
              const a = (i / (nTeeth - 1) - 0.5) * Math.PI * 1.18 + (rnd() - 0.5) * 0.11; // 間距不均
              const len = (0.55 + Math.cos(a) * 0.55) * conf.teeth * 0.65 * 0.7 * (0.4 + rnd() * 1.1); // 上排再短 30%、長短差加大
              dummy.position.set(Math.sin(a) * 0.265 * conf.headW, -0.17,
                snoutZ + 0.10 + Math.cos(a) * 0.42 * conf.snout);
              dummy.rotation.set(Math.PI - 0.10 - rnd() * 0.14, 0, Math.sin(a) * 0.30); // 微向內傾
              dummy.scale.set(1.15 + rnd() * 0.55, len, 1.15 + rnd() * 0.55);
              dummy.updateMatrix();
              upper.setMatrixAt(i, dummy.matrix);
            }
            upper.castShadow = true;
            head.add(upper);
          }
          // 下顎群組（樞紐在耳下，開合咆哮）
          const jaw = new THREE.Group();
          jaw.position.set(0, -0.24, -0.26);
          head.add(jaw);
          add(jaw, S(0.31), skinMat, 0, -0.06, 0.34 * conf.snout + 0.14, 0.76 * conf.headW, 0.40, 1.62 * conf.snout);
          add(jaw, S(0.17), bellyMat, 0, -0.15, 0.38 * conf.snout + 0.18, 0.82, 0.48, 1.35 * conf.snout); // 下顎淺色
          for (const side of [-1, 1])
            add(jaw, S(0.17), skinMat, side * 0.27 * conf.headW, -0.02, 0.02, 0.62, 0.85, 1.1); // 下顎角肌肉
          add(jaw, S(0.28), gumMat, 0, 0.005, 0.34 * conf.snout + 0.16, 0.80 * conf.headW, 0.30, 1.30 * conf.snout);
          // 舌頭（濕潤暗紅 + 中央溝）
          add(jaw, S(0.20), tongueMat, 0, 0.03, 0.32 * conf.snout + 0.16, 0.70, 0.26, 1.5 * conf.snout);
          add(jaw, S(0.16), mouthMat, 0, 0.075, 0.34 * conf.snout + 0.18, 0.16, 0.10, 1.35 * conf.snout);
          if (nTeeth) {
            const lower = new THREE.InstancedMesh(toothGeo, toothMat, 11);
            for (let i = 0; i < 11; i++) {
              const a = (i / 10 - 0.5) * Math.PI * 1.12 + (rnd() - 0.5) * 0.11;
              const len = (0.5 + Math.cos(a) * 0.45) * conf.teeth * 0.65 * (0.55 + rnd() * 0.95);
              dummy.position.set(Math.sin(a) * 0.235 * conf.headW, 0.03,
                0.34 * conf.snout + 0.16 + Math.cos(a) * 0.38 * conf.snout);
              dummy.rotation.set(-0.08 - rnd() * 0.12, 0, Math.sin(a) * 0.16); // 微向內傾
              dummy.scale.set(0.95 + rnd() * 0.5, len, 0.95 + rnd() * 0.5);
              dummy.updateMatrix();
              lower.setMatrixAt(i, dummy.matrix);
            }
            lower.castShadow = true;
            jaw.add(lower);
          }
          // 角色特徵配件
          if (conf.extras === "bumps") { // 暴龍頭頂骨突 + 頸後鱗棘
            for (let i = 0; i < 5; i++)
              add(head, new THREE.ConeGeometry(0.055, 0.13, 8), skinMat,
                (i % 2 ? 0.09 : -0.09), 0.52 - i * 0.035, 0.10 - i * 0.17);
            for (let i = 0; i < 4; i++) {
              const spike = add(grp, new THREE.ConeGeometry(0.07, 0.2, 8), skinMat, 0, -0.30 - i * 0.26, -0.58 - i * 0.06);
              spike.rotation.x = -0.5;
            }
          } else if (conf.extras === "horns") { // 火龍雙角 + 鰭
            for (const side of [-1, 1]) {
              const horn = add(head, new THREE.ConeGeometry(0.075, 0.52, 10), bellyMat,
                side * 0.30, 0.56, -0.34);
              horn.rotation.set(-0.85, 0, -side * 0.4);
              const fin = add(head, new THREE.ConeGeometry(0.20, 0.44, 8), mouthMat,
                side * 0.56, 0.14, -0.30, 0.22, 1, 1);
              fin.rotation.z = side * 1.15;
            }
          } else if (conf.extras === "ears") { // 貓耳 + 鬍鬚
            for (const side of [-1, 1]) {
              const ear = add(head, new THREE.ConeGeometry(0.17, 0.36, 4), skinMat,
                side * 0.34, 0.60, -0.14, 1, 1, 0.55);
              ear.rotation.z = -side * 0.22;
              add(head, new THREE.ConeGeometry(0.09, 0.2, 4), tongueMat,
                side * 0.34, 0.57, -0.065, 1, 1, 0.4).rotation.z = -side * 0.22;
              for (let i = 0; i < 3; i++) {
                const whisker = add(head, new THREE.CylinderGeometry(0.004, 0.004, 0.42, 4),
                  new THREE.MeshBasicMaterial({ color: 0xffffff }),
                  side * 0.42, -0.02 - i * 0.045, 0.34);
                whisker.rotation.z = Math.PI / 2 + side * (0.12 - i * 0.14);
                whisker.castShadow = false;
              }
            }
          } else if (conf.extras === "antenna") { // 機器人天線 + 耳盤 + 面罩縫
            add(head, new THREE.CylinderGeometry(0.022, 0.022, 0.42, 8), skinMat, 0, 0.72, -0.14);
            const tip = add(head, S(0.065),
              new THREE.MeshStandardMaterial({ color: 0xff3355, emissive: 0xff2244, emissiveIntensity: 1.2 }),
              0, 0.97, -0.14);
            grp.userData.tip = tip;
            for (const side of [-1, 1]) {
              const disc = add(head, new THREE.CylinderGeometry(0.15, 0.15, 0.07, 20), bellyMat,
                side * 0.56, 0.14, -0.12);
              disc.rotation.z = Math.PI / 2;
            }
          } else if (conf.extras === "bubbles") { // 泡泡群
            for (let i = 0; i < 9; i++) {
              const r = 0.07 + Math.random() * 0.13;
              add(grp, S(r), skinMat,
                (Math.random() - 0.5) * 1.15, -0.35 + Math.random() * 1.05, -0.15 + Math.random() * 0.4);
            }
          }
          grp.userData = { ...grp.userData, head, jaw, eyeMat, kind, eyelids, nostrilWings, neckFolds, baseScale: conf.scale * 0.75 };
          const [px, py] = to3D(W / 2, LCD.y + 50); // 縮小上移，避開下方滾輪數字
          grp.position.set(px, py, 0.36);
          grp.rotation.y = -0.42; // 三分之四側面，更有立體感
          grp.scale.setScalar(conf.scale * 0.75);
          grp.visible = false;
          // 裁切平面：角色身體不得垂到滾輪窗格（LCD.y+119）以下，數字永遠完整可見
          const [, clipY] = to3D(W / 2, LCD.y + 119);
          const clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -clipY);
          grp.traverse((o) => { // 角色最後繪製、不被透明物蓋住；材質強制寫深度
            o.renderOrder = 10;
            if (o.material) {
              o.material.depthWrite = true;
              o.material.clippingPlanes = [clipPlane];
            }
          });
          scene.add(grp);
          return grp;
        }
        const characters3d = {};
        for (const kind of Object.keys(CHARACTERS)) characters3d[kind] = buildCharacter(kind);
        // 角色專屬燈：上方暖色聚光打亮頭部並在液晶上投陰影，側後冷色輪廓光勾邊
        const heroSpot = new THREE.SpotLight(0xffd9a8, 9, 14, 0.62, 0.55, 1.6);
        heroSpot.position.set(0.7, 3.4, 3.2);
        heroSpot.castShadow = true;
        heroSpot.shadow.mapSize.set(512, 512);
        heroSpot.shadow.bias = -0.0004;
        { const [hx, hy] = to3D(W / 2, LCD.y + 50); heroSpot.target.position.set(hx, hy, 0.3); }
        scene.add(heroSpot, heroSpot.target);
        const heroRim = new THREE.PointLight(0x7fd8ff, 4, 9, 1.8);
        { const [hx, hy] = to3D(W / 2, LCD.y + 40); heroRim.position.set(hx - 1.7, hy + 0.7, 0.9); }
        scene.add(heroRim);

        // 彩帶粒子
        const confGeo = new THREE.BufferGeometry();
        const confPos = new Float32Array(160 * 3);
        confGeo.setAttribute("position", new THREE.BufferAttribute(confPos, 3));
        const confPts = new THREE.Points(confGeo, new THREE.PointsMaterial({
          color: 0xffd700, size: 0.07, transparent: true, opacity: 0.95,
        }));
        scene.add(confPts);

        // 滾輪調力道也要綁在 WebGL 畫布上
        renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

        try { // RoomEnvironment IBL：材質反射更真實，強度壓低避免洗白（r160 無 scene.environmentIntensity，逐材質設定）
          const { RoomEnvironment } = await import(
            "https://esm.sh/three@0.160.0/examples/jsm/environments/RoomEnvironment.js");
          const pmrem = new THREE.PMREMGenerator(renderer);
          scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
          pmrem.dispose();
          scene.traverse((o) => {
            if (o.material && o.material.isMeshStandardMaterial &&
                o.material.envMapIntensity === 1) o.material.envMapIntensity = 0.15;
          });
        } catch (e) { /* 無 IBL 也能玩 */ }
        three = { THREE, renderer, scene, camera, tex, ballPool, wmMeshes, ledMat, rim, rim2, ornMesh, confGeo, confPos, resize, characters3d, jawOpen: 0 };
        try {
          const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
            import("https://esm.sh/three@0.160.0/examples/jsm/postprocessing/EffectComposer.js"),
            import("https://esm.sh/three@0.160.0/examples/jsm/postprocessing/RenderPass.js"),
            import("https://esm.sh/three@0.160.0/examples/jsm/postprocessing/UnrealBloomPass.js"),
            import("https://esm.sh/three@0.160.0/examples/jsm/postprocessing/OutputPass.js"),
          ]);
          const composer = new EffectComposer(renderer);
          composer.addPass(new RenderPass(scene, camera));
          const bloom = new UnrealBloomPass(
            new THREE.Vector2(machine.clientWidth || 480, (machine.clientWidth || 480) * H / W),
            0.45, 0.5, 0.9);
          composer.addPass(bloom);
          composer.addPass(new OutputPass());
          three.composer = composer;
          three.bloom = bloom;
        } catch (e) { /* 無 Bloom 也能玩 */ }
      } catch (e) {
        three = null; // 退回 2D
      }
    }
    function renderThree(now) {
      const t = three;
      // 相機輕微擺動增加景深，Fever 時震動
      const sway = Math.sin(now / 2600) * 0.14;
      t.camera.position.x = sway + (shake > 0 ? (Math.random() - 0.5) * shake * 0.012 : 0);
      t.camera.position.y = 0.15 + Math.cos(now / 3200) * 0.08 +
        (shake > 0 ? (Math.random() - 0.5) * shake * 0.012 : 0);
      t.camera.lookAt(0, 0, 0);
      const fever = mode === "fever" || mode === "rush";
      t.ledMat.emissive.setHSL(fever ? (now / 900) % 1 : 0.52, 1, 0.55);
      t.ledMat.emissiveIntensity = fever ? 1.6 : 0.85 + Math.sin(now / 700) * 0.15;
      t.rim.color.setHSL(fever ? (now / 700) % 1 : 0.52, 1, 0.6);
      t.rim2.color.setHSL(fever ? (now / 700 + 0.5) % 1 : 0.9, 1, 0.6);
      t.ornMesh.rotation.y = now / 480;
      // 3D 中間角色：切換顯示 + 咆哮動畫（下顎開合/前傾震動）
      {
        const kind = (me && me.character) || "trex";
        const ch = CHARACTERS[kind] || CHARACTERS.trex;
        const excited = (spin && spin.reach) || fever;
        const roaring = ch.roars && (excited || (now % 2400) / 2400 < 0.32);
        for (const [k, grp] of Object.entries(t.characters3d)) grp.visible = k === kind;
        const grp = t.characters3d[kind] || t.characters3d.trex;
        const jawTarget = roaring ? 0.72 + Math.sin(now / 85) * 0.26
          : 0.06 + Math.sin(now / 620) * 0.035;
        t.jawOpen += (jawTarget - t.jawOpen) * 0.35;
        grp.userData.jaw.rotation.x = t.jawOpen;
        const [, baseY] = to3D(W / 2, LCD.y + 50);
        grp.position.y = baseY + Math.sin(now / 380) * 0.035;
        grp.rotation.y = -0.42 + Math.sin(now / 1500) * 0.16;
        grp.rotation.x = roaring ? 0.22 + Math.sin(now / 70) * 0.05 : Math.sin(now / 900) * 0.03;
        // 咆哮時頭往鏡頭前衝
        grp.position.z = 0.36 + (roaring ? 0.20 + Math.sin(now / 85) * 0.05 : 0);
        const baseScale = grp.userData.baseScale || 1;
        if (roaring) {
          grp.position.x = (Math.random() - 0.5) * 0.022;
          const pulse = baseScale * (1 + Math.sin(now / 60) * 0.025);
          grp.scale.set(pulse, pulse, pulse);
        } else {
          grp.position.x = 0;
          const breathe = baseScale * (kind === "bubble" ? 1 + Math.sin(now / 420) * 0.05 : 1);
          grp.scale.set(breathe, breathe, breathe);
        }
        { // 眨眼（約 3.4 秒一次）+ 鼻翼呼吸張合 + 咆哮頸部繃緊 + 頭部掃視
          const ud = grp.userData;
          const blinkPhase = (now % 3400) / 3400;
          const blink = blinkPhase < 0.045 ? Math.sin(blinkPhase / 0.045 * Math.PI) : 0;
          for (const lid of ud.eyelids || []) lid.rotation.x = lid.userData.baseRotX + blink * 0.95;
          const flare = 1 + (roaring ? 0.30 + Math.sin(now / 90) * 0.10
                                     : Math.sin(now / 620) * 0.10);
          for (const w of ud.nostrilWings || []) {
            const b = w.userData.baseScale;
            w.scale.set(b.x * flare, b.y * (2 - flare) * 0.5 + b.y * 0.5, b.z);
          }
          const tense = roaring ? 1.07 + Math.sin(now / 85) * 0.02 : 1;
          for (const f of ud.neckFolds || []) {
            const b = f.userData.baseScale;
            f.scale.set(b.x * tense, b.y * tense, b.z);
          }
          if (ud.head) ud.head.rotation.y = Math.sin(now / 2100) * (roaring ? 0.06 : 0.17);
        }
        grp.userData.eyeMat.emissiveIntensity =
          (kind === "robot" ? 1.6 : 0.10) + (excited ? 0.55 + Math.sin(now / 90) * 0.25 : 0);
        if (grp.userData.tip)
          grp.userData.tip.material.emissiveIntensity = excited ? 1.8 : 1.0 + Math.sin(now / 300) * 0.3;
      }
      windmills.forEach((wm, i) => { t.wmMeshes[i].rotation.z = -wm.a; });
      t.ballPool.forEach((m, i) => {
        const b = balls[i];
        if (!b) { m.visible = false; return; }
        const [x, y] = to3D(b.x, b.y);
        m.position.set(x, y, 0.18);
        m.rotation.x += 0.12; m.rotation.y += 0.05;
        m.visible = true;
      });
      confetti.forEach((c, i) => {
        if (i >= 160) return;
        const [x, y] = to3D(c.x, c.y);
        t.confPos[i * 3] = x; t.confPos[i * 3 + 1] = y; t.confPos[i * 3 + 2] = 0.35;
      });
      for (let i = confetti.length; i < 160; i++) t.confPos[i * 3 + 1] = -99;
      t.confGeo.attributes.position.needsUpdate = true;
      t.tex.needsUpdate = true;
      if (t.bloom) t.bloom.strength = fever ? 0.8 : 0.45;
      if (t.composer) t.composer.render();
      else t.renderer.render(t.scene, t.camera);
    }
    initThree();

    /* ---------- 主迴圈 ---------- */
    let raf = 0, last = performance.now();
    function loop(now) {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const firing = fireRate > 0.01 && $("pk-auth").hidden && $("pk-rank").hidden;
      if (firing && now - lastFire > 1000 / fireRate) fire(); // 全自動，速度由左滾輪控制
      step(dt);
      draw(now);
      if (three) renderThree(now);
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      
      canvas.removeEventListener("wheel", onWheel);
      $("pk-machine").removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      saveMe();
    };
  },
};
