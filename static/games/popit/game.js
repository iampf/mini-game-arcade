// 矽膠推泡泡 Pop It（Three.js 版）：6x8 彩虹圓頂，點擊推入/推出，隨時還原。
import { createStage } from "../../js/three-stage.js";
import { t } from "../../js/i18n.js";

const COLORS = [0xef5350, 0xff9800, 0xffca28, 0x66bb6a, 0x26a69a, 0x42a5f5, 0x7e57c2, 0xec407a];
const ROWS = 6, COLS = 8;

export default {
  mount(root, ctx) {
    let count = 0;
    root.innerHTML = `
      <div class="toolbar">
        <span class="counter">${t("popit.count", { n: '<strong id="count">0</strong>' })}</span>
        <button class="primary" id="reset">${t("common.resetAll")}</button>
      </div>
      <section class="popit-board" aria-label="${t("popit.board")}"></section>`;

    const board = root.querySelector(".popit-board");
    const countEl = root.querySelector("#count");
    let stage = null;
    let domes = [];
    let disposed = false;

    function build() {
      if (!stage) return;
      const { THREE, scene } = stage;
      for (const d of domes) { scene.remove(d); d.children.forEach((c) => c.material.dispose()); }
      stage.pickables.length = 0;
      domes = [];
      const domeGeo = new THREE.SphereGeometry(0.42, 30, 20, 0, Math.PI * 2, 0, Math.PI / 2);
      const ringGeo = new THREE.TorusGeometry(0.44, 0.07, 12, 32);
      for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
          const color = COLORS[(row + col) % COLORS.length];
          const grp = new THREE.Group();
          const mat = new THREE.MeshStandardMaterial({
            color, roughness: 0.42, metalness: 0.02,
            emissive: color, emissiveIntensity: 0.14,
          });
          const dome = new THREE.Mesh(domeGeo, mat);
          dome.rotation.x = Math.PI / 2;
          dome.castShadow = true;
          const ring = new THREE.Mesh(ringGeo, mat);
          ring.position.z = -0.02;
          grp.add(dome, ring);
          grp.position.set((col - (COLS - 1) / 2) * 1.02, ((ROWS - 1) / 2 - row) * 0.98, 0);
          grp.userData = { inside: false, dome, targetZ: 0, targetScale: 1 };
          scene.add(grp);
          stage.pickable(grp, () => {
            grp.userData.inside = !grp.userData.inside;
            grp.userData.targetZ = grp.userData.inside ? -0.34 : 0;
            grp.userData.targetScale = grp.userData.inside ? 0.88 : 1;
            mat.emissiveIntensity = grp.userData.inside ? 0.03 : 0.14;
            ctx.audio.play("popit");
            count += 1;
            countEl.textContent = count;
          });
          domes.push(grp);
        }
      }
    }

    board.style.display = "block"; board.style.padding = "0";
    createStage(board, { width: 760, height: 560, bg: 0x1a1426, cameraZ: 10.8 }).then((s) => {
      if (disposed) { if (s) s.dispose(); return; }
      stage = s;
      if (!stage) {
        board.innerHTML = `<p class="hint">${t("site.3dFail")}</p>`;
        return;
      }
      const { THREE, scene } = stage;
      const tray = new THREE.Mesh(
        new THREE.BoxGeometry(8.7, 6.5, 0.22),
        new THREE.MeshStandardMaterial({ color: 0xfff3dd, roughness: 0.6, metalness: 0.02 })
      );
      tray.position.z = -0.32;
      tray.receiveShadow = true;
      scene.add(tray);
      stage.onTick = (dt) => {
        const k = Math.min(1, dt * 14);
        for (const d of domes) {
          const dome = d.userData.dome;
          dome.position.z += (d.userData.targetZ - dome.position.z) * k;
          const sc = dome.scale.x + (d.userData.targetScale - dome.scale.x) * k;
          dome.scale.set(sc, sc, 1);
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
