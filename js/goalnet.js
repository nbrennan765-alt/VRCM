// ============================================================
// goalnet.js — (2.0) the goal nets.
// A real-looking net: a square white mesh with clear lines, a roof that sags in the middle like a
// hammock, a rounded corner where the roof meets the back, and side/back netting that hangs a little
// loose. When a ball hits it, the net BULGES out round the ball and springs back.
// It's one mesh per goal (one draw call) and the lines are drawn by the GPU, so they stay sharp up
// close and fade smoothly far away (no flicker). The ball physics nets are unchanged (ball.js).
// ============================================================
import * as THREE from 'three';

const CELL = 0.125;        // size of one net square (m)
const LINE = 0.08;         // line thickness, as a part of a square
const RC = 0.28;           // rounded corner where the roof meets the back (m)
const SAG = 0.2;           // how far the middle of the roof hangs down at the back (m)
const BELLY_BACK = 0.07, BELLY_SIDE = 0.06;   // loose netting bellies OUT a little (the ball stays inside it)
const SIGMA = 0.5;         // how wide a bulge is (m)
const LIFE = 1.6;          // how long a bulge lasts (s)

// anti-aliased grid lines (after Ben Golus' "pristine grid"): sharp up close, an even soft haze far away
const GRID_GLSL = `
float netGrid(vec2 uv, float lw) {
  vec4 dd = vec4(dFdx(uv), dFdy(uv));
  vec2 deriv = vec2(length(dd.xz), length(dd.yw));
  vec2 target = vec2(lw);
  vec2 drawW = clamp(target, deriv, vec2(0.5));
  vec2 aa = deriv * 1.5;
  vec2 g = 1.0 - abs(fract(uv) * 2.0 - 1.0);
  vec2 g2 = smoothstep(drawW + aa, drawW - aa, g);
  g2 *= clamp(target / drawW, 0.0, 1.0);
  g2 = mix(g2, target, clamp(deriv * 2.0 - 1.0, 0.0, 1.0));
  return mix(g2.x, 1.0, g2.y);
}
`;

function netMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: 0xf2f3f5, opacity: 0.92, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec2 nuv;\nvarying vec2 vNuv;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vNuv = nuv;');
    sh.fragmentShader = 'varying vec2 vNuv;\n' + GRID_GLSL +
      sh.fragmentShader.replace('#include <color_fragment>',
        `#include <color_fragment>\n  diffuseColor.a *= netGrid(vNuv * ${(1 / CELL).toFixed(4)}, ${LINE.toFixed(3)});\n  if (diffuseColor.a < 0.01) discard;`);
  };
  m.customProgramCacheKey = () => 'vrcm-goalnet-1';
  return m;
}

// Build the net for the goal whose goal line is at x = x0, opening toward -side (side = ±1).
export function buildNet(group, x0, side, gw, gh, gd) {
  const Lr = gd - RC, La = Math.PI / 2 * RC, Lb = gh - RC, S = Lr + La + Lb;
  // the roof → corner → back profile, by distance s from the crossbar: [depth, height, normal d, normal y]
  const prof = (s) => {
    if (s <= Lr) return [s, gh, 0, 1];
    if (s <= Lr + La) { const a = (s - Lr) / RC; return [Lr + RC * Math.sin(a), gh - RC + RC * Math.cos(a), Math.sin(a), Math.cos(a)]; }
    return [gd, gh - RC - (s - Lr - La), 1, 0];
  };
  const pos = [], nuv = [], rest = [], nrm = [], idx = [];
  const grid = (nu, nv, fn) => {
    const base = pos.length / 3;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const [px, py, pz, nx, ny, nz, u, v] = fn(i / nu, j / nv);
      pos.push(px, py, pz); rest.push(px, py, pz); nrm.push(nx, ny, nz); nuv.push(u, v);
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = base + i * (nv + 1) + j, b = a + nv + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  };
  const X = (d) => x0 + side * d;
  // 1) roof + back, one sheet across the goal (the middle sags, the edges are tied to the frame)
  const kink = Lr + La / 2;
  grid(Math.ceil(gw / 0.2), Math.ceil(S / 0.13), (a, b) => {
    const z = -gw / 2 + a * gw, s = b * S, zf = Math.sin(Math.PI * a);
    let [d, y, nd, ny] = prof(s);
    const w = s <= kink ? s / kink : Math.max(0, 1 - (s - kink) / (S - kink));
    y -= SAG * zf * w * w * (3 - 2 * w);
    if (s > Lr + La) d += BELLY_BACK * zf * Math.sin(Math.PI * (s - Lr - La) / Lb);
    return [X(d), y, z, side * nd, ny, 0, z + gw / 2, s];
  });
  // 2) the two side nets (rounded off at the back top to meet the roof)
  for (const sz of [-1, 1]) {
    grid(Math.ceil(gd / 0.2), Math.ceil(gh / 0.2), (a, b) => {
      let d = a * gd, y = b * gh;
      const u = d, v = y;
      if (d > Lr && y > gh - RC) {
        const dx = d - Lr, dy = y - (gh - RC), r = Math.hypot(dx, dy);
        if (r > RC) { d = Lr + dx / r * RC; y = gh - RC + dy / r * RC; }
      }
      const z = sz * (gw / 2 + BELLY_SIDE * Math.sin(Math.PI * a) * Math.sin(Math.PI * b));
      return [X(d), y, z, 0, 0, sz, u, v];
    });
  }
  const geo = new THREE.BufferGeometry();
  const pa = new THREE.Float32BufferAttribute(pos, 3); pa.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pa);
  geo.setAttribute('nuv', new THREE.Float32BufferAttribute(nuv, 2));
  geo.setIndex(idx);
  geo.computeBoundingSphere(); geo.boundingSphere.radius += 0.6;   // room for bulges
  const mesh = new THREE.Mesh(geo, netMaterial());
  mesh.renderOrder = 2;
  group.add(mesh);
  return { mesh, x0, side, gw, gh, gd, rest: new Float32Array(rest), nrm: new Float32Array(nrm), hits: [], dirty: false };
}

