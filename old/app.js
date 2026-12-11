import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ROBOTS, REAL } from './data.js';
import { BUILDERS, makeMaterials } from './models.js';

const $ = id => document.getElementById(id);
const canvas = $('c');

// ---------- renderer & scene ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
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

// floor, plinth and lights
const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 96), new THREE.MeshStandardMaterial({ color: 0x101217, roughness: .75, metalness: 0, envMapIntensity: .12 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.25, 0.03, 128), new THREE.MeshStandardMaterial({ color: 0x161a21, roughness: .5, metalness: 0, envMapIntensity: .25 }));
plinth.position.y = -0.016; plinth.receiveShadow = true; scene.add(plinth);
const ringMat = new THREE.MeshBasicMaterial({ color: 0x3fd0ff, toneMapped: false });
const ringBoost = 2.5;
const ring = new THREE.Mesh(new THREE.TorusGeometry(3.22, 0.008, 8, 256), ringMat);
ring.rotation.x = Math.PI / 2; scene.add(ring);
for (const r of [1, 2]) {
  const g = new THREE.Mesh(new THREE.RingGeometry(r * 1.05 - 0.004, r * 1.05 + 0.004, 160), new THREE.MeshBasicMaterial({ color: 0x2a313d }));
  g.rotation.x = -Math.PI / 2; g.position.y = 0.001; scene.add(g);
}

scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x15181d, 0.35));
const key = new THREE.DirectionalLight(0xffffff, 2.1);
key.position.set(3.5, 6.5, 3); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 16 });
scene.add(key);
const fill = new THREE.DirectionalLight(0x9fc4ff, 0.6); fill.position.set(-5, 3, 2); scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 1.4); rim.position.set(-2, 4, -6); scene.add(rim);

// bloom for the glowing parts only
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.45, 2.2);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w / h;
  // the info card covers the right side on wide screens: shift the picture so the robot sits in the free space
  const card = $('card'), shift = w > 760 ? (card.offsetWidth + 18) / 2 : 0;
  if (shift) camera.setViewOffset(w, h, shift, 0, w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);

// ---------- robot list ----------
const fmt = n => n ? '$' + n.toLocaleString('en-US') : '—';
const GROUPS = { quadruped: 'Robot dogs', humanoid: 'Humanoids', wheeled: 'Wheeled dual-arm', delivery: 'Service', cleaner: 'Service' };
let lastGroup = '';
for (const r of ROBOTS) {
  const g = GROUPS[r.model.type];
  if (g !== lastGroup) { const h = document.createElement('div'); h.className = 'group'; h.textContent = g; $('list').append(h); lastGroup = g; }
  const b = document.createElement('button'); b.className = 'item'; b.dataset.id = r.id;
  b.innerHTML = `<b>${r.name.replace('AGIBOT ', '')}</b><span>${r.category}</span>`;
  b.onclick = () => select(r.id);
  $('list').append(b);
}

// ---------- selecting a robot ----------
let bot = null, cur = null, current = 'idle';
const camGoal = { target: new THREE.Vector3(), dist: 3 };

// Scale a freshly-built robot so its bounding box matches the real robot's size in metres.
// Quadrupeds are fitted on each axis (real robot dogs are low and long); everything else is
// scaled uniformly to its real height. bot.height is updated so the camera framing follows.
const _box = new THREE.Box3(), _sz = new THREE.Vector3();
function fitReal(bot, r) {
  const real = REAL[r.id]; if (!real) return;
  bot.root.scale.set(1, 1, 1);
  bot.update(0.1, 0, camera.position);           // settle into the standing pose (quadruped legs fold up)
  bot.update(0.1, 0, camera.position);
  bot.root.updateMatrixWorld(true);
  _box.setFromObject(bot.root); _box.getSize(_sz);
  if (!(_sz.x && _sz.y && _sz.z)) return;
  if (real.l && real.w)                          // full footprint known: fit each axis to true size
    bot.root.scale.set(real.l / _sz.x, real.h / _sz.y, real.w / _sz.z);
  else                                           // height only (humanoids): scale uniformly, no distortion
    bot.root.scale.setScalar(real.h / _sz.y);
  bot.height = real.h;
  // snap feet to the floor: measure the lowest point after scaling and store the lift
  bot.root.updateMatrixWorld(true);
  _box.setFromObject(bot.root);
  bot.ground = -_box.min.y;
  bot.root.position.y = bot.ground;
}

