// ============================================================
// gloves.js — goalkeeper hands (like VRFS).
//   Y (left controller)  = switch between GLOVES and FEET (keepers only)
//   With gloves on:
//     the gloves follow your controllers exactly
//     the ball bounces off them (saves, punches, parries)
//     hold TRIGGER near the ball  = catch / grab it
//     let go of TRIGGER           = release it — swing or flick your wrist to throw
//   Handling only works inside your own box (like real football).
// ============================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawCrownPatch, splatterCanvas } from './hats.js';

const PALM_R = 0.085;            // contact sphere of each glove
// (2.0) the controller's grip pose points along the HANDLE (up and forward), not along your arm. The
// gloves used to point that way too, so twisting your wrist swung the fingers round in a circle.
// Now the fingers tip down to run along your forearm (a little raised, like a keeper's hand), so a
// twist turns the glove on the spot like a real hand.
const GLOVE_TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.62);
const GRAB_RANGE = 0.17;         // palm-to-ball-surface distance you can catch from
const v = new THREE.Vector3(), n = new THREE.Vector3(), rel = new THREE.Vector3();

// ---------- the glove model (original VRCM design, 0.8 rebuild) ----------
// Smooth rounded parts merged into TWO meshes per glove (latex palm = a bit shiny, the rest = matt),
// painted with vertex colours from a DESIGN (see SHOP_GLOVES in shop.js):
//   latex palm that wraps round the finger sides ("roll finger"), backhand in the main colour,
//   fingertips + two chevron stripes on the back in the accent colour, a short fitted cuff,
//   a wide wrist strap crossing the back of the wrist, and a small VRCM tab on the strap.
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
export const DEFAULT_GLOVE = { id: 'classic', latex: '#cfd4dc', back: '#15161a', accent: '#d4a017', cuff: '#202329', strap: '#d4a017', ink: '#111111' };
function part(geo, pos, quat = null, scale = null) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  geo.deleteAttribute('uv');
  _m.compose(pos, quat || _q.identity(), scale || new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(_m);
  return geo;
}
function paint(geo, fn) {
  const P = geo.attributes.position, N = geo.attributes.normal, c = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const col = fn(N.getX(i), N.getY(i), N.getZ(i), P.getX(i), P.getY(i), P.getZ(i));
    c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}
