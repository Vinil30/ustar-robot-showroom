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
// smooth = true: cubic Hermite through the keys (for densely measured outlines); otherwise each span eases flat at its keys.
function torsoSurface(keys, n, smooth = false) {
  const e = 2 / n, se = (c, p) => Math.sign(c) * Math.abs(c) ** p;
  const slope = (i, c) => {                                                     // averaged secant slope of column c at key i
    const sec = j => (keys[j + 1][c] - keys[j][c]) / (keys[j + 1][0] - keys[j][0]);
    if (i === 0) return sec(0); if (i === keys.length - 1) return sec(i - 1);
    const a = sec(i - 1), b = sec(i); return a * b <= 0 ? 0 : (a + b) / 2;
  };
  const prof = y => {
    let i = 0; while (i < keys.length - 2 && y > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], h = b[0] - a[0], t = Math.min(1, Math.max(0, (y - a[0]) / h));
    if (!smooth) { const k = (1 - Math.cos(t * Math.PI)) / 2; return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k]; }
    const t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
    return [1, 2, 3].map(c => h00 * a[c] + h10 * h * slope(i, c) + h01 * b[c] + h11 * h * slope(i + 1, c));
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

// ---------- AGIBOT D1 family, rebuilt from the product photos ----------
// look 'max' (D1 Max / MaxPro): brushed-aluminium box body, black hip hubs and thighs, silver truss shins, rubber pads, camera cage;
// look 'edu' (D1 Edu / Edu Pro / Pro): white body with a camera-face head and yellow ball feet; look 'ultra': sand-blasted titanium
// with cast legs. Joints and outlines are traced from the photos (x forward, y up, metres); legs use two-link IK with rear-facing knees.
function buildD1(M, o) {
  const PI = Math.PI, env = A2ENV ??= studioEnv(), look = o.look ?? 'edu', wheels = !!o.wheels, kit = !!o.kit;
  const phys = (color, roughness, metalness, clearcoat, envMapIntensity) =>
    new THREE.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat, clearcoatRoughness: 0.35, envMapIntensity });
  const glowM = (c, i = 2.4) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, toneMapped: false });
  const rubber = phys(0x2c2c2e, 0.9, 0, 0, 0.3), dark = phys(0x2f2f31, 0.7, 0.1, 0.2, 0.5);
  const J = {
    max: { FH: [0.391, 0.591], FK: [0.125, 0.342], FF: [0.388, 0.035], RH: [-0.391, 0.591], RK: [-0.64, 0.324], RF: [-0.355, 0.035], z: 0.225, pad: 0.035, R: 0.14 },
    edu: { FH: [0.2, 0.3], FK: [0.01, 0.17], FF: [0.18, 0.026], RH: [-0.2, 0.3], RK: [-0.39, 0.17], RF: [-0.22, 0.026], z: 0.152, pad: 0.026, R: 0.078 },
    ultra: { FH: [0.19, 0.332], FK: [-0.02, 0.215], FF: [0.165, 0.025], RH: [-0.19, 0.332], RK: [-0.4, 0.215], RF: [-0.215, 0.025], z: 0.165, pad: 0.025, R: 0.078 },
  }[look];
  const H = J.FH[1], footY = wheels ? J.R : J.pad, hipY = H + footY - J.pad, k = H / 0.3;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const L1 = dist(J.FH, J.FK), L2 = dist(J.FK, J.FF);
  // extrude an outline (x, y) given in world metres of the standing pose; frame: origin A, -y along A->B (B omitted: plain offset)
  const prof = (pts, A, B, thick, mat, z = 0, bev = 0.006, smooth = false) => {
    const ang = B ? Math.atan2(B[0] - A[0], -(B[1] - A[1])) : 0, c = Math.cos(ang), s = Math.sin(ang);
    const v = pts.map(([x, y]) => { x -= A[0]; y -= A[1]; return new THREE.Vector2(x * c + y * s, -x * s + y * c); });
    const sh = new THREE.Shape(); if (smooth) { sh.moveTo(v[0].x, v[0].y); sh.splineThru([...v.slice(1), v[0]]); } else sh.setFromPoints(v);
    const d = Math.max(0.002, thick - 2 * bev);
    const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 3, curveSegments: seg(12, 4), steps: 1 });
    g.translate(0, 0, -d / 2); const m = mesh(g, mat); m.position.z = z; return m;
  };
  const root = new THREE.Group(), body = grp(root, 0, hipY, 0);
  const at0 = (o3, x, y, z) => at(o3, x, y - H, z);                             // body parts placed by their world height in the photo
  let head = null, lookK = 0;

  // ----- materials and body per look -----
  let thighM, shinM, motorM, capM;
  if (look === 'max') {
    const alu = M.shell, nose = phys(0xd0d2d1, 0.32, 0.85, 0.1, 1.0); thighM = dark; shinM = phys(0xb5b7ba, 0.35, 0.85, 0.1, 1.0); motorM = phys(0xd2d1d4, 0.3, 0.9, 0.1, 1.0); capM = dark;
    body.add(at0(rb(0.546, 0.166, 0.26, 0.05, alu), -0.002, 0.589, 0));
    body.add(at0(prof([[0.268, 0.674], [0.29, 0.702], [0.328, 0.704], [0.452, 0.726], [0.529, 0.652], [0.529, 0.563], [0.511, 0.509], [0.482, 0.475], [0.446, 0.482], [0.403, 0.514], [0.328, 0.584], [0.268, 0.628]], [0, 0], null, 0.2, nose, 0, 0.012), 0, 0, 0));
    body.add(at0(prof([[-0.262, 0.674], [-0.289, 0.703], [-0.436, 0.703], [-0.504, 0.639], [-0.504, 0.583], [-0.483, 0.563], [-0.413, 0.563], [-0.321, 0.617], [-0.27, 0.638]], [0, 0], null, 0.2, nose, 0, 0.012), 0, 0, 0));
    body.add(at0(sph(0.035, phys(0x272a68, 0.05, 0.3, 1, 1.2)), 0.533, 0.525, 0));                         // camera ball
    [[0, PI / 2, 0], [0, 0, 0], [PI / 2, 0, 0]].forEach(r => { const t = tor(0.049, 0.004, dark); t.rotation.set(...r); body.add(at0(t, 0.533, 0.525, 0)); });   // cage
    const led = rb(0.006, 0.035, 0.012, 0.005, glowM(0x01e5ff)); led.rotation.z = -0.7; body.add(at0(led, 0.505, 0.68, 0));
    body.add(at0(sph(0.006, M.glass), 0.531, 0.6, 0));
    for (const s of [-1, 1]) {
      body.add(at0(rb(0.36, 0.004, 0.004, 0.0015, dark), -0.07, 0.65, s * 0.1305));                        // side groove
      body.add(at0(rb(0.07, 0.035, 0.004, 0.003, dark), 0, 0.53, s * 0.1305));                              // vent
      const sp = cyl(0.02, 0.02, 0.004, dark, 20); sp.rotation.x = PI / 2; body.add(at0(sp, 0.25, 0.6, s * 0.131)); const sp2 = sp.clone(); body.add(at0(sp2, -0.25, 0.6, s * 0.131));
    }
    if (kit) for (const z of [-0.05, 0.05]) {                                     // MaxPro: whip antennas and stubs
      body.add(at0(cyl(0.008, 0.008, 0.03, dark, 12), -0.303, 0.718, z));
      const pts = [[-0.303, 0.73, 1], [-0.295, 0.8, 1.3], [-0.27, 0.85, 1.8], [-0.235, 0.869, 2.2]].map(([x, y, f]) => new THREE.Vector3(x, y - H, z * f));
      body.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.002, 5, false), M.metal));
      body.add(at(sph(0.005, dark), pts[3].x, pts[3].y, pts[3].z));
      body.add(at0(cyl(0.006, 0.006, 0.054, dark, 10), -0.43, 0.73, z * 0.8));
    }
  } else if (look === 'edu') {
    thighM = M.shell; shinM = phys(0xb1b0b5, 0.6, 0.1, 0.1, 0.6); motorM = phys(0xd0cfd3, 0.3, 0.85, 0.1, 1.0); capM = M.shell;
    body.add(at0(prof([[0.15, 0.378], [0.03, 0.385], [-0.15, 0.383], [-0.23, 0.38], [-0.265, 0.37], [-0.272, 0.34], [-0.272, 0.265], [-0.255, 0.25], [0.15, 0.25]], [0, 0], null, 0.2, M.shell, 0, 0.02), 0, 0, 0));
    head = grp(body, 0.1, 0, 0); lookK = 1;                                      // camera-face head
    const hd = (o3, x, y, z) => at(o3, x - 0.1, y - H, z);
    head.add(hd(rb(0.105, 0.11, 0.12, 0.035, M.shell), 0.193, 0.28, 0));
    head.add(hd(prof([[0.245, 0.33], [0.24, 0.362], [0.225, 0.375], [0.19, 0.41], [0.15, 0.42], [0.1, 0.418], [0.06, 0.4], [0.03, 0.385], [0.03, 0.33]], [0, 0], null, 0.21, M.shell, 0, 0.015, true), 0, 0, 0));
    head.add(hd(rb(0.008, 0.075, 0.084, 0.015, phys(0x464549, 0.2, 0.3, 0.8, 0.9)), 0.244, 0.285, 0));
    const lr = tor(0.021, 0.004, phys(0x2c2e35, 0.3, 0.6, 0.5, 0.8)); lr.rotation.y = PI / 2; head.add(hd(lr, 0.25, 0.293, 0));
    const lg = cyl(0.011, 0.011, 0.004, M.glass, 20); lg.rotation.z = PI / 2; head.add(hd(lg, 0.249, 0.293, 0));
    body.add(at0(rb(0.004, 0.008, 0.035, 0.003, glowM(0x4de0fb)), -0.273, 0.345, 0));                     // rear LED
    for (let i = 0; i < 10; i++) body.add(at0(rb(0.003, 0.03, 0.004, 0.001, dark), -0.273, 0.3, -0.045 + i * 0.01));
    body.add(at0(rb(0.08, 0.06, 0.004, 0.004, dark), 0.05, 0.31, -0.101));                                 // port panel (left side)
    for (let i = 0; i < 4; i++) body.add(at0(sph(0.0025, glowM(0xd8ed9f, 1.6)), 0.03 + i * 0.012, 0.33, -0.104));
    const top = logoPlate(0.12, '#a9a8ac', 9); top.rotation.set(-PI / 2, 0, 0); body.add(at0(top, -0.02, 0.3865, 0));
    if (kit) {                                                                   // Edu Pro: top kit box with a caged dome sensor
      body.add(at0(rb(0.34, 0.1, 0.17, 0.02, M.shell), -0.05, 0.436, 0));
      for (const z of [-0.04, 0.04]) { const e = cyl(0.012, 0.012, 0.006, M.glass, 16); e.rotation.z = PI / 2; body.add(at0(e, 0.121, 0.44, z)); }
      for (let i = 0; i < 6; i++) body.add(at0(rb(0.003, 0.05, 0.006, 0.001, dark), -0.221, 0.436, -0.03 + i * 0.012));
      body.add(at0(cyl(0.01, 0.01, 0.008, glowM(0xff2a2a, 2), 12), -0.15, 0.49, 0));
      body.add(at0(sph(0.035, M.glass), 0.07, 0.505, 0));
      for (const r of [0, PI / 2]) { const c = mesh(new THREE.TorusGeometry(0.045, 0.004, 6, seg(24, 10), PI), dark); c.rotation.y = r; body.add(at0(c, 0.07, 0.486, 0)); }
    }
  } else {
    thighM = phys(0xbfb8b2, 0.42, 0.5, 0.15, 1.0); shinM = phys(0xd0c8c0, 0.42, 0.5, 0.15, 1.0); motorM = phys(0x9f9c98, 0.35, 0.8, 0.1, 1.0); capM = M.shell;
    body.add(at0(prof([[0.25, 0.33], [0.25, 0.395], [0.235, 0.41], [-0.235, 0.41], [-0.255, 0.395], [-0.26, 0.33], [-0.25, 0.3], [-0.215, 0.278], [0.2, 0.278], [0.25, 0.3]], [0, 0], null, 0.228, M.shell, 0, 0.03), 0, 0, 0));
    body.add(at0(rb(0.13, 0.03, 0.11, 0.012, M.shell), 0.185, 0.408, 0));                                // head block
    for (const z of [-0.03, 0.03]) body.add(at0(cyl(0.0095, 0.0095, 0.008, M.shell, 14), 0.2, 0.425, z));
    body.add(at0(rb(0.1, 0.04, 0.222, 0.014, M.shell), 0.25, 0.298, 0));                                 // chin bumper
    const cr = tor(0.02, 0.004, motorM); cr.rotation.y = PI / 2; body.add(at0(cr, 0.252, 0.348, 0));
    const cl = cyl(0.013, 0.013, 0.004, M.glass, 18); cl.rotation.z = PI / 2; body.add(at0(cl, 0.251, 0.348, 0));
    const hb = cap(0.007, 0.1, motorM); hb.rotation.x = PI / 2; body.add(at0(hb, -0.18, 0.445, 0));        // carry handle
    for (const z of [-0.055, 0.055]) body.add(at0(cyl(0.007, 0.007, 0.035, motorM, 10), -0.18, 0.425, z));
    for (const z of [-0.025, 0, 0.025]) body.add(at0(rb(0.004, 0.05, 0.008, 0.003, dark), -0.261, 0.35, z));   // rear slots
    body.add(at0(rb(0.3, 0.02, 0.004, 0.008, phys(0x8e8883, 0.5, 0.4, 0, 0.7)), -0.02, 0.37, 0.1145));          // side strip panel
    body.add(at0(rb(0.08, 0.05, 0.004, 0.005, dark), 0.05, 0.35, -0.1145));                                      // port panel
    const top = logoPlate(0.1, '#7f7a75', 9); top.rotation.set(-PI / 2, 0, 0); body.add(at0(top, -0.03, 0.4115, 0));
  }

  // ----- legs -----
  const legs = [];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const F = sx > 0, Hj = F ? J.FH : J.RH, Kj = F ? J.FK : J.RK, Fj = F ? J.FF : J.RF;
    const hip = grp(body, Hj[0], 0, sz * J.z);
    const disc = (r, z0, z1, m) => { const c = cyl(r, r, z1 - z0, m, 32); c.rotation.x = PI / 2; body.add(at(c, Hj[0], 0, sz * (z0 + z1) / 2)); return c; };
    if (look === 'max') {
      disc(0.075, 0.068, 0.1, dark); disc(0.08, 0.1, 0.185, motorM);
      for (let i = 0; i < 5; i++) disc(0.0805, 0.112 + i * 0.016, 0.115 + i * 0.016, dark);                 // motor grooves
      disc(0.0815, 0.185, 0.265, dark);
      const hx = cyl(0.03, 0.03, 0.006, motorM, 6); hx.rotation.x = PI / 2; body.add(at(hx, Hj[0], 0, sz * 0.268));
    } else if (look === 'edu') { disc(0.03, 0.085, 0.102, dark); disc(0.0305, 0.102, 0.136, motorM); disc(0.0405, 0.136, 0.172, capM); }
    else { disc(0.0335, 0.111, 0.148, motorM); disc(0.0435, 0.148, 0.181, capM); }
    const thigh = grp(hip), calf = grp(thigh, 0, -L1, 0);
    if (look === 'max') {
      thigh.add(prof(F ? [[0.423, 0.516], [0.46, 0.548], [0.472, 0.595], [0.455, 0.64], [0.416, 0.668], [0.367, 0.668], [0.327, 0.64], [0.159, 0.466], [0.115, 0.406], [0.094, 0.362], [0.088, 0.339], [0.097, 0.318], [0.116, 0.306], [0.139, 0.308], [0.186, 0.383], [0.211, 0.41], [0.294, 0.481], [0.328, 0.498], [0.348, 0.503], [0.373, 0.504]]
        : [[-0.354, 0.518], [-0.32, 0.552], [-0.311, 0.6], [-0.331, 0.644], [-0.373, 0.669], [-0.421, 0.666], [-0.459, 0.635], [-0.615, 0.45], [-0.654, 0.387], [-0.672, 0.341], [-0.676, 0.319], [-0.666, 0.298], [-0.646, 0.288], [-0.623, 0.291], [-0.582, 0.369], [-0.559, 0.397], [-0.481, 0.474], [-0.448, 0.494], [-0.428, 0.5], [-0.404, 0.502]],
        Hj, Kj, 0.05, thighM, sz * 0.015, 0.01));
      calf.add(prof(F ? [[0.104, 0.325], [0.167, 0.335], [0.188, 0.311], [0.212, 0.289], [0.273, 0.256], [0.299, 0.235], [0.321, 0.212], [0.341, 0.186], [0.375, 0.13], [0.411, 0.065], [0.422, 0.052], [0.345, 0.052], [0.33, 0.092], [0.311, 0.161], [0.297, 0.191], [0.276, 0.215], [0.247, 0.234], [0.181, 0.262], [0.15, 0.279], [0.125, 0.299]]
        : [[-0.593, 0.325], [-0.57, 0.301], [-0.545, 0.281], [-0.482, 0.252], [-0.454, 0.233], [-0.43, 0.211], [-0.408, 0.187], [-0.389, 0.16], [-0.352, 0.106], [-0.328, 0.065], [-0.318, 0.052], [-0.393, 0.052], [-0.399, 0.059], [-0.422, 0.128], [-0.435, 0.161], [-0.453, 0.189], [-0.478, 0.209], [-0.509, 0.225], [-0.578, 0.248], [-0.608, 0.264], [-0.635, 0.283]],
        Kj, Fj, 0.026, shinM, -sz * 0.015, 0.006));
      const kc = cyl(0.03, 0.03, 0.07, dark, 20); kc.rotation.x = PI / 2; calf.add(kc);                 // knee cap
    } else {
      const tp = look === 'edu' ? (F ? [[0.224, 0.265], [0.24, 0.286], [0.24, 0.312], [0.226, 0.333], [0.201, 0.342], [0.176, 0.335], [-0.004, 0.19], [-0.013, 0.178], [-0.013, 0.163], [-0.005, 0.151], [0.009, 0.146], [0.024, 0.15]]
        : [[-0.176, 0.265], [-0.16, 0.286], [-0.16, 0.312], [-0.174, 0.333], [-0.199, 0.342], [-0.224, 0.335], [-0.404, 0.19], [-0.413, 0.178], [-0.413, 0.163], [-0.405, 0.151], [-0.391, 0.146], [-0.376, 0.15]])
        : (F ? [[0.211, 0.294], [0.23, 0.313], [0.233, 0.34], [0.22, 0.364], [0.195, 0.376], [0.169, 0.37], [-0.033, 0.238], [-0.044, 0.226], [-0.046, 0.21], [-0.038, 0.196], [-0.023, 0.189], [-0.007, 0.192]]
        : [[-0.169, 0.294], [-0.15, 0.313], [-0.147, 0.34], [-0.16, 0.364], [-0.185, 0.376], [-0.211, 0.37], [-0.413, 0.238], [-0.424, 0.226], [-0.426, 0.21], [-0.418, 0.196], [-0.403, 0.189], [-0.387, 0.192]]);
      const sp = look === 'edu' ? (F ? [[0.023, 0.185], [0.011, 0.19], [-0.001, 0.187], [-0.009, 0.178], [-0.009, 0.165], [-0.003, 0.155], [0.17, 0.014], [0.179, 0.01], [0.188, 0.012], [0.195, 0.02], [0.196, 0.03], [0.19, 0.038]]
        : [[-0.377, 0.185], [-0.389, 0.19], [-0.401, 0.187], [-0.409, 0.178], [-0.409, 0.165], [-0.403, 0.155], [-0.23, 0.014], [-0.221, 0.01], [-0.212, 0.012], [-0.205, 0.02], [-0.204, 0.03], [-0.21, 0.038]])
        : (F ? [[-0.007, 0.228], [-0.017, 0.233], [-0.028, 0.231], [-0.036, 0.223], [-0.038, 0.212], [-0.033, 0.202], [0.154, 0.014], [0.162, 0.009], [0.172, 0.011], [0.179, 0.018], [0.181, 0.027], [0.176, 0.036]]
        : [[-0.387, 0.228], [-0.397, 0.233], [-0.408, 0.231], [-0.416, 0.223], [-0.418, 0.212], [-0.413, 0.202], [-0.226, 0.014], [-0.218, 0.009], [-0.208, 0.011], [-0.201, 0.018], [-0.199, 0.027], [-0.204, 0.036]]);
      const tw = look === 'edu' ? 0.04 : 0.056, sw = look === 'edu' ? 0.022 : 0.03;                       // rounded cast links
      thigh.add(prof(tp, Hj, Kj, tw, thighM, sz * 0.006, tw * 0.32, true));
      calf.add(prof(sp, Kj, Fj, sw, shinM, -sz * 0.002, sw * 0.3, true));
      const ins = prof(sp, Kj, Fj, 0.006, look === 'edu' ? phys(0x6e6d72, 0.6, 0.1, 0.1, 0.5) : thighM, sz * (sw / 2 - 0.001), 0.002, true); ins.scale.set(0.42, 0.8, 1); calf.add(ins);   // shin insert / cast rib
      const kc = cyl(0.02, 0.02, 0.04, look === 'edu' ? dark : motorM, 16); kc.rotation.x = PI / 2; calf.add(kc);
    }
    let wheel = null;
    if (wheels) {                                                                 // wheel-leg: wheel replaces the foot, outboard of the shin
      const w = 0.072 * k / 1.97, R = J.R;
      wheel = grp(calf, 0, -L2, sz * (0.03 * k));
      const t = cyl(R, R, w, rubber, 40); t.rotation.x = PI / 2; wheel.add(t);
      const cv = cyl(R * 0.77, R * 0.77, w + 0.003, phys(0xdcdad6, 0.6, 0.1, 0.2, 0.6), 36); cv.rotation.x = PI / 2; wheel.add(cv);
      const hb = cyl(R * 0.3, R * 0.3, w + 0.006, motorM, 20); hb.rotation.x = PI / 2; wheel.add(hb);
      const bs = cyl(0.0315 * k / 1.97 * 1.8, 0.0315 * k / 1.97 * 1.8, 0.03, M.shell, 20); bs.rotation.x = PI / 2; calf.add(at(bs, 0, -L2, 0));
    } else if (look === 'max') {
      const pad = cyl(0.034, 0.034, 0.06, rubber, 20); pad.rotation.x = PI / 2; calf.add(at(pad, 0, -L2, -sz * 0.015));
      calf.add(at(rb(0.075, 0.017, 0.062, 0.006, shinM), 0.004, -L2 + 0.026, -sz * 0.015));
    } else {
      calf.add(at(sph(J.pad, look === 'edu' ? phys(0xd3af29, 0.75, 0, 0.1, 0.5) : shinM), 0, -L2, 0));
      if (look === 'ultra') { const kn = tor(J.pad * 0.98, 0.003, motorM); calf.add(at(kn, 0, -L2, 0)); }
    }
    legs.push({ hip, thigh, calf, sx, sz, rx: Fj[0], wheel });
  }
  root.traverse(m => { const mt = m.material; if (mt?.isMeshStandardMaterial && !mt.envMap) mt.envMap = env; });

  const ids = ['idle', 'walk', 'sit', 'wave', 'dance'];
  const B = new Blender(ids, 'idle');
  const pose = (id, t) => {
    const p = { bx: 0, by: hipY, pitch: 0, roll: 0, yaw: 0, hp: 0 };
    legs.forEach((l, i) => { p['fx' + i] = l.rx; p['fy' + i] = footY; });
    if (id === 'idle') { p.by += 0.005 * k * Math.sin(t * 1.7); p.hp = 0.05 * Math.sin(t * 0.7); }
    if (id === 'walk') {
      if (wheels) { p.by += 0.004 * k * Math.sin(t * 6); p.pitch = -0.02; }
      else {
        const ph = t * 2 * PI * 1.9 / Math.sqrt(k);
        legs.forEach((l, i) => { const a = ph + (l.sx * l.sz > 0 ? 0 : PI); p['fx' + i] += -0.065 * k * Math.cos(a); p['fy' + i] += 0.055 * k * Math.max(0, Math.sin(a)); });
        p.by += 0.006 * k * Math.cos(2 * ph); p.pitch = -0.03;
      }
    }
    if (id === 'sit') { p.by = hipY * 0.8; p.bx = -0.05 * k; p.pitch = 0.45; p.hp = -0.3; legs.forEach((l, i) => { if (l.sx < 0) p['fx' + i] -= 0.02 * k; }); }
    if (id === 'wave') {
      p.bx = -0.04 * k; p.pitch = 0.14; p.roll = -0.06; p.hp = -0.2;
      const i = legs.findIndex(l => l.sx > 0 && l.sz > 0);
      p['fx' + i] = J.FH[0] + 0.19 * k; p['fy' + i] = hipY + 0.04 * k + 0.05 * k * Math.sin(t * 9);
    }
    if (id === 'dance') {
      const b = t * PI * 2 * 1.1;
      p.by += 0.035 * k * Math.sin(2 * b); p.roll = 0.16 * Math.sin(b); p.yaw = 0.18 * Math.sin(b * 0.5);
      p.hp = 0.15 * Math.sin(2 * b); p.pitch = 0.06 * Math.sin(2 * b + 1);
    }
    return p;
  };
  const tmp = new THREE.Vector3(), inv = new THREE.Matrix4();
  let spin = 0;
  return {
    root, height: look === 'max' ? (kit ? 0.87 : 0.73 + footY - J.pad) : (kit ? 0.57 : 0.42),
    actions: [['idle', 'Stand'], ['walk', wheels ? 'Drive' : 'Walk'], ['sit', 'Sit'], ['wave', 'Shake paw'], ['dance', 'Dance']],
    setAction: id => B.set(id, 0),
    update(dt, t, cam) {
      B.step(dt);
      const p = B.mix(id => pose(id, t));
      body.position.set(p.bx, p.by, 0);
      body.rotation.set(p.roll, p.yaw, p.pitch, 'YZX');
      if (head) head.rotation.set(0, clamp(lookYaw(root, cam), -0.6, 0.6) * (B.w.idle + B.w.wave) * lookK, p.hp * 0.6);
      body.updateMatrix(); inv.copy(body.matrix).invert();
      legs.forEach((l, i) => {
        tmp.set(p['fx' + i], p['fy' + i], l.sz * J.z).applyMatrix4(inv).sub(l.hip.position);
        const d = clamp(Math.hypot(tmp.x, tmp.y), 0.02, (L1 + L2) * 0.999), phi = Math.atan2(tmp.x, -tmp.y);
        const a1 = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), kk = Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
        l.thigh.rotation.z = phi - a1; l.calf.rotation.z = PI - kk;
        if (l.wheel) l.wheel.rotation.z = -spin;
      });
      if (wheels) spin += dt * 9 * B.w.walk;
      locomote(root, 0.45 * k * B.w.walk, 0.38 * B.w.walk, dt);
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

// AGIBOT logotype drawn as thin geometric strokes (A without a bar, dotted i, B like a 3), on a 512x96 transparent canvas.
const LOGO = {};
function agibotLogo(color = '#55595f', lw = 6) {
  const key = color + lw; if (LOGO[key]) return LOGO[key];
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96;
  const g = cv.getContext('2d');
  g.strokeStyle = g.fillStyle = color; g.lineWidth = lw;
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
  return (LOGO[key] = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
}
// flat logotype decal facing +x (w = width in metres; the canvas is 512x96)
const logoPlate = (w, color, lw) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 96 / 512), agibotLogo(color, lw)); p.rotation.y = Math.PI / 2; return p; };

