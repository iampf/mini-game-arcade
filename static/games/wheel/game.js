// 幸運轉盤（Three.js 版）：立體轉盤緩動停在選中格。
import { createStage } from "../../js/three-stage.js";
import { t } from "../../js/i18n.js";

export default {
  mount(root, ctx) {
    const prizes = t("wheel.prizes");
    const colors = ["#ffb3c8", "#ffd6a5", "#fdffb6", "#caffbf", "#9bf6ff", "#a0c4ff", "#bdb2ff", "#ffc6ff"];
    root.innerHTML = `
      <div id="stage"></div>
      <div class="toolbar" style="justify-content:center"><button class="btn" id="spin">${t("wheel.spin")}</button></div>
      <p class="hint" id="msg">${t("wheel.hint")}</p>`;
    const msg = root.querySelector("#msg"), btn = root.querySelector("#spin");
    let angle = 0, timer = null, spinning = false;
    let stage = null, disposed = false, wheelGroup = null, spinAnim = null;

    function wheelTexture(THREE) {
      const c = document.createElement("canvas");
      c.width = c.height = 1024;
      const g = c.getContext("2d");
      const cx = 512, cy = 512, r = 500;
      prizes.forEach((p, i) => {
        const a0 = (i * 45 - 90) * Math.PI / 180, a1 = ((i + 1) * 45 - 90) * Math.PI / 180;
        g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, a0, a1); g.closePath();
        g.fillStyle = colors[i]; g.fill();
        g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 6; g.stroke();
        g.save();
        g.translate(cx, cy);
        g.rotate((i * 45 + 22.5 - 90) * Math.PI / 180);
        g.fillStyle = "#263238"; g.font = "bold 54px sans-serif";
        g.textAlign = "right"; g.textBaseline = "middle";
        g.fillText(p, r - 36, 0);
        g.restore();
      });
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      return tex;
    }

    createStage(root.querySelector("#stage"), { height: 560, cameraZ: 11 }).then((s) => {
      if (disposed) { s && s.dispose(); return; }
      if (!s) { msg.textContent = t("site.3dFail"); return; }
      stage = s;
      const { THREE, scene } = s;
      wheelGroup = new THREE.Group();
      wheelGroup.position.y = 0.25;
      scene.add(wheelGroup);
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(3.05, 3.05, 0.32, 64),
        new THREE.MeshStandardMaterial({ color: 0x37474f, roughness: 0.3, metalness: 0.85 }));
      disc.rotation.x = Math.PI / 2; disc.castShadow = true;
      wheelGroup.add(disc);
      const face = new THREE.Mesh(
        new THREE.CircleGeometry(2.95, 64),
        new THREE.MeshStandardMaterial({ map: wheelTexture(THREE), roughness: 0.42 }));
      face.position.z = 0.18;
      wheelGroup.add(face);
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(3.08, 0.11, 14, 80),
        new THREE.MeshStandardMaterial({ color: 0xffd700, roughness: 0.18, metalness: 1, emissive: 0x554400 }));
      rim.position.z = 0.1; wheelGroup.add(rim);
      for (let i = 0; i < 16; i++) {
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.09, 12, 10),
          new THREE.MeshStandardMaterial({ color: 0x111111, emissive: i % 2 ? 0xff2ea6 : 0x00e5ff, emissiveIntensity: 1.8 }));
        const a = i / 16 * Math.PI * 2;
        bulb.position.set(Math.cos(a) * 3.08, Math.sin(a) * 3.08, 0.24);
        wheelGroup.add(bulb);
      }
      const hub = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 28, 20),
        new THREE.MeshStandardMaterial({ color: 0xf2f7fc, roughness: 0.12, metalness: 1 }));
      hub.position.z = 0.34; wheelGroup.add(hub);
      // 指針（固定在正上方，不隨盤轉）
      const pointer = new THREE.Mesh(
        new THREE.ConeGeometry(0.3, 0.75, 4),
        new THREE.MeshStandardMaterial({ color: 0xe53935, roughness: 0.25, emissive: 0x660000 }));
      pointer.rotation.x = Math.PI; pointer.rotation.y = Math.PI / 4;
      pointer.position.set(0, 3.55, 0.35); pointer.castShadow = true;
      scene.add(pointer);
      const stand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.7, 1.1, 24),
        new THREE.MeshStandardMaterial({ color: 0x37474f, roughness: 0.3, metalness: 0.85 }));
      stand.position.y = -3.35; scene.add(stand);

      s.onTick = (dt, now) => {
        if (spinAnim) {
          const t = Math.min(1, (now - spinAnim.start) / 3200);
          const ease = 1 - Math.pow(1 - t, 4);
          wheelGroup.rotation.z = spinAnim.from + (spinAnim.to - spinAnim.from) * ease;
          if (t >= 1) spinAnim = null;
        }
        pointer.position.y = 3.55 + Math.sin(now / 300) * 0.045;
      };
    });

    btn.addEventListener("click", () => {
      if (spinning) return;
      spinning = true; msg.textContent = t("wheel.spinning"); ctx.audio.play("toggle", true);
      const idx = Math.floor(Math.random() * prizes.length);
      // 指針在正上方，要讓第 idx 格中心停在指針下（順時針轉 = rotation.z 遞減）
      const targetDeg = 360 * 5 + (360 - (idx * 45 + 22.5));
      angle += targetDeg - (angle % 360);
      if (wheelGroup) {
        spinAnim = {
          start: performance.now(),
          from: wheelGroup.rotation.z,
          to: -angle * Math.PI / 180,
        };
      }
      timer = setTimeout(() => {
        spinning = false; ctx.audio.play("ding");
        msg.textContent = t("wheel.result", { prize: prizes[idx] });
      }, 3300);
    });
    return () => { disposed = true; if (timer) clearTimeout(timer); if (stage) stage.dispose(); };
  },
};
