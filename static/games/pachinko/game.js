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
      <div class="pk-hud">
        <span class="pk-player">👤 <b id="pk-name">訪客</b></span>
        <span class="pk-stat">鋼珠 <b id="pk-balls">100</b></span>
        <span class="pk-stat">最高分 <b id="pk-best">0</b></span>
        <span class="pk-stat" id="pk-fever-state">Fever —</span>
        <span class="pk-actions">
          <button id="pk-rank-btn">🏆 排行榜</button>
          <button id="pk-refill">補充鋼珠</button>
          <button id="pk-account-btn">切換帳號 / 登出</button>
        </span>
      </div>

      <div class="pk-main">
        <div class="pk-machine" id="pk-machine">
          <canvas id="pk-canvas" width="480" height="640"></canvas>
          <div class="pk-slot" id="pk-slot"><span>7</span><span>7</span><span>7</span></div>
          <div class="pk-banner" id="pk-banner" hidden>FEVER!</div>
        </div>

        <aside class="pk-side">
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
          <label class="pk-row"><input type="checkbox" id="pk-auto"> 連發模式（Auto-fire）</label>
          <label class="pk-row"><input type="checkbox" id="pk-mute"> 靜音</label>
          <div class="pk-power">
            <span>發射力道</span>
            <div class="pk-power-bar"><div id="pk-power-fill"></div></div>
          </div>
          <button id="pk-fire" class="pk-fire">按住蓄力發射</button>
          <p class="hint">按住按鈕 / 空白鍵蓄力，放開射出；也可以拖曳力道條。鋼珠進中央大獎口觸發轉輪，三連線進 Fever，底部大入賞口開啟連續吐珠。</p>
        </aside>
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
    const W = 480, H = 640;

    /* ---------- 帳號與存檔 ---------- */
    let db = DB.load();
    let customImg = null;
    let me = null; // { name, balls, best, feverMax, theme, customBg, dark, blur }
    let sessionScore = 0; // 本次連續得分（算歷史最高單次）

    function saveMe() {
      if (!me || me.guest) return;
      db.users[me.name] = { ...db.users[me.name], balls: me.balls, best: me.best,
        feverMax: me.feverMax, theme: me.theme, customBg: me.customBg || null,
        dark: me.dark, blur: me.blur };
      DB.save(db);
    }
    function applyMe() {
      $("pk-name").textContent = me ? me.name : "訪客";
      $("pk-balls").textContent = me ? me.balls : 0;
      $("pk-best").textContent = me ? me.best : 0;
      $("pk-theme").value = me ? me.theme : "cyber";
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

    /* ---------- 盤面 ---------- */
    const BALL_R = 7, PIN_R = 3;
    const pins = [];
    // 釘子間距 44px > 鋼珠直徑 14px，不會永久卡死；交錯排列
    for (let row = 0; row < 9; row++) {
      const y = 120 + row * 44;
      const offset = row % 2 ? 22 : 0;
      for (let x = 52 + offset; x <= W - 52; x += 44) {
        if (row >= 7 && Math.abs(x - W / 2) < 40) continue; // 中央大獎口上方留空
        pins.push({ x, y });
      }
    }
    // 兩側導引釘
    for (let i = 0; i < 5; i++) {
      pins.push({ x: 26, y: 160 + i * 70 }, { x: W - 26, y: 160 + i * 70 });
    }
    const pockets = [
      { x: 70, w: 64, label: "+5", pay: 5, type: "small" },
      { x: 150, w: 64, label: "+10", pay: 10, type: "small" },
      { x: W / 2, w: 56, label: "大獎口", pay: 15, type: "start" },
      { x: 330, w: 64, label: "+10", pay: 10, type: "small" },
      { x: 410, w: 64, label: "+5", pay: 5, type: "small" },
    ];
    const POCKET_Y = 560;

    let balls = [], sparks = [];
    let fever = false, feverEnds = 0, feverChain = 0;
    let power = 0, charging = false, powerDir = 1;
    let shake = 0, lastFire = 0, slotTimer = 0;

    function flash(text) {
      const b = $("pk-banner");
      b.textContent = text; b.hidden = false;
      clearTimeout(flash._t);
      flash._t = setTimeout(() => { b.hidden = true; }, 1600);
    }

    function fire() {
      if (!me || me.balls <= 0) { flash("沒鋼珠了，按補充鋼珠"); return; }
      me.balls--; saveMe(); applyMe();
      const p = 0.35 + power * 0.65;
      balls.push({
        x: W - 34, y: H - 60, vx: -60 - p * 130, vy: -(620 + p * 560),
        trail: [], slowTime: 0,
      });
      sfx.launch();
      lastFire = performance.now();
    }

    function award(n, label) {
      me.balls += n;
      sessionScore += n;
      if (sessionScore > me.best) me.best = sessionScore;
      saveMe(); applyMe();
      sfx.score();
      if (label) flash(`${label} +${n}`);
    }

    function spinSlot() {
      const symbols = ["7", "★", "◆", "♥", "♣"];
      const win = Math.random() < 0.32;
      const result = win
        ? Array(3).fill(symbols[Math.floor(Math.random() * 2)])
        : [0, 1, 2].map(() => symbols[Math.floor(Math.random() * symbols.length)]);
      const cells = $("pk-slot").children;
      let ticks = 0;
      clearInterval(slotTimer);
      slotTimer = setInterval(() => {
        for (const c of cells) c.textContent = symbols[Math.floor(Math.random() * symbols.length)];
        if (++ticks > 12) {
          clearInterval(slotTimer);
          [...cells].forEach((c, i) => { c.textContent = result[i]; });
          if (result[0] === result[1] && result[1] === result[2]) startFever();
        }
      }, 70);
    }

    function startFever() {
      fever = true;
      feverChain++;
      if (feverChain > me.feverMax) me.feverMax = feverChain;
      feverEnds = performance.now() + 20000;
      shake = 14;
      sfx.fever();
      flash(`🎉 FEVER! 連莊 x${feverChain}`);
      saveMe(); applyMe();
      $("pk-fever-state").textContent = `Fever 🔥 x${feverChain}`;
      $("pk-machine").classList.add("fever");
    }

    /* ---------- 物理 ---------- */
    function step(dt) {
      const GRAV = 980, DRAG = 0.12;
      for (const b of balls) {
        b.vy += GRAV * dt;
        b.vx *= (1 - DRAG * dt); b.vy *= (1 - DRAG * 0.4 * dt);
        b.x += b.vx * dt; b.y += b.vy * dt;
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 10) b.trail.shift();

        // 牆壁
        if (b.x < BALL_R + 8) { b.x = BALL_R + 8; b.vx = Math.abs(b.vx) * 0.72; }
        if (b.x > W - BALL_R - 8) { b.x = W - BALL_R - 8; b.vx = -Math.abs(b.vx) * 0.72; }
        if (b.y < BALL_R + 8) { b.y = BALL_R + 8; b.vy = Math.abs(b.vy) * 0.6; }

        // 釘子碰撞
        for (const pin of pins) {
          const dx = b.x - pin.x, dy = b.y - pin.y;
          const dist2 = dx * dx + dy * dy, min = BALL_R + PIN_R;
          if (dist2 < min * min && dist2 > 0.01) {
            const dist = Math.sqrt(dist2), nx = dx / dist, ny = dy / dist;
            b.x = pin.x + nx * min; b.y = pin.y + ny * min;
            const dot = b.vx * nx + b.vy * ny;
            if (dot < 0) {
              b.vx -= 1.72 * dot * nx; b.vy -= 1.72 * dot * ny;
              b.vx += (Math.random() - 0.5) * 26; // 微隨機，避免規律軌道
              if (Math.abs(dot) > 90) {
                sfx.pin();
                sparks.push({ x: pin.x, y: pin.y, life: 1 });
              }
            }
          }
        }

        // 防卡珠：速度連續 2 秒趨近 0 就給隨機微推力
        const speed = Math.hypot(b.vx, b.vy);
        if (speed < 26 && b.y < POCKET_Y - 30) {
          b.slowTime += dt;
          if (b.slowTime > 2) {
            b.vx += (Math.random() - 0.5) * 190;
            b.vy -= 60 + Math.random() * 80;
            b.slowTime = 0;
          }
        } else b.slowTime = 0;

        // 進洞判定
        if (b.y > POCKET_Y && !b.done) {
          b.done = true;
          if (fever && Math.abs(b.x - W / 2) < 95) {
            award(25, "大入賞口");
          } else {
            const pocket = pockets.find((p) => Math.abs(b.x - p.x) < p.w / 2);
            if (pocket) {
              award(pocket.pay, pocket.type === "start" ? "大獎口" : "");
              if (pocket.type === "start") spinSlot();
            } else {
              sessionScore = 0; // 落入回收口，連續得分歸零
            }
          }
        }
      }
      balls = balls.filter((b) => b.y < H + 30);
      sparks = sparks.filter((s) => (s.life -= dt * 3.2) > 0);

      if (fever && performance.now() > feverEnds) {
        fever = false;
        $("pk-fever-state").textContent = "Fever —";
        $("pk-machine").classList.remove("fever");
        flash("Fever 結束");
      }
      // Fever 期間底部大入賞口自動吐珠獎勵
      if (fever && Math.random() < dt * 0.7) award(3);
    }

    /* ---------- 繪圖 ---------- */
    function draw(now) {
      const theme = THEMES[me ? me.theme : "cyber"];
      g.save();
      if (shake > 0) {
        g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        shake *= 0.88; if (shake < 0.4) shake = 0;
      }
      // 背景
      const grad = g.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, theme.bg[0]); grad.addColorStop(0.55, theme.bg[1]); grad.addColorStop(1, theme.bg[2]);
      g.fillStyle = grad; g.fillRect(-20, -20, W + 40, H + 40);
      if (me && me.theme === "custom" && customImg) {
        g.save();
        g.filter = `blur(${me.blur}px) brightness(${1 - me.dark / 100})`;
        const s = Math.max(W / customImg.width, H / customImg.height);
        g.drawImage(customImg, (W - customImg.width * s) / 2, (H - customImg.height * s) / 2,
          customImg.width * s, customImg.height * s);
        g.restore();
      }
      if (me && me.theme === "cosmic") {
        g.fillStyle = "rgba(255,255,255,.8)";
        for (let i = 0; i < 70; i++) {
          const x = (i * 137.5) % W, y = (i * 89.3) % H;
          g.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(now / 900 + i));
          g.fillRect(x, y, 2, 2);
        }
        g.globalAlpha = 1;
      }
      // 霓虹邊框
      const pulse = fever ? (Math.sin(now / 90) > 0 ? theme.neon : theme.neon2) : theme.neon;
      g.strokeStyle = pulse; g.lineWidth = 4;
      g.shadowColor = pulse; g.shadowBlur = fever ? 26 : 14;
      g.strokeRect(8, 8, W - 16, H - 16);
      g.shadowBlur = 0;
      g.fillStyle = theme.accent;
      g.font = "bold 26px sans-serif"; g.textAlign = "center";
      g.fillText("🎰 柏青哥 PACHINKO", W / 2, 48);
      g.font = "13px sans-serif"; g.fillStyle = theme.neon;
      g.fillText(fever ? "🔥 FEVER 大入賞口開啟中 🔥" : "進中央大獎口觸發轉輪", W / 2, 72);

      // 發射軌道
      g.strokeStyle = theme.neon2; g.lineWidth = 3;
      g.beginPath(); g.moveTo(W - 34, H - 24); g.lineTo(W - 34, 90);
      g.quadraticCurveTo(W - 34, 40, W - 110, 40); g.stroke();

      // 釘子
      for (const pin of pins) {
        g.beginPath(); g.arc(pin.x, pin.y, PIN_R, 0, Math.PI * 2);
        g.fillStyle = theme.pin; g.fill();
      }
      // 火花
      for (const s of sparks) {
        g.globalAlpha = s.life;
        g.fillStyle = theme.accent;
        g.beginPath(); g.arc(s.x, s.y, 7 * s.life + 2, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;

      // 洞口
      for (const p of pockets) {
        const isStart = p.type === "start";
        g.fillStyle = isStart ? theme.neon2 : "rgba(0,0,0,.45)";
        g.strokeStyle = isStart ? theme.accent : theme.neon;
        g.lineWidth = 2;
        const w = fever && isStart ? 190 : p.w;
        g.beginPath();
        g.roundRect(p.x - w / 2, POCKET_Y, w, 34, 10);
        g.fill(); g.stroke();
        g.fillStyle = "#fff"; g.font = "bold 14px sans-serif";
        g.fillText(fever && isStart ? "大入賞 +25" : p.label, p.x, POCKET_Y + 22);
      }
      g.fillStyle = "rgba(255,255,255,.55)"; g.font = "12px sans-serif";
      g.fillText("回收口", W / 2, H - 14);

      // 鋼珠與拖尾
      for (const b of balls) {
        b.trail.forEach((t, i) => {
          g.globalAlpha = (i / b.trail.length) * 0.35;
          g.fillStyle = theme.neon;
          g.beginPath(); g.arc(t.x, t.y, BALL_R * 0.7, 0, Math.PI * 2); g.fill();
        });
        g.globalAlpha = 1;
        const bg = g.createRadialGradient(b.x - 2, b.y - 2, 1, b.x, b.y, BALL_R);
        bg.addColorStop(0, "#ffffff"); bg.addColorStop(0.5, theme.ball); bg.addColorStop(1, "#8a94a6");
        g.fillStyle = bg;
        g.beginPath(); g.arc(b.x, b.y, BALL_R, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }

    /* ---------- 輸入：蓄力 / 空白鍵 / 連發 ---------- */
    const fireBtn = $("pk-fire");
    function setPower(p) {
      power = Math.max(0, Math.min(1, p));
      $("pk-power-fill").style.width = (power * 100) + "%";
    }
    function startCharge(e) { if (e) e.preventDefault(); charging = true; powerDir = 1; }
    function releaseCharge() {
      if (!charging) return;
      charging = false;
      fire();
      setPower(0);
    }
    fireBtn.addEventListener("pointerdown", startCharge);
    window.addEventListener("pointerup", releaseCharge);
    canvas.addEventListener("pointerdown", startCharge);
    const onKeyDown = (e) => {
      if (e.code === "Space" && !e.repeat && $("pk-auth").hidden && $("pk-rank").hidden) {
        e.preventDefault(); startCharge();
      }
    };
    const onKeyUp = (e) => { if (e.code === "Space") releaseCharge(); };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    // 拖曳力道條直接設定力道，點放發射
    root.querySelector(".pk-power-bar").addEventListener("pointerdown", (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      setPower((e.clientX - rect.left) / rect.width);
      fire(); setPower(0);
    });

    /* ---------- 主迴圈 ---------- */
    let raf = 0, last = performance.now();
    function loop(now) {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      if (charging) {
        setPower(power + powerDir * dt * 0.9);
        if (power >= 1) powerDir = -1;
        if (power <= 0) powerDir = 1;
      }
      if ($("pk-auto").checked && now - lastFire > 650 && $("pk-auth").hidden) {
        power = 0.55 + Math.random() * 0.4;
        fire(); setPower(0);
      }
      step(dt);
      draw(now);
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      clearInterval(slotTimer);
      window.removeEventListener("pointerup", releaseCharge);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      saveMe();
    };
  },
};