// a capsule from point a, pointing along dir, length len (ends included), radius r, squashed by sx/sz
function capsule(r, len, a, dir, squash = null) {
  const geo = new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 8, 16);
  if (squash) geo.scale(squash.x, 1, squash.z);
  const q = new THREE.Quaternion().setFromUnitVectors(_up, dir.clone().normalize());
  return part(geo, a.clone().addScaledVector(dir.clone().normalize(), len / 2), q);
}
// a smooth ring/tube along z made by spinning a (radius, z) profile
function tube(profile, segs = 32) {
  const geo = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), segs);
  geo.rotateX(Math.PI / 2);
  return part(geo, new THREE.Vector3());
}
// (3.0) a FINGER: a tube along a bent path (base → knuckles → tip) with an oval cross-section that tapers,
// closed with a rounded tip. pts = the path, r(t) = radius (t 0 → 1), wx/wy = how oval (x thick, y wide).
function finger(pts, r, wx = 1, wy = 1, ring = 12, along = 14, curlAxis = null) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), L = curve.getLength(), pos = [], idx = [];
  const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3();
  const side = curlAxis ? curlAxis.clone().normalize() : new THREE.Vector3(0, 1, 0);
  const rows = [];
  const TIP = 4;   // rows that round off the tip
  for (let j = 0; j <= along + TIP; j++) {
    let t, rr;
    if (j <= along) { t = (j / along) * (1 - r(1) / L); rr = r(t); }
    else { const a = ((j - along) / TIP) * Math.PI / 2; t = (1 - r(1) / L) + (r(1) / L) * Math.sin(a); rr = r(1) * Math.cos(a); }
    curve.getPointAt(Math.min(1, t), P); curve.getTangentAt(Math.min(1, t), T);
    B.copy(side).addScaledVector(T, -side.dot(T)).normalize(); N.crossVectors(B, T).normalize();   // N ~ the palm-to-back direction
    const row = [];
    for (let i = 0; i < ring; i++) {
      const a = (i / ring) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      row.push(pos.length / 3); pos.push(P.x + N.x * c * rr * wx + B.x * sn * rr * wy, P.y + N.y * c * rr * wx + B.y * sn * rr * wy, P.z + N.z * c * rr * wx + B.z * sn * rr * wy);
    }
    rows.push(row);
  }
  const tip = pos.length / 3; curve.getPointAt(1, P); pos.push(P.x, P.y, P.z);
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < ring; i++) {
    const a = rows[j][i], b = rows[j][(i + 1) % ring], c = rows[j + 1][i], d = rows[j + 1][(i + 1) % ring];
    idx.push(a, c, b, b, c, d);
  }
  const last = rows[rows.length - 1]; for (let i = 0; i < ring; i++) idx.push(last[i], tip, last[(i + 1) % ring]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  // which way the normals face depends on the winding: make them point outward
  const n0 = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, rows[2][0]), p0 = new THREE.Vector3().fromBufferAttribute(g.attributes.position, rows[2][0]);
  curve.getPointAt((2 / along) * (1 - r(1) / L), P);
  if (n0.dot(p0.sub(P)) < 0) { g.setIndex(idx.map((v, k) => idx[k - (k % 3) + (2 - (k % 3))])); g.computeVertexNormals(); }
  return part(g, new THREE.Vector3());
}
// a path that starts at `a`, heads along `dir` and bends toward `curl` at the knuckles (lengths in metres)
function bentPath(a, dir, curl, segs, bends) {
  const pts = [a.clone()], d = dir.clone().normalize(), ax = new THREE.Vector3().crossVectors(d, curl).normalize();
  let p = a.clone(), cur = d.clone();
  segs.forEach((len, i) => { p = p.clone().addScaledVector(cur, len); pts.push(p); cur.applyAxisAngle(ax, bends[i] || 0); });
  return pts;
}
function logoTex(D) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = D.tabBg || D.strap; g.fillRect(0, 0, 128, 64);
  g.font = 'italic 900 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = D.ink || '#111'; g.fillText('VRCM', 64, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// (0.8) Crown Storm gloves: a crown patch for the back of the hand
// (black with purple + white streaks, fading out at the edges into the black glove)
function crownTex() {
  const W = 256, H = 288, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.drawImage(splatterCanvas(W, H, ['#0b0b0e', '#7c3aed', '#f1f1f3', '#9333ea'], 5, -0.7).c, 0, 0);
  drawCrownPatch(g, 128, 150, 70);
  // soft edges
  g.globalCompositeOperation = 'destination-in';
  const fx = g.createLinearGradient(0, 0, W, 0); fx.addColorStop(0, 'rgba(0,0,0,0)'); fx.addColorStop(0.12, '#000'); fx.addColorStop(0.88, '#000'); fx.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fx; g.fillRect(0, 0, W, H);
  const fy = g.createLinearGradient(0, 0, 0, H); fy.addColorStop(0, 'rgba(0,0,0,0)'); fy.addColorStop(0.1, '#000'); fy.addColorStop(0.9, '#000'); fy.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fy; g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// (2.0) Viper gloves: the patch on the back of the hand — a neon green hexagon frame round a green diamond,
// with fine raised ribs (VRCM's own design)
function viperTex(col) {
  const W = 256, H = 288, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const hex = (r, cx = 128, cy = 150) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; g.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 1.08); } g.closePath(); };
  g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 3;   // ribs
  for (let y = 20; y < H; y += 14) { g.beginPath(); g.moveTo(20, y); g.lineTo(128, y + 10); g.lineTo(236, y); g.stroke(); }
  g.lineJoin = 'round';
  g.strokeStyle = '#0a0b0d'; g.lineWidth = 34; hex(96); g.stroke();   // a dark outline so it pops
  g.strokeStyle = col; g.lineWidth = 20; hex(96); g.stroke();
  g.fillStyle = col; g.beginPath(); g.moveTo(128, 92); g.lineTo(176, 150); g.lineTo(128, 208); g.lineTo(80, 150); g.closePath(); g.fill();
  g.fillStyle = '#0a0b0d'; g.beginPath(); g.moveTo(128, 122); g.lineTo(152, 150); g.lineTo(128, 178); g.lineTo(104, 150); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// splatter noise (smooth enough for vertex colours): > 0 in blotches