// Photoreal detailing for the A2, laid on the torso surface: AGIBOT wordmark, the blue arch light and its side grooves.
function brandA2(M, chest, T, groove) {
  chest.add(mesh(T.sheet(T.thOfU(-0.48), T.thOfU(0.48), () => 0.415, () => 0.4405, 0.0036, 24, 2, true), agibotLogo()));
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
  const lite = !!o.lite;                                                       // A2 Lite: same body in satin pearl-white plastic
  const plate = M.shell.clone(); plate.side = THREE.DoubleSide; if (!lite) plate.color.set(0xccd0d5);   // open leg plates (Ultra's a shade darker)
  const armShell = M.shell.clone(); if (!lite) armShell.envMapIntensity = 2.2;                         // Ultra's arms read brighter in the photos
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
    if (lite) {                                                                  // Lite: dark speaker grille on each chest side
      chest.add(mesh(T.sheet(s > 0 ? 0.97 : -1.23, s > 0 ? 1.23 : -0.97, () => 0.27, () => 0.375, 0.0045, 6, 6), sat));
      for (let r = 0; r < 7; r++) for (let c = 0; c < 3; c++) chest.add(at(sph(0.003, collar), ...T.pt(s * (1.02 + c * 0.08), 0.282 + r * 0.0135, 0.0058).toArray()));
    }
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
  const stripes = lite ? [0.04, 0.058, 0.072, 0.082, 0.088, 0.088, 0.082, 0.072, 0.058, 0.04] : [0.035, 0.05, 0.062, 0.066, 0.062, 0.05, 0.035];
  const mid = (stripes.length - 1) / 2, step = lite ? 0.0105 : 0.0115, cx0 = lite ? -0.03 : -0.022;    // Lite: the larger blue side pattern
  for (const s of [-1, 1]) stripes.forEach((len, i) => {
    const k = (i - mid) * step, cx = cx0 + 0.866 * k, cy = 0.1 + 0.5 * k;
    const pts = [-1, -0.5, 0, 0.5, 1].map(t => { const x = cx + dx * t * len / 2, y = cy + dy * t * len / 2; return Hs.pt(s * Hs.thOfX(x, y), y, 0.0025); });
    head.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, lite ? 0.0026 : 0.0022, 5, false), M.glow));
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
    const p = { hy: H0, shXL: 0.12, shXR: -0.12, elZL: 0.15, elZR: 0.15 };   // every pose carries hip height, so blends never sink it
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

