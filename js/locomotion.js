// ============================================================
// locomotion.js — VRFS-style movement.
//   LEFT STICK  = run in the direction you're looking
//                 (push a little = walk, push fully = jog)
//   GRIP (hold) = sprint (top speed set by Pace)
//   Sprint lasts 10 s max (with or without the ball), then you're
//                  limited to jogging until the meter refills.
//   Your legs/feet are the controllers (see feet.js).
//   Dash: GOALKEEPERS ONLY, inside their own box, 5 s cooldown.
// ============================================================
import * as THREE from 'three';
import { CONFIG, r01, topSpeed } from './config.js';

const M = CONFIG.move;

export class Locomotion {
  constructor() {
    this.vel = new THREE.Vector3();   // world-space horizontal velocity
    this.ballSprint = M.ballSprintSeconds; // sprint meter (seconds left)
    this.exhausted = false;
    this.dashT = 0; this.dashCool = 0;
    this.dashDir = new THREE.Vector3();
    this.state = 'standing';
    this.dashBlocked = '';
  }

  // fwd: unit forward (world, horizontal) from the headset
  // stick: {x, y} left thumbstick (y = -1 is forward)
  update(dt, { fwd, stick, carrying, grip, dashPressed, isKeeper, inBox }) {
    // --- stick → wanted direction (relative to where you look) ---
    const sx = stick ? stick.x : 0, sy = stick ? -stick.y : 0;
    const mag = Math.min(1, Math.hypot(sx, sy));
    const rx = -fwd.z, rz = fwd.x; // right vector
    let dx = fwd.x * sy + rx * sx, dz = fwd.z * sy + rz * sx;
    const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;

    // --- speed: jog with the stick, sprint with GRIP ---
    let want = mag * M.jogSpeed;
    // Sprint lasts 10 seconds max — with or without the ball. When it runs out you can
    // only jog until the meter has refilled to at least 3 seconds.
    const wantsSprint = grip && mag > 0.5;
    if (this.ballSprint <= 0) this.exhausted = true;
    if (this.exhausted && this.ballSprint >= 3) this.exhausted = false;
    const canSprint = this.ballSprint > 0 && !this.exhausted;
    if (wantsSprint && canSprint) want = mag * topSpeed();
    want *= (M.speedScale ?? 1) * (M.fitScale ?? 1); // Settings › Run speed · career fitness (0.8)

    // sprint-with-ball meter: drains while sprinting with the ball, refills otherwise
    const sprinting = wantsSprint && canSprint;
    if (sprinting) this.ballSprint = Math.max(0, this.ballSprint - dt);
    else this.ballSprint = Math.min(M.ballSprintSeconds, this.ballSprint + dt * (0.5 + 1.0 * r01(CONFIG.ratings.stamina)));

    // --- accelerate toward wanted velocity ---
    const tx = dx * want, tz = dz * want;
    const ex = tx - this.vel.x, ez = tz - this.vel.z, el = Math.hypot(ex, ez);
    if (mag < 0.12) {
      // stick let go: you stop (almost) on the spot — no sliding on ice
      const k = Math.exp(-dt * 40);
      this.vel.x *= k; this.vel.z *= k;
      if (this.vel.lengthSq() < 0.25) this.vel.set(0, 0, 0);
    } else {
      // VRFS-style: you always move exactly the way the stick points (turns are instant,
      // no drifting sideways); only your SPEED ramps, and it ramps quickly
      const cur = this.vel.length();
      const rate = (want > cur ? M.accel : M.decel) * dt;
      const sp = want > cur ? Math.min(want, cur + rate) : Math.max(want, cur - rate);
      this.vel.set(dx * sp, 0, dz * sp);
    }
    void ex; void ez; void el;

    // --- goalkeeper dash (inside own box only) ---
    this.dashCool = Math.max(0, this.dashCool - dt);
    this.dashBlocked = '';
    if (dashPressed) {
      if (!isKeeper) this.dashBlocked = ''; // outfield: trigger away from the ball does nothing (no pop-up)
      else if (!inBox) this.dashBlocked = 'Dash only works in your box';
      else if (this.dashCool > 0) this.dashBlocked = `Dash ready in ${this.dashCool.toFixed(1)}s`;
      else {
        this.dashT = M.dashTime; this.dashCool = M.dashCooldown;
        // dash the way the stick points, or straight ahead if it's centred
        if (mag > 0.2) this.dashDir.set(dx, 0, dz); else this.dashDir.copy(fwd);
      }
    }
    let bx = 0, bz = 0;
    if (this.dashT > 0) {
      const f = this.dashT / M.dashTime;
      bx = this.dashDir.x * M.dashBoost * f; bz = this.dashDir.z * M.dashBoost * f;
      this.dashT -= dt;
    }

    const spd = this.vel.length();
    this.state = this.dashT > 0 ? 'dash' : spd < 0.3 ? 'standing' : spd <= M.jogSpeed + 0.1 ? 'jogging' : 'sprinting';
    return { x: (this.vel.x + bx) * dt, z: (this.vel.z + bz) * dt, vx: this.vel.x + bx, vz: this.vel.z + bz };
  }

  stop() { this.vel.set(0, 0, 0); this.dashT = 0; }
}
