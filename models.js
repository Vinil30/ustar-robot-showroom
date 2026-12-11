// Procedural 3D robots for the showroom. Units: metres, robots face +x, ground at y = 0.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------- materials & helpers ----------
export function makeMaterials(m) {
  return {
    shell: new THREE.MeshPhysicalMaterial({ color: m.body ?? 0xbcc0c4, roughness: m.rough ?? .72, metalness: m.metal ?? 0, clearcoat: m.clear ?? .1, clearcoatRoughness: m.ccr ?? .7, envMapIntensity: m.env ?? .45 }),
    dark: new THREE.MeshPhysicalMaterial({ color: m.dark ?? 0x25282d, roughness: .72, metalness: .18, clearcoat: .08, envMapIntensity: .4 }),
    joint: new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: .5, metalness: .8, envMapIntensity: .6 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xc3c8cf, roughness: .22, metalness: 1 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x101113, roughness: .95 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x05070b, roughness: .07, metalness: .4, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1 }),
    white: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .25, clearcoat: .6 }),
    glow: new THREE.MeshStandardMaterial({ color: m.accent ?? 0x1f8bff, emissive: m.accent ?? 0x1f8bff, emissiveIntensity: m.glowI ?? 2.4, toneMapped: false }),
  };
}

let LOD = 1;                          // 1 = full detail on screen; the AR export lowers it to keep the USDZ small
export const setLOD = x => { LOD = x; };
const seg = (n, min) => Math.max(min, Math.round(n * LOD));

function mesh(g, m) { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; }
const rb = (w, h, d, r, m) => mesh(new RoundedBoxGeometry(w, h, d, seg(5, 1), Math.min(r, Math.min(w, h, d) / 2 - 1e-4)), m);
const cyl = (rt, rbm, h, m, s = 40) => mesh(new THREE.CylinderGeometry(rt, rbm, h, seg(s, 8)), m);
const cap = (r, l, m) => mesh(new THREE.CapsuleGeometry(r, l, seg(8, 4), seg(24, 8)), m);
const sph = (r, m) => mesh(new THREE.SphereGeometry(r, seg(32, 10), seg(20, 6)), m);
const tor = (r, t, m) => mesh(new THREE.TorusGeometry(r, t, seg(12, 6), seg(64, 20)), m);
const act = (r, h, m) => { const c = cyl(r, r, h, m, 28); c.rotation.x = Math.PI / 2; return c; };   // joint disc, hinge axis z
const ell = (sx, sy, sz, m) => { const o = sph(1, m); o.scale.set(sx, sy, sz); return o; };          // smooth ellipsoid shell
const arc = (rt, rbm, h, a0, len, m) => mesh(new THREE.CylinderGeometry(rt, rbm, h, seg(36, 10), 1, true, a0, len), m);  // open armour shell (theta 0 = +z, pi/2 = +x)
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent?.add(g); return g; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Smoothly blends between actions: every action gives a pose (flat object of numbers), weights ease in/out.
class Blender {
  constructor(ids, cur) { this.w = Object.fromEntries(ids.map(i => [i, i === cur ? 1 : 0])); this.cur = cur; this.t0 = 0; }
  set(id, t) { if (id in this.w && id !== this.cur) { this.cur = id; this.t0 = t; } }
  step(dt) { const k = 1 - Math.exp(-dt * 5); for (const i in this.w) this.w[i] += ((i === this.cur ? 1 : 0) - this.w[i]) * k; }
  mix(poseFn) {
    const out = {}; let tot = 0;
    for (const id in this.w) {
      const wi = this.w[id]; if (wi < 1e-3) continue;
      const p = poseFn(id); tot += wi;
      for (const k in p) out[k] = (out[k] || 0) + p[k] * wi;
    }
    for (const k in out) out[k] /= tot;
    return out;
  }
}

// Moves the whole robot forward while it turns slowly, so it drives/walks in a circle and stops where it is.
function locomote(root, speed, turn, dt) {
  root.rotation.y += turn * dt;
  const a = root.rotation.y;
  root.position.x += Math.cos(a) * speed * dt;
  root.position.z -= Math.sin(a) * speed * dt;
}

// yaw of the camera seen from the robot (0 = straight ahead)
function lookYaw(root, cam) {
  const p = root.worldToLocal(cam.clone());
  return Math.atan2(-p.z, p.x);
}

