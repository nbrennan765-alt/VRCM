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
export function makeHat(id = 'og') {
  const st = HAT_STYLES[id] || HAT_STYLES.og;
  const grp = new THREE.Group();
  // crown texture: camo with the logo on the front
  const { c: cc, g: cg } = hatPattern(st, 1024, 256, 11);
  if (st.logo) drawOG(cg, 768, 140, 1.05);           // u = 0.75 → faces the front (+z)
  if (st.crown) drawCrownPatch(cg, 768, 132, 62, 0.65);   // (drawn narrower: the picture is stretched round the hat)
  const ct = new THREE.CanvasTexture(cc); ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 8;
  const { c: bc, g: bg } = hatPattern(st, 1024, 128, 29);
  if (st.edge) { bg.strokeStyle = 'rgba(124,58,237,0.55)'; bg.lineWidth = 1.5; for (let y = 14; y < 128; y += 16) { bg.beginPath(); bg.moveTo(0, y); bg.lineTo(1024, y); bg.stroke(); } }   // stitch rings
  const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 8;
  const crownMat = new THREE.MeshStandardMaterial({ map: ct, roughness: 0.9 });
  const brimMat = new THREE.MeshStandardMaterial({ map: bt, roughness: 0.9, side: THREE.DoubleSide });
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.104, 0.1, 40, 1, true), crownMat);
  crown.position.y = 0.05; grp.add(crown);
  let topMat = crownMat;
  if (st.crown) {   // (crown hat: the top gets its own splatter, without the crown patch)
    const tt = new THREE.CanvasTexture(hatPattern(st, 512, 512, 41).c); tt.colorSpace = THREE.SRGBColorSpace; tt.anisotropy = 8;
    topMat = new THREE.MeshStandardMaterial({ map: tt, roughness: 0.9 });
  }
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.092, 40), topMat);
  top.rotation.x = -Math.PI / 2; top.position.y = 0.1; top.scale.set(1, 1, 1); grp.add(top);
  // soft rounded top edge
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.008, 8, 40), crownMat);
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.098; grp.add(rim);
  // sloping brim with a stitched edge
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.17, 0.045, 48, 1, true), brimMat);
  brim.position.y = -0.022; grp.add(brim);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(0.17, st.edge ? 0.0065 : 0.005, 6, 48), new THREE.MeshStandardMaterial({ color: st.edge ?? 0x1a1a1a, roughness: 0.8 }));
  edge.rotation.x = Math.PI / 2; edge.position.y = -0.045; grp.add(edge);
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
