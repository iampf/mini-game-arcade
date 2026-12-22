// 點擊速度（Three.js 版）：3D 大按鈕壓下回彈+粒子，10 秒 CPS。
import { createStage } from "../../js/three-stage.js";
import { t } from "../../js/i18n.js";

export default {
  mount(root, ctx) {
    let best = ctx.storage.get("best", 0);
    root.innerHTML = `
      <div class="toolbar"><span class="counter">${t("clickspeed.count")} <strong id="n">0</strong></span>
      <span class="counter">${t("common.time")} <strong id="t">10.0</strong></span>
      <span class="counter">${t("clickspeed.bestCps")} <strong id="best">${best}</strong></span></div>
      <div id="stage"></div>
      <p class="hint" id="msg">${t("clickspeed.hint")}</p>`;
    const nEl = root.querySelector("#n"), tEl = root.querySelector("#t"),
      bestEl = root.querySelector("#best"), msg = root.querySelector("#msg");
    let n = 0, endAt = 0, raf = null, state = "idle";
    let stage = null, disposed = false, press = 0, particles = null, pVel = [];

    function frame() {
      const left = Math.max(0, (endAt - performance.now()) / 1000);
      tEl.textContent = left.toFixed(1);
      if (left > 0) { raf = requestAnimationFrame(frame); return; }
      state = "done"; const cps = +(n / 10).toFixed(1);
      ctx.audio.play("ding");
      let note = "";
      if (cps > best) { best = cps; ctx.storage.set("best", best); bestEl.textContent = best; note = t("common.newRecord"); }
      msg.textContent = t("clickspeed.result", { n, cps, note });
    }
    function click() {
      if (state !== "running") {
        state = "running"; n = 0; endAt = performance.now() + 10000;
        raf = requestAnimationFrame(frame);
        msg.textContent = t("clickspeed.go");
      }
      n++; nEl.textContent = n; press = 1;
      ctx.audio.play("key");
      burst();
    }
    function burst() {
      if (!particles) return;
      const pos = particles.geometry.attributes.position;
      for (let i = 0; i < 26; i++) {
        const idx = Math.floor(Math.random() * 220);
        pos.setXYZ(idx, (Math.random() - 0.5) * 1.6, 0.4, 1.1);
        pVel[idx] = [(Math.random() - 0.5) * 4.5, 1.5 + Math.random() * 3, Math.random() * 2];
      }
      pos.needsUpdate = true;
    }

    createStage(root.querySelector("#stage"), { height: 480 }).then((s) => {
      if (disposed) { s && s.dispose(); return; }
      if (!s) { msg.textContent = t("site.3dFail"); return; }
      stage = s;
      const { THREE, scene } = s;
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(2.5, 2.9, 0.65, 48),
        new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.3, metalness: 0.85 }));
      base.position.y = -1.95; base.receiveShadow = true; scene.add(base);
      const btnMat = new THREE.MeshStandardMaterial({
        color: 0xe91e63, roughness: 0.22, metalness: 0.15,
        emissive: 0x880e4f, emissiveIntensity: 0.9 });
      const button = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 2.1, 0.85, 48), btnMat);
      button.position.y = -1.25; button.castShadow = true; scene.add(button);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1.95, 48, 24), btnMat);
      cap.scale.y = 0.32; cap.position.y = -0.83; cap.castShadow = true; scene.add(cap);
      const label = s.textSprite(t("clickspeed.tap"), { size: 84, color: "#ffffff", shadow: "#ff2ea6", w: 1.7 });
      label.position.set(0, 1.15, 0.6); scene.add(label);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.75, 0.06, 12, 72),
        new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x00e5ff, emissiveIntensity: 1.7 }));
      ring.rotation.x = Math.PI / 2; ring.position.y = -1.62; scene.add(ring);
      // 粒子池
      const geo = new THREE.BufferGeometry();
      const arr = new Float32Array(220 * 3).fill(-99);
      geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
      particles = new THREE.Points(geo, new THREE.PointsMaterial({
        color: 0xffd54f, size: 0.11, transparent: true, opacity: 0.95 }));
      scene.add(particles);
      pVel = Array.from({ length: 220 }, () => [0, 0, 0]);
      s.pickable(button, click);
      s.pickable(cap, click);
      s.pickable(base, click);
      s.onTick = (dt, now) => {
        press = Math.max(0, press - dt * 7);
        const sink = press * 0.34;
        button.position.y = -1.25 - sink;
        cap.position.y = -0.83 - sink;
        const pulse = 1 + press * 0.05;
        button.scale.set(pulse, 1, pulse); cap.scale.set(pulse, 0.32, pulse);
        btnMat.emissiveIntensity = 0.9 + press * 1.8;
        ring.rotation.z = now / 1600;
        label.position.y = 1.15 + Math.sin(now / 360) * 0.09;
        const pos = particles.geometry.attributes.position;
        for (let i = 0; i < 220; i++) {
          if (pos.getY(i) < -50) continue;
          pVel[i][1] -= 7.5 * dt;
          pos.setXYZ(i, pos.getX(i) + pVel[i][0] * dt,
            pos.getY(i) + pVel[i][1] * dt, pos.getZ(i) + pVel[i][2] * dt);
          if (pos.getY(i) < -2.4) pos.setY(i, -99);
        }
        pos.needsUpdate = true;
      };
    });

    return () => { disposed = true; if (raf) cancelAnimationFrame(raf); if (stage) stage.dispose(); };
  },
};