// ---------- quadruped (AGIBOT D1 family) ----------
function buildQuadruped(M, o) {
  const S = o.scale ?? 1, L = 0.2, H0 = 0.30;
  const footR = o.wheels ? 0.055 : 0.026;
  const root = new THREE.Group(), inner = grp(root); inner.scale.setScalar(S);
  const body = grp(inner, 0, H0 + 0.02, 0);

  body.add(rb(0.58, 0.13, 0.24, 0.05, M.shell));
  body.add(at(rb(0.44, 0.03, 0.18, 0.012, M.dark), 0, 0.068, 0));
  body.add(at(rb(0.50, 0.05, 0.246, 0.02, M.dark), 0, -0.045, 0));
  for (const z of [-1, 1]) body.add(at(rb(0.24, 0.012, 0.006, 0.0029, M.glow), -0.03, 0.012, z * 0.121));
  body.add(at(rb(0.07, 0.10, 0.19, 0.03, M.dark), -0.30, 0, 0));                 // rear bumper
  for (const z of [-0.05, 0.05]) body.add(at(rb(0.012, 0.025, 0.03, 0.005, M.glow), -0.337, 0.02, z)); // tail lights
  body.add(at(rb(0.46, 0.012, 0.21, 0.005, M.dark), 0, 0.096, 0));                // top panel seam
  for (const z of [-0.123, 0.123]) body.add(at(rb(0.3, 0.06, 0.008, 0.003, M.dark), -0.01, -0.005, z)); // side vents
  if (!o.kit) {
    body.add(at(rb(0.17, 0.045, 0.14, 0.018, M.dark), 0.02, 0.088, 0));           // sensor module
    body.add(at(cyl(0.032, 0.036, 0.03, M.joint), 0.08, 0.125, 0));               // lidar mount
    body.add(at(cyl(0.028, 0.028, 0.012, M.glow), 0.08, 0.144, 0));               // lidar ring
  }

  const head = grp(body, 0.31, 0.01, 0);
  head.add(rb(0.11, 0.115, 0.205, 0.04, M.dark));
  head.add(at(rb(0.02, 0.075, 0.16, 0.009, M.glass), 0.05, 0, 0));
  for (const z of [-0.04, 0.04]) head.add(at(rb(0.008, 0.016, 0.03, 0.0035, M.glow), 0.061, 0.014, z));
  const lens = cyl(0.016, 0.016, 0.01, M.glass); lens.rotation.z = Math.PI / 2; head.add(at(lens, 0.061, -0.022, 0));
  head.add(at(rb(0.028, 0.05, 0.17, 0.012, M.dark), 0.056, 0.038, 0));            // sensor brow
  for (const z of [-0.05, 0.05]) { const c = cyl(0.013, 0.013, 0.012, M.glass); c.rotation.z = Math.PI / 2; head.add(at(c, 0.064, 0.038, z)); } // cameras

  if (o.kit) {                                                                    // top-mount kit with lidar
    body.add(at(rb(0.28, 0.06, 0.16, 0.015, M.dark), -0.03, 0.11, 0));
    body.add(at(cyl(0.038, 0.044, 0.055, M.joint), 0.07, 0.168, 0));
    body.add(at(cyl(0.032, 0.032, 0.012, M.glow), 0.07, 0.2, 0));
  }
  if (o.handle) for (const z of [-0.07, 0.07]) {
    const h = cap(0.01, 0.16, M.metal); h.rotation.z = Math.PI / 2; body.add(at(h, -0.17, 0.12, z));
    body.add(at(cyl(0.01, 0.01, 0.04, M.metal), -0.26, 0.1, z)); body.add(at(cyl(0.01, 0.01, 0.04, M.metal), -0.08, 0.1, z));
  }

  const legs = [];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const hip = grp(body, sx * 0.21, -0.02, sz * 0.125);
    const m = cyl(0.046, 0.046, 0.075, M.joint); m.rotation.x = Math.PI / 2; hip.add(m);
    hip.add(at(rb(0.085, 0.11, 0.072, 0.03, M.shell), 0, 0.005, sz * 0.02));         // hip actuator housing
    const thigh = grp(hip, 0, 0, sz * 0.055);
    thigh.add(at(rb(0.065, L + 0.03, 0.045, 0.022, M.shell), 0, -L / 2 + 0.01, 0));
    thigh.add(at(rb(0.02, L - 0.03, 0.048, 0.006, M.dark), 0.03, -L / 2 + 0.01, 0)); // thigh seam
    const km = cyl(0.03, 0.03, 0.052, M.joint); km.rotation.x = Math.PI / 2; thigh.add(at(km, 0, -L, 0));
    thigh.add(at(rb(0.055, 0.055, 0.056, 0.02, M.shell), 0, -L, 0));                 // knee housing
    const calf = grp(thigh, 0, -L, 0);
    calf.add(at(cap(0.017, L - 0.04, M.dark), 0, -L / 2, 0));
    calf.add(at(rb(0.022, L - 0.06, 0.028, 0.008, M.dark), 0.018, -L / 2, 0));       // shin guard
    if (o.wheels) {
      const w = cyl(footR, footR, 0.04, M.rubber); w.rotation.x = Math.PI / 2;
      const hub = cyl(0.03, 0.03, 0.044, M.metal); hub.rotation.x = Math.PI / 2;
      const wg = grp(calf, 0, -L, sz * 0.03); wg.add(w, hub); legs.push({ hip, thigh, calf, sx, sz, wheel: wg });
    } else {
      calf.add(at(sph(footR, M.rubber), 0, -L, 0)); legs.push({ hip, thigh, calf, sx, sz });
    }
  }

  const ids = ['idle', 'walk', 'sit', 'wave', 'dance'];
  const B = new Blender(ids, 'idle');
  const rest = l => ({ x: l.sx * 0.21, y: footR });
  const pose = (id, t) => {
    const p = { bx: 0, by: H0 + 0.02, pitch: 0, roll: 0, yaw: 0, hy: 0, hp: 0 };
    legs.forEach((l, i) => { const r = rest(l); p['fx' + i] = r.x; p['fy' + i] = r.y; });
    if (id === 'idle') { p.by += 0.005 * Math.sin(t * 1.7); p.hp = 0.05 * Math.sin(t * 0.7); }
    if (id === 'walk') {
      const ph = t * 2 * Math.PI * 1.9;
      legs.forEach((l, i) => {
        const a = ph + (l.sx * l.sz > 0 ? 0 : Math.PI);
        p['fx' + i] += -0.065 * Math.cos(a); p['fy' + i] += 0.055 * Math.max(0, Math.sin(a));
      });
      p.by += 0.006 * Math.cos(2 * ph); p.pitch = -0.03;
    }
    if (id === 'sit') { p.by = 0.24; p.bx = -0.05; p.pitch = 0.45; p.hp = -0.3; legs.forEach((l, i) => { if (l.sx < 0) p['fx' + i] -= 0.02; }); }
    if (id === 'wave') {
      p.bx = -0.04; p.pitch = 0.14; p.roll = -0.06; p.hp = -0.2;
      const i = legs.findIndex(l => l.sx > 0 && l.sz > 0);
      p['fx' + i] = 0.39; p['fy' + i] = H0 + 0.04 + 0.05 * Math.sin(t * 9);
    }
    if (id === 'dance') {
      const b = t * Math.PI * 2 * 1.1;
      p.by += 0.035 * Math.sin(2 * b); p.roll = 0.16 * Math.sin(b); p.yaw = 0.18 * Math.sin(b * 0.5);
      p.hp = 0.15 * Math.sin(2 * b); p.pitch = 0.06 * Math.sin(2 * b + 1);
    }
    return p;
  };

  const tmp = new THREE.Vector3(), inv = new THREE.Matrix4();
  let wheelSpin = 0;
  return {
    root, height: 0.55 * S, actions: [['idle', 'Stand'], ['walk', 'Walk'], ['sit', 'Sit'], ['wave', 'Shake paw'], ['dance', 'Dance']],
    setAction: id => B.set(id, 0),
    update(dt, t, cam) {
      B.step(dt);
      const p = B.mix(id => pose(id, t));
      body.position.set(p.bx, p.by, 0);
      body.rotation.set(p.roll, p.yaw, p.pitch, 'YZX');
      const look = clamp(lookYaw(root, cam), -0.6, 0.6) * (B.w.idle + B.w.wave);
      head.rotation.set(0, look, p.hp);
      body.updateMatrix(); inv.copy(body.matrix).invert();
      legs.forEach((l, i) => {
        tmp.set(p['fx' + i], p['fy' + i], l.sz * 0.18).applyMatrix4(inv).sub(l.hip.position);
        const d = clamp(Math.hypot(tmp.x, tmp.y), 0.05, 2 * L * 0.999);
        const phi = Math.atan2(tmp.x, -tmp.y), a = Math.acos(d / (2 * L));
        l.thigh.rotation.z = phi - a; l.calf.rotation.z = 2 * a;
        if (l.wheel) l.wheel.rotation.z = -wheelSpin;
      });
      if (o.wheels) wheelSpin += dt * 8 * B.w.walk;
      locomote(root, 0.45 * S * B.w.walk, 0.38 * B.w.walk, dt);
    },
  };
}

