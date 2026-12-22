// 打地鼠（Three.js 版）：3x3 土丘與 3D 地鼠，30 秒速度遞增。
import { createStage } from "../../js/three-stage.js";
import { t } from "../../js/i18n.js";

export default {
  mount(root, ctx) {
    let best = ctx.storage.get("best", 0);
    root.innerHTML = `
      <div class="toolbar">
        <span class="counter">${t("whack.score")} <strong id="score">0</strong></span>
        <span class="counter">${t("common.time")} <strong id="time">30</strong></span>
        <span class="counter">${t("common.best")} <strong id="best">${best}</strong></span>
        <button class="btn" id="start">${t("common.start")}</button>
      </div>
      <div id="stage"></div>
      <p class="hint" id="msg">${t("whack.hint")}</p>`;
    const scoreEl = root.querySelector("#score"), timeEl = root.querySelector("#time"),
      bestEl = root.querySelector("#best"), msg = root.querySelector("#msg");
    let score = 0, left = 30, active = -1, timers = [], playing = false;
    let stage = null, disposed = false;
    const moles = []; // { group, targetY }
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));

    function pop() {
      if (!playing) return;
      active = Math.floor(Math.random() * 9);
      moles.forEach((m, i) => { m.targetY = i === active ? m.upY : m.downY; });
      const speed = Math.max(420, 900 - (30 - left) * 16);
      later(pop, speed);
    }
    function hit(i) {
      if (!playing || i !== active) return;
      active = -1;
      if (moles[i]) moles[i].targetY = moles[i].downY;
      score++; scoreEl.textContent = score;
      ctx.audio.play("popit");
    }

    createStage(root.querySelector("#stage"), { height: 520, cameraY: 2.4, cameraZ: 10.5, groundY: -2.9 }).then((s) => {
      if (disposed) { s && s.dispose(); return; }
      if (!s) { msg.textContent = t("site.3dFail"); return; }
      stage = s;
      const { THREE, scene } = s;
      const field = new THREE.Mesh(
        new THREE.CylinderGeometry(4.6, 5, 0.5, 48),
        new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.9 }));
      field.position.y = -2.75; field.receiveShadow = true; scene.add(field);
      const moundMat = new THREE.MeshStandardMaterial({ color: 0x6d4c41, roughness: 1 });
      const holeMat = new THREE.MeshBasicMaterial({ color: 0x140b06 });
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xbcaaa4, roughness: 0.75 });
      const bellyMat = new THREE.MeshStandardMaterial({ color: 0xfff3e0, roughness: 0.85 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.4 });
      const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf48fb1, roughness: 0.6 });
      for (let i = 0; i < 9; i++) {
        const x = (i % 3 - 1) * 2.7, z = (Math.floor(i / 3) - 1) * 2.1;
        const mound = new THREE.Mesh(new THREE.SphereGeometry(1.05, 28, 18), moundMat);
        mound.scale.y = 0.42; mound.position.set(x, -2.55, z);
        mound.castShadow = mound.receiveShadow = true; scene.add(mound);
        const hole = new THREE.Mesh(new THREE.CircleGeometry(0.52, 28), holeMat);
        hole.rotation.x = -Math.PI / 2; hole.position.set(x, -2.12, z); scene.add(hole);
        // 地鼠：身體+肚子+耳朵+眼睛+鼻子+門牙
        const mole = new THREE.Group();
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.52, 28, 22), bodyMat);
        body.scale.y = 1.25; body.castShadow = true; mole.add(body);
        const belly = new THREE.Mesh(new THREE.SphereGeometry(0.36, 22, 16), bellyMat);
        belly.position.set(0, -0.14, 0.3); belly.scale.set(0.85, 1.05, 0.55); mole.add(belly);
        for (const side of [-1, 1]) {
          const ear = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), bodyMat);
          ear.position.set(side * 0.34, 0.58, 0); mole.add(ear);
          const inner = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), pinkMat);
          inner.position.set(side * 0.34, 0.58, 0.12); mole.add(inner);
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 12), darkMat);
          eye.position.set(side * 0.2, 0.28, 0.46); mole.add(eye);
        }
        const nose = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), pinkMat);
        nose.position.set(0, 0.08, 0.52); mole.add(nose);
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.05),
          new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }));
        tooth.position.set(0, -0.14, 0.5); mole.add(tooth);
        const downY = -2.85, upY = -1.72;
        mole.position.set(x, downY, z);
        scene.add(mole);
        moles.push({ group: mole, downY, upY, targetY: downY });
        s.pickable(mole, () => hit(i));
        s.pickable(mound, () => hit(i));
      }
      s.onTick = (dt, now) => {
        moles.forEach((m, i) => {
          const cur = m.group.position.y;
          m.group.position.y = cur + (m.targetY - cur) * Math.min(1, dt * 14);
          if (i === active) m.group.rotation.y = Math.sin(now / 130) * 0.22;
        });
      };
    });

    root.querySelector("#start").addEventListener("click", () => {
      timers.forEach(clearTimeout); timers = [];
      score = 0; left = 30; playing = true;
      scoreEl.textContent = 0; timeEl.textContent = left;
      pop();
      const tick = () => { if (!playing) return; left--; timeEl.textContent = Math.max(0, left);
        if (left <= 0) { playing = false; active = -1;
          moles.forEach(m => { m.targetY = m.downY; });
          ctx.audio.play("ding");
          if (score > best) { best = score; ctx.storage.set("best", best); bestEl.textContent = best; }
        } else later(tick, 1000); };
      later(tick, 1000);
    });
    return () => { disposed = true; playing = false; timers.forEach(clearTimeout); if (stage) stage.dispose(); };
  },
};
