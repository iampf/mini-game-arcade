// 外殼：首頁遊戲列表 + 路由（/play/<id>，相容舊 #/<id>）+ 會員登入。
// 不登入也能玩全部遊戲；登入後最佳紀錄可跨裝置保存。

import { GAMES, gameText } from "/js/games.js";
import { t, lang, setLang, LANGS } from "/js/i18n.js";
import { audio } from "/js/audio.js";

const homeEl = document.getElementById("home");
const rootEl = document.getElementById("game-root");
const backBtn = document.getElementById("back");
const titleEl = document.getElementById("site-title");
const taglineEl = document.getElementById("tagline");
const soundBtn = document.getElementById("sound-toggle");
const authBtn = document.getElementById("auth-btn");
const shareBtn = document.getElementById("share-btn");

/* ---------- UTM 擷取 + 輕量第一方分析（失敗不影響遊戲） ---------- */
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign"];
function captureUtm() {
  try {
    const params = new URLSearchParams(location.search);
    const found = {};
    for (const key of UTM_KEYS) {
      const value = params.get(key);
      if (value) found[key] = value.slice(0, 64);
    }
    if (Object.keys(found).length) {
      sessionStorage.setItem("arcade:utm", JSON.stringify(found));
      localStorage.setItem("arcade:utm", JSON.stringify(found));
      return found;
    }
    return JSON.parse(sessionStorage.getItem("arcade:utm") ||
                      localStorage.getItem("arcade:utm") || "{}");
  } catch (e) { return {}; }
}
const utm = captureUtm();
let sessionId = "";
try {
  sessionId = sessionStorage.getItem("arcade:session") || "";
  if (!sessionId) {
    sessionId = (crypto.randomUUID ? crypto.randomUUID()
                 : String(Date.now()) + Math.random().toString(36).slice(2));
    sessionStorage.setItem("arcade:session", sessionId);
  }
} catch (e) { /* ignore */ }

function track(event, path) {
  try {
    const payload = JSON.stringify({
      event, path: path || location.pathname,
      utm_source: utm.utm_source || "",
      utm_medium: utm.utm_medium || "",
      utm_campaign: utm.utm_campaign || "",
      session_id: sessionId,
    });
    if (navigator.sendBeacon &&
        navigator.sendBeacon("/api/track",
                             new Blob([payload], { type: "application/json" }))) {
      return;
    }
    fetch("/api/track", { method: "POST", keepalive: true,
      headers: { "Content-Type": "application/json" }, body: payload })
      .catch(() => {});
  } catch (e) { /* 分析失敗不影響遊戲 */ }
}

/* ---------- 分享（navigator.share，fallback 複製連結） ---------- */
shareBtn.textContent = t("site.share");
shareBtn.addEventListener("click", async () => {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set("utm_source", "share");
  url.searchParams.set("utm_medium", "web");
  url.searchParams.set("utm_campaign", "site_share");
  const shareData = { title: document.title, text: t("site.shareText"),
                      url: url.toString() };
  track("share");
  try {
    if (navigator.share) { await navigator.share(shareData); return; }
    throw new Error("no web share");
  } catch (e) {
    if (e && e.name === "AbortError") return; // 使用者取消分享
    try {
      await navigator.clipboard.writeText(shareData.url);
      shareBtn.textContent = t("site.shareCopied");
      setTimeout(() => { shareBtn.textContent = t("site.share"); }, 2000);
    } catch (e2) {
      window.prompt(t("site.share"), shareData.url);
    }
  }
});

let currentUser = null; // { username, scores } | null

/* ---------- i18n 靜態文字 ---------- */
document.documentElement.lang =
  (LANGS.find((l) => l.code === lang) || LANGS[0]).htmlLang;
backBtn.textContent = t("site.back");
document.getElementById("home").setAttribute("aria-label", t("site.homeLabel"));
document.getElementById("footer-text").textContent = t("site.footer");
document.getElementById("auth-username-label").textContent = t("auth.username");
document.getElementById("auth-password-label").textContent = t("auth.password");
document.getElementById("auth-hint").textContent = t("auth.hint");
document.getElementById("auth-close").setAttribute("aria-label", t("auth.close"));
document.getElementById("auth-modal").setAttribute("aria-label", t("auth.titleLogin"));
const langSelect = document.getElementById("lang-select");
langSelect.value = lang;
langSelect.setAttribute("aria-label", t("site.langLabel"));
langSelect.addEventListener("change", () => setLang(langSelect.value));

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
      `<span class="title">${gameText(game, "title")}</span>` +
      `<span class="desc">${gameText(game, "desc")}</span>` +
      `<span class="tag">${gameText(game, "tag")}</span>`;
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
    mode === "login" ? t("auth.titleLogin") : t("auth.titleRegister");
  document.getElementById("auth-submit").textContent =
    mode === "login" ? t("auth.login") : t("auth.submitRegister");
  document.getElementById("auth-email-wrap").hidden = mode === "login";
  document.getElementById("auth-switch-text").textContent =
    mode === "login" ? t("auth.noAccount") : t("auth.hasAccount");
  document.getElementById("auth-switch-btn").textContent =
    mode === "login" ? t("auth.register") : t("auth.login");
  errorEl.textContent = "";
}
document.getElementById("auth-switch-btn").addEventListener("click", () =>
  setAuthMode(authMode === "login" ? "register" : "login"));
document.getElementById("auth-close").addEventListener("click", () => {
  modal.hidden = true;
});
modal.addEventListener("click", (e) => { if (e.target === modal) modal.hidden = true; });

function refreshAuthBtn() {
  authBtn.textContent = currentUser ? "👤 " + currentUser.username : t("auth.login");
}
authBtn.addEventListener("click", async () => {
  if (currentUser) {
    if (confirm(t("auth.logoutConfirm", { name: currentUser.username }))) {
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
    if (!res.ok) throw new Error(payload.error || t("auth.fail"));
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
    t,
    lang,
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
    track("pageview", "/");
    homeEl.hidden = false;
    rootEl.hidden = true;
    backBtn.hidden = true;
    titleEl.textContent = t("site.title");
    taglineEl.textContent = t("site.tagline");
    if (lang === "zh") {
      document.title = "啵啵小遊戲所｜免費線上小遊戲集合，捏泡泡紙、打地鼠、反應速度";
    } else {
      document.title = t("site.title");
    }
    return;
  }

  track("pageview", "/play/" + game.id);
  track("game_start", "/play/" + game.id);
  homeEl.hidden = true;
  rootEl.hidden = false;
  backBtn.hidden = false;
  titleEl.textContent = game.emoji + " " + gameText(game, "title");
  taglineEl.textContent = gameText(game, "desc");
  document.title = gameText(game, "title") + "｜" + t("site.title");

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
    rootEl.innerHTML = `<p class="hint">${t("site.loadFail")}</p>`;
  }
}

renderHome();
loadMe().then(route);

// 螢幕常亮：遊玩時防止手機自動變暗/鎖屏（Wake Lock API，不支援的瀏覽器自動略過）
let wakeLock = null;
async function acquireWakeLock() {
  try {
    if ("wakeLock" in navigator && document.visibilityState === "visible")
      wakeLock = await navigator.wakeLock.request("screen");
  } catch (e) { /* 使用者拒絕或不支援就略過 */ }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") acquireWakeLock();
});
document.addEventListener("pointerdown", acquireWakeLock, { once: true });
acquireWakeLock();
