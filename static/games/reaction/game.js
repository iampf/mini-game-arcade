// 反應速度（Three.js 版）：3D 燈球變綠立刻點，測毫秒數。
import { createStage } from "../../js/three-stage.js";
import { t } from "../../js/i18n.js";

export default {
  mount(root, ctx) {
    let best = ctx.storage.get("best", null);
    root.innerHTML = `
      <div class="toolbar">
        <span class="counter">${t("common.bestRecord")} <strong id="best">${best === null ? "—" : best + " ms"}</strong></span>
      </div>
      <div id="stage"></div>
      <p class="hint" id="msg">${t("reaction.hint")}</p>`;
    const bestEl = root.querySelector("#best"), msg = root.querySelector("#msg");
    let state = "idle", timer = null, startAt = 0, stage = null, disposed = false;
    let ballMat = null, ring = null, pulse = 0;

    function setState(text, color, emissive) {
      msg.textContent = text;
      if (ballMat) { ballMat.color.set(color); ballMat.emissive.set(emissive); }
    }
    function press() {
      if (state === "idle") {
        state = "waiting";
        setState(t("reaction.wait"), 0xd32f2f, 0x660000);
        timer = setTimeout(() => {
          state = "ready"; startAt = performance.now(); pulse = 1;
          setState(t("reaction.go"), 0x2ee66b, 0x00aa33);
        }, 1200 + Math.random() * 3000);
      } else if (state === "waiting") {
        clearTimeout(timer); state = "idle"; ctx.audio.play("buzz");
        setState(t("reaction.tooEarly"), 0x8d6e63, 0x331a00);
      } else if (state === "ready") {
        const ms = Math.round(performance.now() - startAt);
        state = "idle"; ctx.audio.play("ding"); pulse = 1;
        let note = "";
        if (best === null || ms < best) {
          best = ms; ctx.storage.set("best", best);
          bestEl.textContent = best + " ms"; note = t("common.newRecord");
        }
        setState(t("reaction.result", { ms, note }), 0x42a5f5, 0x0d47a1);
      }
    }

    createStage(root.querySelector("#stage"), { height: 460 }).then((s) => {
      if (disposed) { s && s.dispose(); return; }
      if (!s) { msg.textContent = t("site.3dFail"); return; }
      stage = s;
      const { THREE, scene } = s;
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.9, 2.3, 0.5, 40),
        new THREE.MeshStandardMaterial({ color: 0x37474f, roughness: 0.35, metalness: 0.8 }));
      base.position.y = -2.1; base.receiveShadow = true; scene.add(base);
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 1.6, 20),
        new THREE.MeshStandardMaterial({ color: 0xb0bec5, roughness: 0.25, metalness: 0.95 }));
      pole.position.y = -1.1; scene.add(pole);
      ballMat = new THREE.MeshStandardMaterial({
        color: 0x42a5f5, roughness: 0.18, metalness: 0.1,
        emissive: 0x0d47a1, emissiveIntensity: 1.4 });
      const ball = new THREE.Mesh(new THREE.SphereGeometry(1.55, 48, 36), ballMat);
      ball.position.y = 0.55; ball.castShadow = true; scene.add(ball);
      ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.05, 0.07, 12, 64),
        new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x00e5ff, emissiveIntensity: 1.8 }));
      ring.position.y = 0.55; ring.rotation.x = Math.PI / 2.4; scene.add(ring);
      const label = s.textSprite(t("reaction.tapMe"), { size: 72, color: "#ffffff", shadow: "#00e5ff", w: 1.5 });
      label.position.set(0, 0.55, 1.7); scene.add(label);
      s.pickable(ball, press);
      s.pickable(base, press);
      s.onTick = (dt, now) => {
        pulse = Math.max(0, pulse - dt * 2.2);
        const scale = 1 + pulse * 0.16 + Math.sin(now / 420) * 0.015;
        ball.scale.setScalar(scale);
        ballMat.emissiveIntensity = state === "ready" ? 2.6 : 1.2 + pulse * 1.6;
        ring.rotation.z = now / 1400;
        label.visible = state === "idle";
      };
      setState(msg.textContent, 0x42a5f5, 0x0d47a1);
    });

    return () => { disposed = true; if (timer) clearTimeout(timer); if (stage) stage.dispose(); };
  },
};