// ---------- humanoid upper body (shared by humanoids and wheeled robots) ----------
function upperBody(M, parent, armLen = 1) {
  const chest = grp(parent);
  chest.add(at(rb(0.22, 0.14, 0.30, 0.06, M.dark), 0, 0.07, 0));                   // waist
  chest.add(at(rb(0.27, 0.30, 0.42, 0.1, M.shell), 0, 0.29, 0));                   // chest shell
  chest.add(at(rb(0.2, 0.05, 0.42, 0.02, M.dark), 0, 0.46, 0));                    // collar
  for (const z of [-0.19, 0.19]) chest.add(at(rb(0.09, 0.32, 0.05, 0.02, M.dark), 0, 0.3, z));   // side panels
  chest.add(at(rb(0.03, 0.15, 0.2, 0.012, M.glass), 0.136, 0.31, 0));              // chest panel
  chest.add(at(rb(0.008, 0.012, 0.13, 0.004, M.glow), 0.153, 0.36, 0));
  chest.add(at(rb(0.09, 0.26, 0.3, 0.035, M.dark), -0.16, 0.3, 0));                // backpack
  const neck = grp(chest, 0, 0.45, 0);
  neck.add(act(0.05, 0.1, M.joint));
  neck.add(at(cyl(0.038, 0.044, 0.06, M.dark), 0, 0.04, 0));
  const head = grp(neck, 0, 0.09, 0);
  head.add(at(rb(0.2, 0.22, 0.2, 0.085, M.shell), 0, 0.1, 0));                     // helmet
  head.add(at(rb(0.055, 0.12, 0.215, 0.03, M.glass), 0.1, 0.11, 0));               // visor
  for (const z of [-0.05, 0.05]) head.add(at(rb(0.012, 0.03, 0.055, 0.005, M.glow), 0.132, 0.12, z));   // eyes
  head.add(at(rb(0.03, 0.012, 0.215, 0.004, M.dark), 0.12, 0.185, 0));             // brow
  head.add(at(rb(0.055, 0.03, 0.1, 0.012, M.dark), 0.1, 0.02, 0));                 // chin sensor
  for (const s of [-1, 1]) {
    const e = cyl(0.04, 0.04, 0.035, M.joint); e.rotation.x = Math.PI / 2; head.add(at(e, 0, 0.1, s * 0.1));
    head.add(at(tor(0.028, 0.005, M.glow), 0, 0.1, s * 0.118));
  }
  const arms = {};
  for (const s of [-1, 1]) {                                                        // +1 = right (+z), -1 = left
    const sh = grp(chest, 0, 0.38, s * 0.24);
    sh.add(sph(0.072, M.joint));
    sh.add(at(act(0.076, 0.1, M.joint), 0, 0, s * 0.03));                           // shoulder actuator
    sh.add(at(rb(0.14, 0.13, 0.13, 0.055, M.shell), 0, 0.03, s * 0.02));            // pauldron
    sh.add(at(rb(0.092, 0.26 * armLen, 0.092, 0.04, M.shell), 0, -0.15 * armLen, 0));
    sh.add(at(rb(0.098, 0.025, 0.098, 0.008, M.dark), 0, -0.05 * armLen, 0));       // arm seam
    const el = grp(sh, 0, -0.29 * armLen, 0);
    el.add(act(0.052, 0.095, M.joint));                                             // elbow actuator
    el.add(at(rb(0.072, 0.23 * armLen, 0.078, 0.03, M.dark), 0, -0.13 * armLen, 0));
    el.add(at(rb(0.086, 0.1, 0.09, 0.034, M.shell), 0, -0.07, 0));
    const hand = grp(el, 0, -0.27 * armLen, 0);
    hand.add(at(cyl(0.036, 0.036, 0.028, M.joint), 0, 0.01, 0));                    // wrist
    hand.add(at(rb(0.072, 0.075, 0.034, 0.014, M.dark), 0, -0.04, 0));
    for (let f = 0; f < 4; f++) hand.add(at(rb(0.014, 0.058, 0.018, 0.006, M.joint), -0.024 + f * 0.016, -0.1, 0));
    hand.add(at(rb(0.016, 0.044, 0.018, 0.006, M.joint), 0.038, -0.055, -s * 0.012));
    arms[s] = { sh, el, hand };
  }
  return { chest, neck, head, arms };
}

function setArm(a, p, s) {
  const k = s > 0 ? 'R' : 'L';
  a.sh.rotation.set(p['shX' + k] ?? 0, 0, p['shZ' + k] ?? 0);
  a.el.rotation.set(p['elX' + k] ?? 0, 0, p['elZ' + k] ?? 0);
}

// Photoreal detailing for the A2: the AGIBOT wordmark and the blue arch light across the chest, as on the real product.
function brandA2(M, chest) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96;
  const g = cv.getContext('2d');
  g.fillStyle = '#3b4048'; g.font = '400 64px Arial, sans-serif'; g.textBaseline = 'middle';
  const word = [...'AGIBOT'], gap = 34, widths = word.map(c => g.measureText(c).width);
  let x = (cv.width - widths.reduce((a, b) => a + b, 0) - gap * (word.length - 1)) / 2;
  word.forEach((c, i) => { g.fillText(c, x, 50); x += widths[i] + gap; });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.125, 0.0234), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
  mark.position.set(0.1315, 0.44, 0); mark.rotation.y = Math.PI / 2;
  chest.add(mark);
  const arch = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.131, 0.293, -0.105), new THREE.Vector3(0.134, 0.355, -0.065), new THREE.Vector3(0.134, 0.376, 0),
    new THREE.Vector3(0.134, 0.355, 0.065), new THREE.Vector3(0.131, 0.293, 0.105),
  ]);
  chest.add(new THREE.Mesh(new THREE.TubeGeometry(arch, 40, 0.0035, 8, false), M.glow));
}

