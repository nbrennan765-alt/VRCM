// ============================================================
// feet.js — your two controllers become your two boots.
// The boot follows the controller (after calibration). When a
// boot overlaps the ball, the ball gets an impulse from the
// boot's real velocity at the contact point: angle, strength,
// height of contact and glancing touches (spin) all matter.
// ============================================================
import * as THREE from 'three';
import { CONFIG, r01 } from './config.js';
import { closestOnSegment } from './ball.js';

const F = CONFIG.feet;
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), n = new THREE.Vector3(),
  heel = new THREE.Vector3(), toe = new THREE.Vector3(), cp = new THREE.Vector3(),
  effV = new THREE.Vector3(), vrel = new THREE.Vector3(), vt = new THREE.Vector3(), J = new THREE.Vector3();

export class Foot {
  constructor(scene, side /* 'left' | 'right' */) {
    this.side = side;
    this.pos = new THREE.Vector3(side === 'left' ? -0.15 : 0.15, F.radius, 0);
    this.prev = this.pos.clone();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.power = false;   // power-kick stance (trigger held near the ball)
    this.cool = 0;
    this.visible = true;
    this.mesh = makeBoot(side);
    scene.add(this.mesh);
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.09, 14),
      new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false })
    );
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.scale.set(1, 1.8, 1);
    scene.add(this.shadow);
  }

  // Move the boot to a new target for this frame.
  setTarget(target, yaw, dt, power) {
    this.prev.copy(this.pos);
    this.pos.copy(target);
    this.yaw = yaw;
    this.power = power;
    v1.subVectors(this.pos, this.prev).divideScalar(Math.max(dt, 1e-4));
    this.vel.lerp(v1, 0.7); // light smoothing — keeps fast swings fast
    this.cool = Math.max(0, this.cool - dt);
  }

  // Collider segment (heel → toe) at a point t∈[0,1] through this frame.
  segmentAt(t) {
    const c = v2.lerpVectors(this.prev, this.pos, t);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const half = F.length / 2 - F.radius;
    heel.set(c.x - fx * half, c.y, c.z - fz * half);
    toe.set(c.x + fx * half, c.y - (this.power ? 0.03 : 0), c.z + fz * half);
  }

  // One physics substep against the ball. Returns contact speed (m/s) or 0.
  collide(ball, t, rigVel) {
    this.segmentAt(t);
    closestOnSegment(heel, toe, ball.pos, cp);
    n.subVectors(ball.pos, cp);
    const d = n.length(), min = ball.r + F.radius;
    if (d >= min || d < 1e-6) return 0;
    n.divideScalar(d);

    // push the ball out of the boot
    ball.pos.copy(cp).addScaledVector(n, min + 0.001);
    if (ball.pos.y < ball.r) ball.pos.y = ball.r;

    // boot velocity: body movement 1:1, controller swing amplified (real legs swing faster than arms)
    const shoot = r01(CONFIG.ratings.shooting), drib = r01(CONFIG.ratings.dribbling);
    const gain = this.power ? F.powerGain * (0.8 + 0.45 * shoot) : F.touchGain;
    effV.subVectors(this.vel, rigVel).multiplyScalar(gain).add(rigVel);

    vrel.subVectors(ball.vel, effV);
    const vn = vrel.dot(n);
    if (vn >= 0 || this.cool > 0) return 0; // already separating

    const soft = !this.power && -vn < F.softTouchSpeed;
    // soft touches: better dribblers kill the ball's bounce and keep it close
    const e = this.power ? 0.66 : soft ? THREE.MathUtils.lerp(0.45, 0.06, drib) : F.touchBounce;
    const mu = soft ? THREE.MathUtils.lerp(0.25, 0.65, drib) : 0.22;

    vt.copy(vrel).addScaledVector(n, -vn);           // sliding part of the contact
    ball.vel.addScaledVector(n, -(1 + e) * vn);      // normal impulse
    J.copy(vt).multiplyScalar(-mu);                  // friction impulse
    ball.vel.add(J);
    // friction at the contact point spins the ball (curl off the inside/outside of the boot)
    v1.copy(n).multiplyScalar(-ball.r).cross(J).multiplyScalar(1.5 / (ball.r * ball.r));
    ball.spin.add(v1);

    // sole-of-the-boot trap: stepping on top of the ball stops it
    if (n.y < -0.55 && !this.power) {
      ball.vel.x = THREE.MathUtils.lerp(ball.vel.x, effV.x, 0.5 + 0.4 * drib);
      ball.vel.z = THREE.MathUtils.lerp(ball.vel.z, effV.z, 0.5 + 0.4 * drib);
      ball.spin.multiplyScalar(0.3);
    }

    // lower shooting rating = slightly less true strikes
    if (this.power) {
      const err = (1 - shoot) * 0.05;
      const sp = ball.vel.length();
      ball.vel.x += (Math.random() - 0.5) * err * sp;
      ball.vel.y += (Math.random() - 0.5) * err * sp * 0.5;
      ball.vel.z += (Math.random() - 0.5) * err * sp;
    }

    if (-vn > 3) this.cool = 0.07; // stop one swing hitting twice
    return -vn;
  }

  sync() {
    this.mesh.visible = this.visible;
    this.shadow.visible = this.visible;
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.set(0, this.yaw, 0);
    this.mesh.userData.body.rotation.x = this.power ? -0.45 : 0; // toe down in power stance
    this.mesh.userData.glow.visible = this.power;
    this.shadow.position.set(this.pos.x, 0.011, this.pos.z);
    this.shadow.rotation.z = this.yaw;
  }
}

