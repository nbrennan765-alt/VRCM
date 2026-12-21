// ============================================================
// avatar.js — the ONLINE player model (0.8).
// Online players don't look like the AI footballers any more.
// Like VRFS: a smooth grey "mannequin" with NO ARMS, a shiny visor
// over the eyes, a jersey in the team colours (their name + number
// on the back) and shorts. The legs and boots come from remote.js
// (they follow the player's controllers).
// The head has two anchors ready for cosmetics:
//   userData.hatAt  — bucket hats (and other hats later)
//   userData.face   — MASKS go here (centre of the face, facing +z)
// The model faces +z, like the AI players.
// AI players still use buildPlayer() in match.js (unchanged).
// ============================================================
import * as THREE from 'three';

export const MANNEQUIN = 0x9aa1aa;   // the grey skin
const hex = (c) => '#' + new THREE.Color(c).getHexString();
const lum = (c) => { const k = new THREE.Color(c); return 0.299 * k.r + 0.587 * k.g + 0.114 * k.b; };

// ---------- shared shapes (made once) ----------
// jersey: a smooth torso with rounded shoulders and no arms (radius, height)
const TORSO_GEO = new THREE.LatheGeometry([
  [0.142, 0.90], [0.145, 0.96], [0.150, 1.05], [0.161, 1.15], [0.180, 1.26], [0.202, 1.36], [0.218, 1.43],
  [0.226, 1.48], [0.224, 1.52], [0.210, 1.553], [0.178, 1.578], [0.128, 1.598], [0.078, 1.62], [0.054, 1.632],
].map(([r, y]) => new THREE.Vector2(r, y)), 48);
// shorts: the top part round the hips (the legs of the shorts come with the legs)
const SHORTS_GEO = new THREE.LatheGeometry([
  [0.146, 1.0], [0.156, 0.96], [0.166, 0.9], [0.172, 0.84], [0.166, 0.8],
].map(([r, y]) => new THREE.Vector2(r, y)), 40);
const COLLAR_GEO = new THREE.TorusGeometry(0.056, 0.011, 8, 32);
const NECK_GEO = new THREE.CylinderGeometry(0.047, 0.052, 0.13, 20);
// head: a smooth egg (a little narrower than it is tall, rounder at the back)
const HEAD_GEO = (() => {
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI * i / 24;                                  // 0 = bottom of the chin, π = top
    const y = -Math.cos(a) * 0.128, r = Math.sin(a) * 0.112 * (1 - 0.1 * Math.max(0, -Math.cos(a)));   // (narrower jaw)
    pts.push(new THREE.Vector2(Math.max(r, 0.0001), y));
  }
  return new THREE.LatheGeometry(pts, 40);
})();
// visor: a curved band of glass across the eyes, a bit bigger than the head (front = +z)
function visorGeo(r, y0, y1, wrap) {
  // a strip of a slightly bigger egg, from height y0 to y1, wrapping 'wrap' radians round the front
  const g = new THREE.CylinderGeometry(1, 1, 1, 40, 6, true, -wrap / 2, wrap);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5, y = y0 + (y1 - y0) * t;           // height on the head
    const a = Math.acos(Math.max(-1, Math.min(1, -y / 0.128)));    // the head's profile at that height
    const rr = Math.sin(a) * 0.112 * (1 - 0.1 * Math.max(0, -Math.cos(a))) + r;
    const bulge = 1 + 0.06 * Math.sin(t * Math.PI);                // a little rounder in the middle, like a real visor
    p.setXYZ(i, p.getX(i) * rr * bulge, y, p.getZ(i) * rr * bulge);
  }
  g.computeVertexNormals();
  return g;
}
const VISOR_GEO = visorGeo(0.007, -0.03, 0.05, 2.5);
const VISOR_EDGE_GEO = visorGeo(0.009, -0.036, -0.026, 2.56);
const VISOR_TOP_GEO = visorGeo(0.009, 0.048, 0.056, 2.56);

const MANNEQUIN_MAT = new THREE.MeshStandardMaterial({ color: MANNEQUIN, roughness: 0.42, metalness: 0.05, envMapIntensity: 0.8 });
const VISOR_MAT = new THREE.MeshStandardMaterial({ color: 0x0b2a66, roughness: 0.1, metalness: 0.75, emissive: 0x0a4fae, emissiveIntensity: 0.45, envMapIntensity: 1.4 });
const VISOR_GLOW_MAT = new THREE.MeshBasicMaterial({ color: 0x38d6ff });
const FRAME_MAT = new THREE.MeshStandardMaterial({ color: 0x1b2230, roughness: 0.5, metalness: 0.3 });

