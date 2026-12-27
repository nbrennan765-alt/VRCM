// ============================================================
// legs.js — YOUR legs (first person), VRFS-style.
// The boots copy your controllers, and each lower leg (calf-shaped
// sock + knee, legrig.js) belongs to its boot — NOT tied to your body,
// so you can swing a boot anywhere, even over your head. On the ground
// the shin leans toward where your knee would be.
// The sock part of the shin is a collider (see feet.js); the knee is
// NOT (no invisible hitboxes).
// ============================================================
import * as THREE from 'three';
import { ANKLE, legReach } from './feet.js';
import { LegRig, legSizes } from './legrig.js';

const hips = { left: new THREE.Vector3(), right: new THREE.Vector3() };
const ankles = { left: new THREE.Vector3(), right: new THREE.Vector3() };
const ups = { left: new THREE.Vector3(), right: new THREE.Vector3() };
const fwd = new THREE.Vector3(), rgt = new THREE.Vector3(), pelvis = new THREE.Vector3(), tmp = new THREE.Vector3();
const reach = { left: 0.6, right: 0.6 };

export class Legs {
  constructor(scene) {
    this.rig = new LegRig({ firstPerson: true, sock: 0x17181c, shorts: 0x111827, skin: 0xc68642 });
    scene.add(this.rig.group);
    this.group = this.rig.group;
    this.visible = true;
  }

  setSockColor(hex) { this.rig.setColors({ sock: hex }); }
  setShorts(hex) { this.rig.setColors({ shorts: hex }); }
  setSkin(hex) { this.rig.setColors({ skin: hex }); }

  // headWorld: your head; bodyYaw: way your body faces; height: standing eye height; feet: boots
  // calib: calibration (1.0: the leg is drawn up to your hand, where the controller is)
  update(headWorld, bodyYaw, height, feet, calib = null) {
    const show = this.visible && feet.left.visible && feet.right.visible;
    this.group.visible = show;
    feet.left.hasShin = feet.right.hasShin = show;
    if (!show) return;
    const S = legSizes(Math.max(1.2, Math.min(2.1, height)));
    fwd.set(-Math.sin(bodyYaw), 0, -Math.cos(bodyYaw));
    rgt.set(Math.cos(bodyYaw), 0, -Math.sin(bodyYaw));
    // hips: under your head; bending over moves them back and (deep bends) down
    const drop = Math.max(0, height - headWorld.y);
    pelvis.set(headWorld.x, S.hipY - Math.max(0, drop - 0.25) * 0.7, headWorld.z).addScaledVector(fwd, -0.05 - Math.min(0.35, drop * 0.9));
    for (const side of ['left', 'right']) {
      const f = feet[side];
      ankles[side].copy(ANKLE).applyQuaternion(f.q).add(f.pos);
      // (1.0) the leg goes STRAIGHT up the boot to your hand (it used to lean back a little and stop short,
      // so it looked like it turned round the top of the boot instead of round your hand)
      ups[side].set(0, 1, 0).applyQuaternion(f.q);
      reach[side] = calib ? legReach(calib, side) : 0.4 * height;
    }
    hips.left.copy(pelvis).addScaledVector(rgt, -S.hipW);
    hips.right.copy(pelvis).addScaledVector(rgt, S.hipW);
    this.rig.update(hips, ankles, ups, fwd, S, reach);
    // shin collider (sock part only): from just above the boot collar up the shin
    for (const side of ['left', 'right']) {
      const f = feet[side], d = this.rig.shinDir[side], L = this.rig.shinLen[side];
      f.shinA.copy(ankles[side]).addScaledVector(d, 0.05);
      f.shinB.copy(ankles[side]).addScaledVector(d, Math.min(0.36, L * 0.8));
    }
  }
}
