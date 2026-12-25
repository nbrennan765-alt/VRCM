// ============================================================
// legrig.js — full legs with knees (two-bone IK), shared by
// YOUR legs (first person) and OTHER PLAYERS' legs online.
//   The lower leg belongs to the BOOT (it goes wherever your controller
//   goes, even over your head). Near the ground the shin leans toward
//   where a real knee would be (two-bone IK from the hip, knee forward);
//   up high or far out it just carries on up the boot. The shin may only
//   lean so far from the boot (a rolled wrist never looks broken).
//   Other players also get a thigh from the hip toward the knee
//   (never stretched).
//   Sock: calf-shaped, knit, white band at the ankle and three
//   stripes under the knee. Skin knee + thigh, loose shorts on top.
// ============================================================
import * as THREE from 'three';

const Y = new THREE.Vector3(0, 1, 0);
const t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), t3 = new THREE.Vector3(), t4 = new THREE.Vector3();
const axisT = new THREE.Vector3();

// leg sizes from standing eye height (metres)
export function legSizes(eye = 1.6) {
  return { thigh: eye * 0.262, shin: eye * 0.25, hipY: eye * 0.565, hipW: 0.095 };
}

// the knee of a two-bone leg: hip and ankle fixed, knee bends toward 'pole'
export function solveKnee(hip, ankle, L1, L2, pole, out) {
  t1.subVectors(ankle, hip);
  const d = t1.length();
  if (d < 1e-5) return out.copy(hip).addScaledVector(pole, L1);
  t1.divideScalar(d);
  if (d >= L1 + L2) return out.copy(hip).addScaledVector(t1, d * L1 / (L1 + L2)); // stretched: straight leg
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  t2.copy(pole).addScaledVector(t1, -pole.dot(t1));
  if (t2.lengthSq() < 1e-6) t2.set(0, 0, 1).addScaledVector(t1, -t1.z);
  t2.normalize();
  return out.copy(hip).addScaledVector(t1, a).addScaledVector(t2, h);
}

const smooth = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// turn unit vector 'dir' so it is at most maxAng from unit vector 'from'
function limitAngle(from, dir, maxAng) {
  if (dir.angleTo(from) <= maxAng) return;
  axisT.crossVectors(from, dir);
  if (axisT.lengthSq() < 1e-8) { dir.copy(from); return; }
  axisT.normalize();
  dir.copy(from).applyAxisAngle(axisT, maxAng);
}

// sock texture: colour + knit ribs, white ankle band, three white stripes near the top
function sockTexture(hex, fp = false) {   // fp: your own (first-person) sock — stripes a bit lower, the top fades away
  const W = 128, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const col = new THREE.Color(hex);
  g.fillStyle = '#' + col.getHexString(); g.fillRect(0, 0, W, H);
  // knit ribs
  for (let x = 0; x < W; x++) {
    const v = Math.sin((x / W) * Math.PI * 2 * 24);
    g.fillStyle = v > 0 ? `rgba(255,255,255,${0.07 * v})` : `rgba(0,0,0,${-0.12 * v})`;
    g.fillRect(x, 0, 1, H);
  }
  // canvas y=0 is the TOP of the sock (texture v = 1)
  g.fillStyle = '#f3f4f6';
  g.fillRect(0, H - 16, W, 16);                                   // ankle band
  for (const y of (fp ? [0.33, 0.4, 0.47] : [0.09, 0.16, 0.23])) g.fillRect(0, Math.round(y * H), W, 7); // stripes under the knee
  if (!fp) g.fillRect(0, 0, W, 5);                                // turned-over top
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}