function select(id) {
  const r = ROBOTS.find(x => x.id === id); if (!r) return;
  cur = r;
  if (bot) { bot.root.removeFromParent(); bot.root.traverse(o => { o.geometry?.dispose(); }); }
  const M = makeMaterials(r.model);
  bot = BUILDERS[r.model.type](M, r.model);
  fitReal(bot, r);                               // scale to real-world metres so AR is life-size
  (inAR ? anchor : scene).add(bot.root);
  bot.root.visible = !inAR || placed;
  $('arPick').value = id;
  ringMat.color.set(r.model.accent ?? 0x3fd0ff).multiplyScalar(ringBoost);
  document.documentElement.style.setProperty('--accent', '#' + new THREE.Color(r.model.accent ?? 0x3fd0ff).getHexString());

  document.querySelectorAll('.item').forEach(b => b.classList.toggle('on', b.dataset.id === id));
  $('cat').textContent = r.category;
  $('name').textContent = r.name;
  $('summary').textContent = r.summary;
  $('link').href = r.url;
  $('buy').textContent = fmt(r.buy_usd);
  $('lease').textContent = r.lease_usd_month ? fmt(r.lease_usd_month) + '/mo' : '—';
  const rz = REAL[id], cm = m => Math.round(m * 100);
  const sizeRow = rz ? `<dt>Real size</dt><dd>${rz.l ? `${cm(rz.l)} × ${cm(rz.w)} × ${cm(rz.h)} cm (L×W×H)` : `${cm(rz.h)} cm tall`}</dd>` : '';
  $('specs').innerHTML = sizeRow + Object.entries(r.specs || {}).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  $('specsBox').style.display = (sizeRow || (r.specs && Object.keys(r.specs).length)) ? '' : 'none';

  for (const box of [$('actions'), $('arActions')]) {
    box.innerHTML = '';
    bot.actions.forEach(([aid, label]) => {
      const b = document.createElement('button'); b.textContent = label; b.dataset.a = aid;
      b.onclick = () => act(aid);
      box.append(b);
    });
  }
  act(bot.actions[0][0]);

  // frame the robot: taller robots get a wider view
  const h = bot.height;
  camGoal.dist = Math.max(2.1, h * 2.05 + 1.25);
  camGoal.target.set(0, h * 0.48, 0);
  const dir = new THREE.Vector3(1, 0.42, 1.05).normalize();
  if (!select.done) { controls.target.copy(camGoal.target); camera.position.copy(dir.multiplyScalar(camGoal.dist)).add(camGoal.target); select.done = true; }
  else camGoal.reframe = 1;
  history.replaceState(null, '', '#' + id);
  speechSynthesis.cancel();
}

function act(aid) {
  current = aid; bot.setAction(aid);
  document.querySelectorAll('#actions button, #arActions button').forEach(b => b.classList.toggle('on', b.dataset.a === aid));
}

// ---------- the robot introduces itself (browser voice) ----------
function pickVoice() {
  const v = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang));
  return v.find(x => /Natural/.test(x.name) && /Guy|Andrew|Christopher/.test(x.name)) || v.find(x => /Natural/.test(x.name)) ||
    v.find(x => /Google US English/.test(x.name)) || v[0];
}
const introduce = () => {
  if (!cur || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const first = cur.summary.split(/(?<=\.)\s/)[0];
  const u = new SpeechSynthesisUtterance(`Hi! I'm the ${cur.name.replace('AGIBOT', 'Agibot')}. ${first}`);
  u.voice = pickVoice() || null; u.rate = 1.03; u.pitch = 1.05;
  if (bot.actions.some(a => a[0] === 'wave')) act('wave');
  else if (bot.actions.some(a => a[0] === 'deliver')) act('deliver');
  u.onend = () => act(bot.actions[0][0]);
  speechSynthesis.speak(u);
};
$('intro').onclick = introduce;

// ---------- AR: scan the floor and place the robot in your room (Android Chrome, WebXR) ----------
const studio = scene.children.filter(o => o.isMesh);          // floor, plinth, rings: hidden in AR
const anchor = new THREE.Group(); scene.add(anchor);
const catcher = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ opacity: 0.38 }));
catcher.rotation.x = -Math.PI / 2; catcher.receiveShadow = true; catcher.visible = false; anchor.add(catcher);
const reticle = new THREE.Group(); reticle.matrixAutoUpdate = false; reticle.visible = false; scene.add(reticle);
reticle.add(new THREE.Mesh(new THREE.RingGeometry(0.13, 0.155, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff })));
reticle.add(new THREE.Mesh(new THREE.CircleGeometry(0.03, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff })));
scene.add(key.target);
let inAR = false, placed = false, hitSource = null;