// Body yaw convention: forward = (-sin yaw, 0, -cos yaw), right = (cos yaw, 0, -sin yaw)
export function footTarget(out, ctrlWorld, bodyYaw, calib, side, power) {
  const off = calib.offset[side];
  const rx = Math.cos(bodyYaw), rz = -Math.sin(bodyYaw);
  const fx = -Math.sin(bodyYaw), fz = -Math.cos(bodyYaw);
  const lift = Math.max(0, ctrlWorld.y - calib.restY[side] + calib.heightTrim);
  const lat = off.x + (side === 'left' ? -1 : 1) * (calib.spacingTrim - 1) * 0.11; // stance width trim
  out.x = ctrlWorld.x + rx * lat + fx * off.z;
  out.z = ctrlWorld.z + rz * lat + fz * off.z;
  // in power stance the foot stays low so it strikes through the middle of the ball
  out.y = F.radius + lift * F.heightScale * (power ? 0.45 : 1);
  return out;
}

function makeBoot(side) {
  const grp = new THREE.Group();
  const body = new THREE.Group();
  const black = new THREE.MeshLambertMaterial({ color: 0x15171c });
  const accent = new THREE.MeshLambertMaterial({ color: side === 'left' ? 0x22d3ee : 0xf43f5e });
  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.025, F.length), accent);
  sole.position.y = -F.radius + 0.0125;
  const upper = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, F.length * 0.7), black);
  upper.position.set(0, -F.radius + 0.06, 0.03);
  const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), black);
  toeCap.scale.set(1, 0.75, 1.5); toeCap.position.set(0, -F.radius + 0.045, -F.length / 2 + 0.06);
  const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.18, 10), new THREE.MeshLambertMaterial({ color: 0xffffff }));
  sock.position.set(0, -F.radius + 0.18, 0.07);
  body.add(sole, upper, toeCap, sock);
  const glow = new THREE.Mesh(
    new THREE.RingGeometry(0.16, 0.2, 24),
    new THREE.MeshBasicMaterial({ color: 0xffa500, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })
  );
  glow.rotation.x = -Math.PI / 2; glow.position.y = -F.radius + 0.01; glow.visible = false;
  grp.add(body, glow);
  grp.userData.body = body; grp.userData.glow = glow;
  return grp;
}
