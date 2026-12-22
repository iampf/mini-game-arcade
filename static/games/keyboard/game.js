// 機械鍵盤（Three.js 版）：3D 鍵帽陣列，點按或敲實體鍵盤，
// 按下時鍵帽下沉回彈 + 青軸音效。含 SPACE 寬鍵。
import { createStage } from "../../js/three-stage.js";
import { t } from "../../js/i18n.js";

const ROWS = ["1234567890", "QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
const ROW_COLORS = [0x8ecae6, 0xf4f6f8, 0xf4f6f8, 0xffd6a5];

export default {
  mount(root, ctx) {
    let count = 0;
    root.innerHTML = `
      <div class="toolbar">
        <span class="counter">${t("keyboard.count", { n: '<strong id="count">0</strong>' })}</span>
      </div>
      <section class="kb-board" aria-label="${t("keyboard.board")}"></section>
      <p class="hint">${t("keyboard.hint")}</p>`;

    const board = root.querySelector(".kb-board");
    const countEl = root.querySelector("#count");
    const keys = {};
    let stage = null;
    let disposed = false;

    const press = (key) => {
      if (!key) return;
      key.userData.pressT = 0.0001; // 觸發下沉回彈動畫
      key.userData.mat.emissiveIntensity = 0.85;
      ctx.audio.play("key");
      count += 1;
      countEl.textContent = count;
    };

    function keyTexture(THREE, label) {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const g = c.getContext("2d");
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = "#2e3440";
      g.font = `bold ${label.length > 1 ? 34 : 56}px sans-serif`;
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(label, 64, 68);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      return tex;
    }

    function makeKey(THREE, scene, label, storeKey, x, y, w, color) {
      const mat = new THREE.MeshStandardMaterial({
        color, roughness: 0.38, metalness: 0.05,
        emissive: 0xffb84d, emissiveIntensity: 0,
      });
      const topMat = new THREE.MeshStandardMaterial({
        map: keyTexture(THREE, label), roughness: 0.35, metalness: 0.02,
        emissive: 0xffb84d, emissiveIntensity: 0,
      });
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.78, 0.42),
        [mat, mat, mat, mat, topMat, mat]
      );
      cap.castShadow = true;
      cap.receiveShadow = true;
      const grp = new THREE.Group();
      grp.add(cap);
      grp.position.set(x, y, 0);
      grp.userData = { baseY: y, pressT: 0, mat: topMat, sideMat: mat };
      scene.add(grp);
      stage.pickable(grp, () => press(grp));
      keys[storeKey] = grp;
      return grp;
    }

    board.style.display = "block"; board.style.padding = "0";
    createStage(board, { width: 800, height: 500, bg: 0x141a26, cameraZ: 11.2, cameraY: 1.6 }).then((s) => {
      if (disposed) { if (s) s.dispose(); return; }
      stage = s;
      if (!stage) {
        board.innerHTML = `<p class="hint">${t("site.3dFail")}</p>`;
        return;
      }
      const { THREE, scene } = stage;
      const caseMesh = new THREE.Mesh(
        new THREE.BoxGeometry(9.4, 5.3, 0.3),
        new THREE.MeshStandardMaterial({ color: 0x2e3440, roughness: 0.45, metalness: 0.55 })
      );
      caseMesh.position.set(0, -0.15, -0.42);
      caseMesh.receiveShadow = true;
      scene.add(caseMesh);
      ROWS.forEach((row, r) => {
        const y = 1.85 - r * 0.95;
        [...row].forEach((ch, i) => {
          const x = (i - (row.length - 1) / 2) * 0.92 + r * 0.14;
          makeKey(THREE, scene, ch, ch, x, y, 0.8, ROW_COLORS[r]);
        });
      });
      makeKey(THREE, scene, "SPACE", " ", 0, -1.95, 4.6, 0xf4f6f8);
      stage.onTick = (dt) => {
        for (const key of Object.values(keys)) {
          const u = key.userData;
          if (u.pressT > 0) {
            u.pressT += dt;
            const t = u.pressT;
            // 下沉後彈簧回彈
            const offset = t < 0.07 ? -0.16 * (t / 0.07)
              : -0.16 * Math.exp(-(t - 0.07) * 16) * Math.cos((t - 0.07) * 34);
            key.position.y = u.baseY + offset * 0.55;
            key.position.z = offset;
            if (t > 0.45) { u.pressT = 0; key.position.y = u.baseY; key.position.z = 0; }
          }
          u.mat.emissiveIntensity *= Math.max(0, 1 - dt * 7);
        }
      };
    });

    const onKeyDown = (e) => {
      if (e.repeat) return;
      const key = keys[e.key.toUpperCase()] || keys[e.key];
      if (key) { if (e.key === " ") e.preventDefault(); press(key); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      disposed = true;
      window.removeEventListener("keydown", onKeyDown);
      if (stage) stage.dispose();
    };
  },
};
