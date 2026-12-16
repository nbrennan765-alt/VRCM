// ============================================================
// trophy.js — the trophies you lift (0.5). Original designs:
//   prem  : Premier Division title — gold cup with a gold football on top
//   champ : Championship title — tall silver cup with a lid and big loop handles
//   cup   : the country cups — silver bowl with gold trim and a gold star on the lid
//   elite : the Elite Cup (0.5) — a tall slim silver cup with a gold band and a big gold star on top
// Every trophy has ribbons in the winning club's colours.
// The trophy's origin is the bottom of its base; it is about 0.7 m tall.
// ============================================================
import * as THREE from 'three';

const GOLD = () => new THREE.MeshStandardMaterial({ color: 0xf5c842, metalness: 0.8, roughness: 0.24, envMapIntensity: 1.8, emissive: 0x3a2a00 });
const SILVER = () => new THREE.MeshStandardMaterial({ color: 0xf3f5f9, metalness: 0.7, roughness: 0.22, envMapIntensity: 2.0, emissive: 0x23262c });
const v2 = (r, y) => new THREE.Vector2(r, y);

function lathe(points, mat, seg = 40) {
  const m = new THREE.Mesh(new THREE.LatheGeometry(points, seg), mat);
  return m;
}
// a loop handle on one side of the cup (side = -1 / 1 along x)
function handle(mat, side, y, r = 0.085, tube = 0.012) {
  const h = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 10, 28, Math.PI * 1.25), mat);
  h.position.set(side * 0.15, y, 0);
  h.rotation.z = side > 0 ? -Math.PI * 0.62 : Math.PI * 0.38;
  return h;
}
function ribbon(col, x, y, z, rz) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.34, 1, 6),
    new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, side: THREE.DoubleSide }));
  // a gentle wave down the ribbon
  const p = m.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getY(i) + 0.17) * 14) * 0.012);
  m.geometry.computeVertexNormals();
  m.geometry.translate(0, -0.17, 0);
  m.position.set(x, y, z); m.rotation.z = rz;
  return m;
}
function star(mat, size = 0.06) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? size * 0.45 : size;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r); else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 2 });
  g.center();
  return new THREE.Mesh(g, mat);
}