// ---------- humanoid (AGIBOT A2 / X2) ----------
function buildHumanoid(M, o) {
  const S = o.scale ?? 1;
  const root = new THREE.Group(), inner = grp(root); inner.scale.setScalar(S);
  const hips = grp(inner, 0, 0.93, 0);
  hips.add(rb(0.23, 0.14, 0.34, 0.05, M.dark));
  hips.add(at(rb(0.2, 0.05, 0.3, 0.02, M.shell), 0, 0.06, 0));                      // pelvis cap
  const spine = grp(hips, 0, 0.06, 0);
  const U = upperBody(M, spine);
  const legs = {};
  for (const s of [-1, 1]) {
    const hp = grp(hips, 0, -0.05, s * 0.1);
    hp.add(sph(0.072, M.joint));
    hp.add(at(act(0.07, 0.1, M.joint), 0, 0, s * 0.03));                            // hip actuator
    hp.add(at(rb(0.15, 0.34, 0.15, 0.06, M.shell), 0, -0.2, 0));                    // thigh
    hp.add(at(rb(0.155, 0.025, 0.155, 0.01, M.dark), 0, -0.11, 0));                 // thigh seam
    const kn = grp(hp, 0, -0.42, 0);
    kn.add(act(0.058, 0.12, M.joint));                                              // knee actuator
    kn.add(at(rb(0.12, 0.34, 0.12, 0.05, M.shell), 0, -0.2, 0));                    // shin
    kn.add(at(rb(0.035, 0.26, 0.09, 0.012, M.dark), 0.055, -0.2, 0));               // shin guard
    const an = grp(kn, 0, -0.41, 0);
    an.add(act(0.045, 0.09, M.joint));                                              // ankle
    an.add(at(rb(0.11, 0.05, 0.12, 0.02, M.dark), 0, -0.02, 0));                    // ankle block
    an.add(at(rb(0.25, 0.05, 0.12, 0.02, M.shell), 0.05, -0.05, 0));                // foot
    an.add(at(rb(0.08, 0.035, 0.11, 0.012, M.dark), 0.17, -0.058, 0));              // toe
    legs[s] = { hp, kn, an };
  }

  const ids = ['idle', 'walk', 'wave', 'bow', 'dance'];
  const B = new Blender(ids, 'idle');
  const pose = (id, t) => {
    const p = { hy: 0.93, shXL: 0.12, shXR: -0.12, elZL: 0.15, elZR: 0.15 };
    if (id === 'idle') { p.hy += 0.004 * Math.sin(t * 1.6); p.hipX = 0.02 * Math.sin(t * 0.5); p.spX = -p.hipX; }
    if (id === 'walk') {
      const w = t * 2 * Math.PI * 0.95, s = Math.sin(w), c = Math.cos(w);
      p.thZL = 0.42 * s; p.thZR = -0.42 * s;
      p.knZL = -0.75 * Math.max(0, c); p.knZR = -0.75 * Math.max(0, -c);
      p.anZL = -(p.thZL + p.knZL) * 0.8; p.anZR = -(p.thZR + p.knZR) * 0.8;
      p.shZL = -0.38 * s; p.shZR = 0.38 * s; p.elZL = 0.35; p.elZR = 0.35;
      p.hy = 0.92 - 0.02 * Math.abs(c); p.spY = 0.08 * s; p.hipX = 0.04 * s;
    }
    if (id === 'wave') {
      p.shXR = -1.45; p.elXR = -1.15 + 0.38 * Math.sin(t * 8); p.elZR = 0.2;
      p.spX = 0.05; p.headZ = 0.12; p.headX = -0.1;
    }
    if (id === 'bow') {
      p.spZ = -0.55; p.headZ = -0.2; p.hy = 0.91; p.knZL = p.knZR = -0.12; p.thZL = p.thZR = 0.08;
      p.shZL = p.shZR = 0.45; p.elZL = p.elZR = 0.9; p.shXL = 0.35; p.shXR = -0.35;
    }
    if (id === 'dance') {
      const b = t * Math.PI * 2 * 1.05, s = Math.sin(b);
      p.hy = 0.92 + 0.025 * Math.sin(2 * b); p.knZL = p.knZR = -0.22 - 0.2 * Math.max(0, Math.sin(2 * b));
      p.thZL = p.thZR = 0.12; p.anZL = p.anZR = 0.1;
      p.spY = 0.35 * s; p.hipX = 0.06 * s; p.headZ = 0.12 * Math.sin(2 * b);
      p.shXL = 0.9 + 0.6 * s; p.shXR = -(0.9 - 0.6 * s); p.elZL = p.elZR = 1.2; p.shZL = 0.4; p.shZR = 0.4;
    }
    return p;
  };

  return {
    root, height: 1.78 * S, actions: [['idle', 'Stand'], ['walk', 'Walk'], ['wave', 'Wave'], ['bow', 'Bow'], ['dance', 'Dance']],
    setAction: id => B.set(id, 0),
    update(dt, t, cam) {
      B.step(dt);
      const p = B.mix(id => pose(id, t));
      hips.position.y = p.hy; hips.rotation.x = p.hipX ?? 0;
      spine.rotation.set(p.spX ?? 0, p.spY ?? 0, p.spZ ?? 0);
      const look = clamp(lookYaw(root, cam), -0.7, 0.7) * (B.w.idle + B.w.wave);
      U.head.rotation.set(p.headX ?? 0, look, p.headZ ?? 0);
      for (const s of [-1, 1]) {
        const k = s > 0 ? 'R' : 'L', g = legs[s];
        g.hp.rotation.set(0, 0, p['thZ' + k] ?? 0); g.kn.rotation.z = p['knZ' + k] ?? 0; g.an.rotation.z = p['anZ' + k] ?? 0;
        setArm(U.arms[s], p, s);
      }
      locomote(root, 0.55 * S * B.w.walk, 0.38 * B.w.walk, dt);
    },
  };
}