const splat = (x, y, z) => Math.sin(x * 310 + y * 170) * Math.sin(y * 260 - z * 190) * Math.sin(z * 280 + x * 150);

export function makeGlove(side, design = DEFAULT_GLOVE) {
  const D = { ...DEFAULT_GLOVE, ...design };
  const storm = D.pattern === 'crownstorm', viper = D.pattern === 'viper';
  const WHITE = new THREE.Color('#f1f1f3');
  const COL = { latex: new THREE.Color(D.latex), back: new THREE.Color(D.back), accent: new THREE.Color(D.accent),
    cuff: new THREE.Color(D.cuff), strap: new THREE.Color(D.strap), dark: new THREE.Color('#0d0e11') };
  const s = side === 'left' ? 1 : -1;   // palm faces inward: +x on the left hand, -x on the right
  const latexParts = [], bodyParts = [];
  // a piece of glove: latex where it faces the palm, the design colour elsewhere (+ a thin accent seam)
  const two = (geo, latexFrom, trim, backCol = COL.back, extra = null, shade = null) => {
    const Lg = geo.clone(), Bg = geo;
    // split by face: triangles facing the palm → latex mesh, the rest → body mesh
    const keep = (g, wantLatex) => {
      const P = g.attributes.position, N = g.attributes.normal, keepIdx = [];
      for (let t = 0; t < P.count; t += 3) {
        const nx = (N.getX(t) + N.getX(t + 1) + N.getX(t + 2)) / 3;
        if ((nx * s > latexFrom) === wantLatex) keepIdx.push(t, t + 1, t + 2);
      }
      const out = new THREE.BufferGeometry();
      for (const k of ['position', 'normal']) {
        const A = g.attributes[k], arr = new Float32Array(keepIdx.length * 3);
        keepIdx.forEach((v, i) => { arr[i * 3] = A.getX(v); arr[i * 3 + 1] = A.getY(v); arr[i * 3 + 2] = A.getZ(v); });
        out.setAttribute(k, new THREE.BufferAttribute(arr, 3));
      }
      return out;
    };
    const lc = new THREE.Color();
    latexParts.push(paint(keep(Lg, true), (nx, ny, nz, x, y, z) => {
      const base = storm && splat(x, y, z) > 0.32 ? COL.accent : COL.latex;
      return shade ? lc.copy(base).multiplyScalar(shade(x, y, z)) : base;
    }));
    bodyParts.push(paint(keep(Bg, false), (nx, ny, nz, x, y, z) => {
      if (extra) { const e = extra(nx, ny, nz, x, y, z); if (e) return e; }
      return nx * s > latexFrom - trim ? COL.accent : backCol;
    }));
  };
  // hand: a padded rounded block, a little wider at the knuckles (x = thickness, y = width, z = length; fingers point -z)
  const hand = part(new RoundedBoxGeometry(0.048, 0.098, 0.1, 6, 0.02), new THREE.Vector3(0, -0.002, -0.046));
  { const P = hand.attributes.position; for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = Math.min(1, Math.max(0, (-z - 0.01) / 0.08));
      P.setY(i, y * (1 + 0.09 * k));
      const bell = Math.exp(-(y * y) / 0.0012) * Math.exp(-((z + 0.05) ** 2) / 0.0015);
      if (x * s > 0.012) P.setX(i, x - s * 0.006 * bell);                                     // (3.0) a cupped palm
      else if (x * s < -0.012) P.setX(i, x - s * 0.004 * Math.exp(-(y * y) / 0.002) * (1 - k * 0.3));   // a rounder, padded back
    }
    }   // (keeps its own smooth normals: the changes are only a few mm)
  // (Crown Storm: diagonal purple + white streaks across the back)
  two(hand, 0.42, 0.14, COL.back, storm ? (nx, ny, nz, x, y, z) => {
    const b = ((y * 0.9 + z * 1.1) * 38 + splat(x, y, z) * 0.25) % 1, k = b < 0 ? b + 1 : b;
    return k < 0.2 ? COL.accent : k > 0.55 && k < 0.63 ? WHITE : null;
  } : null);
  // (3.0) four padded fingers like real ones: they bend a little at each knuckle (curling toward the palm),
  // get thinner toward the tip, sit a little apart, and the latex has creases at the joints.
  // ACCENT fingertips on the back.
  const lens = [0.08, 0.088, 0.082, 0.067], ys = [0.036, 0.012, -0.012, -0.036], toPalm = new THREE.Vector3(s, 0, 0);
  for (let i = 0; i < 4; i++) {
    const a = new THREE.Vector3(s * 0.003, ys[i] * 0.98, -0.084), dir = new THREE.Vector3(s * 0.06, ys[i] * 1.1, -1).normalize(), Lf = lens[i];
    const pts = bentPath(a, dir, toPalm, [Lf * 0.42, Lf * 0.32, Lf * 0.26], [0.16, 0.2, 0.12]);
    const geo = finger(pts, (t) => 0.0128 - 0.0024 * t + 0.0006 * Math.exp(-((t - 0.42) ** 2) / 0.004), 0.92, 0.96, 12, 14, new THREE.Vector3(0, 1, 0));
    const joints = [Lf * 0.42, Lf * 0.74];
    two(geo, -0.1, viper ? 0.3 : 0.18, COL.back,
      viper ? null : (nx, ny, nz, x, y, z) => ((new THREE.Vector3(x, y, z).sub(a).dot(dir)) > Lf - 0.024 ? COL.accent : null),   // (Viper: black fingers with neon green edges)
      (x, y, z) => { const d = new THREE.Vector3(x, y, z).sub(a).dot(dir); return joints.some((j) => Math.abs(d - j) < 0.0024) ? 0.72 : 1; });   // creases
  }
  // thumb: up and forward, curling in toward the palm
  const ta = new THREE.Vector3(s * 0.008, 0.042, -0.016), tdir = new THREE.Vector3(s * 0.34, 0.3, -0.89).normalize();
  { const pts = bentPath(ta, tdir, new THREE.Vector3(s * 0.4, -1, 0).normalize(), [0.032, 0.028, 0.016], [0.2, 0.18]);
    two(finger(pts, (t) => 0.0148 - 0.0026 * t, 0.94, 1.02, 12, 12, new THREE.Vector3(s, 0, 0)), -0.05, viper ? 0.3 : 0.18, COL.back,
      viper ? null : (nx, ny, nz, x, y, z) => ((new THREE.Vector3(x, y, z).sub(ta).dot(tdir)) > 0.07 - 0.024 ? COL.accent : null),
      (x, y, z) => (Math.abs(new THREE.Vector3(x, y, z).sub(ta).dot(tdir) - 0.032) < 0.0024 ? 0.8 : 1)); }
  // two chevron stripes across the back of the hand (accent)
  if (!storm && !viper) for (const [z0, w] of [[-0.02, 0.0062], [-0.052, 0.0055]]) for (const sy of [-1, 1]) {
    bodyParts.push(paint(capsule(w * 0.85, 0.056, new THREE.Vector3(-s * 0.0284, sy * 0.002, z0), new THREE.Vector3(0, sy * 0.86, -0.5), new THREE.Vector3(0.2, 1, 1)), () => COL.accent));
  }
  // short fitted cuff: a soft sleeve that tapers to the wrist, with a rolled rim
  bodyParts.push(paint(tube([[0.033, -0.004], [0.0385, 0.004], [0.0402, 0.028], [0.0418, 0.054], [0.043, 0.062], [0.0415, 0.0668], [0.037, 0.068], [0.034, 0.064]]),
    (nx, ny, nz, x, y, z) => (z > 0.0605 ? COL.accent : COL.cuff)));
  // (2.0) the cuff is closed inside (a lining), so you can't see into an empty glove when you turn your hand
  { const lin = COL.cuff.clone().multiplyScalar(0.55);
    bodyParts.push(paint(part(new THREE.CircleGeometry(0.0412, 28), new THREE.Vector3(0, 0, 0.05)), () => lin)); }
  // wide wrist strap crossing the back of the wrist (not all the way round), with dark edges
  {
    const strap = new THREE.CylinderGeometry(0.0458, 0.0458, 0.03, 32, 1, true, 0, Math.PI * 1.35);
    strap.rotateX(Math.PI / 2); strap.rotateZ(s > 0 ? Math.PI * 0.32 : Math.PI * 0.32 + Math.PI * 0.35);
    const sg = part(strap, new THREE.Vector3(0, 0, 0.027), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.12 * s));
    bodyParts.push(paint(sg, (nx, ny, nz, x, y, z) => (Math.abs(z - 0.027) > 0.0125 ? COL.dark : viper && Math.abs(z - 0.027) < 0.0068 ? COL.dark : COL.strap)));   // (Viper: a green frame round a black panel)
  }
  // latex mesh (a little shiny) + body mesh (matt)
  const g = new THREE.Group();
  const lat = mergeGeometries(latexParts, false), bod = mergeGeometries(bodyParts, false);
  latexParts.forEach((p) => p.dispose()); bodyParts.forEach((p) => p.dispose());
  g.add(new THREE.Mesh(lat, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.02, envMapIntensity: 0.7, side: THREE.DoubleSide })));
  g.add(new THREE.Mesh(bod, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.04, envMapIntensity: 0.45, side: THREE.DoubleSide })));
  // the VRCM tab on the strap (back of the wrist)
  const tab = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.018), new THREE.MeshStandardMaterial({ map: logoTex(D), roughness: 0.5 }));
  tab.position.set(-s * 0.0468, 0, 0.027); tab.rotation.y = -s * Math.PI / 2; tab.rotateZ(Math.PI / 2 * s); g.add(tab);   // (reads across the wrist)
  if (viper) {   // the hexagon patch on the back of the hand
    const vp = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.06), new THREE.MeshStandardMaterial({ map: viperTex(D.accent), transparent: true, depthWrite: false, roughness: 0.55 }));
    vp.position.set(-s * 0.0294, 0, -0.047); vp.rotation.y = -s * Math.PI / 2; vp.rotateZ(Math.PI / 2 * s); g.add(vp);   // (3.0: out a little: the back of the hand is rounder now)
  }
  if (storm) {   // the crown patch on the back of the hand
    const cp = new THREE.Mesh(new THREE.PlaneGeometry(0.064, 0.058), new THREE.MeshStandardMaterial({ map: crownTex(), transparent: true, depthWrite: false, roughness: 0.7 }));
    cp.position.set(-s * 0.0294, 0, -0.047); cp.rotation.y = -s * Math.PI / 2; cp.rotateZ(Math.PI / 2 * s); g.add(cp);
  }
  g.scale.setScalar(1.2); // keeper gloves are big
  return g;
}

