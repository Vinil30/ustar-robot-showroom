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

// Smooth torso surface from rounded-rectangle (superellipse, exponent n) cross-sections; keys = [y, halfWidth(z), halfDepth(x), centreX].
// theta 0 = front (+x), pi/2 = +z. Gives surface points, panel sheets that follow it exactly, and an end cap.
function torsoSurface(keys, n) {
  const e = 2 / n, se = (c, p) => Math.sign(c) * Math.abs(c) ** p;
  const prof = y => {
    let i = 0; while (i < keys.length - 2 && y > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0]))), k = (1 - Math.cos(t * Math.PI)) / 2;
    return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];
  };
  const pt = (th, y, off = 0) => { const [w, d, x0] = prof(y); return new THREE.Vector3(x0 + (d + off) * se(Math.cos(th), e), y, (w + off) * se(Math.sin(th), e)); };
  const thOfU = u => Math.asin(Math.sign(u) * Math.min(1, Math.abs(u) ** (n / 2)));                 // front: lateral fraction z/halfWidth -> theta
  const thOfX = (x, y) => { const [, d, x0] = prof(y); return Math.acos(se(Math.max(-1, Math.min(1, (x - x0) / d)), n / 2)); };  // +z side: depth -> theta
  const sheet = (th0, th1, lo, hi, off, nu, nv, flipU = false) => {
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const th = th0 + (th1 - th0) * i / nu, y0 = lo(th), p = pt(th, y0 + (hi(th) - y0) * j / nv, off);
      pos.push(p.x, p.y, p.z); uv.push(flipU ? 1 - i / nu : i / nu, j / nv);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, c = a + nu + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const cap = (y, up = false, N = 64) => {                                                      // flat end cap facing down (or up)
    const pos = [prof(y)[2], y, 0], idx = [];
    for (let i = 0; i <= N; i++) { const p = pt(-Math.PI + 2 * Math.PI * i / N, y); pos.push(p.x, p.y, p.z); }
    for (let i = 1; i <= N; i++) idx.push(0, up ? i + 1 : i, up ? i : i + 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  return { pt, thOfU, thOfX, sheet, cap };
}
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

// Photoreal detailing for the A2, laid on the torso surface: AGIBOT wordmark, the blue arch light and its side grooves.
function brandA2(M, chest, T, groove) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96;
  const g = cv.getContext('2d');
  g.strokeStyle = g.fillStyle = '#55595f'; g.lineWidth = 6;                // AGIBOT logotype: thin geometric strokes, as on the robot
  const glyphs = {
    A: x => { g.moveTo(x, 72); g.lineTo(x + 30, 24); g.lineTo(x + 60, 72); g.moveTo(x + 9, 58); g.lineTo(x + 24, 58); },
    G: x => { g.moveTo(x + 47, 31); g.arc(x + 30, 48, 24, -Math.PI / 4, 0, true); g.moveTo(x + 54, 48); g.lineTo(x + 34, 48); },
    i: x => { g.moveTo(x + 4, 72); g.lineTo(x + 4, 40); g.fillRect(x + 0.5, 25, 7, 7); },
    B: x => { g.moveTo(x, 24); g.lineTo(x + 38, 24); g.arc(x + 38, 36, 12, -Math.PI / 2, Math.PI / 2); g.lineTo(x + 6, 48);
      g.moveTo(x + 38, 48); g.arc(x + 38, 60, 12, -Math.PI / 2, Math.PI / 2); g.lineTo(x, 72); },
    O: x => { g.moveTo(x + 54, 48); g.arc(x + 30, 48, 24, 0, Math.PI * 2); },
    T: x => { g.moveTo(x, 24); g.lineTo(x + 56, 24); g.moveTo(x + 28, 24); g.lineTo(x + 28, 72); },
  };
  const wid = { A: 60, G: 54, i: 8, B: 50, O: 60, T: 56 }, gap = 22, word = [...'AGiBOT'];
  let x = (cv.width - word.reduce((a, c) => a + wid[c], 0) - gap * (word.length - 1)) / 2;
  g.beginPath(); word.forEach(c => { glyphs[c](x); x += wid[c] + gap; }); g.stroke();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  chest.add(mesh(T.sheet(T.thOfU(-0.48), T.thOfU(0.48), () => 0.415, () => 0.4405, 0.0036, 24, 2, true),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false })));
  const yArch = u => 0.369 - 0.079 * (Math.abs(u) / 0.76) ** 2.5;
  const line = (u0, u1, off) => new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => { const u = u0 + (u1 - u0) * i / 24; return T.pt(T.thOfU(u), yArch(u), off); }));
  chest.add(mesh(new THREE.TubeGeometry(line(-0.5, 0.5, 0.0045), 60, 0.0035, 8, false), M.glow));
  for (const s of [-1, 1]) chest.add(mesh(new THREE.TubeGeometry(line(s * 0.5, s * 0.8, 0.0035), 20, 0.0018, 6, false), groove));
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

