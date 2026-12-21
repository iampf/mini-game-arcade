// 反應速度：等畫面變綠立刻點，測毫秒數，最佳紀錄存在瀏覽器裡。
export default {
  mount(root, ctx) {
    let best = ctx.storage.get("best", null);
    root.innerHTML = `
      <div class="toolbar">
        <span class="counter">最佳紀錄 <strong id="best">${best === null ? "—" : best + " ms"}</strong></span>
      </div>
      <button class="reaction-pad" id="pad">點一下開始</button>
      <p class="hint">畫面變綠的瞬間立刻點下去，太早點會失敗喔。</p>`;

    const pad = root.querySelector("#pad");
    const bestEl = root.querySelector("#best");
    let state = "idle"; // idle | waiting | ready
    let timer = null;
    let startAt = 0;

    function setPad(text, cls) {
      pad.textContent = text;
      pad.className = "reaction-pad " + cls;
    }

    pad.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (state === "idle") {
        state = "waiting";
        setPad("等它變綠……", "waiting");
        timer = setTimeout(() => {
          state = "ready";
          startAt = performance.now();
          setPad("點！", "ready");
        }, 1200 + Math.random() * 3000);
      } else if (state === "waiting") {
        clearTimeout(timer);
        state = "idle";
        ctx.audio.play("buzz");
        setPad("太早了！點一下再試", "fail");
      } else if (state === "ready") {
        const ms = Math.round(performance.now() - startAt);
        state = "idle";
        ctx.audio.play("ding");
        let note = "";
        if (best === null || ms < best) {
          best = ms;
          ctx.storage.set("best", best);
          bestEl.textContent = best + " ms";
          note = "，新紀錄！";
        }
        setPad(`${ms} ms${note}\n點一下再來`, "done");
      }
    });

    return () => { if (timer) clearTimeout(timer); };
  },
};