// ---------- AGIBOT X2 / X2 Ultra: half-size humanoid, 1.31 m ----------
// Measured from AGIBOT's realistic X2 renders: glossy black head (dark visor, two white pill eyes), white satin barrel torso with an
// arched seam and a tilted collar, black waist corset and pelvis, domed hips, white rounded limbs with grey joint discs, yellow shoe
// rings. X2 Ultra adds the chest camera module and five-finger dexterous hands.
function buildX2(M, o) {
  const PI = Math.PI, H0 = 0.668, ultra = !!o.ultra, env = A2ENV ??= studioEnv();
  const phys = (color, roughness, metalness, clearcoat, envMapIntensity) =>
    new THREE.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat, clearcoatRoughness: 0.3, envMapIntensity });
  const gloss = phys(0x1e1e1f, 0.16, 0.2, 1, 1.3), joint = phys(0x3c3c3e, 0.45, 0.2, 0.3, 0.7), corset = phys(0x272728, 0.85, 0, 0, 0.3);
  const pelvisM = phys(0x232324, 0.5, 0.15, 0.4, 0.7), yellow = phys(0xeccf2c, 0.38, 0, 0.5, 0.8), sole = phys(0x2e2e30, 0.9, 0, 0, 0.3);
  const panel = phys(0x9a9a9c, 0.55, 0, 0.2, 0.6), sideM = phys(0x2a2a2b, 0.6, 0.1, 0.2, 0.5), groove = phys(0x8a8a8c, 0.6, 0, 0, 0.4);
  const shellDS = M.shell.clone(); shellDS.side = THREE.DoubleSide;
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xf7f7f7, toneMapped: false });
  const root = new THREE.Group(), hips = grp(root, 0, H0, 0);               // hip axis 0.668 m

  const P = torsoSurface([[-0.055, 0.0555, 0.06, 0], [-0.02, 0.08, 0.07, 0], [0.03, 0.093, 0.075, 0], [0.06, 0.09, 0.07, 0]], 3);
  hips.add(mesh(P.sheet(-PI, PI, () => -0.055, () => 0.06, 0, seg(48, 16), 8), pelvisM));
  hips.add(mesh(P.cap(-0.055), pelvisM)); hips.add(mesh(P.cap(0.06, true), pelvisM));
  for (let r = 0; r < 3; r++) for (let c = -4 + r; c <= 4 - r; c++)                                                    // perforated chevron
    hips.add(at(sph(0.0024, M.rubber), ...P.pt(P.thOfU(c * 0.075), 0.047 - r * 0.009, 0.0004).toArray()));

  const spine = grp(hips, 0, 0.069, 0), chest = grp(spine);                  // waist yaw 0.737 m
  chest.add(cyl(0.06, 0.06, 0.02, joint, 32));
  chest.add(at(cyl(0.08, 0.066, 0.118, corset, 36), 0, 0.068, 0));          // corset 0.746 -> 0.862 m
  const T = torsoSurface([[0.125, 0.08, 0.079, 0], [0.143, 0.0876, 0.083, 0], [0.164, 0.0997, 0.09, 0], [0.185, 0.1094, 0.097, 0],
    [0.206, 0.1169, 0.105, 0], [0.227, 0.1225, 0.112, 0], [0.248, 0.1265, 0.117, 0], [0.277, 0.1297, 0.121, 0], [0.323, 0.124, 0.116, 0],
    [0.353, 0.118, 0.11, 0], [0.378, 0.11, 0.102, 0], [0.411, 0.1, 0.09, 0], [0.44, 0.084, 0.08, 0], [0.458, 0.07, 0.072, 0]], 2.3, true);
  chest.add(mesh(T.sheet(-PI, PI, () => 0.125, th => 0.423 - 0.03 * Math.cos(th), 0, seg(96, 24), seg(40, 10)), shellDS));  // collar tilts: 1.13 front, 1.19 back
  chest.add(mesh(T.cap(0.4, true), M.rubber));                                // dark inside the collar
  const seamY = th => { const a = Math.abs(th); if (a <= 0.35) return 0.321; if (a <= 1.36) return 0.321 - 0.093 * (1 - Math.cos(PI * (a - 0.35) / 1.01)) / 2; return 0.228 - 0.065 * (a - 1.36) / 1.78; };
  chest.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 96 }, (_, i) => { const th = -PI + 2 * PI * i / 96; return T.pt(th, seamY(th), 0.0008); }), true), seg(160, 48), 0.0014, 5, true), groove));
  chest.add(mesh(T.sheet(T.thOfU(-0.21), T.thOfU(0.21), () => 0.347, () => 0.3565, 0.0016, 12, 1, true), agibotLogo('#8e8e90', 7)));
  if (ultra) {                                                                  // chest camera module
    const cx = T.pt(0, 0.268).x;
    chest.add(at(rb(0.012, 0.085, 0.038, 0.018, panel), cx, 0.268, 0));
    chest.add(at(rb(0.01, 0.072, 0.026, 0.012, M.glass), cx + 0.004, 0.268, 0));
    [[0.02, 0.004], [0, 0.0065], [-0.02, 0.004]].forEach(([dy, r]) => { const l = tor(r, 0.0012, panel); l.rotation.y = PI / 2; chest.add(at(l, cx + 0.0095, 0.268 + dy, 0)); });
  }
  chest.add(at(cyl(0.035, 0.035, 0.05, M.rubber, 20), 0, 0.418, 0));          // neck
  const neck = grp(chest, 0, 0.428, 0), head = grp(neck);                      // neck pivot 1.165 m
  const Hs = torsoSurface([[0.008, 0.055, 0.035, -0.006], [0.015, 0.064, 0.045, -0.006], [0.035, 0.07, 0.071, 0], [0.06, 0.0705, 0.08, 0],
    [0.08, 0.0705, 0.0815, 0.0005], [0.101, 0.068, 0.0755, 0.0015], [0.12, 0.059, 0.063, 0.003], [0.134, 0.051, 0.047, 0.002],
    [0.142, 0.035, 0.028, 0], [0.145, 0.012, 0.01, 0]], 2.4, true);
  head.add(mesh(Hs.sheet(-PI, PI, () => 0.008, () => 0.145, 0, seg(64, 16), seg(32, 10)), gloss));
  head.add(mesh(Hs.cap(0.008), gloss)); head.add(mesh(Hs.cap(0.145, true), gloss));
  head.add(mesh(Hs.sheet(-0.95, 0.95, () => 0.022, () => 0.13, 0.0012, 24, 12), M.glass));                  // visor
  for (const s of [-1, 1]) head.add(mesh(Hs.sheet(s > 0 ? 1.75 : -2.55, s > 0 ? 2.55 : -1.75, () => 0.02, () => 0.128, 0.001, 12, 10), sideM));   // side panels
  const eyes = [-1, 1].map(s => { const e = cap(0.0058, 0.018, eyeM); e.castShadow = false; head.add(at(e, ...Hs.pt(Hs.thOfU(s * 0.0272 / 0.0705), 0.078, 0.003).toArray())); return e; });

  const arms = {};
  for (const s of [-1, 1]) {
    const so = cyl(0.06, 0.06, 0.012, joint, 28); so.rotation.x = PI / 2; chest.add(at(so, 0, 0.343, s * 0.115));   // shoulder socket
    const pd = cyl(0.046, 0.046, 0.06, joint, 28); pd.rotation.x = PI / 2; chest.add(at(pd, 0, 0.343, s * 0.14));   // pitch drum
    const sh = grp(chest, 0, 0.35, s * 0.196);                                 // shoulder 1.087 m
    const rd = cyl(0.036, 0.036, 0.07, M.shell, 28); rd.rotation.z = PI / 2; sh.add(rd);                            // white roll disc
    for (const x of [-0.0355, 0.0355]) { const d = tor(0.0225, 0.0045, joint); d.rotation.y = PI / 2; sh.add(at(d, x, 0, 0)); }
    sh.add(at(cap(0.032, 0.15, M.shell), 0, -0.105, 0));                      // upper arm 0.21 m
    sh.add(at(cyl(0.0325, 0.0325, 0.003, joint, 20), 0, -0.1, 0));
    const el = grp(sh, 0, -0.21, 0);                                           // elbow 0.877 m
    const ej = cyl(0.03, 0.03, 0.07, joint, 20); ej.rotation.x = PI / 2; el.add(ej);
    el.add(at(ell(0.0225, 0.035, 0.008, M.shell), 0, 0, s * 0.034));          // white oval elbow cap
    el.add(at(cap(0.028, 0.12, M.shell), 0, -0.09, 0));                       // forearm 0.17 m
    const hand = grp(el, 0, -0.18, 0);
    if (ultra) {                                                               // five-finger dexterous hand
      hand.add(at(cyl(0.027, 0.027, 0.015, M.rubber, 16), 0, -0.002, 0));
      hand.add(at(rb(0.068, 0.072, 0.024, 0.01, joint), 0, -0.045, 0));
      hand.add(at(rb(0.058, 0.058, 0.006, 0.003, M.shell), 0, -0.045, s * 0.013));
      for (let f = 0; f < 4; f++) [0.026, 0.024, 0.021].reduce((y, len, k) => {
        hand.add(at(rb(0.0125, len, 0.0135, 0.005, M.shell), -0.024 + f * 0.016, y - len / 2, 0));
        if (k < 2) hand.add(at(sph(0.006, joint), -0.024 + f * 0.016, y - len - 0.0015, 0));
        return y - len - 0.003;
      }, -0.082);
      const th = grp(hand, 0.034, -0.05, -s * 0.008); th.rotation.z = 0.5;
      th.add(at(rb(0.013, 0.026, 0.013, 0.005, M.shell), 0, -0.013, 0)); th.add(at(rb(0.012, 0.022, 0.012, 0.005, M.shell), 0, -0.04, 0));
    } else {                                                                   // sculpted white mitten hand
      hand.add(at(rb(0.064, 0.08, 0.03, 0.013, M.shell), 0, -0.04, 0));
      hand.add(at(rb(0.06, 0.058, 0.026, 0.012, M.shell), -0.004, -0.1, 0));
      hand.add(at(rb(0.02, 0.05, 0.022, 0.009, M.shell), 0.036, -0.055, -s * 0.01));
    }
    arms[s] = { sh, el, hand };
  }

  const ring = (sh, hole, y0, y1, mOuter) => {                                // shoe pieces: shapes seen from above, extruded upwards
    if (hole) sh.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(sh, { depth: y1 - y0, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2, curveSegments: seg(24, 8) });
    g.rotateX(-PI / 2); g.translate(0, y0, 0); return mesh(g, mOuter);
  };
  const toeShape = (inset) => { const s = new THREE.Shape(); s.moveTo(0.01 + inset, -0.0675 + inset); s.lineTo(0.075, -0.0675 + inset); s.absellipse(0.075, 0, 0.06 - inset, 0.0675 - inset, -PI / 2, PI / 2, false); s.lineTo(0.01 + inset, 0.0675 - inset); s.closePath(); return s; };
  const heelShape = (inset) => { const s = new THREE.Shape(); s.moveTo(-0.005 - inset, 0.055 - inset); s.lineTo(-0.035, 0.055 - inset); s.absellipse(-0.035, 0, 0.05 - inset, 0.055 - inset, PI / 2, 3 * PI / 2, false); s.lineTo(-0.005 - inset, -0.055 + inset); s.closePath(); return s; };
  const legs = {};
  for (const s of [-1, 1]) {
    const hp = grp(hips, 0, 0, s * 0.118);
    hp.add(at(sph(0.063, joint), 0, 0, s * 0.014));                           // hip dome
    const TH = torsoSurface([[-0.268, 0.03, 0.034, 0], [-0.258, 0.05, 0.053, 0], [-0.24, 0.056, 0.058, 0], [-0.12, 0.0625, 0.065, 0], [0, 0.0625, 0.066, 0], [0.035, 0.055, 0.058, 0], [0.055, 0.035, 0.04, 0], [0.062, 0.012, 0.014, 0]], 2.8);
    hp.add(mesh(TH.sheet(-PI, PI, () => -0.268, () => 0.062, 0, seg(40, 12), seg(24, 8)), M.shell)); hp.add(mesh(TH.cap(-0.268), M.shell));   // rounded thigh end, knee joint shows below
    hp.add(at(rb(0.012, 0.012, 0.03, 0.005, M.rubber), ...TH.pt(s * 0.75, -0.178, 0).toArray()));          // thigh slot
    const kn = grp(hp, 0, -0.311, 0);                                          // knee 0.357 m
    const kj = cyl(0.046, 0.046, 0.1, joint, 24); kj.rotation.x = PI / 2; kn.add(kj);
    const SH = torsoSurface([[-0.252, 0.0525, 0.055, 0.002], [-0.2, 0.054, 0.058, 0.002], [-0.06, 0.062, 0.0625, 0], [-0.025, 0.062, 0.0625, 0], [-0.005, 0.05, 0.053, 0], [0.005, 0.02, 0.025, 0]], 2.8);
    kn.add(mesh(SH.sheet(-PI, PI, () => -0.252, () => 0.005, 0, seg(40, 12), seg(20, 8)), M.shell)); kn.add(mesh(SH.cap(-0.252), M.shell));
    kn.add(at(ell(0.0175, 0.0675, 0.004, panel), 0.01, -0.06, s * 0.062)); kn.add(at(ell(0.015, 0.025, 0.004, panel), 0.01, -0.222, s * 0.053));   // grey side ovals
    const an = grp(kn, 0, -0.283, 0);                                          // ankle 0.074 m
    an.add(at(rb(0.06, 0.06, 0.08, 0.015, sole), 0, 0, 0));
    const f = -0.074;                                                          // floor, relative to the ankle
    an.add(ring(toeShape(0), toeShape(0.02), f + 0.022, f + 0.064, yellow)); an.add(ring(heelShape(0), heelShape(0.018), f + 0.022, f + 0.052, yellow));
    an.add(ring(toeShape(0), null, f + 0.002, f + 0.016, sole)); an.add(ring(heelShape(0), null, f + 0.002, f + 0.016, sole));
    an.add(at(rb(0.2, 0.022, 0.08, 0.008, sole), 0.02, f + 0.02, 0));         // dark foot inside the open rings
    legs[s] = { hp, kn, an };
  }
  root.traverse(m => { const mt = m.material; if (mt?.isMeshStandardMaterial && !mt.envMap) mt.envMap = env; });

  const ids = ['idle', 'walk', 'wave', 'bow', 'dance'];
  const B = new Blender(ids, 'idle');
  const pose = (id, t) => {
    const p = { hy: H0, shXL: 0.1, shXR: -0.1, elZL: 0.2, elZR: 0.2 };
    if (id === 'idle') { p.hy = H0 + 0.003 * Math.sin(t * 1.6); p.hipX = 0.02 * Math.sin(t * 0.5); p.spX = -p.hipX; }
    if (id === 'walk') {
      const w = t * 2 * PI * 1.1, s = Math.sin(w), c = Math.cos(w);
      p.thZL = 0.42 * s; p.thZR = -0.42 * s;
      p.knZL = -0.75 * Math.max(0, c); p.knZR = -0.75 * Math.max(0, -c);
      p.anZL = -(p.thZL + p.knZL) * 0.8; p.anZR = -(p.thZR + p.knZR) * 0.8;
      p.shZL = -0.42 * s; p.shZR = 0.42 * s; p.elZL = 0.4; p.elZR = 0.4;
      p.hy = H0 - 0.008 - 0.015 * Math.abs(c); p.spY = 0.1 * s; p.hipX = 0.04 * s;
    }
    if (id === 'wave') { p.shXR = -1.5; p.elXR = -1.2 + 0.4 * Math.sin(t * 8); p.elZR = 0.2; p.spX = 0.05; p.headZ = 0.14; p.headX = -0.12; }
    if (id === 'bow') {
      p.spZ = -0.5; p.headZ = -0.25; p.hy = H0 - 0.015; p.knZL = p.knZR = -0.12; p.thZL = p.thZR = 0.08;
      p.shZL = p.shZR = 0.4; p.elZL = p.elZR = 0.9; p.shXL = 0.3; p.shXR = -0.3;
    }
    if (id === 'dance') {
      const b = t * PI * 2 * 1.1, s = Math.sin(b);
      p.hy = H0 - 0.01 + 0.02 * Math.sin(2 * b); p.knZL = p.knZR = -0.22 - 0.2 * Math.max(0, Math.sin(2 * b));
      p.thZL = p.thZR = 0.12; p.anZL = p.anZR = 0.1;
      p.spY = 0.4 * s; p.hipX = 0.06 * s; p.headZ = 0.15 * Math.sin(2 * b);
      p.shXL = 1.0 + 0.6 * s; p.shXR = -(1.0 - 0.6 * s); p.elZL = p.elZR = 1.3; p.shZL = 0.4; p.shZR = 0.4;
    }
    return p;
  };
  return {
    root, height: 1.31, actions: [['idle', 'Stand'], ['walk', 'Walk'], ['wave', 'Wave'], ['bow', 'Bow'], ['dance', 'Dance']],
    setAction: id => B.set(id, 0),
    update(dt, t, cam) {
      B.step(dt);
      const p = B.mix(id => pose(id, t));
      hips.position.y = p.hy ?? H0; hips.rotation.x = p.hipX ?? 0;
      spine.rotation.set(p.spX ?? 0, p.spY ?? 0, p.spZ ?? 0);
      const look = clamp(lookYaw(root, cam), -0.8, 0.8) * (B.w.idle + B.w.wave);
      head.rotation.set(p.headX ?? 0, look, p.headZ ?? 0);
      const blink = (t % 4.3) < 0.15 ? Math.max(0.1, Math.abs(Math.cos((t % 4.3) / 0.15 * PI))) : 1;
      eyes.forEach(e => (e.scale.y = blink));
      for (const s of [-1, 1]) {
        const k = s > 0 ? 'R' : 'L', g = legs[s];
        g.hp.rotation.set(0, 0, p['thZ' + k] ?? 0); g.kn.rotation.z = p['knZ' + k] ?? 0; g.an.rotation.z = p['anZ' + k] ?? 0;
        setArm(arms[s], p, s);
      }
      locomote(root, 0.42 * B.w.walk, 0.38 * B.w.walk, dt);
    },
  };
}