// ---------- photoreal humanoid (AGIBOT A2 Ultra) — real size; widths and heights measured from the straight-front product photo ----------
// Product-photo studio reflections for the A2's materials: softbox in front and overhead, black flags beside it, light-grey sides and floor.
let A2ENV;
function studioEnv() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
  const g = cv.getContext('2d'), sky = g.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, '#f6f7f9'); sky.addColorStop(0.3, '#d5d8dc'); sky.addColorStop(0.5, '#9a9da3'); sky.addColorStop(0.62, '#707378'); sky.addColorStop(1, '#4a4b4f');
  g.fillStyle = sky; g.fillRect(0, 0, 512, 256);
  g.filter = 'blur(10px)';
  g.fillStyle = '#26272a'; g.fillRect(300, 30, 34, 190); g.fillRect(178, 30, 34, 190);   // black flags: the dark streaks on polished metal
  g.fillStyle = '#ffffff'; g.fillRect(212, 58, 88, 70);                                 // key softbox (+x, towards the viewer)
  g.fillRect(338, 50, 30, 90); g.fillRect(144, 50, 30, 90);                             // strip lights that streak the limbs
  const t = new THREE.CanvasTexture(cv); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildA2(M, o) {
  const S = o.scale ?? 1, H0 = 0.86, PI = Math.PI;                             // hips at 0.86 m: hip joint 0.85, knee 0.44, ankle 0.12
  const env = A2ENV ??= studioEnv();
  const phys = (color, roughness, metalness, clearcoat, envMapIntensity) =>
    new THREE.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat, clearcoatRoughness: 0.35, envMapIntensity });
  const sat = phys(0x303035, 0.45, 0.2, 0.4, 0.7), gloss = phys(0x323237, 0.26, 0.35, 0.9, 1.1);
  const charcoal = phys(0x5c5b62, 0.5, 0.15, 0.35, 0.6), band = phys(0x35353a, 0.55, 0.1, 0.25, 0.5), collar = phys(0x1a1a1c, 0.45, 0.2, 0.3, 0.5);
  const plate = M.shell.clone(); plate.side = THREE.DoubleSide; plate.color.set(0xccd0d5);   // open silver leg plates (a shade darker, as photographed)
  const armShell = M.shell.clone(); armShell.envMapIntensity = 2.2;                          // arms read brighter in the photos
  const root = new THREE.Group(), inner = grp(root); inner.scale.setScalar(S);
  const hips = grp(inner, 0, H0, 0);
  hips.add(at(rb(0.11, 0.1, 0.1, 0.025, sat), -0.04, 0.01, 0));               // pelvis core, set back between the hip drums
  hips.add(at(rb(0.05, 0.025, 0.1, 0.008, M.joint), 0.005, -0.055, 0));      // crotch bracket
  hips.add(at(rb(0.012, 0.03, 0.05, 0.006, M.glass), 0.02, -0.02, 0));       // small front sensor

  // Torso: one smooth shell of rounded cross-sections (flared waist band, narrow belly, chest, sloping shoulders). Silver panel
  // above a U-shaped edge in front, charcoal belly wrapping up the sides, black waist band; colours sampled from the photo.
  const spine = grp(hips, 0, 0.06, 0), chest = grp(spine);
  const TN = 2.4;                                                              // rounded, barrel-like cross-section
  const T = torsoSurface([[0, 0.145, 0.105, -0.01], [0.13, 0.135, 0.1, -0.008], [0.16, 0.114, 0.1, 0], [0.25, 0.117, 0.11, 0.004],
    [0.31, 0.133, 0.112, 0.004], [0.42, 0.135, 0.114, 0.004], [0.48, 0.134, 0.108, 0], [0.5, 0.112, 0.092, -0.004], [0.515, 0.07, 0.06, -0.008]], TN);
  const edge = th => {                                                         // silver / charcoal boundary height around the torso
    const c = Math.cos(th), sn = Math.abs(Math.sin(th));
    if (c >= 0) { const u = sn ** (2 / TN); return 0.175 + 0.11 * (1 - Math.sqrt(Math.max(0, 1 - u * u))); }   // 1.095 m centre, 1.205 m at the sides
    return 0.14 + 0.145 * sn ** 4;
  };
  chest.add(mesh(T.sheet(-PI, PI, () => 0, () => 0.515, 0, seg(96, 24), seg(64, 16)), charcoal));
  chest.add(mesh(T.cap(0), band));
  chest.add(mesh(T.sheet(-PI, PI, () => 0, () => 0.13, 0.002, seg(96, 24), 8), band));
  chest.add(mesh(T.sheet(-PI, PI, edge, () => 0.515, 0.003, seg(128, 32), seg(40, 10)), M.shell));
  const rim = new THREE.CatmullRomCurve3(Array.from({ length: 96 }, (_, i) => { const th = -PI + 2 * PI * i / 96; return T.pt(th, edge(th), 0.003); }), true);
  chest.add(mesh(new THREE.TubeGeometry(rim, seg(192, 48), 0.0028, 6, true), charcoal));              // panel edge
  for (let i = 0; i < 7; i++) chest.add(at(sph(0.0028, M.glass), ...T.pt(T.thOfU(-0.42 + i * 0.14), 0.152, 0.001).toArray()));  // belly dots
  const yu = T.thOfU(0.72);
  for (const c of [0, PI]) chest.add(mesh(T.sheet(c - yu, c + yu, () => 0.488, () => 0.515, 0.0035, 16, 4), collar));        // dark yoke on the shoulder slope
  const yk = cyl(1, 1, 0.045, collar, 40); yk.scale.set(0.075, 1, 0.07); chest.add(at(yk, -0.006, 0.5125, 0));               // collar ring round the neck
  for (const u of [-0.36, 0.36]) { const d = cyl(0.0085, 0.0085, 0.004, M.glass, 16), p = T.pt(T.thOfU(u), 0.497, 0.0045); d.rotation.z = PI / 2; chest.add(at(d, p.x, p.y, p.z)); }
  chest.add(at(rb(0.004, 0.009, 0.026, 0.003, M.glass), T.pt(0, 0.497, 0.005).x, 0.497, 0));                                 // collar sensors
  for (const s of [-1, 1]) {
    const a = T.thOfX(0.022, 0.335), b = T.thOfX(-0.022, 0.335);
    chest.add(mesh(T.sheet(s > 0 ? a : -b, s > 0 ? b : -a, () => 0.29, () => 0.38, 0.0042, 4, 4), charcoal));         // side vent
    chest.add(mesh(T.sheet(s > 0 ? 1.17 : -1.37, s > 0 ? 1.37 : -1.17, () => 0.398, () => 0.478, 0.0045, 6, 6), collar));  // light recess
    chest.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0.41, 0.4375, 0.465].map(y => T.pt(s * 1.27, y, 0.0065))), 8, 0.0034, 6, false), M.glow));
    chest.add(at(rb(0.07, 0.09, 0.035, 0.012, sat), -0.01, 0.44, s * 0.148));    // shoulder joint housing
  }
  chest.add(at(rb(0.09, 0.26, 0.2, 0.035, charcoal), -0.13, 0.36, 0));         // battery backpack
  const hd = mesh(new THREE.TorusGeometry(0.035, 0.007, 8, 16, PI), collar); hd.rotation.y = PI / 2; chest.add(at(hd, -0.135, 0.49, 0));  // carry handle
  chest.add(at(rb(0.004, 0.008, 0.05, 0.003, M.glow), -0.176, 0.26, 0));      // backpack status light
  brandA2(M, chest, T, charcoal);

  const neck = grp(chest, 0, 0.53, 0);
  neck.add(at(cyl(0.024, 0.028, 0.05, M.joint), 0, 0.022, 0));
  for (const z of [-0.026, 0.026]) neck.add(at(cyl(0.006, 0.006, 0.05, M.dark, 10), 0.01, 0.022, z));
  neck.add(at(sph(0.016, M.glass), 0.028, 0.016, 0));                         // neck camera
  const head = grp(neck, 0, 0.045, 0);                                          // egg-shaped head: 0.20 m tall, 0.16 m wide, 0.115 m chin
  const Hs = torsoSurface([[0, 0.045, 0.058, 0], [0.014, 0.058, 0.076, 0.002], [0.05, 0.072, 0.09, 0.004], [0.1, 0.08, 0.096, 0.002],
    [0.15, 0.075, 0.091, -0.002], [0.18, 0.059, 0.074, -0.004], [0.198, 0.022, 0.028, -0.006]], 2.5);
  head.add(mesh(Hs.sheet(-PI, PI, () => 0, () => 0.198, 0, seg(64, 16), seg(36, 10)), gloss));
  head.add(mesh(Hs.cap(0), gloss)); head.add(mesh(Hs.cap(0.198, true), gloss));
  const dx = -0.5, dy = 0.866;                                                  // slanted blue "ear" light stripes on both sides
  for (const s of [-1, 1]) [0.035, 0.05, 0.062, 0.066, 0.062, 0.05, 0.035].forEach((len, i) => {
    const k = (i - 3) * 0.0115, cx = -0.022 + 0.866 * k, cy = 0.1 + 0.5 * k;
    const pts = [-1, -0.5, 0, 0.5, 1].map(t => { const x = cx + dx * t * len / 2, y = cy + dy * t * len / 2; return Hs.pt(s * Hs.thOfX(x, y), y, 0.0025); });
    head.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.0022, 5, false), M.glow));
  });

  const arms = {};
  for (const s of [-1, 1]) {
    const sh = grp(chest, 0, 0.44, s * 0.19);                                   // shoulder 1.36 m, elbow 1.17 m, wrist 0.93 m
    sh.add(at(ell(0.045, 0.048, 0.043, armShell), 0, 0, s * 0.004));         // shoulder cap, flowing into the arm
    sh.add(at(cyl(0.041, 0.034, 0.18, armShell, 20), 0, -0.095, s * 0.004)); // silver upper arm (~0.085 m)
    sh.add(at(cyl(0.029, 0.026, 0.17, sat, 16), 0, -0.1, -s * 0.022));       // dark inner arm structure
    const el = grp(sh, 0, -0.19, 0);
    el.add(at(rb(0.082, 0.085, 0.08, 0.028, sat), -0.004, 0, 0));             // bulky elbow block
    const ej = cyl(0.033, 0.033, 0.09, M.joint, 18); ej.rotation.x = PI / 2; el.add(ej);
    el.add(at(cyl(0.04, 0.034, 0.2, armShell, 20), 0, -0.13, s * 0.003));    // silver forearm
    el.add(at(cyl(0.028, 0.026, 0.19, sat, 16), 0, -0.13, -s * 0.018));      // dark inner forearm
    el.add(at(cyl(0.027, 0.027, 0.03, M.dark, 16), 0, -0.232, 0));           // wrist
    const hand = grp(el, 0, -0.245, 0);
    hand.add(at(rb(0.075, 0.095, 0.042, 0.014, sat), 0, -0.05, 0));                         // palm
    for (let f = 0; f < 4; f++) {                                                              // fingers, gently curled forward
      const fg = rb(0.015, 0.11, 0.02, 0.007, M.joint); fg.rotation.z = 0.18; hand.add(at(fg, -0.022 + f * 0.016 + 0.01, -0.152, 0));
    }
    hand.add(at(rb(0.018, 0.058, 0.02, 0.007, M.joint), 0.044, -0.072, -s * 0.014));       // thumb
    arms[s] = { sh, el, hand };
  }

  const legs = {};
  for (const s of [-1, 1]) {
    const hp = grp(hips, 0, -0.01, s * 0.125);
    for (let i = 0; i < 9; i++) {                                               // ribbed hip drum (hip pitch), 0.12 m long
      const r = cyl(i % 2 ? 0.06 : 0.057, i % 2 ? 0.06 : 0.057, 0.0133, i % 2 ? sat : M.joint, 28);
      r.rotation.x = PI / 2; hp.add(at(r, 0.004, 0, -s * 0.01 + (i - 4) * 0.0133));
    }
    hp.add(at(cyl(0.058, 0.04, 0.4, sat, 20), 0, -0.2, 0));                   // dark thigh frame
    const tc = PI / 2 - s * 0.6;                                               // plate biased to the front-outer side, leaving a dark inner edge
    hp.add(at(arc(0.077, 0.054, 0.33, tc - 1.6, 3.2, plate), 0.004, -0.235, s * 0.004));                // silver thigh plate 0.15 -> 0.11 m
    hp.add(at(arc(0.079, 0.077, 0.12, (s > 0 ? 0 : PI) - 0.95, 1.9, plate), 0.004, -0.02, s * 0.004));  // plate rises up the outer hip
    const kn = grp(hp, 0, -0.41, 0);
    const kj = cyl(0.04, 0.04, 0.09, sat, 20); kj.rotation.x = PI / 2; kn.add(at(kj, -0.005, 0, 0));
    kn.add(at(rb(0.065, 0.07, 0.085, 0.02, sat), 0.004, 0.005, 0));           // knee block
    kn.add(at(cyl(0.034, 0.026, 0.3, sat, 16), -0.004, -0.16, 0));            // dark shin frame
    kn.add(at(arc(0.042, 0.033, 0.27, PI / 2 - 2.2, 4.4, plate), 0.008, -0.17, 0));                    // silver shin plate 0.084 -> 0.066 m
    kn.add(at(ell(0.038, 0.028, 0.042, M.shell), 0.008, -0.04, 0));           // rounded shin top
    kn.add(at(rb(0.035, 0.08, 0.05, 0.015, sat), -0.033, -0.25, 0));          // calf motor
    for (const z of [-0.018, 0.018]) kn.add(at(cyl(0.005, 0.005, 0.2, M.dark, 8), -0.05, -0.2, z));   // ankle push-rods
    kn.add(at(rb(0.03, 0.015, 0.05, 0.005, M.dark), -0.04, -0.1, 0));         // rod bracket
    const an = grp(kn, 0, -0.32, 0);
    an.add(at(rb(0.05, 0.06, 0.065, 0.012, M.dark), 0, -0.01, 0));            // ankle bracket
    an.add(at(rb(0.04, 0.012, 0.05, 0.004, M.dark), -0.035, 0.005, 0));       // push-rod lever
    const aj = cyl(0.022, 0.022, 0.08, M.joint, 14); aj.rotation.x = PI / 2; an.add(aj);
    an.add(at(rb(0.19, 0.06, 0.088, 0.028, sat), 0.03, -0.07, 0));            // shoe upper (0.09 m wide)
    an.add(at(ell(0.05, 0.03, 0.044, sat), 0.12, -0.08, 0));                  // rounded toe
    an.add(at(rb(0.235, 0.02, 0.094, 0.008, M.rubber), 0.035, -0.11, 0));     // sole
    legs[s] = { hp, kn, an };
  }
  root.traverse(m => { const mt = m.material; if (mt?.isMeshStandardMaterial && !mt.envMap) mt.envMap = env; });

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
  'agibot-a2-ultra': { type: 'a2', body: 0xd2d5da, dark: 0x202228, accent: 0x6fa6ee, rough: 0.27, metal: 0.75, clear: 0.08, ccr: 0.5, env: 1.65, glowI: 2.6 },
  'agibot-d1-ultra': { pr: 'd1', body: 0xb9bdc2, dark: 0x7a7f85, accent: 0x2d3136, rough: 0.5, metal: 0.35, clear: 0.22, ccr: 0.4, env: 0.62, glowI: 0 },
};
