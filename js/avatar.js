// ============================================================
// avatar.js — the ONLINE player model (0.8). AI players are NOT this model:
// they still use buildPlayer() in match.js, unchanged.
// Style like VR football games (VRFS): a dark smooth "mannequin" head with
// goggles over the eyes and a strap round the back, a T-shirt with short
// sleeves and NO ARMS, shorts, and floating legs (a long sock up from each boot,
// not joined to the body).
// VRCM's own version: a single wrap-round goggle lens in VRCM colours
// (cyan → violet) with a yellow VRCM clip on the strap, the player's NAME +
// NUMBER on the back of the shirt, a VRCM crest on the chest and trim on the
// sleeves and collar.
// Anchors ready for cosmetics:
//   userData.hatAt — hats (bucket hats now)
//   userData.face  — MASKS go here (front of the face, facing +z)
// Faces +z like the AI players. Hips at (±0.1, 0.95): the legs come from legrig.js.
// ============================================================
import * as THREE from 'three';

// (1.0) a bit lighter graphite grey (it was nearly black), more like a mannequin
export const SKIN_DARK = 0x30343b;   // the mannequin's head, neck and legs
const hex = (c) => '#' + new THREE.Color(c).getHexString();
const lum = (c) => { const k = new THREE.Color(c); return 0.299 * k.r + 0.587 * k.g + 0.114 * k.b; };
const V2 = (r, y) => new THREE.Vector2(r, y);

// ---------- shapes (made once, shared by every player) ----------
// T-shirt body: straight-ish, broad at the shoulders, rounded over the top to the collar
// (1.0) broader shoulders and chest, slimmer waist — a sportier, more grown-up shape
const TORSO_GEO = new THREE.LatheGeometry([
  V2(0.162, 0.9), V2(0.163, 0.98), V2(0.166, 1.1), V2(0.18, 1.22), V2(0.198, 1.33), V2(0.212, 1.42),
  V2(0.214, 1.48), V2(0.205, 1.53), V2(0.18, 1.565), V2(0.138, 1.592), V2(0.09, 1.61), V2(0.06, 1.618),
], 44);
// shorts: round the hips (the legs of the shorts come with the legs)
// (1.0) the outline goes bottom → top so the outside of the shorts faces OUT (it was inside out, so from
// the side or when you walked round a player the shorts looked like they weren't joined to the body)
const SHORTS_GEO = new THREE.LatheGeometry([V2(0.166, 0.78), V2(0.172, 0.82), V2(0.166, 0.872), V2(0.14, 0.893), V2(0.128, 0.93), V2(0.12, 1.0)], 36);   // (the top tucks inside the shirt)
const SHORTS_CAP_GEO = new THREE.CircleGeometry(0.166, 36); SHORTS_CAP_GEO.rotateX(Math.PI / 2); SHORTS_CAP_GEO.translate(0, 0.78, 0);   // closes the bottom (seen from below)
// the two legs of the shorts (the legs themselves float under them, like VRFS)
// (1.0) longer, baggier shorts (down toward the knee)
const SHORTS_LEG_GEO = new THREE.CylinderGeometry(0.084, 0.096, 0.25, 20);
const LEG_HOLE_GEO = new THREE.CircleGeometry(0.09, 20); LEG_HOLE_GEO.rotateX(Math.PI / 2); LEG_HOLE_GEO.translate(0, -0.124, 0);
// short sleeve: an open tube a bit wider at the bottom (DoubleSide so you see the inside of the sleeve)
const SLEEVE_GEO = new THREE.CylinderGeometry(0.07, 0.083, 0.2, 22, 1, true);
SLEEVE_GEO.translate(0, -0.1, 0);                 // top of the sleeve at the shoulder
const HOLE_GEO = new THREE.CircleGeometry(0.079, 22);   // the dark opening at the end of a sleeve
HOLE_GEO.rotateX(Math.PI / 2); HOLE_GEO.translate(0, -0.19, 0);
const TRIM_GEO = new THREE.TorusGeometry(0.082, 0.006, 6, 24);
TRIM_GEO.rotateX(Math.PI / 2); TRIM_GEO.translate(0, -0.196, 0);
const COLLAR_GEO = new THREE.TorusGeometry(0.06, 0.011, 8, 28);
const NECK_GEO = new THREE.CylinderGeometry(0.05, 0.058, 0.14, 18);
// head: a smooth egg, narrower at the jaw (1.0: a little taller and slimmer, more like a real head)
const HEAD_R = 0.097, HEAD_H = 0.13;
const HEAD_LOW = 0.114;   // (the chin half is a bit shorter than the top half)
const headR = (y) => { const k = Math.max(-1, Math.min(1, y / (y < 0 ? HEAD_LOW : HEAD_H))); return Math.sqrt(1 - k * k) * HEAD_R * (1 - 0.1 * Math.max(0, -k)); };   // (narrower toward the chin)
const HEAD_GEO = (() => {
  const pts = []; for (let i = 0; i <= 24; i++) { const c = -Math.cos(Math.PI * i / 24), y = c * (c < 0 ? HEAD_LOW : HEAD_H); pts.push(V2(Math.max(headR(y), 0.0001), y)); }
  return new THREE.LatheGeometry(pts, 36);
})();
// a band round the head between heights y0..y1, 'out' metres off the skin, wrapping 'wrap' radians round the front
// (bulge: rounder in the middle, like a goggle lens)
function band(y0, y1, out, wrap, bulge = 0, segs = 36) {
  const g = new THREE.CylinderGeometry(1, 1, 1, segs, 6, true, -wrap / 2, wrap);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5, y = y0 + (y1 - y0) * t, b = 1 + bulge * Math.sin(t * Math.PI);
    const rr = (headR(y) + out) * b;
    p.setXYZ(i, p.getX(i) * rr, y, p.getZ(i) * rr);
  }
  g.computeVertexNormals();
  return g;
}
// (1.0) a SLIM visor band over the eyes (it was big goggles) — still VRCM's cyan → violet with a yellow clip
const LENS_GEO = band(-0.004, 0.034, 0.008, 2.3, 0.04);
const FRAME_TOP_GEO = band(0.033, 0.04, 0.009, 2.36, 0.02);
const FRAME_BOT_GEO = band(-0.01, -0.003, 0.009, 2.36, 0.02);
const STRAP_GEO = band(0.004, 0.026, 0.003, Math.PI * 2 - 2.2, 0, 30);
STRAP_GEO.rotateY(Math.PI);                         // round the BACK of the head
const CLIP_GEO = new THREE.BoxGeometry(0.01, 0.024, 0.026);

