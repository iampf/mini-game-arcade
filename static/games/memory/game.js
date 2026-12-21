// 記憶翻牌（Three.js 版）：4x4 立體卡牌翻轉，找出 8 對。
import { createStage } from "../../js/three-stage.js";

export default {
  mount(root, ctx) {
    const icons = ["🍓", "🐱", "🚀", "🎈", "🍩", "🌻", "🎸", "🐳"];
    let best = ctx.storage.get("best", null);
    root.innerHTML = `
      <div class="toolbar"><span class="counter">步數 <strong id="moves">0</strong></span>
      <span class="counter">配對 <strong id="pairs">0</strong>/8</span>
      <span class="counter">最佳 <strong id="best">${best === null ? "—" : best + " 步"}</strong></span>
      <button class="btn" id="restart">重開</button></div>
      <div id="stage"></div><p class="hint" id="msg">翻兩張，圖案一樣就配對成功。</p>`;
    const movesEl = root.querySelector("#moves"), pairsEl = root.querySelector("#pairs"),
      bestEl = root.querySelector("#best"), msg = root.querySelector("#msg");
    let open = [], lock = false, moves = 0, pairs = 0, timer = null;
    let stage = null, disposed = false;
    const cards = []; // { mesh, icon, faceUp, matched, targetRot }

    function faceTexture(THREE, draw) {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const g = c.getContext("2d");
      draw(g);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }
    function buildCards() {
      if (!stage) return;
      const { THREE, scene } = stage;
      cards.forEach(c => scene.remove(c.mesh));
      cards.length = 0;
      const deck = [...icons, ...icons].sort(() => Math.random() - 0.5);
      const backTex = faceTexture(THREE, (g) => {
        const grad = g.createLinearGradient(0, 0, 256, 256);
        grad.addColorStop(0, "#5e35b1"); grad.addColorStop(1, "#1a237e");
        g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
        g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 6;
        g.strokeRect(14, 14, 228, 228);
        g.fillStyle = "#ffffff"; g.font = "bold 120px sans-serif";
        g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText("？", 128, 138);
      });
      const edgeMat = new THREE.MeshStandardMaterial({ color: 0xf5f0e6, roughness: 0.5 });
      deck.forEach((icon, i) => {
        const frontTex = faceTexture(THREE, (g) => {
          g.fillStyle = "#fffdf5"; g.fillRect(0, 0, 256, 256);
          g.strokeStyle = "#ffb300"; g.lineWidth = 8; g.strokeRect(12, 12, 232, 232);
          g.font = "138px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
          g.fillText(icon, 128, 140);
        });
        const mats = [edgeMat, edgeMat, edgeMat, edgeMat,
          new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.45 }),
          new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.45 })];
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.28, 1.28, 0.09), mats);
        mesh.position.set((i % 4 - 1.5) * 1.52, (1.5 - Math.floor(i / 4)) * 1.52, 0);
        mesh.rotation.y = Math.PI; // 背面朝前
        mesh.castShadow = true;
        scene.add(mesh);
        const card = { mesh, baseY: mesh.position.y, icon, faceUp: false, matched: false, targetRot: Math.PI, pop: 0 };
        cards.push(card);
        stage.pickable(mesh, () => flip(card));
      });
    }
    function start() {
      if (timer) clearTimeout(timer);
      open = []; lock = false; moves = 0; pairs = 0;
      movesEl.textContent = 0; pairsEl.textContent = 0;
      msg.textContent = "翻兩張，圖案一樣就配對成功。";
      buildCards();
    }
    function flip(card) {
      if (lock || card.faceUp || card.matched) return;
      card.faceUp = true; card.targetRot = 0; card.pop = 1;
      ctx.audio.play("toggle", true);
      open.push(card);
      if (open.length < 2) return;
      moves++; movesEl.textContent = moves;
      const [a, b] = open; open = [];
      if (a.icon === b.icon) {
        a.matched = b.matched = true; a.pop = b.pop = 1;
        pairs++; pairsEl.textContent = pairs;
        ctx.audio.play("ding");
        if (pairs === 8) {
          msg.textContent = `完成！用了 ${moves} 步。`;
          if (best === null || moves < best) {
            best = moves; ctx.storage.set("best", best);
            bestEl.textContent = best + " 步"; msg.textContent += " 新紀錄！";
          }
        }
      } else {
        lock = true;
        timer = setTimeout(() => {
          [a, b].forEach(c => { c.faceUp = false; c.targetRot = Math.PI; });
          lock = false;
        }, 650);
      }
    }

    createStage(root.querySelector("#stage"), { height: 560, cameraZ: 10.6 }).then((s) => {
      if (disposed) { s && s.dispose(); return; }
      if (!s) { msg.textContent = "3D 載入失敗，請檢查網路後重新整理。"; return; }
      stage = s;
      s.onTick = (dt, now) => {
        cards.forEach((c, i) => {
          const cur = c.mesh.rotation.y;
          c.mesh.rotation.y = cur + (c.targetRot - cur) * Math.min(1, dt * 11);
          c.pop = Math.max(0, c.pop - dt * 3);
          const lift = Math.sin(Math.min(1, Math.abs(c.targetRot - cur) / Math.PI) * Math.PI) * 0.35;
          c.mesh.position.z = lift + c.pop * 0.22;
          c.mesh.scale.setScalar(1 + c.pop * 0.1);
          if (!c.faceUp && !c.matched)
            c.mesh.position.y = c.baseY + Math.sin(now / 700 + i) * 0.03;
        });
      };
      start();
    });

    root.querySelector("#restart").addEventListener("click", start);
    return () => { disposed = true; if (timer) clearTimeout(timer); if (stage) stage.dispose(); };
  },
};
