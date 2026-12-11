// ============================================================
// locomotion.js — arm-swing running (VRFS-style).
// Swing your controllers like running arms: small swings jog,
// big fast swings sprint, up to a top speed set by Pace.
// With the ball: jog only, unless you hold GRIP to sprint —
// and that sprint-with-ball lasts 10 seconds before it runs out.
// Dash: GOALKEEPERS ONLY, inside their own box, 5 s cooldown.
// ============================================================
import * as THREE from 'three';
import { CONFIG, r01, topSpeed } from './config.js';

const M = CONFIG.move;
const tmp = new THREE.Vector3();

export class Locomotion {
  constructor() {
    this.vel = new THREE.Vector3();   // world-space horizontal running velocity
    this.swing = 0;                    // smoothed arm-swing intensity (m/s)
    this.ballSprint = M.ballSprintSeconds;
    this.dashT = 0; this.dashCool = 0;
    this.dashDir = new THREE.Vector3();
    this.prevHead = null;
    this.state = 'standing';
  }

  // headLocal: camera position in play space; fwd: unit forward (world, horizontal)
  update(dt, { left, right, headLocal, fwd, carrying, grip, dashPressed, isKeeper, inBox, stick }) {
    // --- arm swing measurement (hand motion relative to the head, so leaning doesn't count) ---
    const headVel = this.prevHead ? tmp.subVectors(headLocal, this.prevHead).divideScalar(Math.max(dt, 1e-4)) : tmp.set(0, 0, 0);
    this.prevHead = headLocal.clone();
    let s = 0, count = 0;
    for (const h of [left, right]) {
      if (!h) continue;
      const vx = h.localVel.x - headVel.x, vy = h.localVel.y - headVel.y, vz = h.localVel.z - headVel.z;
      // vertical + forward/back pumping (sideways flailing doesn't help)
      const along = vx * fwd.x + vz * fwd.z;
      s += Math.hypot(vy, along); count++;
    }
    s = count ? s / count : 0;
    const k = 1 - Math.exp(-dt / 0.22);
    this.swing += (s - this.swing) * k;

    // --- swing → wanted speed ---
    const top = topSpeed();
    let want = 0;
    const sw = this.swing;
    if (sw > M.swingDeadzone) {
      if (sw < M.swingForJog) want = M.jogSpeed * (sw - M.swingDeadzone) / (M.swingForJog - M.swingDeadzone);
      else want = M.jogSpeed + (top - M.jogSpeed) * Math.min(1, (sw - M.swingForJog) / (M.swingForSprint - M.swingForJog));
    }
    if (M.stickMove && stick) want = Math.max(want, Math.min(1, Math.hypot(stick.x, stick.y)) * M.jogSpeed);

    // --- carrying the ball: jog cap unless GRIP held and the 10 s meter isn't empty ---
    let cap = top;
    const sprintingWithBall = carrying && grip && this.ballSprint > 0;
    if (carrying && !sprintingWithBall) cap = M.jogSpeed;
    want = Math.min(want, cap);
    if (sprintingWithBall && want > M.jogSpeed + 0.1) this.ballSprint = Math.max(0, this.ballSprint - dt);
    else this.ballSprint = Math.min(M.ballSprintSeconds, this.ballSprint + dt * (0.5 + 1.0 * r01(CONFIG.ratings.stamina)));

    // --- accelerate toward the wanted velocity ---
    const tx = fwd.x * want, tz = fwd.z * want;
    const dx = tx - this.vel.x, dz = tz - this.vel.z, dl = Math.hypot(dx, dz);
    const rate = (want * want > this.vel.lengthSq() ? M.accel : M.decel) * dt;
    if (dl <= rate) { this.vel.x = tx; this.vel.z = tz; }
    else { this.vel.x += (dx / dl) * rate; this.vel.z += (dz / dl) * rate; }

    // --- goalkeeper dash (inside own box only) ---
    this.dashCool = Math.max(0, this.dashCool - dt);
    this.dashBlocked = '';
    if (dashPressed) {
      if (!isKeeper) this.dashBlocked = 'Only goalkeepers can dash';
      else if (!inBox) this.dashBlocked = 'Dash only works in your box';
      else if (this.dashCool > 0) this.dashBlocked = `Dash ready in ${this.dashCool.toFixed(1)}s`;
      else { this.dashT = M.dashTime; this.dashCool = M.dashCooldown; this.dashDir.copy(fwd); }
    }
    let dvx = 0, dvz = 0;
    if (this.dashT > 0) {
      const f = this.dashT / M.dashTime; // fades out
      dvx = this.dashDir.x * M.dashBoost * f; dvz = this.dashDir.z * M.dashBoost * f;
      this.dashT -= dt;
    }

    const spd = this.vel.length();
    this.state = this.dashT > 0 ? 'dash' : spd < 0.3 ? 'standing' : spd <= M.jogSpeed + 0.1 ? 'jogging' : 'sprinting';
    return { x: (this.vel.x + dvx) * dt, z: (this.vel.z + dvz) * dt, vx: this.vel.x + dvx, vz: this.vel.z + dvz };
  }

  stop() { this.vel.set(0, 0, 0); this.dashT = 0; }
}
