// 點擊速度：10 秒內狂點，看 CPS。
export default {
  mount(root, ctx) {
    let best = ctx.storage.get("best", 0);
    root.innerHTML = `
      <div class="toolbar"><span class="counter">次數 <strong id="n">0</strong></span>
      <span class="counter">時間 <strong id="t">10.0</strong></span>
      <span class="counter">最佳 CPS <strong id="best">${best}</strong></span></div>
      <button class="click-pad" id="pad">點一下開始計時，10 秒狂點！</button>
      <p class="hint">第一下點下去就開始倒數。</p>`;
    const pad = root.querySelector("#pad"), nEl = root.querySelector("#n"), tEl = root.querySelector("#t"), bestEl = root.querySelector("#best");
    let n = 0, endAt = 0, raf = null, state = "idle";
    function frame() {
      const left = Math.max(0, (endAt - performance.now()) / 1000);
      tEl.textContent = left.toFixed(1);
      if (left > 0) { raf = requestAnimationFrame(frame); return; }
      state = "done"; const cps = +(n / 10).toFixed(1);
      ctx.audio.play("ding");
      let note = "";
      if (cps > best) { best = cps; ctx.storage.set("best", best); bestEl.textContent = best; note = "，新紀錄！"; }
      pad.textContent = `${n} 次，${cps} CPS${note}\n點一下再來`;
    }
    pad.addEventListener("pointerdown", e => {
      e.preventDefault();
      if (state !== "running") { state = "running"; n = 0; endAt = performance.now() + 10000; raf = requestAnimationFrame(frame); }
      n++; nEl.textContent = n; pad.textContent = n; ctx.audio.play("key");
    });
    return () => { if (raf) cancelAnimationFrame(raf); };
  },
};
