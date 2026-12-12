// ============================================================
// legs.js — VRFS-style lower legs.
// No full leg: each boot has a knitted sock shin sticking out
// of its ankle collar (about 36 cm). It is fixed to the boot,
// so when you tilt or flip your foot, the shin goes with it,
// exactly like VRFS. White band at the ankle, three white
// stripes near the top, and a dark open end at the top.
// The shin is also a collider (see feet.js) — it can block
// and knock the ball.
// ============================================================
import * as THREE from 'three';

const SHIN_LENGTH = 0.36;      // metres of sock shown above the boot
const R_TOP = 0.064, R_ANKLE = 0.05;
const BACK_TILT = 0.3;         // shin leans back from the boot (toward the heel)
const ANKLE = new THREE.Vector3(0, 0.074, 0.111); // top of the boot collar (boot scale 1.3) // boot-local: top of the ankle collar

const e = new THREE.Euler(0, 0, 0, 'YXZ');
const q = new THREE.Quaternion(), qt = new THREE.Quaternion();
const ankle = new THREE.Vector3(), dir = new THREE.Vector3();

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

  // The shin is rigid with the boot (same yaw and tilt), like VRFS.
  // Also hands each foot its shin segment for collisions.
  update(headWorld, bodyYaw, height, feet) {
    for (const side of ['left', 'right']) {
      const shin = this.shins[side], f = feet[side];
      shin.visible = this.visible && f.visible;
      f.hasShin = shin.visible;
      if (!shin.visible) continue;
      e.set(f.pitch, f.yaw, 0, 'YXZ');
      q.setFromEuler(e);
      ankle.copy(ANKLE).applyQuaternion(q).add(f.pos);
      qt.setFromAxisAngle(new THREE.Vector3(1, 0, 0), BACK_TILT); // lean back toward the heel
      shin.position.copy(ankle);
      shin.quaternion.copy(q).multiply(qt);
      // collider: from just above the boot collar up the shin
      dir.set(0, 1, 0).applyQuaternion(shin.quaternion);
      f.shinA.copy(ankle).addScaledVector(dir, 0.05);
      f.shinB.copy(ankle).addScaledVector(dir, SHIN_LENGTH - 0.03);
    }
  }
}
