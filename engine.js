import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ROBOTS, REAL } from './data.js?v=14';
import { BUILDERS, makeMaterials, PR } from './models.js?v=14';

const $ = id => document.getElementById(id);
export const fmt = n => n ? '$' + n.toLocaleString('en-US') : '—';
export { ROBOTS, REAL };

// Shared 3D engine. A layout supplies onSelect(robot, actions) and onAct(id) to wire its own
// chrome; the AR overlay (#arUI, #toast) and canvas (#c) are the same in every layout.
export function createEngine({ onSelect, onAct } = {}) {
  const canvas = $('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.84;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0d11);
  scene.fog = new THREE.Fog(0x0b0d11, 9, 22);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 60);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI * 0.49; controls.minDistance = 0.8; controls.maxDistance = 9;
  controls.enablePan = false;
  controls.autoRotate = true; controls.autoRotateSpeed = 0.9;   // gentle idle spin, paused while the user interacts
  let spinResume;
  controls.addEventListener('start', () => { controls.autoRotate = false; clearTimeout(spinResume); });
  controls.addEventListener('end', () => { clearTimeout(spinResume); spinResume = setTimeout(() => { controls.autoRotate = true; }, 4000); });

  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 96), new THREE.MeshStandardMaterial({ color: 0x101217, roughness: .75, metalness: 0, envMapIntensity: .12 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.25, 0.03, 128), new THREE.MeshStandardMaterial({ color: 0x161a21, roughness: .5, metalness: 0, envMapIntensity: .25 }));
  plinth.position.y = -0.016; plinth.receiveShadow = true; scene.add(plinth);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x1f8bff, toneMapped: false });
  const ringBoost = 2.5;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.22, 0.008, 8, 256), ringMat);
  ring.rotation.x = Math.PI / 2; scene.add(ring);
  for (const r of [1, 2]) {
    const g = new THREE.Mesh(new THREE.RingGeometry(r * 1.05 - 0.004, r * 1.05 + 0.004, 160), new THREE.MeshBasicMaterial({ color: 0x2a313d }));
    g.rotation.x = -Math.PI / 2; g.position.y = 0.001; scene.add(g);
  }

  scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x15181d, 0.35));
  const key = new THREE.DirectionalLight(0xffffff, 1.55);
  key.position.set(3.5, 6.5, 3); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 16 });
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xaebccf, 0.78); fill.position.set(-5, 3, 2); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xfff0d8, 1.7); rim.position.set(-3, 5, -5); scene.add(rim);
  const rim2 = new THREE.DirectionalLight(0xdfe7f2, 1.1); rim2.position.set(4, 3, -5); scene.add(rim2);

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType }));
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.4, 2.4));
  composer.addPass(new OutputPass());

  let insetX = 0, insetY = 0;                      // px of chrome covering the right / bottom; frames the robot clear of it
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false); composer.setSize(w, h);
    camera.aspect = w / h;
    if (insetX || insetY) camera.setViewOffset(w, h, insetX, insetY, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);

  let bot = null, cur = null, current = 'idle';
  const camGoal = { target: new THREE.Vector3(), dist: 3 };
  let zoom = 1;                                    // layouts zoom out on narrow screens to leave room for chrome
  const _box = new THREE.Box3(), _sz = new THREE.Vector3();
  function visibleBox(root) {                    // bounds of what is shown (hidden props such as the carried tote don't count)
    _box.makeEmpty();
    root.traverseVisible(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); _box.union(_bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } });
    return _box;
  }
  const _bb = new THREE.Box3();
  function fitReal(bot, r) {
    const real = REAL[r.id]; if (!real) return;
    bot.root.scale.set(1, 1, 1);
    bot.update(0.1, 0, camera.position); bot.update(0.1, 0, camera.position);
    bot.root.updateMatrixWorld(true); visibleBox(bot.root); _box.getSize(_sz);
    if (!(_sz.x && _sz.y && _sz.z)) return;
    if (real.l && real.w) bot.root.scale.set(real.l / _sz.x, real.h / _sz.y, real.w / _sz.z);
    else bot.root.scale.setScalar(real.h / _sz.y);
    bot.height = real.h;
    bot.root.updateMatrixWorld(true); visibleBox(bot.root);
    bot.ground = -_box.min.y; bot.root.position.y = bot.ground;
    bot.size = _box.getSize(new THREE.Vector3());
  }
  const sizeText = r => {                          // "1.23 m long · 0.53 m wide · 0.73 m tall" from the real spec
    const R = REAL[r.id]; if (!R) return ''; if (R.label) return R.label;
    const f = v => Math.round(v * 100) / 100 + ' m';
    return R.l && R.w ? `${f(R.l)} long · ${f(R.w)} wide · ${f(R.h)} tall` : `${f(R.h)} tall`;
  };

  function select(id) {
    const r = ROBOTS.find(x => x.id === id); if (!r) return;
    cur = r;
    if (bot) { bot.root.removeFromParent(); bot.root.traverse(o => { o.geometry?.dispose(); }); }
    const m = PR[r.id] ? { ...r.model, ...PR[r.id] } : r.model;
    bot = BUILDERS[m.type](makeMaterials(m), m);
    fitReal(bot, r);
    (inAR ? anchor : scene).add(bot.root);
    bot.root.visible = !inAR || placed;
    $('arPick').value = id;
    ringMat.color.set(m.accent ?? 0x1f8bff).multiplyScalar(ringBoost);
    fillActions($('arActions'));
    onSelect?.(r, bot.actions);
    setAction(bot.actions[0][0]);
    const h = bot.height;
    camGoal.base = Math.max(2.1, h * 2.05 + 1.25);
    camGoal.dist = camGoal.base * zoom;
    camGoal.target.set(0, h * 0.48, 0);
    const dir = new THREE.Vector3(1, 0.42, 1.05).normalize();
    if (!select.done) { controls.target.copy(camGoal.target); camera.position.copy(dir.multiplyScalar(camGoal.dist)).add(camGoal.target); select.done = true; }
    else camGoal.reframe = 1;
    history.replaceState(null, '', '#' + id);
    speechSynthesis.cancel();
  }

  function fillActions(box) {
    box.innerHTML = '';
    bot.actions.forEach(([aid, label]) => {
      const b = document.createElement('button'); b.textContent = label; b.dataset.a = aid;
      b.onclick = () => setAction(aid); box.append(b);
    });
  }
  function setAction(aid) {
    current = aid; bot.setAction(aid);
    $('arActions').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.a === aid));
    onAct?.(aid);
  }

  const _look = new THREE.Vector3();
  function resetView() {
    if (!bot) return;
    _look.copy(bot.root.position).add(camGoal.target);
    controls.target.copy(_look);
    camera.position.copy(new THREE.Vector3(1, 0.42, 1.05).normalize().multiplyScalar(camGoal.dist)).add(_look);
    clearTimeout(spinResume); controls.autoRotate = false; spinResume = setTimeout(() => (controls.autoRotate = true), 4000);
  }

  function pickVoice() {
    const v = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang));
    return v.find(x => /Natural/.test(x.name) && /Guy|Andrew|Christopher/.test(x.name)) || v.find(x => /Natural/.test(x.name)) ||
      v.find(x => /Google US English/.test(x.name)) || v[0];
  }
  function introduce() {
    if (!cur || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const first = cur.summary.split(/(?<=\.)\s/)[0];
    const u = new SpeechSynthesisUtterance(`Hi! I'm the ${cur.name.replace('AGIBOT', 'Agibot')}. ${first}`);
    u.voice = pickVoice() || null; u.rate = 1.03; u.pitch = 1.05;
    if (bot.actions.some(a => a[0] === 'wave')) setAction('wave');
    else if (bot.actions.some(a => a[0] === 'deliver')) setAction('deliver');
    u.onend = () => setAction(bot.actions[0][0]);
    speechSynthesis.speak(u);
  }

  // ---------- AR (Android Chrome, WebXR) ----------
  const studio = scene.children.filter(o => o.isMesh);
  const anchor = new THREE.Group(); scene.add(anchor);
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ opacity: 0.38 }));
  catcher.rotation.x = -Math.PI / 2; catcher.receiveShadow = true; catcher.visible = false; anchor.add(catcher);
  const reticle = new THREE.Group(); reticle.matrixAutoUpdate = false; reticle.visible = false; scene.add(reticle);
  const reticleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  reticle.add(new THREE.Mesh(new THREE.RingGeometry(0.13, 0.155, 56).rotateX(-Math.PI / 2), reticleMat));
  reticle.add(new THREE.Mesh(new THREE.CircleGeometry(0.03, 24).rotateX(-Math.PI / 2), reticleMat));
  scene.add(key.target);
  let inAR = false, placed = false, hitSource = null;
  // Placement only counts on the floor: the lowest flat surface seen so far, well below the phone and not right at your feet.
  // Until then the robot is not shown, so it can't land on a bed or desk next to the camera and look oversized.
  let floorY = Infinity, canPlace = false, hintKey = '';
  const hint = (k, text) => { if (k === hintKey) return; hintKey = k; $('arHint').hidden = !text; $('arHint').textContent = text || ''; };

  for (const r of ROBOTS) { const o = document.createElement('option'); o.value = r.id; o.textContent = r.name.replace('AGIBOT ', ''); $('arPick').append(o); }
  $('arPick').onchange = e => select(e.target.value);
  for (const el of document.querySelectorAll('.arPanel')) el.addEventListener('beforexrselect', e => e.preventDefault());

  function toast(html, ms = 12000) {
    const t = $('toast'); t.innerHTML = html; t.hidden = false;
    clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), ms);
  }
  // iPhone / iPad: open Apple AR Quick Look with the prebuilt, real-scale USDZ in /ar/.
  // Needs a real .usdz file (blob URLs are ignored) and an <img> inside the rel="ar" anchor.
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const AR_PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  function startARiOS() {
    if (!cur) return;
    const href = new URL('../ar/' + cur.id + '.usdz', location.href).href;
    const a = document.createElement('a');
    a.rel = 'ar'; a.href = href;
    const img = document.createElement('img'); img.src = AR_PX; img.width = img.height = 1; a.append(img);
    a.style.cssText = 'position:fixed;left:-9999px';
    document.body.append(a);
    a.click();
    setTimeout(() => a.remove(), 2000);
    toast(`Opening in AR… <button id="arqlTap" style="margin-top:8px;background:#1f8bff;color:#fff;border:0;border-radius:8px;padding:9px 13px;font:inherit;font-weight:700;cursor:pointer">Didn’t open? Tap here ›</button>`, 15000);
    const tap = $('arqlTap'); if (tap) tap.onclick = () => { location.href = href; };
  }

  async function startAR() {
    if (isIOS) return startARiOS();
    const ok = navigator.xr && await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
    if (!ok) {
      toast(window.isSecureContext
        ? 'AR is not available on this device. It needs <b>Chrome on an Android phone</b> with Google Play Services for AR.'
        : 'AR needs a secure page (https).');
      return;
    }
    try {
      const session = await navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay'], domOverlay: { root: $('arUI') } });
      renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local');
      await renderer.xr.setSession(session); enterAR(session);
    } catch (e) { toast('Could not start AR: ' + e.message); }
  }
  function enterAR(session) {
    inAR = true; placed = false; floorY = Infinity; canPlace = false; hintKey = '';
    studio.forEach(o => (o.visible = false));
    scene.background = null; scene.fog = null; controls.enabled = false;
    anchor.add(bot.root); bot.root.position.set(0, bot.ground || 0, 0); bot.root.rotation.set(0, 0, 0); bot.root.visible = false;
    catcher.visible = false;
    $('arUI').hidden = false; hint('scan', 'Point your phone at the floor and move it slowly');
    session.requestReferenceSpace('viewer').then(sp => session.requestHitTestSource({ space: sp })).then(h => (hitSource = h));
    session.addEventListener('select', placeRobot);
    session.addEventListener('end', exitAR);
  }
  const tmpP = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3();
  function placeRobot() {                          // the live preview already stands where the robot goes: tap just drops it
    if (placed || !canPlace) return;
    bot.root.position.set(0, bot.ground || 0, 0); bot.root.rotation.set(0, 0, 0); bot.root.visible = true;
    placed = true; reticle.visible = false; catcher.visible = true;
    hint('placed', 'Real size: ' + sizeText(cur)); clearTimeout(placeRobot.h); placeRobot.h = setTimeout(() => placed && hint('', ''), 4500);
  }
  const _cam = new THREE.Vector3(), _up = new THREE.Vector3();
  function previewAt(pose) {                       // floor test + real-size live preview at the reticle
    const m = pose.transform.matrix; reticle.matrix.fromArray(m); reticle.visible = true;
    reticle.matrix.decompose(tmpP, tmpQ, tmpS); _up.set(0, 1, 0).applyQuaternion(tmpQ);
    renderer.xr.getCamera().getWorldPosition(_cam);
    const flat = _up.y > 0.9;
    if (flat) floorY = Math.min(floorY, tmpP.y);
    const onFloor = flat && tmpP.y <= floorY + 0.12 && _cam.y - tmpP.y > 0.45;
    const reach = Math.max(bot.size?.x ?? 0.6, bot.size?.y ?? 0.6, bot.size?.z ?? 0.6);
    const farEnough = Math.hypot(tmpP.x - _cam.x, tmpP.z - _cam.z) >= 0.45 + 0.35 * reach;
    canPlace = onFloor && farEnough;
    reticleMat.color.set(canPlace ? 0xffffff : 0xffb020);
    if (canPlace) {
      anchor.position.copy(tmpP); anchor.rotation.set(0, Math.atan2(-(_cam.z - tmpP.z), _cam.x - tmpP.x), 0);
      bot.root.position.set(0, bot.ground || 0, 0); bot.root.rotation.set(0, 0, 0);
      hint('ok-' + cur.id, `Real size: ${sizeText(cur)}. Tap to place it here`);
    } else if (onFloor) hint('back', 'Step back a little so the whole robot fits');
    else hint(flat ? 'raised' : 'floor', flat ? 'That looks like a table or bed. Point at the floor so the robot stands at real size' : 'Point your phone at the floor');
    bot.root.visible = canPlace; catcher.visible = canPlace;
  }
  if (location.search.includes('dbg')) window.__ar = { previewAt, placeRobot, anchor, get state() { return { canPlace, placed, floorY, hint: $('arHint').textContent, visible: bot.root.visible, at: anchor.position.toArray().map(v => +v.toFixed(2)) }; }, start() { inAR = true; placed = false; floorY = Infinity; hintKey = ''; anchor.add(bot.root); } };
  $('arMove').onclick = () => { placed = false; canPlace = false; hint('move', 'Point at the floor where the robot should go'); };
  $('arIntro').onclick = introduce;
  $('arExit').onclick = () => renderer.xr.getSession()?.end();
  function exitAR() {
    inAR = false; placed = false; hitSource = null;
    renderer.xr.enabled = false;
    scene.add(bot.root); bot.root.position.set(0, bot.ground || 0, 0); bot.root.rotation.set(0, 0, 0); bot.root.visible = true;
    studio.forEach(o => (o.visible = true));
    scene.background = new THREE.Color(0x0b0d11); scene.fog = new THREE.Fog(0x0b0d11, 9, 22);
    controls.enabled = true; reticle.visible = false; catcher.visible = false;
    anchor.position.set(0, 0, 0); anchor.rotation.set(0, 0, 0);
    key.position.set(3.5, 6.5, 3); key.target.position.set(0, 0, 0);
    $('arUI').hidden = true; resize();
  }

  const clock = new THREE.Clock(), follow = new THREE.Vector3();
  function frame(time, xrFrame) {
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    if (inAR) {
      if (xrFrame && hitSource && !placed) {
        const hits = xrFrame.getHitTestResults(hitSource);
        const pose = hits.length && hits[0].getPose(renderer.xr.getReferenceSpace());
        if (pose) previewAt(pose);
        else { reticle.visible = false; canPlace = false; if (bot) bot.root.visible = false; catcher.visible = false; hint('scan', 'Point your phone at the floor and move it slowly'); }
      }
      if (bot) {
        bot.update(dt, t, renderer.xr.getCamera().getWorldPosition(new THREE.Vector3()));
        const p = bot.root.position, rr = Math.hypot(p.x, p.z);
        if (rr > 1.0) { p.x /= rr; p.z /= rr; bot.root.rotation.y += dt * 1.5; }
      }
      key.position.copy(anchor.position).add(new THREE.Vector3(1.5, 4, 1.2)); key.target.position.copy(anchor.position);
      renderer.render(scene, camera); return;
    }
    if (bot) {
      bot.update(dt, t, camera.position);
      follow.copy(bot.root.position).add(camGoal.target);
      const k = 1 - Math.exp(-dt * 3);
      const before = controls.target.clone();
      controls.target.lerp(follow, k);
      camera.position.add(controls.target.clone().sub(before));
      if (camGoal.reframe) {
        const off = camera.position.clone().sub(controls.target);
        off.setLength(THREE.MathUtils.lerp(off.length(), camGoal.dist, k));
        camera.position.copy(controls.target).add(off);
        if (Math.abs(off.length() - camGoal.dist) < 0.02) camGoal.reframe = 0;
      }
      const p = bot.root.position, rr = Math.hypot(p.x, p.z);
      if (rr > 2.4) { p.x *= 2.4 / rr; p.z *= 2.4 / rr; bot.root.rotation.y += dt * 1.5; }
    }
    controls.update(); composer.render();
  }
  resize();
  renderer.setAnimationLoop(frame);
  if (location.search.includes('dbg')) Object.assign(window, { __cam: camera, __ctl: controls, __scn: scene });

  return {
    select, setAction, introduce, startAR, resetView,
    setInset: (x, y) => { insetX = x; insetY = y; resize(); },
    setZoom: z => { zoom = z; if (camGoal.base) { camGoal.dist = camGoal.base * zoom; camGoal.reframe = 1; } },
  };
}