for (const r of ROBOTS) { const o = document.createElement('option'); o.value = r.id; o.textContent = r.name.replace('AGIBOT ', ''); $('arPick').append(o); }
$('arPick').onchange = e => select(e.target.value);
// taps on the AR buttons must not also place the robot
for (const el of document.querySelectorAll('.arPanel')) el.addEventListener('beforexrselect', e => e.preventDefault());

function toast(html, ms = 12000) {
  const t = $('toast'); t.innerHTML = html; t.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), ms);
}

$('arBtn').onclick = async () => {
  const ok = navigator.xr && await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
  if (!ok) {
    toast(window.isSecureContext
      ? 'AR is not available on this device. It needs <b>Chrome on an Android phone</b> with Google Play Services for AR.'
      : 'AR needs a secure page. On your Android phone open <b>chrome://flags</b>, search <b>Insecure origins treated as secure</b>, add <b>' + location.origin + '</b>, enable it and relaunch Chrome.');
    return;
  }
  try {
    const session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay'], domOverlay: { root: $('arUI') } });
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');
    await renderer.xr.setSession(session);
    enterAR(session);
  } catch (e) { toast('Could not start AR: ' + e.message); }
};

function enterAR(session) {
  inAR = true; placed = false;
  studio.forEach(o => (o.visible = false));
  scene.background = null; scene.fog = null; controls.enabled = false;
  anchor.add(bot.root); bot.root.position.set(0, bot.ground || 0, 0); bot.root.rotation.set(0, 0, 0); bot.root.visible = false;
  catcher.visible = true;
  $('arUI').hidden = false; $('arHint').hidden = false; $('arHint').textContent = 'Move your phone slowly over the floor, then tap to place the robot';
  session.requestReferenceSpace('viewer').then(sp => session.requestHitTestSource({ space: sp })).then(h => (hitSource = h));
  session.addEventListener('select', placeRobot);
  session.addEventListener('end', exitAR);
}

const tmpP = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3();
function placeRobot() {
  if (placed || !reticle.visible) return;
  reticle.matrix.decompose(tmpP, tmpQ, tmpS);
  anchor.position.copy(tmpP);
  // turn the robot to face you
  const cam = renderer.xr.getCamera().getWorldPosition(new THREE.Vector3()).sub(tmpP);
  anchor.rotation.set(0, Math.atan2(-cam.z, cam.x), 0);
  bot.root.position.set(0, bot.ground || 0, 0); bot.root.rotation.set(0, 0, 0); bot.root.visible = true;
  placed = true; reticle.visible = false; $('arHint').hidden = true;
}
$('arMove').onclick = () => { placed = false; $('arHint').hidden = false; $('arHint').textContent = 'Tap the floor where the robot should go'; };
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
  $('arUI').hidden = true;
  resize();
}

// ---------- loop ----------
const clock = new THREE.Clock();
const follow = new THREE.Vector3();
function frame(time, xrFrame) {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  if (inAR) {
    if (xrFrame && hitSource && !placed) {
      const hits = xrFrame.getHitTestResults(hitSource);
      const pose = hits.length && hits[0].getPose(renderer.xr.getReferenceSpace());
      reticle.visible = !!pose;
      if (pose) reticle.matrix.fromArray(pose.transform.matrix);
    }
    if (bot) {
      bot.update(dt, t, renderer.xr.getCamera().getWorldPosition(new THREE.Vector3()));
      const p = bot.root.position, rr = Math.hypot(p.x, p.z);   // stay within ~1 m of where it was placed (keep floor height)
      if (rr > 1.0) { p.x /= rr; p.z /= rr; bot.root.rotation.y += dt * 1.5; }
    }
    key.position.copy(anchor.position).add(new THREE.Vector3(1.5, 4, 1.2)); key.target.position.copy(anchor.position);
    renderer.render(scene, camera);
    return;
  }
  if (bot) {
    bot.update(dt, t, camera.position);
    // keep the camera on the robot as it moves (and ease in after switching robots)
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
    // keep a wandering robot on the stage (keep floor height)
    const p = bot.root.position, rr = Math.hypot(p.x, p.z);
    if (rr > 2.4) { p.x *= 2.4 / rr; p.z *= 2.4 / rr; bot.root.rotation.y += dt * 1.5; }
  }
  controls.update();
  composer.render();
}
resize();
select(location.hash.slice(1) || 'agibot-d1-ultra');
renderer.setAnimationLoop(frame);