// ---------- photoreal humanoid (AGIBOT A2 Ultra) — built at real size, proportions measured from the product photo ----------
function buildA2(M, o) {
  const S = o.scale ?? 1, H0 = 0.86;                                         // hip height in metres
  const sat = new THREE.MeshPhysicalMaterial({ color: 0x25282e, roughness: 0.42, metalness: 0.25, clearcoat: 0.45, clearcoatRoughness: 0.35, envMapIntensity: 0.7 });
  const gloss = new THREE.MeshPhysicalMaterial({ color: 0x2b2e34, roughness: 0.3, metalness: 0.3, clearcoat: 0.85, clearcoatRoughness: 0.18, envMapIntensity: 0.95 });
  const plate = M.shell.clone(); plate.side = THREE.DoubleSide;               // open white armour plates
  const root = new THREE.Group(), inner = grp(root); inner.scale.setScalar(S);
  const hips = grp(inner, 0, H0, 0);
  hips.add(at(rb(0.18, 0.12, 0.2, 0.04, sat), -0.01, 0.01, 0));               // pelvis
  hips.add(at(rb(0.06, 0.035, 0.12, 0.01, M.joint), 0, -0.055, 0));          // crotch bracket

  const spine = grp(hips, 0, 0.06, 0);
  const chest = grp(spine);
  const ab = cyl(0.118, 0.1, 0.25, sat, 32); ab.scale.set(0.85, 1, 1); chest.add(at(ab, -0.01, 0.1, 0));   // tall tapered black abdomen
  for (const z of [-0.045, -0.015, 0.015, 0.045]) chest.add(at(rb(0.003, 0.005, 0.022, 0.0015, M.joint), -0.0085 + 0.85 * Math.sqrt(0.1126 ** 2 - z * z), 0.15, z));
  chest.add(at(rb(0.004, 0.014, 0.06, 0.002, M.glass), 0.078, 0.015, 0));     // lower sensor slot
  chest.add(at(rb(0.24, 0.32, 0.31, 0.085, M.shell), 0.01, 0.36, 0));         // white chest shell
  chest.add(at(rb(0.21, 0.05, 0.17, 0.018, sat), 0.005, 0.525, 0));           // dark collar yoke
  for (const z of [-0.05, 0, 0.05]) { const d = cyl(0.008, 0.008, 0.005, M.glass, 16); d.rotation.z = Math.PI / 2; chest.add(at(d, 0.112, 0.525, z)); }
  for (const s of [-1, 1]) {
    chest.add(at(rb(0.07, 0.09, 0.008, 0.003, M.joint), 0.01, 0.34, s * 0.153));     // side vent
    chest.add(at(rb(0.1, 0.12, 0.05, 0.022, sat), 0, 0.445, s * 0.155));            // shoulder joint housing
    chest.add(at(rb(0.006, 0.065, 0.014, 0.003, M.glow), 0.052, 0.445, s * 0.15));  // blue shoulder light
  }
  brandA2(M, chest);

  const neck = grp(chest, 0, 0.55, 0);
  neck.add(at(cyl(0.026, 0.03, 0.065, M.joint), 0, 0.0275, 0));
  for (const z of [-0.028, 0.028]) neck.add(at(cyl(0.0065, 0.0065, 0.065, M.dark, 10), 0.012, 0.0275, z));
  neck.add(at(sph(0.017, M.glass), 0.032, 0.02, 0));                          // neck camera
  const head = grp(neck, 0, 0.06, 0);
  head.add(at(rb(0.19, 0.19, 0.155, 0.072, gloss), -0.005, 0.095, 0));        // one-piece glossy egg-shaped helmet
  const sa = -1.05, nx = -Math.sin(sa), ny = Math.cos(sa);                    // slanted blue "ear" light stripes
  for (const s of [-1, 1]) [0.035, 0.055, 0.07, 0.075, 0.07, 0.055, 0.035].forEach((len, i) => {
    const k = (i - 3) * 0.012, st = rb(len, 0.0045, 0.004, 0.0015, M.glow);
    st.rotation.z = sa; head.add(at(st, -0.018 + nx * k, 0.1 + ny * k, s * 0.0805));
  });

  const arms = {};
  for (const s of [-1, 1]) {
    const sh = grp(chest, 0, 0.445, s * 0.2);
    sh.add(at(ell(0.06, 0.06, 0.058, M.shell), 0, 0, s * 0.003));            // shoulder cap
    sh.add(at(cyl(0.06, 0.052, 0.19, M.shell, 24), 0, -0.105, 0));           // upper arm
    sh.add(at(cyl(0.051, 0.051, 0.014, M.dark, 24), 0, -0.205, 0));          // seam
    const el = grp(sh, 0, -0.235, 0);
    el.add(at(rb(0.09, 0.08, 0.085, 0.03, sat), -0.005, 0, 0));               // bulky elbow block
    const ej = cyl(0.036, 0.036, 0.095, M.joint, 20); ej.rotation.x = Math.PI / 2; el.add(ej);
    el.add(at(cyl(0.048, 0.041, 0.17, M.shell, 24), 0, -0.125, 0));          // white forearm
    el.add(at(cyl(0.033, 0.03, 0.03, M.dark, 18), 0, -0.225, 0));            // wrist
    const hand = grp(el, 0, -0.245, 0);
    hand.add(at(rb(0.075, 0.085, 0.034, 0.014, M.dark), 0, -0.045, 0));
    for (let f = 0; f < 4; f++) hand.add(at(rb(0.014, 0.062, 0.017, 0.006, M.joint), -0.024 + f * 0.016, -0.118, 0));
    hand.add(at(rb(0.016, 0.048, 0.017, 0.006, M.joint), 0.042, -0.06, -s * 0.012));
    arms[s] = { sh, el, hand };
  }

  const legs = {};
  for (const s of [-1, 1]) {
    const hp = grp(hips, 0, -0.02, s * 0.1);
    for (let i = 0; i < 8; i++) {                                               // ribbed hip actuator, exposed above the thigh
      const r = cyl(i % 2 ? 0.066 : 0.062, i % 2 ? 0.066 : 0.062, 0.0125, i % 2 ? sat : M.joint, 28);
      r.rotation.x = Math.PI / 2; hp.add(at(r, 0.005, 0, (i - 3.5) * 0.0125));
    }
    hp.add(at(cyl(0.064, 0.05, 0.31, sat, 24), 0, -0.17, 0));                                        // dark thigh frame
    const tc = Math.PI / 2 - s * 0.6;                                                                // plate biased to the front-outer side,
    hp.add(at(arc(0.077, 0.056, 0.25, tc - 1.6, 3.2, plate), 0.006, -0.195, 0));                     // leaving a dark inner edge (white thigh plate)
    hp.add(at(arc(0.079, 0.077, 0.13, (s > 0 ? 0 : Math.PI) - 0.95, 1.9, plate), 0.006, -0.03, 0));  // plate rises up the outer hip
    const kn = grp(hp, 0, -0.335, 0);
    const kj = cyl(0.047, 0.047, 0.1, sat, 24); kj.rotation.x = Math.PI / 2; kn.add(at(kj, -0.008, 0, 0));
    kn.add(at(cyl(0.05, 0.036, 0.3, sat, 24), -0.005, -0.18, 0));                                   // dark shin frame
    kn.add(at(arc(0.068, 0.049, 0.28, Math.PI / 2 - 2.2, 4.4, plate), 0.012, -0.17, 0));             // white shin plate, open at the calf
    kn.add(at(ell(0.058, 0.04, 0.064, M.shell), 0.012, -0.035, 0));                // rounded shin top
    kn.add(at(rb(0.05, 0.11, 0.07, 0.02, sat), -0.04, -0.3, 0));                   // calf motor
    for (const z of [-0.025, 0.025]) kn.add(at(cyl(0.006, 0.006, 0.22, M.dark, 10), -0.072, -0.25, z));  // ankle push-rods
    kn.add(at(rb(0.04, 0.02, 0.07, 0.006, M.dark), -0.06, -0.14, 0));              // rod bracket
    const an = grp(kn, 0, -0.38, 0);
    an.add(at(rb(0.06, 0.07, 0.08, 0.015, M.dark), 0, -0.015, 0));                // ankle bracket
    an.add(at(rb(0.05, 0.015, 0.06, 0.005, M.dark), -0.045, 0.005, 0));           // push-rod lever
    const aj = cyl(0.025, 0.025, 0.09, M.joint, 16); aj.rotation.x = Math.PI / 2; an.add(aj);
    an.add(at(rb(0.2, 0.065, 0.105, 0.03, sat), 0.03, -0.075, 0));                // shoe upper
    an.add(at(ell(0.055, 0.032, 0.05, sat), 0.125, -0.085, 0));                   // rounded toe
    an.add(at(rb(0.245, 0.022, 0.112, 0.009, M.rubber), 0.04, -0.114, 0));        // sole
    legs[s] = { hp, kn, an };
  }

  const ids = ['idle', 'walk', 'wave', 'bow', 'dance'];
  const B = new Blender(ids, 'idle');
  const pose = (id, t) => {
    const p = { shXL: 0.12, shXR: -0.12, elZL: 0.15, elZR: 0.15 };
    if (id === 'idle') { p.hy = H0 + 0.004 * Math.sin(t * 1.6); p.hipX = 0.02 * Math.sin(t * 0.5); p.spX = -p.hipX; }
    if (id === 'walk') {
      const w = t * 2 * Math.PI * 0.95, s = Math.sin(w), c = Math.cos(w);
      p.thZL = 0.42 * s; p.thZR = -0.42 * s;
      p.knZL = -0.75 * Math.max(0, c); p.knZR = -0.75 * Math.max(0, -c);
      p.anZL = -(p.thZL + p.knZL) * 0.8; p.anZR = -(p.thZR + p.knZR) * 0.8;
      p.shZL = -0.38 * s; p.shZR = 0.38 * s; p.elZL = 0.35; p.elZR = 0.35;
      p.hy = H0 - 0.01 - 0.02 * Math.abs(c); p.spY = 0.08 * s; p.hipX = 0.04 * s;
    }
    if (id === 'wave') { p.shXR = -1.45; p.elXR = -1.15 + 0.38 * Math.sin(t * 8); p.elZR = 0.2; p.spX = 0.05; p.headZ = 0.12; p.headX = -0.1; }
    if (id === 'bow') {
      p.spZ = -0.55; p.headZ = -0.2; p.hy = H0 - 0.02; p.knZL = p.knZR = -0.12; p.thZL = p.thZR = 0.08;
      p.shZL = p.shZR = 0.45; p.elZL = p.elZR = 0.9; p.shXL = 0.35; p.shXR = -0.35;
    }
    if (id === 'dance') {
      const b = t * Math.PI * 2 * 1.05, s = Math.sin(b);
      p.hy = H0 - 0.01 + 0.025 * Math.sin(2 * b); p.knZL = p.knZR = -0.22 - 0.2 * Math.max(0, Math.sin(2 * b));
      p.thZL = p.thZR = 0.12; p.anZL = p.anZR = 0.1;
      p.spY = 0.35 * s; p.hipX = 0.06 * s; p.headZ = 0.12 * Math.sin(2 * b);
      p.shXL = 0.9 + 0.6 * s; p.shXR = -(0.9 - 0.6 * s); p.elZL = p.elZR = 1.2; p.shZL = 0.4; p.shZR = 0.4;
    }
    return p;
  };
  return {
    root, height: 1.7 * S, actions: [['idle', 'Stand'], ['walk', 'Walk'], ['wave', 'Wave'], ['bow', 'Bow'], ['dance', 'Dance']],
    setAction: id => B.set(id, 0),
    update(dt, t, cam) {
      B.step(dt);
      const p = B.mix(id => pose(id, t));
      hips.position.y = p.hy ?? H0; hips.rotation.x = p.hipX ?? 0;
      spine.rotation.set(p.spX ?? 0, p.spY ?? 0, p.spZ ?? 0);
      const look = clamp(lookYaw(root, cam), -0.7, 0.7) * (B.w.idle + B.w.wave);
      head.rotation.set(p.headX ?? 0, look, p.headZ ?? 0);
      for (const s of [-1, 1]) {
        const k = s > 0 ? 'R' : 'L', g = legs[s];
        g.hp.rotation.set(0, 0, p['thZ' + k] ?? 0); g.kn.rotation.z = p['knZ' + k] ?? 0; g.an.rotation.z = p['anZ' + k] ?? 0;
        setArm(arms[s], p, s);
      }
      locomote(root, 0.55 * S * B.w.walk, 0.38 * B.w.walk, dt);
    },
  };
}