class Glove {
  constructor(scene, side, design) {
    this.side = side;
    this.mesh = makeGlove(side, design);
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.pos = new THREE.Vector3(); this.prev = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.palm = new THREE.Vector3();   // contact centre (middle of the palm/fingers)
    this.normal = new THREE.Vector3(); // palm direction
    this.quat = new THREE.Quaternion();
    this.started = false;
  }
  update(ctrlPos, ctrlQuat, dt) {
    this.prev.copy(this.started ? this.pos : ctrlPos);
    this.pos.copy(ctrlPos); this.quat.copy(ctrlQuat).multiply(GLOVE_TILT); this.started = true;
    v.subVectors(this.pos, this.prev).divideScalar(Math.max(dt, 1e-4));
    if (v.length() > 25) v.set(0, 0, 0); // teleport / snap turn
    this.vel.lerp(v, 0.6);
    const s = this.side === 'left' ? 1 : -1;
    this.palm.set(s * 0.02, 0, -0.08).applyQuaternion(this.quat).add(ctrlPos);
    this.normal.set(s, 0, 0).applyQuaternion(this.quat);
    this.mesh.position.copy(ctrlPos); this.mesh.quaternion.copy(this.quat);
  }
}

export class Gloves {
  constructor(scene, design = null) {
    this.scene = scene;
    this.left = new Glove(scene, 'left', design || DEFAULT_GLOVE); this.right = new Glove(scene, 'right', design || DEFAULT_GLOVE);
    this.on = false;        // gloves out (true) or feet (false)
    this.held = null;       // 'left' | 'right' while you are holding the ball
  }
  setVisible(on) { this.left.mesh.visible = this.right.mesh.visible = on; }
  // (0.8) wear a different glove design (from the Store)
  setDesign(design) {
    for (const side of ['left', 'right']) {
      const G = this[side], old = G.mesh, fresh = makeGlove(side, design || DEFAULT_GLOVE);
      fresh.position.copy(old.position); fresh.quaternion.copy(old.quaternion); fresh.visible = old.visible;
      this.scene.add(fresh); this.scene.remove(old);
      old.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
      G.mesh = fresh;
    }
  }