// calf-shaped sock, unit length along +Y (ankle at 0, under the knee at 1)
const SOCK_GEO = (() => {
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const calf = Math.exp(-Math.pow((t - 0.58) / 0.24, 2));       // calf muscle bulge
    const r = 0.047 + 0.012 * t + 0.017 * calf;
    pts.push(new THREE.Vector2(r, t));
  }
  return new THREE.LatheGeometry(pts, 20);
})();
// (0.8) FIRST-PERSON sock: the same calf shape, but it rounds off at the top (no flat lid) and the
// picture is mapped by HEIGHT so the stripes stay where they belong; the top then fades away (below)
const SOCK_FP_GEO = (() => {
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, calf = Math.exp(-Math.pow((t - 0.58) / 0.24, 2));
    pts.push(new THREE.Vector2(0.047 + 0.012 * t + 0.017 * calf, t));
  }
  const rTop = pts[16].x;
  for (let k = 1; k <= 6; k++) { const a = (k / 6) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.0005, rTop * Math.cos(a)), 1 + 0.08 * Math.sin(a))); }
  const g = new THREE.LatheGeometry(pts, 20), pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setY(i, pos.getY(i) / 1.08);
  return g;
})();
// fades the top of the first-person sock away to nothing (white = solid, black = see-through)
const SOCK_FADE = (() => {
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128);   // canvas top = top of the sock
  gr.addColorStop(0, '#000'); gr.addColorStop(0.08, '#000'); gr.addColorStop(0.3, '#fff'); gr.addColorStop(1, '#fff');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  return new THREE.CanvasTexture(c);
})();
const SHIN_SKIN_GEO = (() => { const g = new THREE.CylinderGeometry(0.05, 0.046, 1, 14, 1, true); g.translate(0, 0.5, 0); return g; })();
const KNEE_GEO = new THREE.SphereGeometry(0.057, 16, 12);
const THIGH_GEO = (() => { const g = new THREE.CylinderGeometry(0.074, 0.056, 1, 16, 1, false); g.translate(0, 0.5, 0); return g; })();
const SHORTS_GEO = (() => { const g = new THREE.CylinderGeometry(0.1, 0.092, 0.55, 18, 1, false); g.translate(0, 0.725, 0); return g; })();

