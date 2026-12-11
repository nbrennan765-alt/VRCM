// ============================================================
// desktop.js — TEST MODE without a headset (iPhone, laptop).
// It is only for checking the pitch and ball physics: the real
// controls (arm swing, controller feet) need the Quest 3.
//   Look: drag on the screen (or mouse)
//   Move: on-screen pad, or W A S D  (Shift / SPRINT = sprint, like GRIP)
//   Kick: hold KICK / Space to charge, release to strike
//         look higher to lift the ball
//   Reset ball: RESET / R      Keeper dash: DASH / Q
// ============================================================
import * as THREE from 'three';
import { CONFIG, topSpeed } from './config.js';

export class DesktopControls {
  constructor(dom) {
    this.yaw = -Math.PI / 2; this.pitch = -0.25;
    this.keys = {};
    this.charge = 0; this.charging = false;
    this.kickRelease = false; this.dash = false; this.reset = false;
    this.active = false;

    let drag = null;
    dom.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
    window.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id || !this.active) return;
      this.yaw -= (e.clientX - drag.x) * 0.005;
      this.pitch = THREE.MathUtils.clamp(this.pitch - (e.clientY - drag.y) * 0.004, -1.2, 0.9);
      drag.x = e.clientX; drag.y = e.clientY;
    });
    window.addEventListener('pointerup', () => { drag = null; });
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'Space') this.charging = true;
      if (e.code === 'KeyR') this.reset = true;
      if (e.code === 'KeyQ') this.dash = true;
      if (e.code === 'KeyC') this.call = true;
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
      if (e.code === 'Space') { this.charging = false; this.kickRelease = true; }
    });

    // on-screen buttons (data-act attributes in index.html)
    document.querySelectorAll('[data-act]').forEach((b) => {
      const act = b.dataset.act;
      const on = (e) => {
        e.preventDefault(); e.stopPropagation();
        if (act === 'kick') this.charging = true;
        else if (act === 'reset') this.reset = true;
        else if (act === 'dash') this.dash = true;
        else if (act === 'call') this.call = true;
        else this.keys[act] = true;
      };
      const off = (e) => {
        e.preventDefault();
        if (act === 'kick' && this.charging) { this.charging = false; this.kickRelease = true; }
        else if (act !== 'reset' && act !== 'dash' && act !== 'call') this.keys[act] = false;
      };
      b.addEventListener('pointerdown', on);
      b.addEventListener('pointerup', off);
      b.addEventListener('pointerleave', off);
      b.addEventListener('pointercancel', off);
    });
  }

  // returns wanted velocity (world) for this frame
  update(dt) {
    if (this.charging) this.charge = Math.min(1, this.charge + dt / 0.9);
    const k = this.keys;
    const f = (k.KeyW || k.up ? 1 : 0) - (k.KeyS || k.down ? 1 : 0);
    const s = (k.KeyD || k.right ? 1 : 0) - (k.KeyA || k.left ? 1 : 0);
    const sprint = k.ShiftLeft || k.ShiftRight || k.sprint;
    const spd = sprint ? topSpeed() : CONFIG.move.jogSpeed;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let vx = fx * f + rx * s, vz = fz * f + rz * s;
    const l = Math.hypot(vx, vz);
    if (l > 0) { vx = (vx / l) * spd; vz = (vz / l) * spd; }
    return { vx, vz, sprint: !!sprint, stick: { x: s, y: -f } };
  }

  consume() {
    const r = { kick: this.kickRelease ? this.charge : null, dash: this.dash, reset: this.reset, call: this.call };
    if (this.kickRelease) { this.kickRelease = false; this.charge = 0; }
    this.dash = false; this.reset = false; this.call = false;
    return r;
  }
}