// ---------- wheeled dual-arm (AGIBOT A2-W / G2) ----------
function buildWheeled(M, o) {
  const root = new THREE.Group();
  const base = grp(root, 0, 0, 0);
  base.add(at(rb(0.62, 0.24, 0.52, 0.07, M.dark), 0, 0.2, 0));
  base.add(at(rb(0.64, 0.05, 0.54, 0.02, M.shell), 0, 0.335, 0));
  base.add(at(rb(0.01, 0.02, 0.36, 0.0049, M.glow), 0.311, 0.24, 0));
  const glass = rb(0.02, 0.06, 0.16, 0.009, M.glass); base.add(at(glass, 0.31, 0.17, 0));
  const wheels = [];
  for (const s of [-1, 1]) {
    const w = grp(base, 0, 0.11, s * 0.28);
    const t = cyl(0.11, 0.11, 0.06, M.rubber); t.rotation.x = Math.PI / 2; w.add(t);
    const h = cyl(0.06, 0.06, 0.064, M.metal); h.rotation.x = Math.PI / 2; w.add(h);
    wheels.push(w);
  }
  for (const x of [-0.24, 0.24]) base.add(at(sph(0.04, M.rubber), x, 0.04, 0));
  const column = rb(0.13, 0.5, 0.15, 0.03, M.metal); base.add(at(column, -0.05, 0.6, 0));
  const lift = grp(base, -0.05, 0.86, 0);
  const U = upperBody(M, lift, 1.15);

  // a tote the arms pick up during "Pick & place"
  const tote = new THREE.Group();
  tote.add(at(rb(0.3, 0.14, 0.24, 0.02, new THREE.MeshPhysicalMaterial({ color: 0x2f6fd6, roughness: .5, clearcoat: .3 })), 0, 0, 0));
  tote.visible = false; root.add(tote);

  const ids = ['idle', 'drive', 'pick'];
  const B = new Blender(ids, 'idle');
  let spin = 0;
  const pose = (id, t) => {
    const p = { lift: 0.86, shXL: 0.1, shXR: -0.1, elZL: 0.25, elZR: 0.25 };
    if (id === 'idle') { p.lift += 0.004 * Math.sin(t * 1.5); }
    if (id === 'drive') { p.elZL = p.elZR = 0.9; p.shZL = p.shZR = 0.2; }
    if (id === 'pick') {
      const c = ((t - B.t0) % 6) / 6;                                               // 6 s cycle
      const down = c < 0.5 ? Math.sin(Math.min(1, c / 0.25) * Math.PI / 2) : Math.sin(Math.max(0, (0.75 - c) / 0.25) * Math.PI / 2);
      const turn = c < 0.3 ? 0 : c < 0.5 ? (c - 0.3) / 0.2 : c < 0.8 ? 1 : 1 - (c - 0.8) / 0.2;
      p.lift = 0.86 - 0.22 * down;
      p.spY = 1.2 * Math.sin(turn * Math.PI / 2);
      p.spZ = -0.25 * down;
      p.shZL = p.shZR = 0.6 + 0.5 * down; p.elZL = p.elZR = 0.6 - 0.25 * down;
      p.shXL = 0.32; p.shXR = -0.32; p.carry = c > 0.22 && c < 0.6 ? 1 : 0;
    }
    return p;
  };
  return {
    root, height: 1.6, actions: [['idle', 'Ready'], ['drive', 'Drive'], ['pick', 'Pick & place']],
    setAction: id => B.set(id, root.userData.t ?? 0),
    update(dt, t, cam) {
      root.userData.t = t;
      B.step(dt);
      const p = B.mix(id => pose(id, t));
      lift.position.y = p.lift; column.scale.y = 0.6 + (p.lift - 0.64) / 0.55;
      column.position.y = 0.35 + (lift.position.y - 0.35) / 2;
      U.chest.rotation.set(0, p.spY ?? 0, p.spZ ?? 0);
      U.head.rotation.y = clamp(lookYaw(root, cam), -0.7, 0.7) * B.w.idle;
      for (const s of [-1, 1]) setArm(U.arms[s], p, s);
      // tote follows the hands while carried
      tote.visible = (p.carry ?? 0) > 0.5 && B.w.pick > 0.5;
      if (tote.visible) {
        const a = U.arms[1].hand.getWorldPosition(new THREE.Vector3()), b = U.arms[-1].hand.getWorldPosition(new THREE.Vector3());
        root.worldToLocal(a.add(b).multiplyScalar(0.5)); tote.position.copy(a).add(new THREE.Vector3(0, -0.1, 0));
        tote.rotation.y = p.spY ?? 0;
      }
      spin += dt * 4.5 * B.w.drive; wheels.forEach(w => (w.rotation.z = -spin));
      locomote(root, 0.5 * B.w.drive, 0.4 * B.w.drive, dt);
    },
  };
}

