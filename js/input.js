// ============================================================
// input.js — reads the Quest 3 Touch Plus controllers through WebXR.
// Button indices follow the WebXR "xr-standard" layout:
//   0 trigger · 1 grip · 3 thumbstick press · 4 A/X · 5 B/Y
//   axes[2], axes[3] = thumbstick
// ============================================================
import * as THREE from 'three';

export const BTN = { TRIGGER: 0, GRIP: 1, STICK: 3, A: 4, B: 5 }; // A=X on left, B=Y on left

class Hand {
  constructor() {
    this.grip = null;            // THREE.Group following the controller (rig-local)
    this.ray = null;             // THREE.Group along the controller's pointing ray
    this.connected = false;
    this.now = [];               // pressed this frame
    this.was = [];               // pressed last frame
    this.stick = { x: 0, y: 0 };
    this.world = new THREE.Vector3();
    this.local = new THREE.Vector3();     // position relative to the rig (play space)
    this.prevLocal = new THREE.Vector3();
    this.localVel = new THREE.Vector3();  // swing velocity in play space
    this.quat = new THREE.Quaternion();
  }
  down(i) { return !!this.now[i]; }
  pressed(i) { return !!this.now[i] && !this.was[i]; }
  released(i) { return !this.now[i] && !!this.was[i]; }
}

export class XRInput {
  constructor(renderer, rig) {
    this.renderer = renderer;
    this.left = new Hand();
    this.right = new Hand();
    for (let i = 0; i < 2; i++) {
      const grip = renderer.xr.getControllerGrip(i);
      rig.add(grip);
      grip.addEventListener('connected', (e) => {
        const h = e.data.handedness === 'left' ? this.left : this.right;
        h.grip = grip; h.connected = true;
      });
      grip.addEventListener('disconnected', () => {
        for (const h of [this.left, this.right]) if (h.grip === grip) h.connected = false;
      });
      // pointing ray (used for the menu laser)
      const ray = renderer.xr.getController(i);
      rig.add(ray);
      ray.addEventListener('connected', (e) => {
        const h = e.data.handedness === 'left' ? this.left : this.right;
        h.ray = ray;
      });
    }
  }

  update(dt) {
    const session = this.renderer.xr.getSession();
    for (const h of [this.left, this.right]) { h.was = h.now; h.now = []; h.stick.x = h.stick.y = 0; }
    if (!session) return;
    for (const src of session.inputSources) {
      if (!src.gamepad || (src.handedness !== 'left' && src.handedness !== 'right')) continue;
      if (src.hand) continue; // hand tracking is deliberately ignored
      const h = this[src.handedness], gp = src.gamepad;
      h.now = gp.buttons.map((b) => b.pressed);
      const ax = gp.axes.length >= 4 ? 2 : 0;
      h.stick.x = dz(gp.axes[ax] || 0);
      h.stick.y = dz(gp.axes[ax + 1] || 0);
    }
    for (const h of [this.left, this.right]) {
      if (!h.grip || !h.connected) continue;
      h.prevLocal.copy(h.local);
      h.local.copy(h.grip.position);
      h.grip.getWorldPosition(h.world);
      h.grip.getWorldQuaternion(h.quat);
      const v = h.local.clone().sub(h.prevLocal).divideScalar(Math.max(dt, 1e-4));
      if (v.length() < 25) h.localVel.lerp(v, 0.5); // ignore tracking glitches
    }
  }

  get ready() { return this.left.connected && this.right.connected; }
}

const dz = (v) => (Math.abs(v) < 0.15 ? 0 : v);
