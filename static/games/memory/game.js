// 記憶翻牌：找出 8 對相同圖案，步數越少越好。
export default {
  mount(root, ctx) {
    const icons = ["🍓","🐱","🚀","🎈","🍩","🌻","🎸","🐳"];
    let best = ctx.storage.get("best", null);
    root.innerHTML = `
      <div class="toolbar"><span class="counter">步數 <strong id="moves">0</strong></span>
      <span class="counter">配對 <strong id="pairs">0</strong>/8</span>
      <span class="counter">最佳 <strong id="best">${best === null ? "—" : best + " 步"}</strong></span>
      <button class="btn" id="restart">重開</button></div>
      <div class="memory-grid"></div><p class="hint" id="msg">翻兩張，圖案一樣就配對成功。</p>`;
    const grid = root.querySelector(".memory-grid"), movesEl = root.querySelector("#moves"),
      pairsEl = root.querySelector("#pairs"), bestEl = root.querySelector("#best"), msg = root.querySelector("#msg");
    let open = [], lock = false, moves = 0, pairs = 0, timer = null;
    function start() {
      if (timer) clearTimeout(timer);
      open = []; lock = false; moves = 0; pairs = 0;
      movesEl.textContent = 0; pairsEl.textContent = 0; msg.textContent = "翻兩張，圖案一樣就配對成功。";
      const deck = [...icons, ...icons].sort(() => Math.random() - 0.5);
      grid.innerHTML = "";
      deck.forEach(icon => {
        const card = document.createElement("button");
        card.className = "mem-card"; card.textContent = "？"; card.dataset.icon = icon;
        card.addEventListener("click", () => flip(card));
        grid.appendChild(card);
      });
    }
    function flip(card) {
      if (lock || card.classList.contains("open") || card.classList.contains("matched")) return;
      card.classList.add("open"); card.textContent = card.dataset.icon; ctx.audio.play("toggle", true);
      open.push(card);
      if (open.length < 2) return;
      moves++; movesEl.textContent = moves;
      const [a, b] = open; open = [];
      if (a.dataset.icon === b.dataset.icon) {
        a.classList.add("matched"); b.classList.add("matched"); pairs++; pairsEl.textContent = pairs;
        ctx.audio.play("ding");
        if (pairs === 8) {
          msg.textContent = `完成！用了 ${moves} 步。`;
          if (best === null || moves < best) { best = moves; ctx.storage.set("best", best); bestEl.textContent = best + " 步"; msg.textContent += " 新紀錄！"; }
        }
      } else {
        lock = true;
        timer = setTimeout(() => { [a, b].forEach(c => { c.classList.remove("open"); c.textContent = "？"; }); lock = false; }, 650);
      }
    }
    root.querySelector("#restart").addEventListener("click", start);
    start();
    return () => { if (timer) clearTimeout(timer); };
  },
};