// ---------- delivery robot (BellaBot Pro) ----------
function buildDelivery(M, o) {
  const root = new THREE.Group();
  root.add(at(cyl(0.27, 0.285, 0.2, M.shell, 64), 0, 0.14, 0));
  root.add(at(cyl(0.29, 0.29, 0.05, M.dark, 64), 0, 0.045, 0));
  const ring = tor(0.287, 0.006, M.glow); ring.rotation.x = Math.PI / 2; root.add(at(ring, 0, 0.072, 0));
  root.add(at(cyl(0.24, 0.27, 0.1, M.shell, 64), 0, 0.29, 0));
  root.add(at(rb(0.09, 0.82, 0.34, 0.04, M.shell), -0.2, 0.72, 0));                   // back spine
  root.add(at(cyl(0.3, 0.315, 0.05, M.dark, 64), 0, 0.02, 0));                        // base skirt
  root.add(at(cyl(0.25, 0.25, 0.03, M.dark, 64), 0.02, 0.2, 0));                      // tray collar
  const trays = [];
  for (const y of [0.42, 0.66, 0.9]) {
    root.add(at(cyl(0.24, 0.24, 0.022, M.dark, 64), 0.02, y, 0));
    const rim = tor(0.24, 0.005, M.glow); rim.rotation.x = Math.PI / 2; root.add(at(rim, 0.02, y + 0.012, 0)); trays.push(rim);
  }
  // a little food on the trays
  const plate = (x, y, z) => { root.add(at(cyl(0.085, 0.06, 0.018, M.white), x, y + 0.02, z)); };
  plate(0.05, 0.42, -0.08); plate(0.07, 0.42, 0.1); plate(0.04, 0.66, 0);
  root.add(at(cyl(0.035, 0.03, 0.09, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.9, roughness: 0.05, thickness: 0.02 })), 0.08, 0.96, 0.07));
  root.add(at(cyl(0.035, 0.03, 0.09, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.9, roughness: 0.05, thickness: 0.02 })), 0.06, 0.96, -0.08));

  const head = grp(root, 0, 1.13, 0);
  const shell = sph(1, M.shell); shell.scale.set(0.24, 0.19, 0.27); head.add(shell);
  head.add(at(rb(0.06, 0.25, 0.36, 0.028, M.glass), 0.19, 0, 0));
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.065, 0.11, 32), M.shell);
    ear.rotation.x = s * 0.35; head.add(at(ear, -0.02, 0.19, s * 0.15));
  }
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 360;
  const g = cv.getContext('2d'); const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.23), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
  face.rotation.y = Math.PI / 2; head.add(at(face, 0.222, 0, 0));
  const col = '#' + new THREE.Color(o.accent ?? 0x5fd8ff).getHexString();
  let lastKey = '';
  function drawFace(open, happy) {
    const key = open.toFixed(2) + happy; if (key === lastKey) return; lastKey = key;
    g.clearRect(0, 0, 512, 360); g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round'; g.shadowColor = col; g.shadowBlur = 30;
    for (const x of [170, 342]) {
      if (happy) { g.lineWidth = 22; g.beginPath(); g.arc(x, 185, 42, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
      else { const h = Math.max(8, 110 * open); g.beginPath(); g.roundRect(x - 34, 170 - h / 2, 68, h, 34); g.fill(); }
    }
    g.lineWidth = 12; g.beginPath(); g.arc(236, 262, 20, 0.1 * Math.PI, 0.9 * Math.PI); g.arc(276, 262, 20, 0.1 * Math.PI, 0.9 * Math.PI); g.stroke();
    tex.needsUpdate = true;
  }

  const ids = ['idle', 'drive', 'deliver'];
  const B = new Blender(ids, 'idle');
  return {
    root, height: 1.35, actions: [['idle', 'Wait'], ['drive', 'Drive'], ['deliver', 'Deliver']],
    setAction: id => B.set(id, 0),
    update(dt, t, cam) {
      B.step(dt);
      const blink = (t % 3.7) < 0.14 ? Math.abs(Math.cos((t % 3.7) / 0.14 * Math.PI)) : 1;
      drawFace(blink, B.cur === 'deliver');
      head.rotation.y = clamp(lookYaw(root, cam), -0.6, 0.6) * (1 - B.w.drive);
      head.rotation.z = B.w.deliver * 0.12 * Math.sin(t * 3);
      head.position.y = 1.13 + 0.008 * Math.sin(t * 2);
      M.glow.emissiveIntensity = 4 + B.w.deliver * 3 * (0.5 + 0.5 * Math.sin(t * 5));
      locomote(root, 0.55 * B.w.drive, 0.42 * B.w.drive, dt);
    },
  };
}

// ---------- cleaning robot (AGIBOT C5) ----------
function buildCleaner(M, o) {
  const root = new THREE.Group();
  root.add(at(rb(0.68, 0.16, 0.58, 0.06, M.dark), 0, 0.1, 0));
  root.add(at(rb(0.62, 0.56, 0.52, 0.11, M.shell), -0.01, 0.43, 0));
  root.add(at(rb(0.07, 0.13, 0.52, 0.03, M.dark), 0.33, 0.12, 0));                  // bumper
  root.add(at(rb(0.006, 0.02, 0.38, 0.0029, M.glow), 0.302, 0.5, 0));
  const scr = rb(0.2, 0.02, 0.3, 0.009, M.glass); scr.rotation.z = 0.35; root.add(at(scr, -0.14, 0.71, 0));
  root.add(at(cyl(0.065, 0.075, 0.07, M.dark), 0.15, 0.74, 0));
  root.add(at(cyl(0.055, 0.055, 0.012, M.glow), 0.15, 0.782, 0));
  root.add(at(rb(0.05, 0.05, 0.42, 0.02, M.rubber), -0.35, 0.04, 0));                 // squeegee
  for (const z of [-0.14, 0.14]) { const c = cyl(0.03, 0.03, 0.03, M.glass); c.rotation.z = Math.PI / 2; root.add(at(c, 0.31, 0.32, z)); }
  root.add(at(rb(0.66, 0.05, 0.6, 0.02, M.dark), 0, 0.04, 0));                        // base skirt
  for (const z of [-0.261, 0.261]) root.add(at(rb(0.5, 0.42, 0.006, 0.003, M.dark), -0.01, 0.43, z)); // side panels
  root.add(at(cyl(0.05, 0.055, 0.045, M.joint), -0.12, 0.73, 0));                     // top lidar
  root.add(at(cyl(0.044, 0.044, 0.014, M.glow), -0.12, 0.757, 0));
  const brushes = [];
  for (const s of [-1, 1]) {
    const b = grp(root, 0.29, 0.02, s * 0.24);
    b.add(cyl(0.035, 0.035, 0.02, M.joint));
    for (let i = 0; i < 3; i++) {
      const arm = rb(0.15, 0.008, 0.016, 0.003, M.glow); arm.material = M.rubber;
      const a = grp(b); a.rotation.y = i * 2 * Math.PI / 3; a.add(at(arm, 0.075, 0, 0));
    }
    brushes.push([b, s]);
  }
  const ids = ['idle', 'clean', 'spot'];
  const B = new Blender(ids, 'idle');
  let heading = 0;
  return {
    root, height: 0.8, actions: [['idle', 'Standby'], ['clean', 'Clean floor'], ['spot', 'Spot clean']],
    setAction: id => B.set(id, 0),
    update(dt, t) {
      B.step(dt);
      const work = B.w.clean + B.w.spot;
      brushes.forEach(([b, s]) => (b.rotation.y += s * dt * 14 * work));
      root.rotation.y += B.w.spot * dt * 0.9;
      locomote(root, 0.35 * B.w.clean, 0.75 * Math.sin(t * 0.45) * B.w.clean, dt);
      M.glow.emissiveIntensity = 4 + 2 * work * (0.5 + 0.5 * Math.sin(t * 4));
    },
  };
}

export const BUILDERS = { quadruped: buildQuadruped, humanoid: buildHumanoid, a2: buildA2, wheeled: buildWheeled, delivery: buildDelivery, cleaner: buildCleaner };

// Per-robot "photoreal" overrides (prototype): colours + material params matched to the real product photos.
// The engine merges these onto the robot's model config, so only the listed robots change.
export const PR = {
  'agibot-a2-ultra': { type: 'a2', body: 0xdfe3e8, dark: 0x202228, accent: 0x2f7bff, rough: 0.38, metal: 0.1, clear: 0.6, ccr: 0.3, env: 0.95, glowI: 2.8 },
  'agibot-d1-ultra': { pr: 'd1', body: 0xb9bdc2, dark: 0x7a7f85, accent: 0x2d3136, rough: 0.5, metal: 0.35, clear: 0.22, ccr: 0.4, env: 0.62, glowI: 0 },
};