// a ball hit the net: p = where (on the net), amp = how far it pushes out (m, minus = pushed in)
export function netHit(net, p, amp) {
  if (net.hits.length >= 6) net.hits.shift();
  net.hits.push({ x: p.x, y: p.y, z: p.z, a: amp, t: 0 });
}

// out fast, then springs back with a small wobble (÷0.6 so `a` is the biggest push)
const env = (t) => (1 - Math.exp(-28 * t)) * Math.exp(-4 * t) * Math.cos(5.5 * t) / 0.6;

function animate(net, dt) {
  if (!net.hits.length && !net.dirty) return;
  for (const h of net.hits) h.t += dt;
  net.hits = net.hits.filter((h) => h.t < LIFE);
  const P = net.mesh.geometry.attributes.position, A = P.array, R = net.rest, N = net.nrm;
  if (!net.hits.length) { A.set(R); P.needsUpdate = true; net.dirty = false; return; }
  const k2 = 1 / (2 * SIGMA * SIGMA), far = 9 * SIGMA * SIGMA;
  const hs = net.hits.map((h) => ({ x: h.x, y: h.y, z: h.z, e: h.a * env(h.t) }));
  for (let i = 0; i < A.length; i += 3) {
    const rx = R[i], ry = R[i + 1], rz = R[i + 2];
    let s = 0;
    for (const h of hs) {
      const dx = rx - h.x, dy = ry - h.y, dz = rz - h.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < far) s += h.e * Math.exp(-d2 * k2);
    }
    A[i] = rx + N[i] * s; A[i + 1] = ry + N[i + 1] * s; A[i + 2] = rz + N[i + 2] * s;
  }
  P.needsUpdate = true; net.dirty = true;
}

// Watch the balls: when one runs into a net (from inside, or the outside of the side netting), it bulges.
const last = new WeakMap(), hitP = new THREE.Vector3();
export function updateNets(nets, dt, balls) {
  if (!nets || !nets.length) return;
  if (dt > 1e-4) for (const b of balls) {
    if (!b || !b.pos) continue;
    const p = b.pos, L = last.get(b);
    if (!L) { last.set(b, { x: p.x, y: p.y, z: p.z, cd: 0 }); continue; }
    const vx = (p.x - L.x) / dt, vy = (p.y - L.y) / dt, vz = (p.z - L.z) / dt;
    L.x = p.x; L.y = p.y; L.z = p.z; L.cd = Math.max(0, L.cd - dt);
    const sp = Math.hypot(vx, vy, vz);
    if (L.cd > 0 || sp < 1.5 || sp > 45) continue;   // (resting, or a reset/teleport)
    const tol = (b.r || 0.11) + 0.06;
    for (const n of nets) {
      const d = (p.x - n.x0) * n.side, vd = vx * n.side;
      if (d < -0.3 || d > n.gd + 0.6 || Math.abs(p.z) > n.gw / 2 + 0.6 || p.y > n.gh + 0.6) continue;
      let amp = 0;
      const push = (out, vOut) => { const s = Math.abs(vOut); if (s < 1.5) return 0; return Math.sign(vOut) * Math.min(0.6, 0.03 + 0.035 * s); };
      // back net
      if (d > 0 && Math.abs(p.z) < n.gw / 2 && p.y < n.gh) {
        const dist = n.gd - d;
        if (Math.abs(dist) < tol && (dist > 0 ? vd > 0 : vd < 0)) { amp = push(1, vd); hitP.set(n.x0 + n.side * n.gd, p.y, p.z); }
      }
      // side nets
      if (!amp && d > 0 && d < n.gd && p.y < n.gh) for (const sz of [-1, 1]) {
        const dist = n.gw / 2 - sz * p.z, vo = vz * sz;
        if (Math.abs(dist) < tol && (dist > 0 ? vo > 0 : vo < 0)) { amp = push(1, vo); hitP.set(p.x, p.y, sz * n.gw / 2); break; }
      }
      // roof
      if (!amp && d > 0 && d < n.gd && Math.abs(p.z) < n.gw / 2) {
        const dist = n.gh - p.y;
        if (Math.abs(dist) < tol && (dist > 0 ? vy > 0 : vy < 0)) { amp = push(1, vy); hitP.set(p.x, n.gh, p.z); }
      }
      if (amp) { netHit(n, hitP, amp); L.cd = 0.25; break; }
    }
  }
  for (const n of nets) animate(n, dt);
}