// ---------- AGIBOT G2: wheeled industrial humanoid, 1.75 m (folds down to 1.225 m) ----------
// Measured from AGIBOT's G2 renders (true side, front and top views): rounded two-tone base on four wheels with a well for the
// folding Z-leg (dark ribbed shin, twin white thigh plates), white torso with black side grilles and amber LED arcs, black
// shoulder actuators, white arms, black five-finger hands, and a bullet head with a ring light, sensor bar and ear cameras.
function buildG2(M, o) {
  const PI = Math.PI, env = A2ENV ??= studioEnv();
  const phys = (color, roughness, metalness, clearcoat, envMapIntensity) =>
    new THREE.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat, clearcoatRoughness: 0.3, envMapIntensity });
  const blk = phys(0x2a2a2b, 0.7, 0.1, 0.15, 0.5), deck = phys(0x1b1b1c, 0.6, 0.1, 0.2, 0.5), door = phys(0x4a4a4b, 0.6, 0.1, 0.2, 0.5);
  const shinM = phys(0x5a5a5c, 0.55, 0.2, 0.2, 0.6), hipM = phys(0x6e6e70, 0.5, 0.3, 0.3, 0.7), act = phys(0x3d3d3e, 0.45, 0.25, 0.4, 0.8);
  const grille = phys(0x363637, 0.8, 0.1, 0, 0.4), gloss = phys(0x262627, 0.16, 0.2, 1, 1.3), fabric = phys(0x141414, 0.95, 0, 0, 0.2);
  const hub = phys(0x656566, 0.4, 0.6, 0.2, 0.8), handM = phys(0x1e1e1f, 0.5, 0.2, 0.3, 0.6), plateG = phys(0x8c8c8d, 0.45, 0.4, 0.3, 0.8);
  const badge = phys(0xbdbdbd, 0.5, 0, 0.3, 0.6), gold = phys(0xd2a045, 0.6, 0.3, 0, 0.5), red = phys(0xb8321a, 0.4, 0, 0.6, 0.6);
  const amber = new THREE.MeshStandardMaterial({ color: 0xffd21a, emissive: 0xffc81a, emissiveIntensity: 2.2, toneMapped: false });
  const ringM = new THREE.MeshBasicMaterial({ color: 0xeaf6ff, toneMapped: false });
  const root = new THREE.Group();

  // base: rounded superellipse 0.764 x 0.636 m, black below 0.295 m, white upper shell over the front two-thirds
  const Bs = torsoSurface([[0.057, 0.8], [0.1, 0.95], [0.18, 1], [0.27, 1], [0.3, 0.97], [0.35, 0.9], [0.383, 0.73], [0.394, 0.61], [0.402, 0.4]]
    .map(([y, f]) => [y, 0.318 * f, 0.382 * f, 0]), 2.5, true);
  root.add(mesh(Bs.sheet(-PI, PI, () => 0.057, () => 0.402, 0, seg(96, 24), seg(28, 10)), blk));
  root.add(mesh(Bs.cap(0.057), blk)); root.add(mesh(Bs.cap(0.402, true), M.shell));
  const tA = Bs.thOfX(-0.1, 0.33), tB = Bs.thOfX(0.1, 0.3);
  root.add(mesh(Bs.sheet(-tA, tA, th => { const a = Math.abs(th); return a < tB ? 0.295 : 0.295 + 0.107 * ((a - tB) / (tA - tB)) ** 1.3; }, () => 0.402, 0.0015, seg(96, 24), seg(16, 8)), M.shell));
  root.add(at(rb(0.46, 0.08, 0.28, 0.1, deck), 0.09, 0.372, 0));             // the leg's well, open to the front-top
  for (const s of [-1, 1]) {
    const a0 = Bs.thOfX(0.13, 0.17), a1 = Bs.thOfX(-0.165, 0.17);
    root.add(mesh(Bs.sheet(s > 0 ? a0 : -a1, s > 0 ? a1 : -a0, () => 0.07, () => 0.29, 0.002, 12, 6), door));                 // battery door
    root.add(at(rb(0.16, 0.05, 0.012, 0.02, deck), -0.01, 0.21, s * 0.318));                                                    // pull-out handle
    root.add(mesh(Bs.sheet(s > 0 ? Bs.thOfX(-0.03, 0.1) : -a1, s > 0 ? a1 : -Bs.thOfX(-0.03, 0.1), () => 0.075, () => 0.135, 0.0028, 8, 2), badge));   // battery-tray label panel
    for (const x of [0.19, -0.21]) { const p = Bs.pt(s * Bs.thOfX(x, 0.23), 0.23, 0); root.add(at(rb(0.065, 0.04, 0.02, 0.019, grille), p.x, p.y, p.z));
      for (const d of [-0.016, 0.016]) root.add(at(sph(0.0085, M.glass), p.x + d, p.y, p.z + s * 0.009)); }                     // side sensor windows
    root.add(at(rb(0.02, 0.04, 0.065, 0.019, grille), s * 0.381, 0.23, 0));                                                     // front / rear windows
    root.add(at(rb(0.05, 0.008, 0.012, 0.004, amber), -0.13, 0.372, s * 0.242));                                                // yellow side light
  }
  const wheels = [];
  for (const x of [0.237, -0.256]) for (const s of [-1, 1]) {
    const w = grp(root, x, 0.073, s * 0.262);
    const t = cyl(0.0725, 0.0725, 0.05, M.rubber, 28); t.rotation.x = PI / 2; w.add(t);
    const h = cyl(0.045, 0.045, 0.052, hub, 24); h.rotation.x = PI / 2; w.add(h);
    w.add(at(rb(0.035, 0.012, 0.004, 0.005, gold), 0, 0, s * 0.027));
    wheels.push(w);
  }
  for (const [x, z, y] of [[0.155, -0.17, 0.393], [-0.24, 0.2, 0.37]]) {     // two lidars on one diagonal
    root.add(at(cyl(0.0375, 0.0375, 0.012, M.shell, 24), x, y, z));
    root.add(at(cyl(0.025, 0.025, 0.04, gloss, 24), x, y + 0.025, z)); root.add(at(sph(0.025, gloss), x, y + 0.045, z));
  }

  // folding leg: ankle hinge in the well, dark ribbed shin up-and-back to the knee, twin white thigh plates forward to the hip
  const ank = grp(root, 0.09, 0.17, 0);
  const ss = new THREE.Shape(); ss.moveTo(-0.12, -0.03); ss.lineTo(0.12, -0.03); ss.lineTo(0.055, 0.42); ss.lineTo(-0.055, 0.42); ss.closePath();
  const sg = new THREE.ExtrudeGeometry(ss, { depth: 0.11, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 });
  sg.translate(0, 0, -0.055); sg.rotateY(PI / 2); ank.add(mesh(sg, shinM));
  for (let i = -2; i <= 2; i++) ank.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.34, 0.007), act), 0.067, 0.2, i * 0.019));   // ribbed front
  const knee = grp(ank, 0, 0.401, 0);
  const kj = cyl(0.05, 0.05, 0.2, act, 24); kj.rotation.x = PI / 2; knee.add(kj);
  for (const s of [-1, 1]) {
    const pl = new THREE.Shape(); pl.absarc(0, 0, 0.071, PI, 2 * PI, false); pl.absarc(0, 0.38, 0.071, 0, PI, false); pl.closePath();
    const pg = new THREE.ExtrudeGeometry(pl, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3, curveSegments: seg(20, 8) });
    pg.translate(0, 0, -0.0225); knee.add(at(mesh(pg, M.shell), 0, 0, s * 0.1));
    knee.add(at(ell(0.0575, 0.081, 0.003, badge), 0, 0.24, s * 0.1305));      // "AGIBOT G2" badge
  }
  const hip = grp(knee, 0, 0.38, 0);                                           // hip 0.88 m; the upper body stays upright
  hip.add(at(rb(0.255, 0.205, 0.2, 0.05, M.shell), -0.01, 0.0375, 0));        // pelvis yoke 0.815-1.02 m
  for (const s of [-1, 1]) { const h = cyl(0.075, 0.075, 0.147, hipM, 28); h.rotation.z = PI / 2; hip.add(at(h, -0.1435, 0.01, s * 0.09)); }

  // torso: measured cross-sections from the seam (1.02 m) to the neck
  const waist = grp(hip, -0.01, 0.14, 0), chest = grp(waist);
  const T = torsoSurface([[0, 0.087, 0.112, -0.001], [0.05, 0.087, 0.103, 0.003], [0.12, 0.095, 0.1, 0], [0.17, 0.109, 0.1095, -0.0055],
    [0.22, 0.121, 0.1265, -0.0085], [0.26, 0.135, 0.136, -0.006], [0.29, 0.15, 0.1455, -0.0005], [0.32, 0.152, 0.144, -0.004], [0.38, 0.151, 0.126, -0.009],
    [0.42, 0.14, 0.105, -0.015], [0.44, 0.115, 0.079, -0.031], [0.46, 0.089, 0.07, -0.025], [0.48, 0.066, 0.06, -0.02]], 2.6, true);
  chest.add(mesh(T.sheet(-PI, PI, () => 0, () => 0.48, 0, seg(96, 24), seg(48, 12)), M.shell));
  chest.add(mesh(T.cap(0), M.shell)); chest.add(mesh(T.cap(0.48, true), fabric));
  chest.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 64 }, (_, i) => T.pt(-PI + 2 * PI * i / 64, 0.004, 0.001)), true), seg(96, 32), 0.002, 5, true), act));   // waist seam
  const tf = T.thOfX(0.07, 0.3), tb = T.thOfX(-0.09, 0.3);
  for (const s of [-1, 1]) {
    chest.add(mesh(T.sheet(s > 0 ? tf : -tb, s > 0 ? tb : -tf, th => 0.19 - 0.1 * (Math.abs(th) - tf) / (tb - tf), () => 0.4, 0.0015, 16, 16), grille));   // black side grille
    chest.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0.19, 0.24, 0.29, 0.335].map(y => T.pt(s * (tf - 0.03), y, 0.003))), 16, 0.0035, 6, false), amber));   // amber LED arc
  }
  const vU = T.thOfU(0.62);
  chest.add(mesh(T.sheet(-vU, vU, th => 0.406 + 0.074 * Math.min(1, Math.abs(Math.sin(th)) ** (2 / 2.6) / 0.6), () => 0.48, 0.0015, 24, 8), fabric));   // black V mesh at the collar
  const nk = cyl(1, 1, 0.11, fabric, 24); nk.scale.set(0.0575, 1, 0.05); chest.add(at(nk, -0.02, 0.485, 0));               // neck
  chest.add(at(rb(0.01, 0.021, 0.065, 0.0105, grille), T.pt(0, 0.254).x, 0.254, 0));                                       // chest slot
  chest.add(at(logoPlate(0.095, '#8a8a8a', 7), T.pt(0, 0.315).x + 0.002, 0.315, 0));
  const es = cyl(0.019, 0.019, 0.025, red, 20); es.rotation.z = PI / 2; chest.add(at(es, T.pt(PI, 0.096).x - 0.01, 0.096, 0));   // e-stop on the back

  const neck = grp(chest, -0.02, 0.53, 0), head = grp(neck);                   // neck pivot 1.55 m
  const Hs = torsoSurface([[-0.03, 0.045, 0.024, 0.079], [0, 0.057, 0.0515, 0.0635], [0.035, 0.068, 0.0755, 0.0455], [0.066, 0.077, 0.093, 0.03],
    [0.09, 0.078, 0.094, 0.029], [0.11, 0.078, 0.095, 0.023], [0.13, 0.076, 0.093, 0.019], [0.15, 0.074, 0.0935, 0.0265], [0.17, 0.068, 0.0885, 0.0345],
    [0.18, 0.061, 0.0755, 0.0335], [0.19, 0.048, 0.0545, 0.0295], [0.195, 0.035, 0.035, 0.025], [0.2, 0.01, 0.01, 0.025]], 2.6, true);
  head.add(mesh(Hs.sheet(-PI, PI, () => -0.03, () => 0.2, 0, seg(64, 16), seg(40, 12)), gloss));
  head.add(mesh(Hs.cap(-0.03), gloss)); head.add(mesh(Hs.cap(0.2, true), gloss));
  head.add(mesh(Hs.sheet(-Hs.thOfU(0.75), Hs.thOfU(0.75), () => -0.03, () => 0.14, 0.0012, 24, 16), M.glass));            // smoked visor
  head.add(at(rb(0.012, 0.022, 0.117, 0.011, M.glass), Hs.pt(0, 0.153).x, 0.153, 0));                                      // sensor bar
  for (const z of [-0.04, -0.014, 0.014, 0.04]) { const l = tor(0.005, 0.0012, plateG); l.rotation.y = PI / 2; head.add(at(l, Hs.pt(0, 0.153).x + 0.007, 0.153, z)); }
  const rx = Hs.pt(0, 0.068).x;
  const rg = tor(0.0258, 0.0036, ringM); rg.rotation.y = PI / 2; rg.castShadow = false; head.add(at(rg, rx + 0.002, 0.068, 0));   // ring light
  const rd = cyl(0.022, 0.022, 0.002, grille, 24); rd.rotation.z = PI / 2; head.add(at(rd, rx + 0.0015, 0.068, 0));
  for (const s of [-1, 1]) {
    const ec = cyl(0.009, 0.009, 0.004, M.glass, 16); ec.rotation.x = PI / 2;
    head.add(at(tor(0.011, 0.0025, plateG), 0.055, 0.072, s * 0.079)); head.add(at(ec, 0.055, 0.072, s * 0.078));   // ear cameras
    head.add(at(rb(0.06, 0.006, 0.006, 0.003, amber), -0.02, 0.058, s * 0.0765));                                         // amber strip
    head.add(mesh(Hs.sheet(s > 0 ? Hs.thOfX(0.058, 0.12) : -Hs.thOfX(-0.069, 0.12), s > 0 ? Hs.thOfX(-0.069, 0.12) : -Hs.thOfX(0.058, 0.12), () => 0.08, () => 0.168, 0.001, 10, 8), grille));
  }

  const arms = {};
  for (const s of [-1, 1]) {
    const ij = cyl(0.05, 0.05, 0.06, hipM, 24); ij.rotation.x = PI / 2; chest.add(at(ij, 0, 0.34, s * 0.165));   // inner shoulder joint
    const sh = grp(chest, 0.02, 0.335, s * 0.232);                              // shoulder 1.355 m
    const ac = cyl(0.06, 0.06, 0.095, act, 32); ac.rotation.z = PI / 2; sh.add(ac);                               // actuator, axis along x
    sh.add(at(logoPlate(0.05, '#9a9a9a', 8), 0.049, 0.012, 0)); sh.add(at(rb(0.002, 0.008, 0.026, 0.004, plateG), 0.049, -0.012, 0));
    sh.add(at(cyl(0.0435, 0.0435, 0.245, M.shell, 24), 0, -0.16, 0));           // upper arm, Ø 0.087
    sh.add(at(cyl(0.044, 0.044, 0.004, act, 24), 0, -0.07, 0));
    const el = grp(sh, 0, -0.285, 0);                                           // elbow 1.07 m
    const ec = cyl(0.045, 0.045, 0.095, M.shell, 24); ec.rotation.x = PI / 2; el.add(ec);
    el.add(at(cyl(0.0435, 0.0375, 0.3, M.shell, 24), 0, -0.17, 0));             // forearm
    el.add(at(cyl(0.041, 0.041, 0.004, act, 24), 0, -0.08, 0));
    el.add(at(rb(0.06, 0.05, 0.07, 0.012, handM), 0, -0.335, 0));               // wrist yoke
    const hand = grp(el, 0, -0.36, 0);
    hand.add(at(rb(0.1, 0.085, 0.035, 0.012, handM), 0, -0.045, 0));
    hand.add(at(rb(0.08, 0.068, 0.004, 0.003, plateG), 0, -0.045, s * 0.019));
    hand.add(at(rb(0.004, 0.06, 0.004, 0.002, amber), -0.05, -0.045, s * 0.019));
    for (let f = 0; f < 4; f++) [0.032, 0.028, 0.025].reduce((y, len) => { hand.add(at(rb(0.017, len, 0.017, 0.006, handM), -0.033 + f * 0.022, y - len / 2, 0)); return y - len - 0.002; }, -0.09);
    const th = grp(hand, 0.05, -0.05, -s * 0.01); th.rotation.z = 0.55; th.add(at(rb(0.018, 0.07, 0.018, 0.006, handM), 0, -0.035, 0));
    arms[s] = { sh, el, hand };
  }
  root.traverse(m => { const mt = m.material; if (mt?.isMeshStandardMaterial && !mt.envMap) mt.envMap = env; });

  const tote = new THREE.Group();
  tote.add(rb(0.3, 0.14, 0.24, 0.02, new THREE.MeshPhysicalMaterial({ color: 0x2f6fd6, roughness: .5, clearcoat: .3 })));
  tote.visible = false; root.add(tote);
  const A0 = Math.atan2(0.172, 0.362), V = () => new THREE.Vector3();
  const ids = ['idle', 'drive', 'height', 'pick'];
  const B = new Blender(ids, 'idle');
  let spin = 0;
  const pose = (id, t) => {
    const p = { c: 0, bend: 0, shXL: 0.06, shXR: -0.06, elZL: 0.25, elZR: 0.25 };
    if (id === 'idle') p.c = 0.012 * (1 + Math.sin(t * 1.3));
    if (id === 'drive') { p.c = 0.12; p.elZL = p.elZR = 1.1; p.shZL = p.shZR = 0.1; }
    if (id === 'height') { p.c = 0.5 - 0.5 * Math.cos((t - B.t0) * 1.1); p.elZL = p.elZR = 0.5; }
    if (id === 'pick') {
      const c = ((t - B.t0) % 6) / 6;
      const down = c < 0.5 ? Math.sin(Math.min(1, c / 0.25) * PI / 2) : Math.sin(Math.max(0, (0.75 - c) / 0.25) * PI / 2);
      p.c = 0.55 * down; p.bend = -0.35 * down; p.spY = 0;
      p.shZL = p.shZR = 0.45 + 0.55 * down; p.elZL = p.elZR = 0.7 - 0.3 * down;
      p.shXL = 0.22; p.shXR = -0.22; p.carry = c > 0.22 && c < 0.6 ? 1 : 0;
    }
    return p;
  };
  return {
    root, height: 1.75, actions: [['idle', 'Ready'], ['drive', 'Drive'], ['height', 'Raise & lower'], ['pick', 'Pick & place']],
    setAction: id => B.set(id, root.userData.t ?? 0),
    update(dt, t, cam) {
      root.userData.t = t;
      B.step(dt);
      const p = B.mix(id => pose(id, t));
      const a = A0 + 0.5 * p.c, b = Math.asin(clamp((0.401 * Math.sin(a) - 0.02) / 0.38, -1, 1));   // fold the knee, hip stays over the base
      ank.rotation.z = a; knee.rotation.z = -(a + b); hip.rotation.z = b + p.bend;
      waist.rotation.y = p.spY ?? 0;
      head.rotation.y = clamp(lookYaw(root, cam), -0.7, 0.7) * B.w.idle;
      for (const s of [-1, 1]) setArm(arms[s], p, s);
      tote.visible = (p.carry ?? 0) > 0.5 && B.w.pick > 0.5;
      if (tote.visible) {
        const u = arms[1].hand.getWorldPosition(V()), w = arms[-1].hand.getWorldPosition(V());
        root.worldToLocal(u.add(w).multiplyScalar(0.5)); tote.position.copy(u).add(new THREE.Vector3(0.02, -0.12, 0));
      }
      spin += dt * 7 * B.w.drive; wheels.forEach(w => (w.rotation.z = -spin));
      locomote(root, 0.5 * B.w.drive, 0.4 * B.w.drive, dt);
    },
  };
}

