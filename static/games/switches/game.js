// 開關板：切換開關＋舒壓大紅鈕，隨時還原。
const LABELS = ["煩惱", "加班", "塞車", "考試", "老闆", "星期一"];

export default {
  mount(root, ctx) {
    let count = 0;
    root.innerHTML = `
      <div class="toolbar">
        <span class="counter">已切換 <strong id="count">0</strong> 下</span>
        <button class="primary" id="reset">↺ 全部還原</button>
      </div>
      <section class="switch-board" aria-label="開關板"></section>`;

    const board = root.querySelector(".switch-board");
    const countEl = root.querySelector("#count");
    const bump = () => { count += 1; countEl.textContent = count; };

    function build() {
      board.innerHTML = "";
      for (const label of LABELS) {
        const unit = document.createElement("div");
        unit.className = "switch-unit";
        const t = document.createElement("button");
        t.className = "toggle";
        t.setAttribute("aria-label", label + "開關");
        t.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          t.classList.toggle("on");
          ctx.audio.play("toggle", t.classList.contains("on"));
          bump();
        });
        const lab = document.createElement("span");
        lab.className = "label";
        lab.textContent = label;
        unit.append(t, lab);
        board.appendChild(unit);
      }
      const unit = document.createElement("div");
      unit.className = "switch-unit";
      const big = document.createElement("button");
      big.className = "big-red";
      big.textContent = "按我";
      big.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        ctx.audio.play("bigRed");
        bump();
      });
      const lab = document.createElement("span");
      lab.className = "label";
      lab.textContent = "舒壓大紅鈕";
      unit.append(big, lab);
      board.appendChild(unit);
    }
    root.querySelector("#reset").addEventListener("click", build);
    build();
    return () => {};
  },
};