  // grab with the trigger; returns true if a catch happened this frame
  tryGrab(side, ball, allowed) {
    if (!allowed || this.held) return false;
    const g = this[side];
    if (g.palm.distanceTo(ball.pos) - ball.r > GRAB_RANGE) return false;
    this.held = side;
    return true;
  }
  near(side, ball) { return this[side].palm.distanceTo(ball.pos) - ball.r < 0.5; }

  // while holding: the ball sits in your palm and moves with it
  carry(ball) {
    const g = this[this.held];
    ball.pos.copy(g.palm).addScaledVector(g.normal, ball.r + 0.015);
    ball.vel.copy(g.vel); ball.spin.set(0, 0, 0);
  }

  // let go: the ball leaves with your hand's speed (a bit extra so a wrist flick carries)
  release(ball) {
    const g = this[this.held];
    ball.vel.copy(g.vel).multiplyScalar(1.3);
    ball.vel.y += 0.6;
    this.held = null;
  }

  // one physics substep: the ball bounces off the gloves (saves / parries / punches)
  collide(ball, rigVel, allowed) {
    if (!allowed || this.held) return 0;
    let best = 0;
    for (const g of [this.left, this.right]) {
      n.subVectors(ball.pos, g.palm);
      const d = n.length(), min = ball.r + PALM_R;
      if (d >= min || d < 1e-6) continue;
      n.divideScalar(d);
      ball.pos.copy(g.palm).addScaledVector(n, min + 0.001);
      rel.subVectors(ball.vel, g.vel);
      const vn = rel.dot(n);
      if (vn >= 0) continue;
      ball.vel.addScaledVector(n, -1.3 * vn);        // gloves soak up some pace (e ≈ 0.3)
      ball.vel.addScaledVector(g.vel, 0.25);          // a punch adds your hand speed
      ball.spin.multiplyScalar(0.4);
      best = Math.max(best, -vn);
    }
    return best;
  }
}