// ---------- AGIBOT A2-W (now sold as G1 MAX): dual-arm torso on a vented tower, four-wheel-drive base ----------
// Built from AGIBOT's product shots at the listed 0.77 x 0.62 x 1.63 m: brushed-aluminium skirt under a black deck, black louvred
// tower with an open camera frame on top, silver torso carriage (lifts and tilts) with head box, portrait face screen and arch light.
function buildA2W(M, o) {
  const PI = Math.PI, env = A2ENV ??= studioEnv();
  const phys = (color, roughness, metalness, clearcoat, envMapIntensity) =>
    new THREE.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat, clearcoatRoughness: 0.35, envMapIntensity });
  const alu = phys(0xb9bcc1, 0.3, 0.85, 0.15, 1.1), deck = phys(0x1e1f22, 0.5, 0.2, 0.35, 0.6), tower = phys(0x2f3033, 0.62, 0.12, 0.15, 0.5);
  const slat = phys(0x151517, 0.7, 0.1, 0, 0.3), grip = phys(0x1c1c1e, 0.45, 0.25, 0.4, 0.7);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const root = new THREE.Group();

  const wheels = [];                                                           // four-wheel drive, tucked under the skirt
  for (const x of [-0.25, 0.25]) for (const z of [-0.2, 0.2]) { const w = grp(root, x, 0.05, z), t = cyl(0.05, 0.05, 0.045, M.rubber, 24); t.rotation.x = PI / 2; w.add(t); wheels.push(w); }
  root.add(at(rb(0.77, 0.17, 0.62, 0.075, alu), 0, 0.145, 0));               // aluminium skirt
  for (const z of [-1, 1]) root.add(at(rb(0.004, 0.14, 0.004, 0.0015, slat), -0.16, 0.145, z * 0.3115));   // panel seams
  root.add(at(rb(0.75, 0.1, 0.6, 0.05, deck), 0, 0.275, 0));                  // black deck, 0.33 m high
  root.add(at(cyl(0.022, 0.022, 0.012, M.glass, 20), 0.22, 0.33, 0));        // deck sensor

  const TX = -0.2, TD = 0.28, TW = 0.34, TF = TX + TD / 2;                    // tower centre, depth, width; front face at x = -0.06
  root.add(at(rb(TD, 1.08, TW, 0.025, tower), TX, 0.87, 0));                   // 0.33 -> 1.41 m
  const fl = new THREE.Shape(); fl.moveTo(TF - 0.01, 0.325); fl.lineTo(TF + 0.11, 0.325); fl.lineTo(TF + 0.11, 0.36); fl.lineTo(TF - 0.01, 0.53); fl.closePath();
  const fg = new THREE.ExtrudeGeometry(fl, { depth: TW, bevelEnabled: false }); fg.translate(0, 0, -TW / 2); root.add(mesh(fg, tower));   // flared foot
  root.add(at(rb(0.01, 0.84, TW - 0.06, 0.004, slat), TF + 0.001, 0.965, 0)); // louvred front, seen above and below the torso
  for (let y = 0.56; y < 1.38; y += 0.017) root.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.005, TW - 0.075), tower), TF + 0.006, y, 0));
  for (const s of [-1, 1]) root.add(at(rb(0.05, 0.62, 0.006, 0.003, slat), TX - 0.07, 0.93, s * (TW / 2 + 0.001)));   // side vents
  const tube = (a, b) => { const v = V().subVectors(b, a), c = cyl(0.014, 0.014, v.length(), deck, 12); c.position.copy(a).add(b).multiplyScalar(0.5); c.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize()); root.add(c); };
  const fy0 = 1.4, fy1 = 1.615, fz = 0.15, fx0 = TF - 0.016, fx1 = TX - TD / 2 + 0.03;          // open frame on top, 1.63 m
  for (const x of [fx0, fx1]) { for (const z of [-fz, fz]) { tube(V(x, fy0, z), V(x, fy1, z)); root.add(at(sph(0.014, deck), x, fy1, z)); } tube(V(x, fy1, -fz), V(x, fy1, fz)); }
  for (const z of [-fz, fz]) tube(V(fx0, fy1, z), V(fx1, fy1, z));
  root.add(at(cyl(0.03, 0.03, 0.012, deck, 20), fx0, fy1 - 0.01, 0));
  root.add(at(mesh(new THREE.SphereGeometry(0.024, seg(20, 8), 8, 0, 2 * PI, PI / 2, PI / 2), M.glass), fx0, fy1 - 0.015, 0));   // dome camera

  const lift = grp(root, TF, 0.75, 0), car = grp(lift);                        // carriage rides the tower face; torso bottom 0.75 m
  const C = 0.1;                                                               // torso centre, in front of the tower face
  car.add(at(rb(0.05, 0.42, 0.16, 0.012, tower), 0.02, 0.23, 0));             // rail plate
  car.add(at(rb(0.13, 0.48, 0.2, 0.04, M.shell), C, 0.24, 0));                // silver torso, 0.2 m wide
  car.add(at(logoPlate(0.1), C + 0.0656, 0.34, 0));
  const arch = [[-0.062, -0.042], [-0.058, -0.012], [-0.04, 0], [0.04, 0], [0.058, -0.012], [0.062, -0.042]];
  const archTube = (dy, r, mt) => car.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arch.map(([z, y]) => V(C + 0.065, 0.275 + y + dy, z))), 40, r, 8, false), mt));
  archTube(0.014, 0.0075, tower); archTube(0, 0.0036, M.glow);                // dark brow over the blue arch light
  car.add(at(rb(0.1, 0.05, 0.12, 0.015, tower), C - 0.005, 0.505, 0));        // neck
  const head = grp(car, C, 0.53, 0);                                           // head box 1.26-1.41 m
  head.add(at(rb(0.12, 0.15, 0.13, 0.022, M.shell), 0, 0.075, 0));
  head.add(at(rb(0.008, 0.13, 0.112, 0.014, M.glass), 0.058, 0.072, 0));     // black face
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.092), new THREE.MeshBasicMaterial({ color: 0xf2f4f6, toneMapped: false }));
  scr.rotation.y = PI / 2; head.add(at(scr, 0.0625, 0.068, 0));               // portrait face screen
  head.add(at(rb(0.004, 0.01, 0.07, 0.004, M.joint), 0.0625, 0.13, 0));      // top sensor bar

  const arms = {};
  for (const s of [-1, 1]) {
    const sm = cyl(0.052, 0.052, 0.14, M.shell, 28); sm.rotation.x = PI / 2; car.add(at(sm, C - 0.01, 0.42, s * 0.17));   // shoulder module
    car.add(at(sph(0.052, M.shell), C - 0.01, 0.42, s * 0.24));
    const sh = grp(car, C - 0.01, 0.39, s * 0.245);                            // shoulder 1.14 m
    sh.add(at(cyl(0.047, 0.044, 0.26, M.shell, 24), 0, -0.14, 0));
    sh.add(at(cyl(0.0475, 0.0475, 0.005, tower, 24), 0, -0.02, 0));
    const ring = tor(0.0452, 0.0032, M.glow); ring.rotation.x = PI / 2; sh.add(at(ring, 0, -0.16, 0));   // blue status ring
    const el = grp(sh, 0, -0.3, 0);                                            // elbow 0.84 m
    el.add(sph(0.05, M.shell));
    const ej = cyl(0.045, 0.045, 0.11, M.shell, 24); ej.rotation.x = PI / 2; el.add(ej);
    el.add(at(cyl(0.041, 0.036, 0.25, M.shell, 24), 0, -0.15, 0));            // forearm
    el.add(at(cyl(0.032, 0.032, 0.03, tower, 20), 0, -0.285, 0));            // wrist
    const hand = grp(el, 0, -0.31, 0);                                         // two-finger gripper with wrist camera
    hand.add(at(rb(0.07, 0.06, 0.07, 0.012, grip), 0, -0.02, 0));
    for (const z of [-0.018, 0.018]) hand.add(at(rb(0.014, 0.075, 0.016, 0.005, grip), 0, -0.085, z));
    hand.add(at(rb(0.03, 0.03, 0.04, 0.006, grip), 0.05, 0.01, 0));
    arms[s] = { sh, el, hand };
  }
  root.traverse(m => { const mt = m.material; if (mt?.isMeshStandardMaterial && !mt.envMap) mt.envMap = env; });

  const tote = new THREE.Group();                                              // a tote the arms pick up during "Pick & place"
  tote.add(rb(0.3, 0.14, 0.24, 0.02, new THREE.MeshPhysicalMaterial({ color: 0x2f6fd6, roughness: .5, clearcoat: .3 })));
  tote.visible = false; root.add(tote);
  const ids = ['idle', 'drive', 'pick'];
  const B = new Blender(ids, 'idle');
  let spin = 0;
  const pose = (id, t) => {
    const p = { lift: 0.75, shXL: 0.06, shXR: -0.06, elZL: 1.45, elZR: 1.45 };
    if (id === 'idle') p.lift += 0.004 * Math.sin(t * 1.5);
    if (id === 'drive') { p.elZL = p.elZR = 1.95; p.shZL = p.shZR = -0.1; }
    if (id === 'pick') {
      const c = ((t - B.t0) % 6) / 6;                                          // 6 s cycle: reach down, grab, raise, put back
      const down = c < 0.5 ? Math.sin(Math.min(1, c / 0.25) * PI / 2) : Math.sin(Math.max(0, (0.75 - c) / 0.25) * PI / 2);
      p.lift = 0.75 - 0.2 * down; p.tilt = -0.16 * down;
      p.shZL = p.shZR = 0.25 + 0.45 * down; p.elZL = p.elZR = 1.35 - 0.45 * down;
      p.shXL = 0.2; p.shXR = -0.2; p.carry = c > 0.22 && c < 0.6 ? 1 : 0;
    }
    return p;
  };
  return {
    root, height: 1.63, actions: [['idle', 'Ready'], ['drive', 'Drive'], ['pick', 'Pick & place']],
    setAction: id => B.set(id, root.userData.t ?? 0),
    update(dt, t, cam) {
      root.userData.t = t;
      B.step(dt);
      const p = B.mix(id => pose(id, t));
      lift.position.y = p.lift; car.rotation.z = p.tilt ?? 0;
      head.rotation.y = clamp(lookYaw(root, cam), -0.6, 0.6) * B.w.idle;
      for (const s of [-1, 1]) setArm(arms[s], p, s);
      tote.visible = (p.carry ?? 0) > 0.5 && B.w.pick > 0.5;
      if (tote.visible) {
        const a = arms[1].hand.getWorldPosition(V()), b = arms[-1].hand.getWorldPosition(V());
        root.worldToLocal(a.add(b).multiplyScalar(0.5)); tote.position.copy(a).add(V(0.02, -0.1, 0));
      }
      spin += dt * 9 * B.w.drive; wheels.forEach(w => (w.rotation.z = -spin));
      locomote(root, 0.5 * B.w.drive, 0.4 * B.w.drive, dt);
    },
  };
}

