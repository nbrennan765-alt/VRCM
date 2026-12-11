// ============================================================
// legs.js — VRFS-style lower legs.
// No full leg: each boot just has a dark grey shin sticking up
// out of it (about 40 cm), leaning back toward your body.
// Look down and you see boot + shin, nothing else.
// ============================================================
import * as THREE from 'three';

const SHIN_COLOR = 0x1c1d21;   // near-black, like VRFS
const SHIN_LENGTH = 0.4;       // metres of shin shown above the boot

const up = new THREE.Vector3(0, 1, 0);
const q = new THREE.Quaternion();
const ankle = new THREE.Vector3(), hip = new THREE.Vector3(), dir = new THREE.Vector3();

export class Legs {
  constructor(scene) {
    // tapered cylinder: wider at the calf (top), narrower at the ankle (bottom)
    const geo = new THREE.CylinderGeometry(0.058, 0.045, 1, 12, 1);
    geo.translate(0, 0.5, 0); // base at the ankle, grows upward
    const mat = new THREE.MeshLambertMaterial({ color: SHIN_COLOR });
    this.shins = { left: new THREE.Mesh(geo, mat), right: new THREE.Mesh(geo, mat) };
    // sock: a slightly thicker sleeve over the bottom 55% of each shin
    const sgeo = new THREE.CylinderGeometry(0.056, 0.05, 0.55, 12, 1);
    sgeo.translate(0, 0.275, 0);
    this.sockMat = new THREE.MeshLambertMaterial({ color: SHIN_COLOR });
    for (const sh of Object.values(this.shins)) sh.add(new THREE.Mesh(sgeo, this.sockMat));
    scene.add(this.shins.left, this.shins.right);
    this.visible = true;
  }

  setSockColor(hex) { this.sockMat.color.setHex(hex); }

  // headWorld: head position; bodyYaw: facing; height: standing head height (m); feet: {left, right}
  update(headWorld, bodyYaw, height, feet) {
    const fx = -Math.sin(bodyYaw), fz = -Math.cos(bodyYaw);
    const rx = Math.cos(bodyYaw), rz = -Math.sin(bodyYaw);
    const hipY = Math.max(0.55, height * 0.52);
    for (const side of ['left', 'right']) {
      const shin = this.shins[side], f = feet[side];
      shin.visible = this.visible && f.visible;
      if (!shin.visible) continue;
      const s = side === 'left' ? -1 : 1;
      // ankle: top-back of the boot
      const bfx = -Math.sin(f.yaw), bfz = -Math.cos(f.yaw);
      ankle.set(f.pos.x - bfx * 0.075, f.pos.y + 0.035, f.pos.z - bfz * 0.075); // inside the boot opening
      // shin leans toward where your hip would be, so it looks attached to you
      hip.set(headWorld.x + rx * 0.1 * s - fx * 0.1, hipY, headWorld.z + rz * 0.1 * s - fz * 0.1);
      dir.subVectors(hip, ankle).normalize();
      // boot below the hip: shin points up toward the body (never lies flat on the grass)
      // boot above the hip (overhead kick): shin points back down toward the body
      if (ankle.y < hipY - 0.15 && dir.y < 0.35) { dir.y = 0.35; dir.normalize(); }
      shin.position.copy(ankle);
      q.setFromUnitVectors(up, dir);
      shin.quaternion.copy(q);
      shin.scale.set(1, SHIN_LENGTH, 1);
    }
  }
}
