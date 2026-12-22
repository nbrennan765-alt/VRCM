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
export function makeHat(id = 'og') {
  const st = HAT_STYLES[id] || HAT_STYLES.og;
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
  bg.setLineDash([7, 5]); bg.strokeStyle = st.edge ? 'rgba(124,58,237,0.7)' : 'rgba(255,255,255,0.3)'; bg.lineWidth = 1.6;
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
  if (st.edge) { g.strokeStyle = '#7c3aed'; g.lineWidth = 3; g.beginPath(); g.moveTo(62, 30); g.quadraticCurveTo(0, 46, -62, 30); g.stroke(); }
  g.restore();
}