export class LegRig {
  // opts: { sock, shorts, skin (hex), firstPerson }
  constructor(opts = {}) {
    this.group = new THREE.Group();
    this.firstPerson = !!opts.firstPerson;
    this.sockMat = new THREE.MeshStandardMaterial({ map: sockTexture(opts.sock ?? 0x17181c), roughness: 0.9, side: THREE.DoubleSide });
    // first person: the sock ends in a rounded, sock-coloured top (no skin knee, no see-through)
    this.capMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(opts.sock ?? 0x17181c).multiplyScalar(0.8), roughness: 0.9 });
    this.skinMat = new THREE.MeshStandardMaterial({ color: opts.skin ?? 0xc68642, roughness: 0.62, envMapIntensity: 0.5 });
    this.shortsMat = new THREE.MeshStandardMaterial({ color: opts.shorts ?? 0x111827, roughness: 0.6, envMapIntensity: 0.4 });
    this.sockHex = opts.sock ?? 0x17181c;
    // (0.8) first person: the sock's top fades away softly instead of ending in a flat dark lid
    if (this.firstPerson) this.fpMat = new THREE.MeshStandardMaterial({ map: sockTexture(opts.sock ?? 0x17181c, true), alphaMap: SOCK_FADE, transparent: true, roughness: 0.9 });
    this.parts = {};
    this.smoothDir = { left: null, right: null };
    this.knee = { left: new THREE.Vector3(), right: new THREE.Vector3() };
    this.shinDir = { left: new THREE.Vector3(0, 1, 0), right: new THREE.Vector3(0, 1, 0) };
    this.shinLen = { left: 0.4, right: 0.4 };
    for (const side of ['left', 'right']) {
      const shin = new THREE.Group(), sock = new THREE.Mesh(SOCK_GEO, this.sockMat), skin = new THREE.Mesh(SHIN_SKIN_GEO, this.skinMat);
      shin.add(skin, sock);
      const knee = new THREE.Mesh(KNEE_GEO, this.skinMat);
      if (this.firstPerson) { sock.geometry = SOCK_FP_GEO; sock.material = this.fpMat; knee.visible = false; skin.visible = false; }   // first person: boot + a sock that fades out at the top
      const thigh = new THREE.Group();
      thigh.add(new THREE.Mesh(THIGH_GEO, this.skinMat));
      const shorts = new THREE.Mesh(SHORTS_GEO, this.shortsMat); thigh.add(shorts);
      // first person: just boot, sock and knee (no thigh/shorts under your eyes, nothing tying
      // the leg to your body)
      if (this.firstPerson) thigh.visible = false;
      this.group.add(shin, knee, thigh);
      this.parts[side] = { shin, sock, knee, thigh, shorts };
    }
  }

  setColors({ sock, shorts, skin } = {}) {
    if (sock !== undefined && sock !== this.sockHex) { this.sockHex = sock; this.sockMat.map.dispose(); this.sockMat.map = sockTexture(sock); this.sockMat.needsUpdate = true; this.capMat.color.setHex(sock).multiplyScalar(0.8); if (this.fpMat) { this.fpMat.map.dispose(); this.fpMat.map = sockTexture(sock, true); this.fpMat.needsUpdate = true; } }
    if (shorts !== undefined) this.shortsMat.color.setHex(shorts);
    if (skin !== undefined) this.skinMat.color.setHex(skin);
  }

  // hips/ankles: { left, right } world points; bootUp: { left, right } the boots' "up" (unit);
  // fwd: body forward (unit, flat); sizes: legSizes()
  // The lower leg (boot + sock + knee) belongs to the BOOT, not the body: you can lift a boot
  // over your head and the leg goes with it. Near the ground the shin leans toward where a
  // real knee would be; up high or far away it simply carries on up the boot.
  update(hips, ankles, bootUp, fwd, sizes) {
    const { thigh: L1, shin: L2 } = sizes;
    for (const side of ['left', 'right']) {
      const P = this.parts[side], hip = hips[side], ankle = ankles[side], knee = this.knee[side];
      const s = side === 'left' ? -1 : 1;
      t3.set(fwd.x - fwd.z * 0.22 * s, 0, fwd.z + fwd.x * 0.22 * s).normalize();   // knees bend forward, a bit outward
      solveKnee(hip, ankle, L1, L2, t3, knee);
      const dir = this.shinDir[side].subVectors(knee, ankle);
      if (dir.lengthSq() < 1e-8) dir.copy(Y); else dir.normalize();
      const up = bootUp[side] || Y;
      // Like VRFS / Kickoff: the lower leg ALWAYS points from the boot back toward your body
      // (toward the knee, or straight at your hips when the boot is far away or up over your
      // head) — so boots held up high have their legs hanging down toward you, not sticking
      // out in random directions. Only the lower leg is drawn, nothing joins it to your body.
      if (this.firstPerson) {
        // (0.8) your lower leg points to where your knee really is and moves SMOOTHLY — tilting your
        // foot bends the ankle, it doesn't tip the whole sock over (only a really odd boot angle pulls it)
        limitAngle(up, dir, 1.75);
        const sd = this.smoothDir[side];
        if (!sd || sd.distanceToSquared(dir) > 1.2) this.smoothDir[side] = dir.clone();
        else { sd.lerp(dir, 0.35).normalize(); dir.copy(sd); }
      } else limitAngle(up, dir, 1.35);                             // the ankle can't bend impossibly far
      knee.copy(ankle).addScaledVector(dir, L2);                    // the shin never stretches
      this.shinLen[side] = L2;
      P.shin.position.copy(ankle); P.shin.quaternion.setFromUnitVectors(Y, dir);
      P.shin.scale.set(1, L2, 1);
      if (this.firstPerson) {
        // your view (like VRFS / Kickoff): the WHOLE lower leg, ankle to knee (~45 cm, from your
        // height), a bit thicker, ending in a flat round top
        const SL = Math.max(0.42, L2 * 1.08);
        P.sock.scale.set(1.12, SL / L2, 1.12);   // (rounds off and fades out at the top — no lid)
        continue;
      }
      P.sock.scale.set(1, 0.86, 1);                                 // sock stops just under the knee
      P.knee.position.copy(knee).addScaledVector(dir, -0.01);
      P.knee.quaternion.copy(P.shin.quaternion);
      // other players: thigh from the hip toward the knee — never longer than a real thigh, so a
      // boot thrown over the head doesn't drag a rubber leg behind it
      t1.subVectors(knee, hip); const d = t1.length(); t1.divideScalar(d || 1);
      const tl = Math.min(L1, d);
      P.thigh.position.copy(hip).addScaledVector(t1, tl);
      P.thigh.quaternion.setFromUnitVectors(Y, t4.copy(t1).negate()); P.thigh.scale.set(1, tl, 1);
    }
  }
}
