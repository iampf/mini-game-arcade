// 矽膠推泡泡（Pop It）：推入推出，隨時還原。
const COLORS = ["#ef5350", "#ff9800", "#ffca28", "#66bb6a", "#26a69a", "#42a5f5", "#7e57c2", "#ec407a"];

export default {
  mount(root, ctx) {
    let count = 0;
    root.innerHTML = `
      <div class="toolbar">
        <span class="counter">已推 <strong id="count">0</strong> 下</span>
        <button class="primary" id="reset">↺ 全部還原</button>
      </div>
      <section class="popit-board" aria-label="矽膠推泡泡"></section>`;

    const board = root.querySelector(".popit-board");
    const countEl = root.querySelector("#count");

    function build() {
      board.innerHTML = "";
      for (let row = 0; row < 6; row++) {
        for (let col = 0; col < 8; col++) {
          const b = document.createElement("button");
          b.className = "popit";
          b.style.background = COLORS[(row + col) % COLORS.length];
          b.setAttribute("aria-label", "推泡泡");
          b.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            b.classList.toggle("in");
            ctx.audio.play("popit");
            count += 1;
            countEl.textContent = count;
          });
          board.appendChild(b);
        }
      }
    }
    root.querySelector("#reset").addEventListener("click", build);
    build();
    return () => {};
  },
};