// jersey picture: u goes round the body (0 = front, 0.5 = back), v from the hem (0) to the collar (1)
function jerseyTexture(kit, name, num) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const shirt = hex(kit.shirt), trim = hex(kit.trim ?? (lum(kit.shirt) > 0.6 ? 0x1f2937 : 0xf8fafc));
  const ink = lum(kit.shirt) > 0.6 ? '#111827' : '#ffffff';
  g.fillStyle = shirt; g.fillRect(0, 0, W, H);
  // side panels (under where the arms would be) + a thin piping line down each side
  for (const x of [256, 768]) {
    const gr = g.createLinearGradient(x - 60, 0, x + 60, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - 60, 0, 120, H);
    g.fillStyle = trim; g.fillRect(x - 4, 60, 8, H - 60);
  }
  // shoulder trim + hem
  g.fillStyle = trim; g.fillRect(0, 26, W, 9); g.fillRect(0, H - 12, W, 12);
  // fabric: light from above, darker at the hem, fine diagonal mesh
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(255,255,255,0.14)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.18)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(0,0,0,0.05)'; g.lineWidth = 1;
  for (let x = -H; x < W; x += 6) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.stroke(); }
  // back: NAME + NUMBER (the picture is stretched round the body, so the letters are drawn a bit wider)
  g.save(); g.translate(512, 0); g.scale(1.18, 1);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const edge = ink === '#ffffff' ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.5)';
  const nm = String(name || '').toUpperCase().slice(0, 14);
  if (nm) {
    let fs = 44; g.font = `900 ${fs}px sans-serif`;
    while (g.measureText(nm).width > 190 && fs > 22) { fs -= 2; g.font = `900 ${fs}px sans-serif`; }
    g.lineWidth = 6; g.strokeStyle = edge; g.strokeText(nm, 0, 118); g.fillStyle = ink; g.fillText(nm, 0, 118);
  }
  g.font = '900 170px sans-serif'; g.lineWidth = 10; g.strokeStyle = edge;
  g.strokeText(String(num), 0, 248); g.fillStyle = ink; g.fillText(String(num), 0, 248);
  g.restore();
  // front: small number on the right chest, VRCM crest on the left chest
  g.save(); g.translate(918, 150); g.scale(1.18, 1);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 54px sans-serif';
  g.lineWidth = 5; g.strokeStyle = edge; g.strokeText(String(num), 0, 0); g.fillStyle = ink; g.fillText(String(num), 0, 0);
  g.restore();
  g.save(); g.translate(106, 150); g.scale(1.18, 1);
  g.fillStyle = trim; g.beginPath(); g.moveTo(-26, -30); g.lineTo(26, -30); g.lineTo(26, 6); g.quadraticCurveTo(0, 34, 0, 34); g.quadraticCurveTo(0, 34, -26, 6); g.closePath(); g.fill();
  g.fillStyle = shirt; g.beginPath(); g.moveTo(-20, -24); g.lineTo(20, -24); g.lineTo(20, 4); g.quadraticCurveTo(0, 26, 0, 26); g.quadraticCurveTo(0, 26, -20, 4); g.closePath(); g.fill();
  g.fillStyle = trim; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 30px sans-serif'; g.fillText('V', 0, -4);
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// kit: { shirt, shorts, socks, trim? } (hex numbers or '#rrggbb')
// opts: { name, num, hat (Object3D or null) }
export function buildOnlineAvatar(kit, opts = {}) {
  const root = new THREE.Group();
  const own = [];   // materials + textures made just for this player (disposed with it)
  const shirtTex = jerseyTexture(kit, opts.name, opts.num ?? 10);
  const shirtMat = new THREE.MeshStandardMaterial({ map: shirtTex, roughness: 0.68, envMapIntensity: 0.45 });
  const trimHex = kit.trim ?? (lum(kit.shirt) > 0.6 ? 0x1f2937 : 0xf8fafc);
  const trimMat = new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.6 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: kit.shorts, roughness: 0.62, envMapIntensity: 0.4 });
  own.push(shirtTex, shirtMat, trimMat, shortsMat);

  const torso = new THREE.Mesh(TORSO_GEO, shirtMat); torso.scale.z = 0.6; root.add(torso);
  const shorts = new THREE.Mesh(SHORTS_GEO, shortsMat); shorts.scale.z = 0.7; root.add(shorts);
  const collar = new THREE.Mesh(COLLAR_GEO, trimMat); collar.rotation.x = Math.PI / 2; collar.position.y = 1.63; collar.scale.set(1, 0.8, 1); root.add(collar);
  const neck = new THREE.Mesh(NECK_GEO, MANNEQUIN_MAT); neck.position.y = 1.67; root.add(neck);

  // the head turns on its own (remote.js points it where the player looks)
  const head = new THREE.Group(); head.position.y = 1.77; root.add(head);
  head.add(new THREE.Mesh(HEAD_GEO, MANNEQUIN_MAT));
  const visor = new THREE.Mesh(VISOR_GEO, VISOR_MAT); head.add(visor);
  head.add(new THREE.Mesh(VISOR_TOP_GEO, FRAME_MAT));
  head.add(new THREE.Mesh(VISOR_EDGE_GEO, VISOR_GLOW_MAT));   // glowing strip under the visor
  // anchors for cosmetics
  const face = new THREE.Group(); face.position.set(0, 0.01, 0.112); head.add(face);
  const hatAt = new THREE.Group(); hatAt.position.set(0, 0.07, -0.004); head.add(hatAt);
  if (opts.hat) { opts.hat.scale.setScalar(1.2); hatAt.add(opts.hat); }

  root.userData = { head, face, hatAt, visor, own };
  return root;
}

export function disposeAvatar(root) {
  if (!root || !root.userData.own) return;
  for (const o of root.userData.own) o.dispose();
  root.userData.own = [];
}
