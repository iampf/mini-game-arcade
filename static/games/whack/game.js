// 打地鼠：30 秒內打中冒頭的地鼠，速度會越來越快。
export default {
  mount(root, ctx) {
    let best = ctx.storage.get("best", 0);
    root.innerHTML = `
      <div class="toolbar">
        <span class="counter">分數 <strong id="score">0</strong></span>
        <span class="counter">時間 <strong id="time">30</strong></span>
        <span class="counter">最佳 <strong id="best">${best}</strong></span>
        <button class="btn" id="start">開始</button>
      </div>
      <div class="whack-grid">${"<button class='hole' aria-label='洞'><span class='mole'>🐹</span></button>".repeat(9)}</div>
      <p class="hint">地鼠冒頭就點它，30 秒看你能打幾隻。</p>`;
    const holes = [...root.querySelectorAll(".hole")];
    const scoreEl = root.querySelector("#score"), timeEl = root.querySelector("#time"), bestEl = root.querySelector("#best");
    let score = 0, left = 30, active = -1, timers = [], playing = false;
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    function pop() {
      if (!playing) return;
      holes.forEach(h => h.classList.remove("up"));
      active = Math.floor(Math.random() * 9);
      holes[active].classList.add("up");
      const speed = Math.max(420, 900 - (30 - left) * 16);
      later(pop, speed);
    }
    holes.forEach((h, i) => h.addEventListener("pointerdown", e => {
      e.preventDefault();
      if (!playing || i !== active) return;
      active = -1; h.classList.remove("up"); score++; scoreEl.textContent = score;
      ctx.audio.play("popit");
    }));
    root.querySelector("#start").addEventListener("click", () => {
      timers.forEach(clearTimeout); timers = [];
      score = 0; left = 30; playing = true;
      scoreEl.textContent = 0; timeEl.textContent = left;
      pop();
      const tick = () => { if (!playing) return; left--; timeEl.textContent = Math.max(0, left);
        if (left <= 0) { playing = false; holes.forEach(h => h.classList.remove("up"));
          ctx.audio.play("ding");
          if (score > best) { best = score; ctx.storage.set("best", best); bestEl.textContent = best; }
        } else later(tick, 1000); };
      later(tick, 1000);
    });
    return () => { playing = false; timers.forEach(clearTimeout); };
  },
};
