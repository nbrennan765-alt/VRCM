// ============================================================
// hats.js — hats (first one: the OG bucket hat).
// 3D model for the Store display + 2D picture for menus.
// The OG hat: red / black / grey / white camo, with a big white
// "OG" and a red crown stitched on the front.
// ============================================================
import * as THREE from 'three';

// camo pattern (seamless left-right so it wraps round the hat)
export function camoCanvas(w, h, cols, seed = 7) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = cols[0]; g.fillRect(0, 0, w, h);
  for (let layer = 1; layer < cols.length; layer++) {
    g.fillStyle = cols[layer];
    for (let i = 0; i < 16; i++) {
      const x = rnd() * w, y = rnd() * h, r = (0.025 + rnd() * 0.035) * w;
      for (const ox of [-w, 0, w]) {
        g.beginPath();
        for (let k = 0; k < 9; k++) {
          const a = (k / 9) * Math.PI * 2, rr = r * (0.6 + rnd() * 0.6);
          g.lineTo(x + ox + Math.cos(a) * rr * 1.5, y + Math.sin(a) * rr * (h < w / 3 ? 1.6 : 1));
        }
        g.closePath(); g.fill();
      }
    }
  }
  return { c, g };
}

// the stitched "OG" + crown logo
export function drawOG(g, cx, cy, s) {
  g.save(); g.translate(cx, cy); g.scale(s, s);
  // crown
  g.strokeStyle = '#d10f1a'; g.lineWidth = 5; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-26, -40); g.lineTo(-30, -66); g.lineTo(-14, -52); g.lineTo(0, -72); g.lineTo(14, -52); g.lineTo(30, -66); g.lineTo(26, -40); g.closePath(); g.stroke();
  g.fillStyle = '#d10f1a'; for (const [x, y] of [[-30, -68], [0, -75], [30, -68]]) { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
  // OG: thick black outline then white letters
  g.font = 'italic 900 92px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 14; g.strokeStyle = '#0a0a0a'; g.strokeText('OG', 0, 6);
  g.fillStyle = '#f5f5f5'; g.fillText('OG', 0, 6);
  g.restore();
}

