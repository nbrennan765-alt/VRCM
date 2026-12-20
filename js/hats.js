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

export const HAT_STYLES = {
  og: { camo: ['#141414', '#4b4b4b', '#e9e9e9', '#c8101b'], logo: true }, // black base + grey, white and lots of red
  // 0.8
  arcticcamo: { camo: ['#e2e8f0', '#f8fafc', '#94a3b8', '#bae6fd'] },
  junglecamo: { camo: ['#1f3b1f', '#3f6212', '#65a30d', '#14532d'] },
  sunsetcamo: { camo: ['#7c2d12', '#ea580c', '#f472b6', '#facc15'] },
  nightcamo: { camo: ['#0b1020', '#1e293b', '#334155', '#22d3ee'] },
};

// 3D bucket hat (about head size: 0.2 m across the crown)
export function makeHat(id = 'og') {
  const st = HAT_STYLES[id] || HAT_STYLES.og;
  const grp = new THREE.Group();
  // crown texture: camo with the logo on the front
  const { c: cc, g: cg } = camoCanvas(1024, 256, st.camo, 11);
  if (st.logo) drawOG(cg, 768, 140, 1.05);           // u = 0.75 → faces the front (+z)
  const ct = new THREE.CanvasTexture(cc); ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 8;
  const { c: bc } = camoCanvas(1024, 128, st.camo, 29);
  const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 8;
  const crownMat = new THREE.MeshStandardMaterial({ map: ct, roughness: 0.9 });
  const brimMat = new THREE.MeshStandardMaterial({ map: bt, roughness: 0.9, side: THREE.DoubleSide });
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.104, 0.1, 40, 1, true), crownMat);
  crown.position.y = 0.05; grp.add(crown);
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.092, 40), crownMat);
  top.rotation.x = -Math.PI / 2; top.position.y = 0.1; top.scale.set(1, 1, 1); grp.add(top);
  // soft rounded top edge
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.008, 8, 40), crownMat);
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.098; grp.add(rim);
  // sloping brim with a stitched edge
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.17, 0.045, 48, 1, true), brimMat);
  brim.position.y = -0.022; grp.add(brim);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.005, 6, 48), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 }));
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
  const { c } = camoCanvas(256, 128, st.camo, 5);
  g.save(); shape(); g.clip(); g.drawImage(c, -64, -48, 128, 96); g.restore();
  g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 2; shape(); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.moveTo(-38, 8); g.quadraticCurveTo(0, 18, 38, 8); g.stroke();
  if (st.logo) drawOG(g, 0, -8, 0.26);
  g.restore();
}
