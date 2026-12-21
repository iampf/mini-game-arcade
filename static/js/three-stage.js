// 共用 Three.js 舞台：場景、燈光、Bloom、Raycast 點選、動畫迴圈。
// 所有小遊戲共用，避免每款重複寫 WebGL 樣板。載入失敗時回傳 null，
// 遊戲應顯示提示或退回 2D。

let threePromise = null;
export function loadThree() {
  if (!threePromise) {
    threePromise = import("https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js")
      .catch(() => null);
  }
  return threePromise;
}

// 建立舞台。container 是要放 canvas 的元素；options: { width, height, bg, cameraZ, bloom }
export async function createStage(container, options = {}) {
  const THREE = await loadThree();
  if (!THREE) return null;
  const W = options.width || 720;
  const H = options.height || 520;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.cssText =
    "width:100%;height:auto;display:block;border-radius:18px;touch-action:none;cursor:pointer";
  container.appendChild(renderer.domElement);
  const resize = () => {
    const w = container.clientWidth || W;
    renderer.setSize(w, w * H / W, false);
    if (stage.composer) stage.composer.setSize(w, w * H / W);
  };

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(options.bg ?? 0x0b1026);
  scene.fog = new THREE.Fog(options.bg ?? 0x0b1026, 14, 30);
  const camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 100);
  camera.position.set(0, options.cameraY ?? 1.2, options.cameraZ ?? 11);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.AmbientLight(0xffffff, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 1.7);
  key.position.set(4, 6, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  scene.add(key);
  const rim = new THREE.PointLight(0x00e5ff, 16, 32);
  rim.position.set(-5, 2.5, 4);
  scene.add(rim);
  const rim2 = new THREE.PointLight(0xff2ea6, 12, 32);
  rim2.position.set(5, -2, 4);
  scene.add(rim2);

  // 地面（接陰影）
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 20),
    new THREE.ShadowMaterial({ opacity: 0.32 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = options.groundY ?? -3.1;
  ground.receiveShadow = true;
  scene.add(ground);

  const stage = {
    THREE, renderer, scene, camera, W, H,
    composer: null, bloom: null,
    pickables: [],
    onTick: null,
    disposed: false,
    // 註冊可點物件：obj.userData.onPick = fn
    pickable(obj, fn) {
      obj.traverse((o) => { o.userData.pickRoot = obj; });
      obj.userData.onPick = fn;
      stage.pickables.push(obj);
      return obj;
    },
    textSprite(text, opts = {}) {
      const c = document.createElement("canvas");
      c.width = 256; c.height = 128;
      const g = c.getContext("2d");
      g.font = `bold ${opts.size || 64}px sans-serif`;
      g.textAlign = "center"; g.textBaseline = "middle";
      if (opts.shadow) { g.shadowColor = opts.shadow; g.shadowBlur = 14; }
      g.fillStyle = opts.color || "#ffffff";
      g.fillText(text, 128, 64);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
      sp.scale.set(opts.w || 1.2, (opts.w || 1.2) / 2, 1);
      return sp;
    },
    dispose() {
      stage.disposed = true;
      cancelAnimationFrame(stage._raf);
      window.removeEventListener("resize", resize);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };

  // Bloom（失敗不影響遊玩）
  if (options.bloom !== false) {
    try {
      const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] =
        await Promise.all([
          import("https://esm.sh/three@0.160.0/examples/jsm/postprocessing/EffectComposer.js"),
          import("https://esm.sh/three@0.160.0/examples/jsm/postprocessing/RenderPass.js"),
          import("https://esm.sh/three@0.160.0/examples/jsm/postprocessing/UnrealBloomPass.js"),
          import("https://esm.sh/three@0.160.0/examples/jsm/postprocessing/OutputPass.js"),
        ]);
      const composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.55, 0.5, 0.78);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      stage.composer = composer;
      stage.bloom = bloom;
    } catch (e) { /* 無 Bloom 也能玩 */ }
  }

  resize();
  window.addEventListener("resize", resize);

  // Raycast 點選 / 拖曳
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDown = false;
  const castAt = (e) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    ray.setFromCamera(pointer, camera);
    const hits = ray.intersectObjects(stage.pickables, true);
    return hits.length ? hits[0].object.userData.pickRoot : null;
  };
  renderer.domElement.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    pointerDown = true;
    const obj = castAt(e);
    if (obj && obj.userData.onPick) obj.userData.onPick(obj, e);
    if (stage.onPointerDown) stage.onPointerDown(e, obj);
  });
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (!pointerDown || !stage.onDrag) return;
    stage.onDrag(e, castAt(e));
  });
  window.addEventListener("pointerup", () => { pointerDown = false; });

  let last = performance.now();
  const loop = (now) => {
    if (stage.disposed) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (stage.onTick) stage.onTick(dt, now);
    if (stage.composer) stage.composer.render();
    else renderer.render(scene, camera);
    stage._raf = requestAnimationFrame(loop);
  };
  stage._raf = requestAnimationFrame(loop);
  return stage;
}
