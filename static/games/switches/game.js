// 開關板（Three.js 版）：6 個撥桿開關（底座+撥桿旋轉+標籤）
// + 舒壓大紅鈕（圓柱大按鈕），隨時還原。工具列與音效沿用原版。
import { createStage } from "../../js/three-stage.js";
import { t } from "../../js/i18n.js";

const LABELS = t("switches.labels");

export default {
  mount(root, ctx) {
    let count = 0;
    root.innerHTML = `
      <div class="toolbar">
        <span class="counter">${t("switches.count", { n: '<strong id="count">0</strong>' })}</span>
        <button class="primary" id="reset">${t("common.resetAll")}</button>
      </div>
      <section class="switch-board" aria-label="${t("switches.board")}"></section>`;

    const board = root.querySelector(".switch-board");
    const countEl = root.querySelector("#count");
    const bump = () => { count += 1; countEl.textContent = count; };
    let stage = null;
    let units = [];
    let bigBtn = null;
    let disposed = false;

    function build() {
      if (!stage) return;
      const { THREE, scene } = stage;
      for (const u of units) scene.remove(u.grp);
      if (bigBtn) scene.remove(bigBtn.grp);
      stage.pickables.length = 0;
      units = [];

      const plateMat = new THREE.MeshStandardMaterial({ color: 0xc9d3dd, roughness: 0.35, metalness: 0.75 });
      const leverMat = new THREE.MeshStandardMaterial({ color: 0xf2f5f8, roughness: 0.25, metalness: 0.6 });
      LABELS.forEach((label, i) => {
        const col = i % 3, row = Math.floor(i / 3);
        const grp = new THREE.Group();
        grp.position.set((col - 1) * 2.55 - 0.85, 1.55 - row * 2.9, 0);
        const plate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.2, 0.18), plateMat);
        plate.castShadow = true; plate.receiveShadow = true;
        grp.add(plate);
        const lampMat = new THREE.MeshStandardMaterial({
          color: 0x333333, emissive: 0x2e7d32, emissiveIntensity: 0.06, roughness: 0.3,
        });
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 14), lampMat);
        lamp.position.set(0, 0.82, 0.16);
        grp.add(lamp);
        const pivot = new THREE.Group();
        pivot.position.set(0, 0.1, 0.14);
        const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.95, 16), leverMat);
        lever.position.y = 0.42;
        lever.castShadow = true;
        const tip = new THREE.Mesh(
          new THREE.SphereGeometry(0.17, 20, 16),
          new THREE.MeshStandardMaterial({ color: 0xe53935, roughness: 0.3, metalness: 0.15 })
        );
        tip.position.y = 0.92;
        tip.castShadow = true;
        pivot.add(lever, tip);
        pivot.rotation.x = 0.62; // 關：撥桿朝下
        grp.add(pivot);
        const lab = stage.textSprite(label, { size: 58, w: 1.5, color: "#cfe6ff", shadow: "#0b1026" });
        lab.position.set(0, -1.38, 0.1);
        grp.add(lab);
        scene.add(grp);
        const unit = { grp, pivot, lampMat, on: false, targetRot: 0.62 };
        stage.pickable(grp, () => {
          unit.on = !unit.on;
          unit.targetRot = unit.on ? -0.62 : 0.62;
          lampMat.emissiveIntensity = unit.on ? 2.2 : 0.06;
          ctx.audio.play("toggle", unit.on);
          bump();
        });
        units.push(unit);
      });

      // 舒壓大紅鈕
      const grp = new THREE.Group();
      grp.position.set(3.55, 0.1, 0);
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.05, 1.15, 0.35, 40),
        new THREE.MeshStandardMaterial({ color: 0x39424f, roughness: 0.4, metalness: 0.7 })
      );
      base.rotation.x = Math.PI / 2;
      base.castShadow = true;
      grp.add(base);
      const btnMat = new THREE.MeshPhysicalMaterial({
        color: 0xe5392b, roughness: 0.22, metalness: 0.05,
        clearcoat: 1, clearcoatRoughness: 0.2,
        emissive: 0x7f1005, emissiveIntensity: 0.55,
      });
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.95, 0.5, 44), btnMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.z = 0.32;
      btn.castShadow = true;
      grp.add(btn);
      const lab = stage.textSprite(t("switches.pressMe"), { size: 64, w: 1.1, color: "#ffffff", shadow: "#7f1005" });
      lab.position.set(0, 0, 0.72);
      grp.add(lab);
      const sub = stage.textSprite(t("switches.bigRed"), { size: 52, w: 1.7, color: "#ffcdd2", shadow: "#0b1026" });
      sub.position.set(0, -1.55, 0.1);
      grp.add(sub);
      scene.add(grp);
      bigBtn = { grp, btn, btnMat, pressT: 0 };
      stage.pickable(grp, () => {
        bigBtn.pressT = 0.0001;
        ctx.audio.play("bigRed");
        bump();
      });
    }

    board.style.display = "block"; board.style.padding = "0";
    createStage(board, { width: 800, height: 540, bg: 0x121826, cameraZ: 11 }).then((s) => {
      if (disposed) { if (s) s.dispose(); return; }
      stage = s;
      if (!stage) {
        board.innerHTML = `<p class="hint">${t("site.3dFail")}</p>`;
        return;
      }
      const { THREE, scene } = stage;
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(9.6, 6.6, 0.24),
        new THREE.MeshStandardMaterial({ color: 0x232c3d, roughness: 0.5, metalness: 0.45 })
      );
      panel.position.z = -0.42;
      panel.receiveShadow = true;
      scene.add(panel);
      stage.onTick = (dt) => {
        const k = Math.min(1, dt * 16);
        for (const u of units) {
          u.pivot.rotation.x += (u.targetRot - u.pivot.rotation.x) * k;
        }
        if (bigBtn && bigBtn.pressT > 0) {
          bigBtn.pressT += dt;
          const t = bigBtn.pressT;
          const depth = t < 0.08 ? t / 0.08 : Math.exp(-(t - 0.08) * 13);
          bigBtn.btn.position.z = 0.32 - depth * 0.24;
          bigBtn.btnMat.emissiveIntensity = 0.55 + depth * 1.6;
          if (t > 0.55) {
            bigBtn.pressT = 0;
            bigBtn.btn.position.z = 0.32;
            bigBtn.btnMat.emissiveIntensity = 0.55;
          }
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
