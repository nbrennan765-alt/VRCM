// ============================================================
// gloves.js — goalkeeper hands (like VRFS).
//   Y (left controller)  = switch between GLOVES and FEET (keepers only)
//   With gloves on:
//     the gloves follow your controllers exactly
//     the ball bounces off them (saves, punches, parries)
//     hold TRIGGER near the ball  = catch / grab it
//     let go of TRIGGER           = release it — swing or flick your wrist to throw
//   Handling only works inside your own box (like real football).
// ============================================================
import * as THREE from 'three';

const PALM_R = 0.085;            // contact sphere of each glove
const GRAB_RANGE = 0.17;         // palm-to-ball-surface distance you can catch from
const v = new THREE.Vector3(), n = new THREE.Vector3(), rel = new THREE.Vector3();

function gloveMaterial() {
  // black glove with gold palm trim (original VRCM design)
  return {
    back: new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.6, envMapIntensity: 0.4 }),
    palm: new THREE.MeshStandardMaterial({ color: 0xd4a017, roughness: 0.5, metalness: 0.2, envMapIntensity: 0.5 }),
    cuff: new THREE.MeshStandardMaterial({ color: 0x2a2c33, roughness: 0.7 }),
  };
}

function makeGlove(side) {
  const M = gloveMaterial();
  const s = side === 'left' ? 1 : -1; // palm faces inward: +x on the left hand, -x on the right
  const g = new THREE.Group();
  // hand: fingers point forward (-z), palm faces in toward the other hand
  const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.06, 4, 12), M.back);
  palm.scale.set(0.6, 1.25, 1.6);
  palm.position.set(0, 0, -0.04); g.add(palm);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.095, 0.105), M.palm);
  pad.position.set(s * 0.021, 0, -0.04); g.add(pad);
  // rounded fingers (capsules), gold grip on the palm side
  const cap = (r, len) => { const geo = new THREE.CapsuleGeometry(r, len, 4, 10); geo.rotateX(Math.PI / 2); return geo; };
  for (let i = 0; i < 4; i++) {
    const fy = 0.036 - i * 0.024, len = [0.07, 0.08, 0.075, 0.06][i];
    const f = new THREE.Mesh(cap(0.0125, len), M.back);
    f.position.set(s * 0.002, fy, -0.1 - len / 2 + 0.01); g.add(f);
    const fp = new THREE.Mesh(cap(0.008, len - 0.01), M.palm);
    fp.position.set(s * 0.011, fy, -0.1 - len / 2 + 0.01); g.add(fp);
  }
  const thumb = new THREE.Mesh(cap(0.014, 0.055), M.back);
  thumb.position.set(s * 0.028, 0.052, -0.045); thumb.rotation.y = -s * 0.55; g.add(thumb);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.07, 14), M.cuff);
  cuff.rotation.x = Math.PI / 2; cuff.position.set(0, 0, 0.04); g.add(cuff);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.025), M.palm);
  strap.position.set(-s * 0.004, 0, 0.035); g.add(strap);
  g.scale.setScalar(1.2); // keeper gloves are big
  return g;
}

class Glove {
  constructor(scene, side) {
    this.side = side;
    this.mesh = makeGlove(side);
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.pos = new THREE.Vector3(); this.prev = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.palm = new THREE.Vector3();   // contact centre (middle of the palm/fingers)
    this.normal = new THREE.Vector3(); // palm direction
    this.quat = new THREE.Quaternion();
    this.started = false;
  }
  update(ctrlPos, ctrlQuat, dt) {
    this.prev.copy(this.started ? this.pos : ctrlPos);
    this.pos.copy(ctrlPos); this.quat.copy(ctrlQuat); this.started = true;
    v.subVectors(this.pos, this.prev).divideScalar(Math.max(dt, 1e-4));
    if (v.length() > 25) v.set(0, 0, 0); // teleport / snap turn
    this.vel.lerp(v, 0.6);
    const s = this.side === 'left' ? 1 : -1;
    this.palm.set(s * 0.02, 0, -0.08).applyQuaternion(ctrlQuat).add(ctrlPos);
    this.normal.set(s, 0, 0).applyQuaternion(ctrlQuat);
    this.mesh.position.copy(ctrlPos); this.mesh.quaternion.copy(ctrlQuat);
  }
}

export class Gloves {
  constructor(scene) {
    this.left = new Glove(scene, 'left'); this.right = new Glove(scene, 'right');
    this.on = false;        // gloves out (true) or feet (false)
    this.held = null;       // 'left' | 'right' while you are holding the ball
  }
  setVisible(on) { this.left.mesh.visible = this.right.mesh.visible = on; }

  // grab with the trigger; returns true if a catch happened this frame
  tryGrab(side, ball, allowed) {
    if (!allowed || this.held) return false;
    const g = this[side];
    if (g.palm.distanceTo(ball.pos) - ball.r > GRAB_RANGE) return false;
    this.held = side;
    return true;
  }
  near(side, ball) { return this[side].palm.distanceTo(ball.pos) - ball.r < 0.5; }

  // while holding: the ball sits in your palm and moves with it
  carry(ball) {
    const g = this[this.held];
    ball.pos.copy(g.palm).addScaledVector(g.normal, ball.r + 0.015);
    ball.vel.copy(g.vel); ball.spin.set(0, 0, 0);
  }

  // let go: the ball leaves with your hand's speed (a bit extra so a wrist flick carries)
  release(ball) {
    const g = this[this.held];
    ball.vel.copy(g.vel).multiplyScalar(1.3);
    ball.vel.y += 0.6;
    this.held = null;
  }

  // one physics substep: the ball bounces off the gloves (saves / parries / punches)
  collide(ball, rigVel, allowed) {
    if (!allowed || this.held) return 0;
    let best = 0;
    for (const g of [this.left, this.right]) {
      n.subVectors(ball.pos, g.palm);
      const d = n.length(), min = ball.r + PALM_R;
      if (d >= min || d < 1e-6) continue;
      n.divideScalar(d);
      ball.pos.copy(g.palm).addScaledVector(n, min + 0.001);
      rel.subVectors(ball.vel, g.vel);
      const vn = rel.dot(n);
      if (vn >= 0) continue;
      ball.vel.addScaledVector(n, -1.3 * vn);        // gloves soak up some pace (e ≈ 0.3)
      ball.vel.addScaledVector(g.vel, 0.25);          // a punch adds your hand speed
      ball.spin.multiplyScalar(0.4);
      best = Math.max(best, -vn);
    }
    return best;
  }
}
