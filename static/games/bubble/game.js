// 捏泡泡紙（Three.js 版）：80 顆立體透明泡泡，點按或拖曳連捏，
// 可切換材質顏色，隨時換一張新紙。工具列與音效沿用原版。
import { createStage } from "../../js/three-stage.js";
import { t } from "../../js/i18n.js";

const MATERIALS = {
  classic: { color: 0xbfe3f2, emissive: 0x1a3a4a },
  pink: { color: 0xf7a8c4, emissive: 0x4a1a2e },
  mint: { color: 0x93dcb4, emissive: 0x14402a },
  gold: { color: 0xf2c14e, emissive: 0x4a3405 },
};
const COLS = 10, ROWS = 8;

export default {
  mount(root, ctx) {
    let count = 0;
    root.innerHTML = `
      <div class="toolbar">
        <label>${t("bubble.material")}
          <select id="material">
            <option value="classic">${t("bubble.classic")}</option>
            <option value="pink">${t("bubble.pink")}</option>
            <option value="mint">${t("bubble.mint")}</option>
            <option value="gold">${t("bubble.gold")}</option>
          </select>
        </label>
        <span class="counter">${t("bubble.count", { n: '<strong id="count">0</strong>' })}</span>
        <button class="primary" id="reset">${t("bubble.reset")}</button>
      </div>
      <section class="bubble-board" aria-label="${t("bubble.board")}"></section>
      <p class="hint">${t("bubble.hint")}</p>`;

    const board = root.querySelector(".bubble-board");
    const materialSelect = root.querySelector("#material");
    const countEl = root.querySelector("#count");
    let stage = null;
    let bubbles = [];
    let disposed = false;

    const applyMaterial = () => {
      if (!stage) return;
      const m = MATERIALS[materialSelect.value];
      for (const b of bubbles) {
        if (!b.userData.popped) {
          b.material.color.setHex(m.color);
          b.material.emissive.setHex(m.emissive);
        }
      }
    };
    materialSelect.addEventListener("change", applyMaterial);

    const pop = (b) => {
      if (!b || b.userData.popped) return;
      b.userData.popped = true;
      b.userData.targetScaleZ = 0.16;
      b.material.opacity = 0.3;
      b.material.emissiveIntensity = 0.04;
      ctx.audio.play("pop", materialSelect.value);
      count += 1;
      countEl.textContent = count;
    };

    function build() {
      if (!stage) return;
      const { THREE, scene } = stage;
      for (const b of bubbles) { scene.remove(b); b.material.dispose(); }
      stage.pickables.length = 0;
      bubbles = [];
      const geo = new THREE.SphereGeometry(0.34, 28, 20);
      const m = MATERIALS[materialSelect.value];
      for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
          const mat = new THREE.MeshPhysicalMaterial({
            color: m.color, emissive: m.emissive, emissiveIntensity: 0.55,
            roughness: 0.12, metalness: 0, transparent: true, opacity: 0.84,
            clearcoat: 1, clearcoatRoughness: 0.15,
          });
          const b = new THREE.Mesh(geo, mat);
          b.position.set((col - (COLS - 1) / 2) * 0.78, ((ROWS - 1) / 2 - row) * 0.72, 0);
          b.scale.z = 0.72;
          b.castShadow = true;
          b.userData.popped = false;
          b.userData.targetScaleZ = 0.72;
          scene.add(b);
          stage.pickable(b, pop);
          bubbles.push(b);
        }
      }
    }

    board.style.display = "block"; board.style.padding = "0";
    createStage(board, { width: 760, height: 560, bg: 0x101a2e, cameraZ: 8.6 }).then((s) => {
      if (disposed) { if (s) s.dispose(); return; }
      stage = s;
      if (!stage) {
        board.innerHTML = `<p class="hint">${t("site.3dFail")}</p>`;
        return;
      }
      const { THREE, scene } = stage;
      const sheet = new THREE.Mesh(
        new THREE.BoxGeometry(8.3, 6.1, 0.14),
        new THREE.MeshStandardMaterial({ color: 0xdfeaf2, roughness: 0.55, metalness: 0.05 })
      );
      sheet.position.z = -0.3;
      sheet.receiveShadow = true;
      scene.add(sheet);
      stage.onDrag = (e, obj) => pop(obj);
      stage.onTick = (dt) => {
        for (const b of bubbles) {
          b.scale.z += (b.userData.targetScaleZ - b.scale.z) * Math.min(1, dt * 18);
        }
      };
      build();
    });

    root.querySelector("#reset").addEventListener("click", build);
    return () => {
      disposed = true;
      if (stage) stage.dispose();
    };
  },
};
