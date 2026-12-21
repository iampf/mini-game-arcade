// 捏泡泡紙：點按或按住拖曳連捏，可切換材質，隨時還原。
export default {
  mount(root, ctx) {
    let count = 0;
    root.innerHTML = `
      <div class="toolbar">
        <label>材質
          <select id="material">
            <option value="classic">經典透明</option>
            <option value="pink">櫻花粉</option>
            <option value="mint">薄荷綠</option>
            <option value="gold">金箔</option>
          </select>
        </label>
        <span class="counter">已捏 <strong id="count">0</strong> 下</span>
        <button class="primary" id="reset">↺ 換一張新紙</button>
      </div>
      <section class="bubble-board" aria-label="泡泡紙"></section>
      <p class="hint">按住拖曳可以連續捏一整排。</p>`;

    const board = root.querySelector(".bubble-board");
    const materialSelect = root.querySelector("#material");
    const countEl = root.querySelector("#count");
    board.dataset.material = materialSelect.value;
    materialSelect.addEventListener("change", () => {
      board.dataset.material = materialSelect.value;
    });

    let pointerDown = false;
    const onDown = () => { pointerDown = true; };
    const onUp = () => { pointerDown = false; };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);

    function build() {
      board.innerHTML = "";
      for (let i = 0; i < 80; i++) {
        const b = document.createElement("button");
        b.className = "bubble";
        b.setAttribute("aria-label", "泡泡");
        const pop = () => {
          if (b.classList.contains("popped")) return;
          b.classList.add("popped");
          ctx.audio.play("pop", materialSelect.value);
          count += 1;
          countEl.textContent = count;
        };
        b.addEventListener("pointerdown", (e) => { e.preventDefault(); pop(); });
        b.addEventListener("pointerenter", () => { if (pointerDown) pop(); });
        board.appendChild(b);
      }
    }
    root.querySelector("#reset").addEventListener("click", build);
    build();

    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
    };
  },
};
