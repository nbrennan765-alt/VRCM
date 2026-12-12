// ============================================================
// legs.js — VRFS-style lower legs.
// No full leg: each boot has a knitted sock shin sticking out
// of its ankle collar (about 36 cm). Boot + sock are one piece
// that copies your controller's rotation, like VRFS. White band at the ankle, three white
// stripes near the top, and a dark open end at the top.
// The shin is also a collider (see feet.js) — it can block
// and knock the ball.
// ============================================================
import * as THREE from 'three';
import { ANKLE } from './feet.js';

const SHIN_LENGTH = 0.33;      // metres of sock shown above the boot (VRFS-ish: about a boot long)
const R_TOP = 0.062, R_ANKLE = 0.054; // ankle matches the boot collar so they look like one piece
const BACK_TILT = 0.22;        // shin leans back from the boot (toward the heel)
const TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), BACK_TILT);

const e = new THREE.Euler(0, 0, 0, 'YXZ');
const q = new THREE.Quaternion(), qt = new THREE.Quaternion();
const ankle = new THREE.Vector3(), dir = new THREE.Vector3(), hip = new THREE.Vector3(), up2 = new THREE.Vector3(), rgt = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
const axisT = new THREE.Vector3();
// turn 'dir' so it is at most maxAng away from 'from' (keeps the direction's side)
function rotateToward(from, dir, maxAng) {
  axisT.crossVectors(from, dir);
  if (axisT.lengthSq() < 1e-8) { dir.copy(from); return; }
  axisT.normalize();
  dir.copy(from).applyAxisAngle(axisT, maxAng);
}

// soft vertical knit ribs, white so the material colour tints it
function knitTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 32;
  const g = c.getContext('2d');
  for (let x = 0; x < 128; x++) {
    const v = 225 + 30 * Math.sin(x / 128 * Math.PI * 2 * 24);
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, 32);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export class Legs {
  constructor(scene) {
    const L = SHIN_LENGTH;
    // base of each piece is at the ankle (y = 0), growing up the shin (+y)
    const sockGeo = new THREE.CylinderGeometry(R_TOP, R_ANKLE, L, 20, 1, true);
    sockGeo.translate(0, L / 2, 0);
    this.sockMat = new THREE.MeshStandardMaterial({ color: 0x17181c, map: knitTexture(), roughness: 0.9, side: THREE.DoubleSide });
    const white = new THREE.MeshStandardMaterial({ color: 0xf3f4f6, map: this.sockMat.map, roughness: 0.9 });
    const dark = new THREE.MeshBasicMaterial({ color: 0x07070a });
    const rAt = (y) => R_ANKLE + (R_TOP - R_ANKLE) * (y / L);
    const band = (y, h, extra = 0.0015) => {
      const gb = new THREE.CylinderGeometry(rAt(y + h) + extra, rAt(y) + extra, h, 20, 1, true);
      gb.translate(0, y + h / 2, 0); return gb;
    };
    const capGeo = new THREE.CircleGeometry(R_TOP * 0.97, 20);
    capGeo.rotateX(-Math.PI / 2); capGeo.translate(0, L - 0.004, 0);

    this.shins = {};
    for (const side of ['left', 'right']) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(sockGeo, this.sockMat));
      g.add(new THREE.Mesh(band(0, 0.028, 0.003), white));            // white band at the ankle
      for (const y of [L - 0.085, L - 0.06, L - 0.035]) g.add(new THREE.Mesh(band(y, 0.012), white)); // 3 stripes
      g.add(new THREE.Mesh(capGeo, dark));                              // open end at the top
      scene.add(g);
      this.shins[side] = g;
    }
    this.visible = true;
  }

  setSockColor(hex) { this.sockMat.color.setHex(hex); }

  // Like VRFS: the boot copies your controller (turn, tilt, roll), and the sock comes out
  // of the boot's ankle (joined seamlessly) and leans UP TOWARD YOUR KNEE — so looking
  // down you see the sock tops pointing at you, and the ankle bends naturally.
  // The ankle can only bend so far from the boot, so nothing ever looks broken.
  update(headWorld, bodyYaw, height, feet) {
    const rx = Math.cos(bodyYaw), rz = -Math.sin(bodyYaw);
    const fx = -Math.sin(bodyYaw), fz = -Math.cos(bodyYaw);
    const kneeY = Math.max(0.45, height * 0.33);
    for (const side of ['left', 'right']) {
      const shin = this.shins[side], f = feet[side];
      shin.visible = this.visible && f.visible;
      f.hasShin = shin.visible;
      if (!shin.visible) continue;
      ankle.copy(ANKLE).applyQuaternion(f.q).add(f.pos);
      const s = side === 'left' ? -1 : 1;
      // your knee: under your head, a little to this side and slightly forward
      hip.set(headWorld.x + rx * 0.1 * s + fx * 0.08, kneeY, headWorld.z + rz * 0.1 * s + fz * 0.08);
      dir.subVectors(hip, ankle);
      if (ankle.y > kneeY - 0.05) dir.y = Math.min(dir.y, -0.05);        // foot up high (volley): sock hangs back down to you
      if (dir.lengthSq() < 1e-4) dir.set(0, 1, 0);
      dir.normalize();
      // keep the ankle bend believable: at most ~55° away from the boot's own "up"
      up2.set(0, 1, 0).applyQuaternion(f.q).applyAxisAngle(rgt.set(1, 0, 0).applyQuaternion(f.q), BACK_TILT);
      const ang = dir.angleTo(up2), MAX = 0.95;
      if (ang > MAX) rotateToward(up2, dir, MAX);
      shin.position.copy(ankle);
      shin.quaternion.setFromUnitVectors(Y, dir);
      // collider: from just above the boot collar up the shin
      f.shinA.copy(ankle).addScaledVector(dir, 0.05);
      f.shinB.copy(ankle).addScaledVector(dir, SHIN_LENGTH - 0.03);
    }
  }
}