// ---------- materials ----------
const SKIN_MAT = new THREE.MeshStandardMaterial({ color: SKIN_DARK, roughness: 0.5, metalness: 0.05, envMapIntensity: 0.7 });
const DARK_MAT = new THREE.MeshBasicMaterial({ color: 0x050608 });
const FRAME_MAT = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.45, metalness: 0.2 });
const CLIP_MAT = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.2 });
const LENS_MAT = (() => {
  // the VRCM goggle lens: cyan on one side to violet on the other, with a bright reflection
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, '#22d3ee'); gr.addColorStop(0.5, '#3b82f6'); gr.addColorStop(1, '#8b5cf6');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 64);
  const sh = g.createLinearGradient(0, 0, 0, 64); sh.addColorStop(0, 'rgba(255,255,255,0.45)'); sh.addColorStop(0.45, 'rgba(255,255,255,0.05)'); sh.addColorStop(1, 'rgba(0,0,0,0.25)');
  g.fillStyle = sh; g.fillRect(0, 0, 256, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.12, metalness: 0.55, emissive: 0x1e3a8a, emissiveIntensity: 0.35, envMapIntensity: 1.5 });
})();

// shirt picture: u goes round the body (0 = front, 0.5 = back), v from the hem (0) to the collar (1)
function shirtTexture(kit, name, num) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const shirt = hex(kit.shirt), trim = hex(kit.trim ?? (lum(kit.shirt) > 0.6 ? 0x1f2937 : 0xf8fafc));
  const ink = lum(kit.shirt) > 0.6 ? '#111827' : '#ffffff', edge = ink === '#ffffff' ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.5)';
  g.fillStyle = shirt; g.fillRect(0, 0, W, H);
  // soft folds + light from above, and a fine fabric weave
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(255,255,255,0.12)'); gr.addColorStop(0.55, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.16)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (const x of [256, 768]) {   // under where the arms would be: a little darker
    const s = g.createLinearGradient(x - 80, 0, x + 80, 0); s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(0.5, 'rgba(0,0,0,0.16)'); s.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = s; g.fillRect(x - 80, 0, 160, H);
  }
  g.strokeStyle = 'rgba(0,0,0,0.045)'; g.lineWidth = 1;
  for (let x = -H; x < W; x += 5) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.stroke(); }
  g.fillStyle = trim; g.fillRect(0, H - 10, W, 10);   // hem
  // back: NAME + NUMBER (drawn a bit wider: the picture is stretched round the body)
  g.save(); g.translate(512, 0); g.scale(1.15, 1); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const nm = String(name || '').slice(0, 16);   // (2.0: exactly as typed — your capitals where you put them)
  if (nm) {
    let fs = 44; g.font = `900 ${fs}px sans-serif`;
    while (g.measureText(nm).width > 200 && fs > 22) { fs -= 2; g.font = `900 ${fs}px sans-serif`; }
    g.lineWidth = 6; g.strokeStyle = edge; g.strokeText(nm, 0, 120); g.fillStyle = ink; g.fillText(nm, 0, 120);
  }
  g.font = '900 168px sans-serif'; g.lineWidth = 10; g.strokeStyle = edge;
  g.strokeText(String(num), 0, 248); g.fillStyle = ink; g.fillText(String(num), 0, 248);
  g.restore();
  // front: small number on the right chest, VRCM crest on the left chest
  g.save(); g.translate(918, 150); g.scale(1.15, 1); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 52px sans-serif'; g.lineWidth = 5; g.strokeStyle = edge; g.strokeText(String(num), 0, 0); g.fillStyle = ink; g.fillText(String(num), 0, 0);
  g.restore();
  g.save(); g.translate(106, 150); g.scale(1.15, 1);
  g.fillStyle = trim; g.beginPath(); g.moveTo(-25, -29); g.lineTo(25, -29); g.lineTo(25, 6); g.quadraticCurveTo(0, 33, 0, 33); g.quadraticCurveTo(0, 33, -25, 6); g.closePath(); g.fill();
  g.fillStyle = shirt; g.beginPath(); g.moveTo(-19, -23); g.lineTo(19, -23); g.lineTo(19, 4); g.quadraticCurveTo(0, 25, 0, 25); g.quadraticCurveTo(0, 25, -19, 4); g.closePath(); g.fill();
  g.fillStyle = trim; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 28px sans-serif'; g.fillText('V', 0, -4);
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// kit: { shirt, shorts, socks, trim? } (hex numbers or '#rrggbb'); opts: { name, num, hat }
export function buildOnlineAvatar(kit, opts = {}) {
  const root = new THREE.Group();
  const shirtTex = shirtTexture(kit, opts.name, opts.num ?? 10);
  const shirtMat = new THREE.MeshStandardMaterial({ map: shirtTex, roughness: 0.72, envMapIntensity: 0.4 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: kit.shirt, roughness: 0.72, envMapIntensity: 0.4, side: THREE.DoubleSide });
  const trimMat = new THREE.MeshStandardMaterial({ color: kit.trim ?? (lum(kit.shirt) > 0.6 ? 0x1f2937 : 0xf8fafc), roughness: 0.6 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: kit.shorts, roughness: 0.66, envMapIntensity: 0.35 });
  const own = [shirtTex, shirtMat, sleeveMat, trimMat, shortsMat];

  const torso = new THREE.Mesh(TORSO_GEO, shirtMat); torso.scale.z = 0.66; root.add(torso);
  const shorts = new THREE.Mesh(SHORTS_GEO, shortsMat); shorts.scale.z = 0.64; root.add(shorts);
  const cap = new THREE.Mesh(SHORTS_CAP_GEO, shortsMat); cap.scale.z = 0.64; root.add(cap);
  for (const s of [1, -1]) {
    const leg = new THREE.Mesh(SHORTS_LEG_GEO, shortsMat); leg.position.set(s * 0.094, 0.71, 0); leg.rotation.z = s * 0.06; root.add(leg);
    const hole = new THREE.Mesh(LEG_HOLE_GEO, DARK_MAT); hole.position.copy(leg.position); hole.rotation.z = leg.rotation.z; root.add(hole);
  }
  // short sleeves, hanging a little out from the shoulders — no arms inside
  const sleeves = [];   // (2.0) [left, right]: celebrations move them
  for (const s of [1, -1]) {
    const sl = new THREE.Group(); sl.position.set(s * 0.18, 1.5, -0.005); sl.rotation.z = s * 0.36; sl.scale.z = 0.92;
    sl.add(new THREE.Mesh(SLEEVE_GEO, sleeveMat), new THREE.Mesh(HOLE_GEO, DARK_MAT), new THREE.Mesh(TRIM_GEO, trimMat));
    root.add(sl); sleeves.push(sl);
  }
  const collar = new THREE.Mesh(COLLAR_GEO, trimMat); collar.rotation.x = Math.PI / 2; collar.position.y = 1.612; collar.scale.set(1, 0.78, 1); root.add(collar);
  const neck = new THREE.Mesh(NECK_GEO, SKIN_MAT); neck.position.y = 1.668; root.add(neck);

  // the head turns on its own (remote.js points it where the player looks)
  const head = new THREE.Group(); head.position.y = 1.77; root.add(head);
  const skull = new THREE.Mesh(HEAD_GEO, SKIN_MAT); skull.scale.x = 0.94; head.add(skull);   // (a bit narrower side to side)
  head.add(new THREE.Mesh(LENS_GEO, LENS_MAT), new THREE.Mesh(FRAME_TOP_GEO, FRAME_MAT), new THREE.Mesh(FRAME_BOT_GEO, FRAME_MAT), new THREE.Mesh(STRAP_GEO, FRAME_MAT));
  for (const s of [1, -1]) { const clip = new THREE.Mesh(CLIP_GEO, CLIP_MAT); clip.position.set(s * (headR(0.02) + 0.011), 0.02, -0.03); head.add(clip); }
  // anchors for cosmetics
  const face = new THREE.Group(); face.position.set(0, 0.0, 0.102); head.add(face);
  const hatAt = new THREE.Group(); hatAt.position.set(0, 0.084, -0.006); head.add(hatAt);   // (sits above the visor)
  if (opts.hat) { opts.hat.scale.setScalar(1.1); hatAt.add(opts.hat); }

  root.userData = { head, face, hatAt, own, sleeves };
  return root;
}

export function disposeAvatar(root) {
  if (!root || !root.userData.own) return;
  for (const o of root.userData.own) o.dispose();
  root.userData.own = [];
}