export function buildTrophy(kind = 'prem', colours = ['#ffffff', '#111111']) {
  const grp = new THREE.Group();
  const gold = GOLD(), silver = SILVER();
  const base = new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.35, metalness: 0.3 });
  const body = kind === 'prem' ? gold : silver, trim = kind === 'prem' ? silver : gold;
  if (kind === 'elite') {
    grp.add(lathe([v2(0, 0), v2(0.13, 0), v2(0.13, 0.1), v2(0.1, 0.11), v2(0.1, 0.15), v2(0, 0.15)], base, 32));
    const gband = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.025, 32), gold); gband.position.y = 0.06; grp.add(gband);
    // a tall slim silver body that flares into a wide mouth
    grp.add(lathe([v2(0, 0.15), v2(0.08, 0.15), v2(0.05, 0.2), v2(0.028, 0.32), v2(0.042, 0.35), v2(0.028, 0.38),
      v2(0.06, 0.45), v2(0.11, 0.54), v2(0.15, 0.64), v2(0.165, 0.7), v2(0.172, 0.71), v2(0.15, 0.715), v2(0, 0.69)], silver));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.009, 8, 40), gold); ring.rotation.x = Math.PI / 2; ring.position.y = 0.6; grp.add(ring);
    for (const sd of [-1, 1]) { const h = handle(gold, sd, 0.55, 0.075, 0.01); h.position.x = sd * 0.135; grp.add(h); }
    const st = star(gold, 0.08); st.position.y = 0.82; grp.add(st);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.1, 10), gold); stem.position.y = 0.74; grp.add(stem);
    const [c1, c2] = colours;
    for (const sd of [-1, 1]) { grp.add(ribbon(c1, sd * 0.13, 0.66, 0.05, sd * 0.12)); grp.add(ribbon(c2, sd * 0.15, 0.65, -0.03, sd * 0.2)); }
    return grp;
  }
  // plinth base: dark, with a metal band
  grp.add(lathe([v2(0, 0), v2(0.12, 0), v2(0.12, 0.09), v2(0.1, 0.1), v2(0.1, 0.13), v2(0, 0.13)], base, 32));
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.122, 0.02, 32), trim); band.position.y = 0.05; grp.add(band);
  let top;
  if (kind === 'champ') {
    // tall silver cup: foot, long stem, deep bowl, domed lid
    grp.add(lathe([v2(0, 0.13), v2(0.085, 0.13), v2(0.06, 0.17), v2(0.03, 0.2), v2(0.026, 0.3), v2(0.04, 0.32), v2(0.026, 0.34),
      v2(0.05, 0.37), v2(0.11, 0.43), v2(0.135, 0.52), v2(0.14, 0.6), v2(0.148, 0.61), v2(0.13, 0.615), v2(0, 0.6)], body));
    grp.add(lathe([v2(0, 0.69), v2(0.03, 0.685), v2(0.08, 0.66), v2(0.12, 0.63), v2(0.138, 0.615), v2(0, 0.615)], body));
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.025, 16, 12), trim); knob.position.y = 0.705; grp.add(knob);
    for (const s of [-1, 1]) grp.add(handle(trim, s, 0.5, 0.1, 0.013));
    top = 0.61;
  } else if (kind === 'cup') {
    // FC Cup: wide silver bowl on a short gold stem, lid with a gold star
    grp.add(lathe([v2(0, 0.13), v2(0.09, 0.13), v2(0.07, 0.16), v2(0.035, 0.19), v2(0.03, 0.25), v2(0.045, 0.27), v2(0.032, 0.29)], trim));
    grp.add(lathe([v2(0, 0.29), v2(0.06, 0.3), v2(0.13, 0.35), v2(0.17, 0.42), v2(0.18, 0.5), v2(0.175, 0.54), v2(0.185, 0.55), v2(0.16, 0.555), v2(0, 0.54)], body));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.182, 0.008, 8, 40), trim); rim.rotation.x = Math.PI / 2; rim.position.y = 0.548; grp.add(rim);
    grp.add(lathe([v2(0, 0.64), v2(0.03, 0.635), v2(0.09, 0.6), v2(0.15, 0.565), v2(0.17, 0.555), v2(0, 0.555)], body));
    const st = star(trim, 0.065); st.position.y = 0.71; grp.add(st);
    for (const s of [-1, 1]) { const h = handle(trim, s, 0.44, 0.1, 0.014); h.position.x = s * 0.19; grp.add(h); }
    top = 0.55;
  } else {
    // Premier Division: gold cup, silver handles, a gold football on top
    grp.add(lathe([v2(0, 0.13), v2(0.09, 0.13), v2(0.065, 0.17), v2(0.032, 0.21), v2(0.028, 0.28), v2(0.046, 0.3), v2(0.03, 0.32),
      v2(0.055, 0.35), v2(0.12, 0.42), v2(0.152, 0.5), v2(0.158, 0.57), v2(0.168, 0.58), v2(0.14, 0.585), v2(0.05, 0.6), v2(0.03, 0.63), v2(0, 0.63)], body));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.153, 0.007, 8, 40), trim); ring.rotation.x = Math.PI / 2; ring.position.y = 0.5; grp.add(ring);
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 1), gold); ball.position.y = 0.69; grp.add(ball);
    for (const s of [-1, 1]) grp.add(handle(trim, s, 0.47, 0.09, 0.012));
    top = 0.58;
  }
  // ribbons in the club colours, tied below the rim on both sides
  const [c1, c2] = colours;
  for (const s of [-1, 1]) {
    grp.add(ribbon(c1, s * 0.13, top - 0.04, 0.05, s * 0.12));
    grp.add(ribbon(c2, s * 0.15, top - 0.05, -0.03, s * 0.2));
  }
  grp.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return grp;
}

// a round table with a cloth in the club colour and the title written on it (the trophy stands on it)
export function buildPlinth(text, colour = '#1e3a8a') {
  const grp = new THREE.Group();
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = colour; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, 0, 1024, 18); g.fillRect(0, 238, 1024, 18);
  g.fillStyle = '#f2c53d'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = 64; g.font = `900 ${fs}px sans-serif`;
  while (g.measureText(text).width > 430 && fs > 30) { fs -= 2; g.font = `900 ${fs}px sans-serif`; }
  for (const x of [256, 768]) g.fillText(text, x, 130);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const cloth = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.92, 40, 1, true), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide }));
  cloth.position.y = 0.46; grp.add(cloth);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.5, 0.04, 40), new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.7 }));
  top.position.y = 0.93; grp.add(top);
  return grp;
}
