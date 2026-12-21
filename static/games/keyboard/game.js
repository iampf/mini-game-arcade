// 機械鍵盤：點按或敲實體鍵盤。
const ROWS = ["1234567890", "QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

export default {
  mount(root, ctx) {
    let count = 0;
    root.innerHTML = `
      <div class="toolbar">
        <span class="counter">已敲 <strong id="count">0</strong> 下</span>
      </div>
      <section class="kb-board" aria-label="機械鍵盤"></section>
      <p class="hint">可以直接敲你的實體鍵盤。</p>`;

    const board = root.querySelector(".kb-board");
    const countEl = root.querySelector("#count");
    const keyEls = {};

    function makeKey(label, storeKey, wide) {
      const k = document.createElement("button");
      k.className = "key" + (wide ? " wide" : "");
      k.textContent = label;
      keyEls[storeKey] = k;
      k.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        k.classList.add("pressed");
        ctx.audio.play("key");
        count += 1;
        countEl.textContent = count;
        setTimeout(() => k.classList.remove("pressed"), 110);
      });
      return k;
    }

    for (const row of ROWS) {
      const rowEl = document.createElement("div");
      rowEl.className = "kb-row";
      for (const ch of row) rowEl.appendChild(makeKey(ch, ch, false));
      board.appendChild(rowEl);
    }
    const spaceRow = document.createElement("div");
    spaceRow.className = "kb-row";
    spaceRow.appendChild(makeKey("SPACE", " ", true));
    board.appendChild(spaceRow);

    const onKeyDown = (e) => {
      if (e.repeat) return;
      const el = keyEls[e.key.toUpperCase()] || keyEls[e.key];
      if (el) el.dispatchEvent(new PointerEvent("pointerdown"));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  },
};
