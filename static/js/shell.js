// 外殼：首頁遊戲列表 + 路由（/play/<id>，相容舊 #/<id>）+ 會員登入。
// 不登入也能玩全部遊戲；登入後最佳紀錄可跨裝置保存。

import { GAMES } from "/js/games.js";
import { audio } from "/js/audio.js";

const homeEl = document.getElementById("home");
const rootEl = document.getElementById("game-root");
const backBtn = document.getElementById("back");
const titleEl = document.getElementById("site-title");
const taglineEl = document.getElementById("tagline");
const soundBtn = document.getElementById("sound-toggle");
const authBtn = document.getElementById("auth-btn");

let currentUser = null; // { username, scores } | null

soundBtn.addEventListener("click", () => {
  audio.setEnabled(!audio.enabled);
  soundBtn.textContent = audio.enabled ? "🔊" : "🔇";
  soundBtn.setAttribute("aria-pressed", String(audio.enabled));
});

function navigate(path) {
  history.pushState(null, "", path);
  route();
}
backBtn.addEventListener("click", () => navigate("/"));
window.addEventListener("popstate", route);

function renderHome() {
  homeEl.innerHTML = "";
  for (const game of GAMES) {
    const card = document.createElement("a");
    card.className = "game-card";
    card.href = "/play/" + game.id;
    card.innerHTML =
      `<span class="emoji">${game.emoji}</span>` +
      `<span class="title">${game.title}</span>` +
      `<span class="desc">${game.desc}</span>` +
      `<span class="tag">${game.tag}</span>`;
    card.addEventListener("click", (e) => {
      e.preventDefault();
      navigate("/play/" + game.id);
    });
    homeEl.appendChild(card);
  }
}

/* ---------- 會員 ---------- */
const modal = document.getElementById("auth-modal");
const form = document.getElementById("auth-form");
const errorEl = document.getElementById("auth-error");
let authMode = "login";

function setAuthMode(mode) {
  authMode = mode;
  document.getElementById("auth-title").textContent =
    mode === "login" ? "會員登入" : "註冊會員";
  document.getElementById("auth-submit").textContent =
    mode === "login" ? "登入" : "註冊並登入";
  document.getElementById("auth-email-wrap").hidden = mode === "login";
  document.getElementById("auth-switch-text").textContent =
    mode === "login" ? "還沒有帳號？" : "已經有帳號了？";
  document.getElementById("auth-switch-btn").textContent =
    mode === "login" ? "註冊" : "登入";
  errorEl.textContent = "";
}
document.getElementById("auth-switch-btn").addEventListener("click", () =>
  setAuthMode(authMode === "login" ? "register" : "login"));
document.getElementById("auth-close").addEventListener("click", () => {
  modal.hidden = true;
});
modal.addEventListener("click", (e) => { if (e.target === modal) modal.hidden = true; });

function refreshAuthBtn() {
  authBtn.textContent = currentUser ? "👤 " + currentUser.username : "登入";
}
authBtn.addEventListener("click", async () => {
  if (currentUser) {
    if (confirm(`要登出 ${currentUser.username} 嗎？`)) {
      await fetch("/api/logout", { method: "POST" }).catch(() => {});
      currentUser = null;
      refreshAuthBtn();
    }
  } else {
    setAuthMode("login");
    modal.hidden = false;
  }
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());
  try {
    const res = await fetch("/api/" + authMode, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.error || "失敗，請再試一次");
    await loadMe();
    modal.hidden = true;
    form.reset();
  } catch (err) {
    errorEl.textContent = err.message;
  }
});

async function loadMe() {
  try {
    const res = await fetch("/api/me");
    const payload = await res.json();
    currentUser = payload.username ? payload : null;
  } catch (e) {
    currentUser = null;
  }
  refreshAuthBtn();
}

/* ---------- 遊戲掛載 ---------- */
let currentCleanup = null;
let currentCss = null;

function unmountCurrent() {
  if (currentCleanup) { try { currentCleanup(); } catch (e) { /* ignore */ } }
  currentCleanup = null;
  if (currentCss) { currentCss.remove(); currentCss = null; }
  rootEl.innerHTML = "";
}

function makeCtx(gameId) {
  const prefix = "arcade:" + gameId + ":";
  return {
    audio,
    get user() { return currentUser; },
    storage: {
      get(key, fallback) {
        try {
          const v = localStorage.getItem(prefix + key);
          return v === null ? fallback : JSON.parse(v);
        } catch (e) { return fallback; }
      },
      set(key, value) {
        try { localStorage.setItem(prefix + key, JSON.stringify(value)); } catch (e) { /* ignore */ }
      },
    },
    // 登入時把最佳紀錄同步到伺服器（跨裝置）；未登入直接略過。
    async saveScore(score) {
      if (!currentUser) return;
      try {
        await fetch("/api/scores", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ game_id: gameId, score }),
        });
        currentUser.scores[gameId] = score;
      } catch (e) { /* 同步失敗不影響玩法 */ }
    },
    serverScore() {
      return currentUser && currentUser.scores
        ? currentUser.scores[gameId] ?? null
        : null;
    },
  };
}

function currentGameId() {
  const m = location.pathname.match(/^\/play\/([a-z0-9-]+)\/?$/);
  if (m) return m[1];
  return location.hash.replace(/^#\/?/, ""); // 舊連結相容
}

async function route() {
  const id = currentGameId();
  const game = GAMES.find((g) => g.id === id);

  unmountCurrent();

  if (!game) {
    homeEl.hidden = false;
    rootEl.hidden = true;
    backBtn.hidden = true;
    titleEl.textContent = "啵啵小遊戲所";
    taglineEl.textContent = "選一個遊戲，玩膩了隨時換下一個。不用登入也能玩，登入可跨裝置保存紀錄。";
    document.title = "啵啵小遊戲所｜免費線上小遊戲集合，捏泡泡紙、打地鼠、反應速度";
    return;
  }

  homeEl.hidden = true;
  rootEl.hidden = false;
  backBtn.hidden = false;
  titleEl.textContent = game.emoji + " " + game.title;
  taglineEl.textContent = game.desc;
  document.title = game.title + "｜啵啵小遊戲所";

  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = `/games/${game.id}/style.css`;
  document.head.appendChild(link);
  currentCss = link;

  try {
    const mod = await game.load();
    if (currentGameId() !== game.id) return;
    currentCleanup = mod.default.mount(rootEl, makeCtx(game.id)) || null;
  } catch (e) {
    rootEl.innerHTML = "<p class='hint'>遊戲載入失敗，請重新整理再試一次。</p>";
  }
}

renderHome();
loadMe().then(route);