// (0.8) paint-splatter pattern: diagonal brush streaks + splatter dots on a dark base (wraps left-right)
//   cols[0] = base, the rest = streak colours
export function splatterCanvas(w, h, cols, seed = 7, slant = 0.9) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = cols[0]; g.fillRect(0, 0, w, h);
  const n = Math.round(w / 70);
  for (let i = 0; i < n; i++) {
    const col = cols[1 + (i % (cols.length - 1))], x0 = rnd() * w, wd = (0.012 + rnd() * 0.03) * w, dx = h * slant;
    for (const ox of [-w, 0, w]) {
      // a rough brush stroke from the bottom to the top, leaning over
      g.fillStyle = col; g.beginPath();
      const steps = 14;
      for (let k = 0; k <= steps; k++) { const t = k / steps; g.lineTo(x0 + ox + t * dx + (rnd() - 0.5) * wd * 0.5, h - t * h); }
      for (let k = steps; k >= 0; k--) { const t = k / steps; g.lineTo(x0 + ox + wd + t * dx + (rnd() - 0.5) * wd * 0.6, h - t * h); }
      g.closePath(); g.fill();
      // splatter: dots thrown off the stroke
      for (let d = 0; d < 14; d++) {
        const t = rnd(), r = 0.6 + rnd() * rnd() * 4.5 * (w / 1024);
        g.beginPath(); g.arc(x0 + ox + t * dx + wd / 2 + (rnd() - 0.5) * wd * 4, h - t * h + (rnd() - 0.5) * 20, r, 0, Math.PI * 2); g.fill();
      }
    }
  }
  return { c, g };
}
// (0.8) an embroidered crown patch: white crown, purple outline, black edge (centred at 0,0, about 2s wide)
export function drawCrownPatch(g, cx, cy, s, sx = 1) {
  g.save(); g.translate(cx, cy); g.scale(s * sx, s); g.lineJoin = 'round';
  const body = () => { g.beginPath(); g.moveTo(-1, 0.45); g.lineTo(-1.1, -0.55); g.lineTo(-0.5, 0.0); g.lineTo(0, -0.95); g.lineTo(0.5, 0.0); g.lineTo(1.1, -0.55); g.lineTo(1, 0.45); g.closePath(); };
  const band = () => { g.beginPath(); g.roundRect(-1.08, 0.58, 2.16, 0.38, 0.08); };
  const dots = () => { g.beginPath(); for (const [x, y] of [[-1.1, -0.66], [0, -1.06], [1.1, -0.66]]) { g.moveTo(x + 0.2, y); g.arc(x, y, 0.2, 0, Math.PI * 2); } };
  for (const [lw, col] of [[0.34, '#0b0b0e'], [0.2, '#7c3aed']]) { g.lineWidth = lw; g.strokeStyle = col; body(); g.stroke(); band(); g.stroke(); dots(); g.stroke(); }
  g.fillStyle = '#f1f1f3'; body(); g.fill(); band(); g.fill(); dots(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 0.02;   // stitch lines
  for (let y = -0.9; y < 0.95; y += 0.07) { g.beginPath(); g.moveTo(-1.1, y); g.lineTo(1.1, y + 0.05); g.stroke(); }
  g.restore();
}

export const HAT_STYLES = {
  og: { camo: ['#141414', '#4b4b4b', '#e9e9e9', '#c8101b'], logo: true }, // black base + grey, white and lots of red
  // 0.8
  arcticcamo: { camo: ['#e2e8f0', '#f8fafc', '#94a3b8', '#bae6fd'] },
  junglecamo: { camo: ['#1f3b1f', '#3f6212', '#65a30d', '#14532d'] },
  sunsetcamo: { camo: ['#7c2d12', '#ea580c', '#f472b6', '#facc15'] },
  nightcamo: { camo: ['#0b1020', '#1e293b', '#334155', '#22d3ee'] },
  // Crown Storm set: black with purple + white paint splatter, a crown patch on the front, purple edge
  crownhat: { splatter: ['#0b0b0e', '#7c3aed', '#9333ea', '#f1f1f3', '#7c3aed'], crown: true, edge: 0x7c3aed },
  // (2.0) Viper set: a BACKWARDS CAP — black with neon green angular panels, a dark green middle, green button
  vipercap: { cap: true, base: '#0d0e11', lime: '#5cff1f', deep: '#0c6b4e', bill: '#2a2c31' },
  // (3.0) giveaway hats
  goldcap: { cap: true, base: '#111214', lime: '#e8b931', deep: '#6b4e0a', bill: '#1d1e21', badge: 'star' },
  aurorahat: { splatter: ['#0f1a2e', '#2dd4bf', '#a78bfa', '#f472b6', '#2dd4bf'], edge: 0x2dd4bf, stitch: 'rgba(45,212,191,0.75)' },
};
const hatPattern = (st, w, h, seed) => st.splatter ? splatterCanvas(w, h, st.splatter, seed) : camoCanvas(w, h, st.camo, seed);

// 3D bucket hat (about head size: 0.2 m across the crown)
// (0.8) nicer: one soft rounded crown (no flat lid), stitched panel seams, a curved brim with
// rows of stitching, two little metal air-holes on the sides — and the LOGO REALLY ON THE FRONT
// (+z, the way the player faces; it used to sit on the side).
// The crown picture: u = 0.5 is the FRONT (the lathe starts at the back), v = brim → top.
const HAT_CROWN = (() => {
  const pts = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector2(0.104 - 0.012 * t - 0.004 * t * t, 0.085 * t)); }   // the sides, narrowing a little
  for (const [r, y] of [[0.082, 0.097], [0.058, 0.104], [0.028, 0.108], [0.0001, 0.109]]) pts.push(new THREE.Vector2(r, y));   // a soft rounded top
  return new THREE.LatheGeometry(pts, 44, Math.PI);
})();
const HAT_BRIM = new THREE.LatheGeometry([[0.1035, 0.002], [0.122, -0.012], [0.142, -0.026], [0.16, -0.038], [0.172, -0.047]].map(([r, y]) => new THREE.Vector2(r, y)), 48, Math.PI);
const HAT_EDGE = new THREE.TorusGeometry(0.172, 0.0055, 6, 48);
const HAT_EYELET = new THREE.TorusGeometry(0.0055, 0.0018, 5, 12);
// ---- (2.0) the backwards cap ----
// A snug six-panel dome (lathe: u = 0.5 is the FRONT, where the strap opening is — the cap is on
// backwards) with a curved peak sticking out at the BACK, a button on top, panel seams + stitching.
const CAP_R = 0.092, CAP_Y0 = -0.03, CAP_H = 0.08;
const CAP_CROWN = (() => {
  const pts = [];
  for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.0001, CAP_R * Math.pow(Math.cos(a), 0.62)), CAP_Y0 + CAP_H * Math.pow(Math.sin(a), 0.9))); }
  return new THREE.LatheGeometry(pts, 48, Math.PI);
})();
// the peak: between the crown's edge (a circle) and a half ellipse behind it, curved down at the sides
const CAP_BILL = (() => {
  const NA = 24, NT = 8, W = CAP_R * 0.985, Zc = Math.sqrt(CAP_R * CAP_R - W * W), D = 0.082, TH = 0.0042;
  const pos = [], uv = [], idx = [];
  const at = (a, t, top) => {
    const x = a * W, zc = -Math.sqrt(Math.max(0, CAP_R * CAP_R - x * x)), zi = zc + 0.006, zo = zc - D * Math.sqrt(Math.max(0, 1 - a * a));
    const z = zi + (zo - zi) * t, y = CAP_Y0 + 0.003 - 0.9 * x * x - 0.014 * t * t - (top ? 0 : TH);
    return [x, y, z];
  };
  for (const top of [true, false]) for (let j = 0; j <= NT; j++) for (let i = 0; i <= NA; i++) { const a = -1 + 2 * i / NA, t = j / NT; pos.push(...at(a, t, top)); uv.push(i / NA, t); }
  const row = NA + 1, off = row * (NT + 1);
  for (let j = 0; j < NT; j++) for (let i = 0; i < NA; i++) {
    const k = j * row + i;
    idx.push(k, k + row, k + 1, k + 1, k + row, k + row + 1);   // top (faces up)
    const b = off + k; idx.push(b, b + 1, b + row, b + 1, b + row + 1, b + row);   // underside (faces down)
  }
  // the rim round the outer edge
  const r0 = pos.length / 3;
  for (let i = 0; i <= NA; i++) { const a = -1 + 2 * i / NA; pos.push(...at(a, 1, true), ...at(a, 1, false)); uv.push(i / NA, 1, i / NA, 1); }
  for (let i = 0; i < NA; i++) { const k = r0 + i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
})();
const CAP_BUTTON = new THREE.SphereGeometry(0.0085, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
// the little hexagon badge of the Viper set
// (3.0) a star badge (the Golden Touch cap)
function starBadge(g, cx, cy, r, col, dark) {
  const star = (rr) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? rr * 0.45 : rr; g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } g.closePath(); };
  g.lineJoin = 'round'; g.strokeStyle = dark; g.lineWidth = r * 0.3; star(r * 1.05); g.stroke(); g.fillStyle = col; star(r * 1.05); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = r * 0.06; star(r * 0.6); g.stroke();
}
function viperHex(g, cx, cy, r, col, dark) {
  const hex = (rr) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; g.lineTo(cx + Math.cos(a) * rr * 0.92, cy + Math.sin(a) * rr * 1.08); } g.closePath(); };
  g.lineJoin = 'round'; g.strokeStyle = dark; g.lineWidth = r * 0.36; hex(r); g.stroke(); g.strokeStyle = col; g.lineWidth = r * 0.2; hex(r); g.stroke();
  g.fillStyle = col; g.beginPath(); g.moveTo(cx, cy - r * 0.6); g.lineTo(cx + r * 0.5, cy); g.lineTo(cx, cy + r * 0.6); g.lineTo(cx - r * 0.5, cy); g.closePath(); g.fill();
  g.fillStyle = dark; g.beginPath(); g.moveTo(cx, cy - r * 0.29); g.lineTo(cx + r * 0.25, cy); g.lineTo(cx, cy + r * 0.29); g.lineTo(cx - r * 0.25, cy); g.closePath(); g.fill();
}
function capCrownCanvas(st) {
  const W = 1024, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  // v (canvas y) runs top → bottom here as the lathe goes bottom → top, so flip: y = H * (1 - v)
  g.fillStyle = st.base; g.fillRect(0, 0, W, H);
  const X = (u) => u * W, Y = (v) => H * (1 - v);
  // the dark green middle panel above the strap opening (the front)
  g.fillStyle = st.deep; g.beginPath(); g.moveTo(X(0.43), Y(0)); g.lineTo(X(0.445), Y(0.62)); g.lineTo(X(0.5), Y(0.86)); g.lineTo(X(0.555), Y(0.62)); g.lineTo(X(0.57), Y(0)); g.closePath(); g.fill();
  // neon green angular panels sweeping from the front round both sides
  g.fillStyle = st.lime;
  for (const sx of [1, -1]) {
    const U = (d) => 0.5 + sx * d;
    g.beginPath(); g.moveTo(X(U(0.075)), Y(0)); g.lineTo(X(U(0.084)), Y(0.48)); g.lineTo(X(U(0.105)), Y(0.6)); g.lineTo(X(U(0.155)), Y(0.16)); g.lineTo(X(U(0.135)), Y(0)); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(X(U(0.2)), Y(0)); g.lineTo(X(U(0.225)), Y(0.32)); g.lineTo(X(U(0.265)), Y(0.07)); g.lineTo(X(U(0.25)), Y(0)); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(X(U(0.13)), Y(0.76)); g.lineTo(X(U(0.175)), Y(0.83)); g.lineTo(X(U(0.25)), Y(0.54)); g.lineTo(X(U(0.228)), Y(0.54)); g.closePath(); g.fill();
  }
  // panel seams (6 panels: a seam at the very front and back) + stitching beside them
  for (let i = 0; i < 6; i++) {
    const x = X(i / 6);
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
    g.setLineDash([5, 4]); g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 1.2;
    for (const d of [-5, 5]) { g.beginPath(); g.moveTo(x + d, Y(0.06)); g.lineTo(x + d, Y(0.96)); g.stroke(); }
    g.setLineDash([]);
  }
  // little stitched air-holes, one in each panel
  for (let i = 0; i < 6; i++) { const x = X((i + 0.5) / 6), y = Y(0.66); g.fillStyle = 'rgba(0,0,0,0.7)'; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1.5; g.stroke(); }
  // the badge on the cap's real front — which is at the BACK (over the peak), split over the seam
  for (const x0 of [0, W]) { g.save(); g.translate(x0, Y(0.36)); g.scale(0.62, 1); (st.badge === 'star' ? starBadge : viperHex)(g, 0, 0, 34, st.lime, st.base); g.restore(); }
  // the strap opening (an arch) + the strap across it, at the front
  g.fillStyle = '#050506'; g.beginPath(); g.moveTo(X(0.455), Y(0)); g.lineTo(X(0.455), Y(0.2)); g.quadraticCurveTo(X(0.5), Y(0.42), X(0.545), Y(0.2)); g.lineTo(X(0.545), Y(0)); g.closePath(); g.fill();
  g.strokeStyle = st.lime; g.lineWidth = 3; g.beginPath(); g.moveTo(X(0.455), Y(0)); g.lineTo(X(0.455), Y(0.2)); g.quadraticCurveTo(X(0.5), Y(0.42), X(0.545), Y(0.2)); g.lineTo(X(0.545), Y(0)); g.stroke();
  g.fillStyle = '#1b1d21'; g.fillRect(X(0.45), Y(0.1), X(0.1), H * 0.07);
  g.fillStyle = st.lime; for (const u of [0.475, 0.5, 0.525]) { g.beginPath(); g.arc(X(u), Y(0.065), 3.2, 0, Math.PI * 2); g.fill(); }
  // stitched band round the bottom + soft shading
  g.setLineDash([6, 5]); g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, Y(0.035)); g.lineTo(W, Y(0.035)); g.stroke(); g.setLineDash([]);
  const sh = g.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(255,255,255,0.06)'); sh.addColorStop(0.75, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.25)'); g.fillStyle = sh; g.fillRect(0, 0, W, H);
  return c;
}
function capBillCanvas(st) {
  const W = 512, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = st.bill; g.fillRect(0, 0, W, H);
  g.setLineDash([7, 5]); g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 1.6;
  for (const v of [0.3, 0.46, 0.62, 0.78]) { g.beginPath(); g.moveTo(0, v * H); g.lineTo(W, v * H); g.stroke(); }
  g.setLineDash([]); g.fillStyle = st.lime; g.fillRect(0, H * 0.9, W, H * 0.1);   // a thin green edge
  return c;
}
function makeCap(st) {
  const grp = new THREE.Group();
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  grp.add(new THREE.Mesh(CAP_CROWN, new THREE.MeshStandardMaterial({ map: tex(capCrownCanvas(st)), roughness: 0.85, envMapIntensity: 0.4 })));
  grp.add(new THREE.Mesh(CAP_BILL, new THREE.MeshStandardMaterial({ map: tex(capBillCanvas(st)), roughness: 0.8, envMapIntensity: 0.4 })));
  const btn = new THREE.Mesh(CAP_BUTTON, new THREE.MeshStandardMaterial({ color: st.lime, roughness: 0.6 })); btn.position.y = CAP_Y0 + CAP_H - 0.003; grp.add(btn);
  return grp;
}
export function makeHat(id = 'og') {
  const st = HAT_STYLES[id] || HAT_STYLES.og;
  if (st.cap) return makeCap(st);
  const grp = new THREE.Group();
  // crown: the pattern + panel seams + a stitched band near the brim + the logo on the FRONT
  const { c: cc, g: cg } = hatPattern(st, 1024, 256, 11);
  cg.strokeStyle = 'rgba(0,0,0,0.22)'; cg.lineWidth = 2;
  for (let i = 0; i < 6; i++) { const x = (i + 0.5) * 1024 / 6; cg.beginPath(); cg.moveTo(x, 0); cg.lineTo(x, 256); cg.stroke(); }   // panel seams
  cg.setLineDash([6, 5]); cg.strokeStyle = 'rgba(255,255,255,0.28)'; cg.lineWidth = 1.5;
  for (const y of [236, 246]) { cg.beginPath(); cg.moveTo(0, y); cg.lineTo(1024, y); cg.stroke(); }   // stitching just above the brim
  cg.setLineDash([]);
  const sh = cg.createLinearGradient(0, 0, 0, 256); sh.addColorStop(0, 'rgba(255,255,255,0.08)'); sh.addColorStop(0.7, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.18)');
  cg.fillStyle = sh; cg.fillRect(0, 0, 1024, 256);
  if (st.logo) { cg.save(); cg.translate(512, 150); cg.scale(0.72, 1); drawOG(cg, 0, 0, 1.05); cg.restore(); }   // (narrower: stretched round the hat)
  if (st.crown) drawCrownPatch(cg, 512, 150, 58, 0.65);   // (drawn narrower: the picture is stretched round the hat)
  const ct = new THREE.CanvasTexture(cc); ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 8;
  // brim: the pattern + rows of stitching round it
  const { c: bc, g: bg } = hatPattern(st, 1024, 128, 29);
  bg.setLineDash([7, 5]); bg.strokeStyle = st.stitch || (st.edge ? 'rgba(124,58,237,0.7)' : 'rgba(255,255,255,0.3)'); bg.lineWidth = 1.6;
  for (let y = 16; y < 128; y += 22) { bg.beginPath(); bg.moveTo(0, y); bg.lineTo(1024, y); bg.stroke(); }
  bg.setLineDash([]);
  const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 8;
  const crownMat = new THREE.MeshStandardMaterial({ map: ct, roughness: 0.88, envMapIntensity: 0.4 });
  const brimMat = new THREE.MeshStandardMaterial({ map: bt, roughness: 0.88, envMapIntensity: 0.4, side: THREE.DoubleSide });
  grp.add(new THREE.Mesh(HAT_CROWN, crownMat));
  grp.add(new THREE.Mesh(HAT_BRIM, brimMat));
  const trim = new THREE.MeshStandardMaterial({ color: st.edge ?? 0x1a1a1a, roughness: 0.75 });
  const edge = new THREE.Mesh(HAT_EDGE, trim); edge.rotation.x = Math.PI / 2; edge.position.y = -0.047; grp.add(edge);
  // two metal air-holes on each side
  const metal = new THREE.MeshStandardMaterial({ color: st.edge ?? 0xb8bec8, roughness: 0.35, metalness: 0.7 });
  for (const s of [1, -1]) for (const dz of [-0.022, 0.022]) {
    const e = new THREE.Mesh(HAT_EYELET, metal); const r = 0.0975;
    e.position.set(s * Math.sqrt(r * r - dz * dz), 0.062, dz); e.lookAt(e.position.x * 2, 0.062, dz * 2); grp.add(e);
  }
  return grp;
}