// ---------- AGIBOT C5 cleaning robot, measured from AGIBOT's C5 renders (1.10 m to the e-stop) ----------
function buildC5(M, o) {
  const PI = Math.PI, env = A2ENV ??= studioEnv();
  const phys = (color, roughness, metalness, clearcoat, envMapIntensity) =>
    new THREE.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat, clearcoatRoughness: 0.35, envMapIntensity });
  const lav = M.shell, black = phys(0x0c0c0d, 0.8, 0, 0, 0.3), rim = phys(0x1b1b1d, 0.45, 0.1, 0.4, 0.6), lidTop = phys(0x3f3f42, 0.7, 0.05, 0.1, 0.5);
  const lidSide = phys(0x2a2a2e, 0.6, 0.05, 0.2, 0.5), visor = phys(0x050507, 0.08, 0.2, 1, 1.4), pod = phys(0x303030, 0.2, 0.2, 0.8, 0.9);
  const rubber = phys(0x2e2e33, 0.9, 0, 0, 0.3), blue = phys(0x0571b5, 0.25, 0.1, 0.8, 0.8), redM = phys(0xd61d1c, 0.25, 0, 0.8, 0.8);
  const strip = new THREE.MeshStandardMaterial({ color: 0x9a84e0, emissive: 0x9a84e0, emissiveIntensity: 2.6, toneMapped: false });
  const root = new THREE.Group();
  root.add(at(rb(0.604, 0.18, 0.62, 0.07, lav), 0, 0.125, 0));               // base shell 0.035-0.215 m
  root.add(at(rb(0.004, 0.17, 0.004, 0.0015, rim), 0.19, 0.125, 0.3105)); root.add(at(rb(0.004, 0.17, 0.004, 0.0015, rim), 0.19, 0.125, -0.3105));
  root.add(at(rb(0.27, 0.06, 0.54, 0.02, black), -0.015, 0.243, 0));        // dark recessed waist
  const cam = cyl(0.0225, 0.0225, 0.05, M.glass, 18); cam.rotation.z = PI / 2; root.add(at(cam, 0.14, 0.243, 0));
  // hood: rounded-rectangle loft 0.27 -> 0.975 m, then the dark rim to 1.012 m
  const T = torsoSurface([[0.27, 0.3, 0.295, 0.005], [0.3, 0.3, 0.295, 0.005], [0.6, 0.289, 0.28, 0], [0.9, 0.267, 0.2835, -0.0165], [0.975, 0.25, 0.2775, -0.0225], [1.012, 0.24, 0.265, -0.025]], 6, true);
  root.add(mesh(T.sheet(-PI, PI, () => 0.27, () => 0.975, 0, seg(96, 32), seg(24, 8)), lav));
  root.add(mesh(T.sheet(-PI, PI, () => 0.975, () => 1.012, 0, seg(96, 32), 3), rim));
  root.add(at(rb(0.525, 0.053, 0.43, 0.02, lidSide), -0.0175, 1.0385, 0));   // lid
  root.add(at(rb(0.49, 0.004, 0.39, 0.002, lidTop), -0.0175, 1.0655, 0));
  root.add(at(cyl(0.045, 0.045, 0.003, M.white, 28), 0, 1.068, 0));          // e-stop label ring, yellow collar, red cap
  root.add(at(cyl(0.0175, 0.0175, 0.01, phys(0xeecd00, 0.4, 0, 0.5, 0.6), 20), 0, 1.074, 0));
  root.add(at(cyl(0.015, 0.015, 0.012, redM, 20), 0, 1.085, 0));
  const vU = T.thOfU(0.59);
  root.add(mesh(T.sheet(-vU, vU, () => 0.866, () => 0.975, 0.0015, 24, 8), visor));                       // black visor
  const sU = T.thOfU(0.99) + 0.12;
  root.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => T.pt(-sU + 2 * sU * i / 24, 0.968, 0.003))), 48, 0.004, 6, false), strip));   // violet light strip
  const lg = logoPlate(0.116, '#868383', 9); root.add(at(lg, T.pt(0, 0.817).x + 0.002, 0.817, 0));
  const dm = logoPlate(0.07, '#f4f4f6', 10); root.add(at(dm, T.pt(0, 0.907).x + 0.0035, 0.907, 0));
  // front sensor pod: window with two lenses, slot, speaker grille
  const px = T.pt(0, 0.68).x;
  const ps = new THREE.Shape(); ps.moveTo(-0.108, 0.591); ps.lineTo(0.108, 0.591); ps.lineTo(0.093, 0.768); ps.lineTo(-0.093, 0.768); ps.closePath();
  const pg = new THREE.ExtrudeGeometry(ps, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelOffset: -0.008, bevelSegments: 3 }); pg.rotateY(PI / 2);
  root.add(at(mesh(pg, phys(0xe8e2f4, 0.5, 0, 0.3, 0.7)), px, 0, 0));
  root.add(at(rb(0.006, 0.05, 0.178, 0.024, visor), px + 0.021, 0.741, 0));
  for (const z of [-0.068, 0.068]) { const l = cyl(0.011, 0.011, 0.004, phys(0x59585b, 0.3, 0.6, 0.5, 0.8), 18); l.rotation.z = PI / 2; root.add(at(l, px + 0.024, 0.741, z)); }
  root.add(at(rb(0.006, 0.019, 0.086, 0.009, black), px + 0.021, 0.695, 0));
  root.add(at(rb(0.004, 0.028, 0.1, 0.006, phys(0x3a3a3e, 0.8, 0, 0, 0.3)), px + 0.021, 0.632, 0));
  for (const s of [-1, 1]) {
    const sp = new THREE.CatmullRomCurve3([[0, 0.91], [-0.065, 0.85], [-0.13, 0.79]].map(([x, y]) => T.pt(s * T.thOfX(x, y), y, -0.008)));
    root.add(mesh(new THREE.TubeGeometry(sp, 12, 0.025, 12, false), pod));                                  // side camera pod
    root.add(at(sph(0.025, pod), ...sp.getPoint(0).toArray())); root.add(at(sph(0.025, pod), ...sp.getPoint(1).toArray()));
    const lens = sp.getPoint(0.12); root.add(at(sph(0.01, M.glass), lens.x, lens.y, lens.z + s * 0.022));
    const spk = T.pt(s * T.thOfX(-0.22, 0.88), 0.88, 0.001); const sk = cyl(0.033, 0.033, 0.004, phys(0x1a1a1a, 0.8, 0, 0, 0.3), 24); sk.rotation.x = PI / 2; root.add(at(sk, spk.x, spk.y, spk.z));
    const gap = new THREE.CatmullRomCurve3([[-0.09, 0.3], [-0.21, 0.7], [-0.29, 0.97]].map(([x, y]) => T.pt(s * T.thOfX(x, y), y, -0.004)));   // hood / rear-tower gap
    root.add(mesh(new THREE.TubeGeometry(gap, 24, 0.016, 6, false), black));
    const side = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.1), c5Side()); side.rotation.y = s > 0 ? 0 : PI;                      // "C5 | Cleaning professional"
    const sd = T.pt(s * PI / 2, 0.735, 0.002); root.add(at(side, 0.135, 0.735, sd.z));
    const vw = logoPlate(0.32, '#ffffff', 10); vw.rotation.set(0, s > 0 ? 0 : PI, s > 0 ? -PI / 2 + 0.21 : -PI / 2 - 0.21);   // vertical AGIBOT wordmark
    const vp = T.pt(s * T.thOfX(-0.118, 0.57), 0.57, 0.002); root.add(at(vw, -0.118, 0.57, vp.z));
    root.add(at(rb(0.06, 0.05, 0.018, 0.006, redM), 0.25, 0.096, s * 0.318));   // red corner block
  }
  const bp = new THREE.CatmullRomCurve3([[0.23, -0.322], [0.29, -0.3], [0.315, -0.2], [0.322, 0], [0.315, 0.2], [0.29, 0.3], [0.23, 0.322]].map(([x, z]) => new THREE.Vector3(x, 0.0655, z)));
  const bump = mesh(new THREE.TubeGeometry(bp, 40, 0.0215, 8, false), rubber); bump.scale.y = 1; root.add(bump);   // front bumper
  root.add(at(cyl(0.035, 0.035, 0.045, rubber, 20), 0.2, 0.035, 0)).children.at(-1).rotation.x = PI / 2;
  const sq = new THREE.CatmullRomCurve3([[-0.3, -0.31], [-0.34, -0.15], [-0.35, 0], [-0.34, 0.15], [-0.3, 0.31]].map(([x, z]) => new THREE.Vector3(x, 0.015, z)));
  root.add(mesh(new THREE.TubeGeometry(sq, 32, 0.015, 6, false), rubber));                                   // squeegee
  for (const s of [-1, 1]) { root.add(at(rb(0.08, 0.06, 0.012, 0.006, blue), -0.3, 0.04, s * 0.31)); root.add(at(rb(0.08, 0.03, 0.014, 0.005, black), -0.3, 0.085, s * 0.31)); }
  const brushes = [];
  for (const s of [-1, 1]) {
    const b = grp(root, 0.33, 0.04, s * 0.23);
    b.add(cyl(0.02, 0.02, 0.02, phys(0x3a3a3c, 0.6, 0.2, 0.2, 0.5), 16));
    for (let i = 0; i < 6; i++) {
      const a = grp(b); a.rotation.y = i * PI / 3;
      const arm = rb(0.17, 0.006, 0.014, 0.003, phys(0x2b2b2b, 0.9, 0, 0, 0.3)); arm.rotation.z = -0.17; a.add(at(arm, 0.085, -0.014, 0));
    }
    brushes.push([b, s]);
  }
  root.traverse(m => { const mt = m.material; if (mt?.isMeshStandardMaterial && !mt.envMap) mt.envMap = env; });
  const ids = ['idle', 'clean', 'spot'];
  const B = new Blender(ids, 'idle');
  return {
    root, height: 1.1, actions: [['idle', 'Standby'], ['clean', 'Clean floor'], ['spot', 'Spot clean']],
    setAction: id => B.set(id, 0),
    update(dt, t) {
      B.step(dt);
      const work = B.w.clean + B.w.spot;
      brushes.forEach(([b, s]) => (b.rotation.y += -s * dt * 9 * work));      // counter-rotate, sweeping inwards
      root.rotation.y += B.w.spot * dt * 0.9;
      locomote(root, 0.3 * B.w.clean, 0.75 * Math.sin(t * 0.45) * B.w.clean, dt);
      strip.emissiveIntensity = 2.2 + 1.2 * (0.5 + 0.5 * Math.sin(t * (work > 0.5 ? 4 : 1.4)));
    },
  };
}
let C5SIDE;
function c5Side() {                                                             // side logotype as one canvas decal
  if (C5SIDE) return C5SIDE;
  const cv = document.createElement('canvas'); cv.width = 520; cv.height = 200; const g = cv.getContext('2d');
  g.fillStyle = '#8a8890'; g.font = 'bold 116px Arial'; g.fillText('C5', 8, 150);
  g.font = '30px Arial'; g.fillText('Cleaning', 190, 102); g.fillText('professional', 190, 142);
  g.fillStyle = '#5b9be0'; g.fillRect(172, 76, 5, 74);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return (C5SIDE = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
}

// ---------- BellaBot Pro (Pudu), white version: 0.57 x 0.55 x 1.29 m, from Pudu's product page ----------
// Cat head with face screen and lit ear tips on a front column holding the 18.5" ad screen; four trays with blue edge lights
// between the column and a dark rounded back shell; dark rounded base.
function buildBella(M, o) {
  const PI = Math.PI, env = A2ENV ??= studioEnv();
  const phys = (color, roughness, metalness, clearcoat, envMapIntensity) =>
    new THREE.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat, clearcoatRoughness: 0.3, envMapIntensity });
  const white = M.shell, dk = phys(0x2a2b2e, 0.55, 0.1, 0.4, 0.6), tray = phys(0x1c1d20, 0.5, 0.1, 0.5, 0.6), bez = phys(0x111214, 0.3, 0.2, 0.8, 0.8);
  const led = new THREE.MeshStandardMaterial({ color: 0x35b6ff, emissive: 0x35b6ff, emissiveIntensity: 2.6, toneMapped: false });
  const root = new THREE.Group();
  // base: dark rounded chassis 0.57 x 0.55, 0.2 m high, light ring at the bottom
  const Bs = torsoSurface([[0.02, 0.255, 0.265, 0], [0.06, 0.275, 0.285, 0], [0.17, 0.275, 0.285, 0], [0.21, 0.25, 0.26, 0]], 3.2, true);
  root.add(mesh(Bs.sheet(-PI, PI, () => 0.02, () => 0.21, 0, seg(80, 24), 10), dk)); root.add(mesh(Bs.cap(0.21, true), dk)); root.add(mesh(Bs.cap(0.02), M.rubber));
  root.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 48 }, (_, i) => Bs.pt(-PI + 2 * PI * i / 48, 0.045, 0.002)), true), 96, 0.004, 6, true), led));
  root.add(at(rb(0.012, 0.03, 0.3, 0.006, M.glass), 0.287, 0.12, 0));        // front sensor window
  // dark rounded back shell
  const bk = new THREE.Shape(); bk.moveTo(-0.2, 0); bk.lineTo(0.2, 0); bk.lineTo(0.2, 0.62); bk.absarc(0, 0.62, 0.2, 0, PI, false); bk.closePath();
  const bg = new THREE.ExtrudeGeometry(bk, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelOffset: -0.02, bevelSegments: 4, curveSegments: seg(24, 8) });
  bg.rotateY(PI / 2); const back = mesh(bg, dk); back.position.set(-0.245, 0.2, 0); root.add(back);
  const paw = new THREE.Mesh(new THREE.CircleGeometry(0.03, 20), phys(0x6a6b70, 0.6, 0, 0, 0.4)); paw.rotation.y = -PI / 2; root.add(at(paw, -0.246, 0.7, 0));
  // front column holding the ad screen
  root.add(at(rb(0.08, 0.72, 0.3, 0.035, white), 0.235, 0.56, 0));
  root.add(at(rb(0.012, 0.46, 0.25, 0.02, bez), 0.277, 0.53, 0));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.228, 0.405), new THREE.MeshBasicMaterial({ map: bellaAd(), toneMapped: false })); scr.rotation.y = PI / 2; root.add(at(scr, 0.2842, 0.53, 0));
  // trays: four levels between the column and the back shell, blue light along both side edges
  for (const y of [0.32, 0.51, 0.7, 0.89]) {
    root.add(at(rb(0.42, 0.022, 0.5, 0.03, tray), -0.01, y, 0));
    for (const s of [-1, 1]) root.add(at(rb(0.3, 0.007, 0.008, 0.003, led), -0.01, y, s * 0.251));
  }
  root.add(at(rb(0.09, 0.1, 0.22, 0.03, white), 0.2, 0.965, 0));               // neck into the head
  // head: white shell, black face screen, cat ears with blue tips
  const head = grp(root, 0.13, 1.1, 0);
  const Hs = torsoSurface([[-0.11, 0.13, 0.13, 0], [-0.07, 0.165, 0.15, 0.005], [0.05, 0.17, 0.155, 0.01], [0.1, 0.15, 0.14, 0], [0.13, 0.08, 0.08, -0.01]], 3.4, true);
  head.add(mesh(Hs.sheet(-PI, PI, () => -0.11, () => 0.13, 0, seg(64, 16), seg(20, 8)), white)); head.add(mesh(Hs.cap(-0.11), white)); head.add(mesh(Hs.cap(0.13, true), white));
  const fx = Hs.pt(0, -0.005).x;
  head.add(at(rb(0.02, 0.15, 0.25, 0.03, bez), fx - 0.004, -0.005, 0));
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 300; const g = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.23, 0.135), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  face.rotation.y = PI / 2; head.add(at(face, fx + 0.0065, -0.005, 0));
  head.add(at(rb(0.012, 0.022, 0.06, 0.01, bez), Hs.pt(0, -0.095).x, -0.095, 0));   // camera under the face
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.06, 0.12, seg(4, 4), 1), white); ear.rotation.set(s * 0.25, PI / 4, 0); ear.scale.set(1, 1, 0.55);
    head.add(at(ear, -0.03, 0.14, s * 0.11));
    const tip = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.01, 0.15], [0.0, 0.185], [-0.02, 0.2]].map(([x, y]) => new THREE.Vector3(x - 0.03 + 0.03, y, s * (0.11 + (y - 0.15) * s * 0.25 * s)))), 8, 0.004, 6, false), led);
    head.add(tip);
  }
  const col = '#ffffff';
  let lastKey = '';
  function drawFace(open, happy) {
    const key = open.toFixed(2) + happy; if (key === lastKey) return; lastKey = key;
    g.fillStyle = '#0b0b0d'; g.fillRect(0, 0, 512, 300);
    g.strokeStyle = g.fillStyle = col; g.lineCap = 'round';
    for (const x of [170, 342]) {
      if (happy) { g.lineWidth = 18; g.beginPath(); g.arc(x, 165, 46, PI * 1.12, PI * 1.88); g.stroke(); continue; }
      const h = Math.max(0.08, open);
      g.save(); g.translate(x, 140); g.scale(1, h);
      g.fillStyle = col; g.beginPath(); g.arc(0, 0, 64, 0, 2 * PI); g.fill();
      g.fillStyle = '#0b0b0d'; g.beginPath(); g.arc(8, 6, 34, 0, 2 * PI); g.fill();
      g.fillStyle = col; g.beginPath(); g.arc(20, -8, 10, 0, 2 * PI); g.fill(); g.restore();
    }
    g.lineWidth = 8; g.beginPath(); g.moveTo(236, 222); g.quadraticCurveTo(246, 240, 256, 224); g.quadraticCurveTo(266, 240, 276, 222); g.stroke();
    g.beginPath(); g.arc(256, 210, 7, 0, 2 * PI); g.fill();
    g.lineWidth = 5; for (const [a, b, c, d] of [[70, 220, 10, 210], [70, 236, 14, 244], [442, 220, 502, 210], [442, 236, 498, 244]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
    tex.needsUpdate = true;
  }
  root.traverse(m => { const mt = m.material; if (mt?.isMeshStandardMaterial && !mt.envMap) mt.envMap = env; });
  const ids = ['idle', 'drive', 'deliver'];
  const B = new Blender(ids, 'idle');
  return {
    root, height: 1.29, actions: [['idle', 'Wait'], ['drive', 'Drive'], ['deliver', 'Deliver']],
    setAction: id => B.set(id, 0),
    update(dt, t, cam) {
      B.step(dt);
      const blink = (t % 3.7) < 0.14 ? Math.abs(Math.cos((t % 3.7) / 0.14 * PI)) : 1;
      drawFace(blink, B.cur === 'deliver');
      head.rotation.y = clamp(lookYaw(root, cam), -0.5, 0.5) * (1 - B.w.drive);
      head.rotation.x = B.w.deliver * 0.1 * Math.sin(t * 3);
      led.emissiveIntensity = 2.6 + B.w.deliver * 2 * (0.5 + 0.5 * Math.sin(t * 5));
      locomote(root, 0.55 * B.w.drive, 0.42 * B.w.drive, dt);
    },
  };
}
let BELLA_AD;
function bellaAd() {                                                            // the front ad screen: bright blue panel with diagonal light bands
  if (BELLA_AD) return BELLA_AD;
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 456; const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 256, 456); gr.addColorStop(0, '#1fd2ff'); gr.addColorStop(1, '#1366e8'); g.fillStyle = gr; g.fillRect(0, 0, 256, 456);
  g.fillStyle = 'rgba(255,255,255,0.28)'; for (const x of [-40, 90]) { g.beginPath(); g.moveTo(x + 120, 160); g.lineTo(x + 180, 160); g.lineTo(x + 60, 400); g.lineTo(x, 400); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return (BELLA_AD = t);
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

export const BUILDERS = { quadruped: buildQuadruped, humanoid: buildHumanoid, a2: buildA2, a2w: buildA2W, c5: buildC5, bella: buildBella, x2: buildX2, g2: buildG2, d1: buildD1, wheeled: buildWheeled, delivery: buildDelivery, cleaner: buildCleaner };

// Per-robot "photoreal" overrides (prototype): colours + material params matched to the real product photos.
// The engine merges these onto the robot's model config, so only the listed robots change.
export const PR = {
  'agibot-a2-ultra': { type: 'a2', body: 0xd2d5da, dark: 0x202228, accent: 0x6fa6ee, rough: 0.27, metal: 0.75, clear: 0.08, ccr: 0.5, env: 1.65, glowI: 2.6 },
  'agibot-a2-lite': { type: 'a2', lite: true, body: 0xd3d4d6, dark: 0x202228, accent: 0x6fa6ee, rough: 0.36, metal: 0.08, clear: 0.4, ccr: 0.35, env: 1.0, glowI: 2.6 },
  'agibot-x2': { type: 'x2', body: 0xedecea, dark: 0x3c3c3e, accent: 0x1f8bff, rough: 0.42, metal: 0, clear: 0.3, ccr: 0.4, env: 0.9, glowI: 2.4 },
  'agibot-x2-ultra': { type: 'x2', ultra: true, body: 0xedecea, dark: 0x3c3c3e, accent: 0x1f8bff, rough: 0.42, metal: 0, clear: 0.3, ccr: 0.4, env: 0.9, glowI: 2.4 },
  'agibot-g2': { type: 'g2', body: 0xe4e3e1, dark: 0x2a2a2b, accent: 0xf2c014, rough: 0.45, metal: 0, clear: 0.35, ccr: 0.4, env: 0.9, glowI: 2.2 },
  'agibot-c5': { type: 'c5', body: 0xcfc4e8, dark: 0x1b1b1d, accent: 0x9a84e0, rough: 0.5, metal: 0, clear: 0.3, ccr: 0.4, env: 0.8, glowI: 2.4 },
  'bellabot-pro': { type: 'bella', body: 0xf2f2f0, dark: 0x2a2b2e, accent: 0x35b6ff, rough: 0.4, metal: 0, clear: 0.5, ccr: 0.3, env: 0.8, glowI: 2.4 },
  'agibot-a2-w': { type: 'a2w', body: 0xd0d3d8, dark: 0x2c2d30, accent: 0x7fd8ec, rough: 0.3, metal: 0.7, clear: 0.1, ccr: 0.5, env: 1.5, glowI: 2.6 },
  'agibot-d1-maxpro': { type: 'd1', look: 'max', kit: true, wheels: false, body: 0xc6c7c9, dark: 0x2f2f31, accent: 0x01e5ff, rough: 0.32, metal: 0.85, clear: 0.1, ccr: 0.5, env: 1.0, glowI: 2.4 },
  'agibot-d1-max': { type: 'd1', look: 'max', kit: false, wheels: true, body: 0xc6c7c9, dark: 0x2f2f31, accent: 0x01e5ff, rough: 0.32, metal: 0.85, clear: 0.1, ccr: 0.5, env: 1.0, glowI: 2.4 },
  'agibot-d1-ultra': { type: 'd1', look: 'ultra', kit: false, wheels: false, body: 0xaaa5a0, dark: 0x6f6b67, accent: 0x9fd2ff, rough: 0.42, metal: 0.55, clear: 0.15, ccr: 0.5, env: 1.0, glowI: 2.0 },
  'agibot-d1-edu': { type: 'd1', look: 'edu', kit: false, wheels: false, body: 0xdad9dc, dark: 0x464549, accent: 0x4de0fb, rough: 0.6, metal: 0, clear: 0.15, ccr: 0.6, env: 0.8, glowI: 2.4 },
  'agibot-d1-edu-pro': { type: 'd1', look: 'edu', kit: true, wheels: false, body: 0xdad9dc, dark: 0x464549, accent: 0x4de0fb, rough: 0.6, metal: 0, clear: 0.15, ccr: 0.6, env: 0.8, glowI: 2.4 },
  'agibot-d1-pro': { type: 'd1', look: 'edu', kit: false, wheels: false, body: 0xdad9dc, dark: 0x464549, accent: 0x4de0fb, rough: 0.6, metal: 0, clear: 0.15, ccr: 0.6, env: 0.8, glowI: 2.4 },
};
