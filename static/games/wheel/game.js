// 幸運轉盤：不知道吃什麼、做什麼，就交給轉盤。
export default {
  mount(root, ctx) {
    const prizes = ["🍜 拉麵","🍱 便當","🍔 漢堡","🥗 沙拉","🍕 披薩","🍣 壽司","🌮 捲餅","🍰 甜點先行"];
    const colors = ["#ffb3c8","#ffd6a5","#fdffb6","#caffbf","#9bf6ff","#a0c4ff","#bdb2ff","#ffc6ff"];
    root.innerHTML = `
      <div class="wheel-wrap"><div class="wheel-pointer">▼</div><div class="wheel" id="wheel"></div></div>
      <div class="toolbar" style="justify-content:center"><button class="btn" id="spin">轉！</button></div>
      <p class="hint" id="msg">今天吃什麼，轉盤說了算。</p>`;
    const wheel = root.querySelector("#wheel"), msg = root.querySelector("#msg"), btn = root.querySelector("#spin");
    wheel.style.background = `conic-gradient(${prizes.map((_, i) => `${colors[i]} ${i * 45}deg ${(i + 1) * 45}deg`).join(",")})`;
    wheel.innerHTML = prizes.map((p, i) => `<span class="wheel-label" style="transform:rotate(${i * 45 + 22.5}deg)">${p}</span>`).join("");
    let angle = 0, timer = null, spinning = false;
    btn.addEventListener("click", () => {
      if (spinning) return;
      spinning = true; msg.textContent = "轉啊轉……"; ctx.audio.play("toggle", true);
      const idx = Math.floor(Math.random() * prizes.length);
      // 指針在正上方（0 度），要讓第 idx 格中心停在指針下
      const target = 360 * 5 + (360 - (idx * 45 + 22.5));
      angle += target - (angle % 360);
      wheel.style.transition = "transform 3.2s cubic-bezier(.12,.8,.08,1)";
      wheel.style.transform = `rotate(${angle}deg)`;
      timer = setTimeout(() => { spinning = false; ctx.audio.play("ding"); msg.textContent = `就決定是 ${prizes[idx]}！`; }, 3300);
    });
    return () => { if (timer) clearTimeout(timer); };
  },
};