// 2D picture of the hat for menus (front view)
export function drawHatIcon(g, id, cx, cy, s) {
  const st = HAT_STYLES[id] || HAT_STYLES.og;
  g.save(); g.translate(cx, cy); g.scale(s / 100, s / 100);
  if (st.cap) {   // (2.0) the backwards cap, from the side: the peak points back (left)
    g.translate(14, 4); g.scale(0.92, 0.92);
    const dome = () => { g.beginPath(); g.moveTo(-40, 24); g.bezierCurveTo(-44, -46, 42, -50, 44, 24); g.closePath(); };
    g.fillStyle = '#474a52'; g.beginPath(); g.moveTo(-38, 16); g.quadraticCurveTo(-58, 16, -72, 30); g.lineTo(-70, 34); g.quadraticCurveTo(-54, 30, -36, 28); g.closePath(); g.fill();
    g.strokeStyle = st.lime; g.lineWidth = 3; g.beginPath(); g.moveTo(-71, 32); g.quadraticCurveTo(-54, 29, -36, 28); g.stroke();
    g.save(); dome(); g.clip();
    g.fillStyle = st.base; g.fillRect(-50, -40, 100, 70);
    g.fillStyle = st.deep; g.beginPath(); g.moveTo(26, 26); g.lineTo(30, -10); g.lineTo(46, -4); g.lineTo(46, 26); g.closePath(); g.fill();
    g.fillStyle = st.lime;
    g.beginPath(); g.moveTo(22, 26); g.lineTo(24, -8); g.lineTo(16, -14); g.lineTo(6, 26); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-6, 26); g.lineTo(0, 6); g.lineTo(-14, 26); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(10, -26); g.lineTo(-4, -18); g.lineTo(6, -14); g.closePath(); g.fill();
    g.save(); g.translate(-24, 2); g.scale(0.55, 1); (st.badge === 'star' ? starBadge : viperHex)(g, 0, 0, 10, st.lime, st.base); g.restore();
    g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 1.5; for (const x of [-12, 14]) { g.beginPath(); g.moveTo(x, 26); g.quadraticCurveTo(x * 0.7, -14, 2, -30); g.stroke(); }
    g.restore();
    g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = 2; dome(); g.stroke();
    g.fillStyle = st.lime; g.beginPath(); g.ellipse(1, -31, 6, 3.5, 0, 0, Math.PI * 2); g.fill();
    g.restore(); return;
  }
  const shape = () => {
    g.beginPath();
    g.moveTo(-34, -30); g.quadraticCurveTo(0, -46, 34, -30);   // top
    g.lineTo(38, 8); g.quadraticCurveTo(58, 14, 62, 30);         // right side + brim
    g.quadraticCurveTo(0, 46, -62, 30); g.quadraticCurveTo(-58, 14, -38, 8); g.closePath();
  };
  // camo fill
  const { c } = hatPattern(st, 256, 128, 5);
  g.save(); shape(); g.clip(); g.drawImage(c, -64, -48, 128, 96); g.restore();
  g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 2; shape(); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.moveTo(-38, 8); g.quadraticCurveTo(0, 18, 38, 8); g.stroke();
  if (st.logo) drawOG(g, 0, -8, 0.26);
  if (st.crown) drawCrownPatch(g, 0, -12, 12);
  if (st.edge) { g.strokeStyle = st.stitch || '#7c3aed'; g.lineWidth = 3; g.beginPath(); g.moveTo(62, 30); g.quadraticCurveTo(0, 46, -62, 30); g.stroke(); }
  g.restore();
}
