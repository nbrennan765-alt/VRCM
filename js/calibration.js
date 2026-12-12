// ============================================================
// calibration.js — lines your virtual boots up with your body.
//
// HOW TO CALIBRATE (in the headset):
//   1. Stand up straight, arms relaxed and hanging by your sides.
//   2. Hold A + X together for 1.5 seconds.
//   → The controllers' current height becomes "foot on the floor",
//     and the boots are placed hip-width apart under you.
//
// FINE-TUNING (any time):
//   Hold X + push the LEFT stick up/down   → raise/lower boots
//   Hold X + push the RIGHT stick left/right → narrow/widen stance
//   Click the RIGHT stick → recentre your standing spot
//
// Settings are saved on the headset and reloaded next time.
// ============================================================
import { BTN } from './input.js';

const KEY = 'vrcm.calibration.v1';
const HOLD = 1.5;

export class Calibration {
  constructor() {
    this.data = {
      restY: { left: 0.78, right: 0.78 },
      offset: { left: { x: 0.1, z: 0.05 }, right: { x: -0.1, z: 0.05 } },
      heightTrim: 0, spacingTrim: 1, done: false,
    };
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.restY) Object.assign(this.data, s); } catch (e) { /* storage unavailable */ }
    this.sanitize();
    this.hold = 0;
    this.message = '';
    this.msgT = 0;
  }

  // Called every frame in VR. Returns true on the frame a recentre is requested.
  update(dt, input, headLocal, headWorld, bodyYaw, rigYaw = bodyYaw) {
    const L = input.left, R = input.right;
    let recentre = false;
    this.msgT = Math.max(0, this.msgT - dt);

    // A + X held → capture
    if (L.down(BTN.A) && R.down(BTN.A)) {
      this.hold += dt;
      this.progress = Math.min(1, this.hold / HOLD);
      if (this.hold >= HOLD && this.hold - dt < HOLD) this.capture(input, headWorld, bodyYaw, rigYaw);
    } else { this.hold = 0; this.progress = 0; }

    // trims while X held (but not during A+X capture)
    if (L.down(BTN.A) && !R.down(BTN.A)) {
      const dh = -L.stick.y * 0.12 * dt;  // stick up = negative y = raise boots
      const ds = R.stick.x * 0.5 * dt;
      if (dh || ds) {
        this.data.heightTrim = clamp(this.data.heightTrim + dh, -0.2, 0.2);
        this.data.spacingTrim = clamp(this.data.spacingTrim + ds, 0.4, 2.0);
        this.flash(`Boot height ${(this.data.heightTrim * 100).toFixed(0)} cm · spacing ${(this.data.spacingTrim * 100).toFixed(0)}%`);
        this.save();
      }
    }

    if (R.pressed(BTN.STICK)) { recentre = true; this.flash('Recentred'); }
    return recentre;
  }

  // Offsets are stored in PLAY-SPACE (the rig), not relative to where you look, so your
  // boots follow your controllers freely and never swing round when you turn your head.
  capture(input, headWorld, bodyYaw, rigYaw = bodyYaw) {
    const rx = Math.cos(bodyYaw), rz = -Math.sin(bodyYaw);
    const fx = -Math.sin(bodyYaw), fz = -Math.cos(bodyYaw);
    const Rx = Math.cos(rigYaw), Rz = -Math.sin(rigYaw);
    const Fx = -Math.sin(rigYaw), Fz = -Math.cos(rigYaw);
    for (const side of ['left', 'right']) {
      const c = input[side].world;
      const wantRight = side === 'left' ? -0.11 : 0.11, wantFwd = 0.02;
      // where the boot should be (hip-width under you), minus where the controller is
      const ox = headWorld.x + rx * wantRight + fx * wantFwd - c.x;
      const oz = headWorld.z + rz * wantRight + fz * wantFwd - c.z;
      this.data.offset[side] = { x: ox * Rx + oz * Rz, z: ox * Fx + oz * Fz };
      // resting hand spot relative to your head (used for VRFS-style reach)
      const hx = c.x - headWorld.x, hz = c.z - headWorld.z;
      this.data.restRel = this.data.restRel || {};
      this.data.restRel[side] = { lat: hx * rx + hz * rz, fwd: hx * fx + hz * fz };
      this.data.restY[side] = c.y;
      // how you hold the controller when your boot is flat: stored so that this exact
      // pose = boot flat, pointing the way you face (leg = controller rotation × restQ)
      {
        const cq = input[side].quat, hy = bodyYaw * 0.5;
        // restQ = inverse(controller) × yaw(bodyYaw)
        const ix = -cq.x, iy = -cq.y, iz = -cq.z, iw = cq.w;             // inverse of a unit quaternion
        const yx = 0, yy = Math.sin(hy), yz = 0, yw = Math.cos(hy);
        const rq = [iw * yx + ix * yw + iy * yz - iz * yy, iw * yy - ix * yz + iy * yw + iz * yx, iw * yz + ix * yy - iy * yx + iz * yw, iw * yw - ix * yx - iy * yy - iz * yz];
        const l = Math.hypot(...rq) || 1;
        this.data.restQ = this.data.restQ || {};
        this.data.restQ[side] = rq.map((x) => x / l);
      }
      // resting tilt of the controller = boot flat on the floor
      const q = input[side].quat;
      if (q) {
        const fy = 2 * (q.y * q.z - q.w * q.x) * -1; // y of (0,0,-1) rotated by q
        this.data.restPitch = this.data.restPitch || {};
        this.data.restPitch[side] = Math.asin(Math.max(-1, Math.min(1, fy)));
      }
    }
    this.data.heightTrim = 0; this.data.spacingTrim = 1; this.data.done = true;
    this.data.headY = headWorld.y; // standing height → leg length
    const fixed = this.sanitize(headWorld.y);
    this.save();
    this.flash(fixed ? 'Stand up straight, arms by your sides, then hold A + X again' : 'Calibrated! Your boots are set.');
  }

  // A calibration done crouching, or with the controllers near the floor, would make your
  // boots float up to your chest (the game thinks your feet are always lifted). Keep the
  // "foot on the floor" height where your hands hang when you stand (about 45% of your height).
  sanitize(headY = this.data.headY) {
    const h = headY && headY > 1.0 ? headY : 1.7;
    let fixed = false;
    for (const side of ['left', 'right']) {
      const y = this.data.restY[side];
      if (!Number.isFinite(y) || y < h * 0.3 || y > h * 0.7) { this.data.restY[side] = h * 0.45; fixed = true; }
      const o = this.data.offset[side];
      if (!o || !Number.isFinite(o.x) || !Number.isFinite(o.z) || Math.hypot(o.x, o.z) > 0.6) { this.data.offset[side] = { x: side === 'left' ? -0.1 : 0.1, z: 0.05 }; fixed = true; }
      if (this.data.restPitch && !Number.isFinite(this.data.restPitch[side])) { this.data.restPitch[side] = -0.6; fixed = true; }
      // resting hand spot: hands by your sides, roughly under your shoulders. If it was captured
      // with the hands held out in front (e.g. to see the buttons), use a normal resting spot.
      const sg = side === 'left' ? -1 : 1;
      this.data.restRel = this.data.restRel || {};
      const rr = this.data.restRel[side];
      if (!rr || !Number.isFinite(rr.lat) || !Number.isFinite(rr.fwd) || rr.lat * sg < 0.05 || rr.lat * sg > 0.45 || rr.fwd < -0.15 || rr.fwd > 0.25) {
        this.data.restRel[side] = { lat: sg * 0.2, fwd: 0.08 };
      }
    }
    if (this.data.restQ) for (const side of ['left', 'right']) {
      const r = this.data.restQ[side];
      if (r && (r.length !== 4 || !r.every(Number.isFinite))) delete this.data.restQ[side];
    }
    if (!Number.isFinite(this.data.heightTrim)) this.data.heightTrim = 0;
    if (!Number.isFinite(this.data.spacingTrim)) this.data.spacingTrim = 1;
    return fixed;
  }

  flash(t) { this.message = t; this.msgT = 2.5; }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* ignore */ } }
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
