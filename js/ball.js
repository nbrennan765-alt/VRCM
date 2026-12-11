// ============================================================
// ball.js — the football and its physics.
// Momentum, gravity, quadratic air drag, Magnus curve from spin,
// bouncing, grass friction, rolling resistance, and spin that
// converts into roll on the ground. Nothing ever teleports the
// ball toward a player — only contacts move it.
// ============================================================
import * as THREE from 'three';
import { CONFIG } from './config.js';

const B = CONFIG.ball;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export class Ball {
  constructor(scene) {
    this.r = B.radius;
    this.pos = new THREE.Vector3(0, this.r, 0);
    this.vel = new THREE.Vector3();
    this.spin = new THREE.Vector3(); // angular velocity, rad/s (world axes)
    this.lastTouch = -99;            // time of last contact by the player
    this.onGround = true;

    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(this.r, 24, 16),
      new THREE.MeshLambertMaterial({ map: makeBallTexture() })
    );
    scene.add(this.mesh);

    // soft shadow blob — vital for judging height and distance in VR
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(this.r * 1.3, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false })
    );
    this.shadow.rotation.x = -Math.PI / 2;
    scene.add(this.shadow);
    this.sync();
  }

  place(x, z, y = this.r) {
    this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.spin.set(0, 0, 0);
  }

  step(dt) {
    const v = this.vel, w = this.spin, r = this.r;
    const speed = v.length();

    // --- forces in the air ---
    v.y -= B.gravity * dt;
    if (speed > 0.01) {
      v.addScaledVector(v, -B.airDrag * speed * dt);              // quadratic drag
      tmp.crossVectors(w, v).multiplyScalar(B.magnus * dt);        // Magnus (curl/dip)
      v.add(tmp);
    }
    w.multiplyScalar(Math.exp(-0.25 * dt));                        // spin slowly decays

    this.pos.addScaledVector(v, dt);

    // --- ground contact ---
    this.onGround = false;
    if (this.pos.y <= r) {
      this.pos.y = r;
      if (v.y < -0.6) {
        // bounce: lose vertical energy, grip the grass (spin ↔ speed exchange)
        v.y = -v.y * B.bounce;
        this.groundFriction(0.55);
      } else {
        v.y = 0;
        this.onGround = true;
        this.groundFriction(Math.min(1, 14 * dt));
        // rolling resistance + grass drag
        const hs = Math.hypot(v.x, v.z);
        if (hs > 0) {
          const ns = Math.max(0, hs - B.rollingResistance * dt) * Math.exp(-B.grassDrag * dt);
          v.x *= ns / hs; v.z *= ns / hs;
        }
        if (hs < 0.03) { v.x = v.z = 0; w.multiplyScalar(Math.exp(-6 * dt)); }
      }
    }

    // cap speed
    const s2 = v.length();
    if (s2 > B.maxSpeed) v.multiplyScalar(B.maxSpeed / s2);
  }

  // Friction at the contact patch: removes slip between ball surface and grass.
  // Hollow sphere (I = 2/3 m r²) → 2/5 of the slip goes into the ball's speed.
  groundFriction(amount) {
    const v = this.vel, w = this.spin, r = this.r;
    // contact point velocity = v + w × (0,-r,0)
    const cx = v.x + r * w.z, cz = v.z - r * w.x;
    const jx = -cx * 0.4 * amount, jz = -cz * 0.4 * amount;
    v.x += jx; v.z += jz;
    w.x += (1.5 / r) * -jz;
    w.z += (1.5 / r) * jx;
    w.y *= 1 - 0.5 * amount; // sidespin bleeds off on grass
  }

  // Bounce off a capsule (goal posts / crossbar).
  collideCapsule(c, restitution = 0.6) {
    closestOnSegment(c.a, c.b, this.pos, tmp);
    tmp2.subVectors(this.pos, tmp);
    const d = tmp2.length(), min = this.r + c.r;
    if (d >= min || d < 1e-6) return false;
    tmp2.divideScalar(d);
    this.pos.copy(tmp).addScaledVector(tmp2, min + 0.001);
    const vn = this.vel.dot(tmp2);
    if (vn < 0) this.vel.addScaledVector(tmp2, -(1 + restitution) * vn);
    return Math.abs(vn) > 2;
  }

  // Keep the ball inside the goal net once it's in, and soak up its energy.
  collideNets() {
    const { width: gw, height: gh, depth: gd } = CONFIG.goal;
    const hx = CONFIG.pitch.length / 2, p = this.pos, v = this.vel, r = this.r;
    const ax = Math.abs(p.x), sx = Math.sign(p.x);
    if (ax < hx || ax > hx + gd + 0.5) return;
    const inside = Math.abs(p.z) < gw / 2 && p.y < gh;
    if (!inside) return;
    // back net
    if (ax > hx + gd - r) { p.x = sx * (hx + gd - r); if (v.x * sx > 0) v.x *= -0.15; v.z *= 0.6; v.y *= 0.6; }
    // side nets
    if (Math.abs(p.z) > gw / 2 - r) { p.z = Math.sign(p.z) * (gw / 2 - r); v.z *= -0.15; v.x *= 0.7; }
    // roof net
    if (p.y > gh - r) { p.y = gh - r; if (v.y > 0) v.y *= -0.15; }
  }

  sync() {
    this.mesh.position.copy(this.pos);
    this.shadow.position.set(this.pos.x, 0.012, this.pos.z);
    const h = this.pos.y - this.r;
    this.shadow.material.opacity = 0.45 * Math.max(0.15, 1 - h / 4);
    this.shadow.scale.setScalar(1 + h * 0.25);
  }

  // rotate the mesh by the spin (called once per frame with the frame dt)
  spinMesh(dt) {
    const wl = this.spin.length();
    if (wl > 1e-4) {
      tmp.copy(this.spin).divideScalar(wl);
      this.mesh.rotateOnWorldAxis(tmp, wl * dt);
    }
  }
}

export function closestOnSegment(a, b, p, out) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / (abx * abx + aby * aby + abz * abz || 1)));
  return out.set(a.x + abx * t, a.y + aby * t, a.z + abz * t);
}

// Classic white ball with dark panels, drawn once on a canvas.
function makeBallTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f7f7f7'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#1c1c1c';
  const pent = (x, y, s) => {
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
    }
    g.closePath(); g.fill();
  };
  for (let i = 0; i < 5; i++) {
    pent(i * 102 + 51, 70, 22); pent(i * 102 + 102, 160, 22);
  }
  pent(256, 8, 30); pent(256, 250, 30);
  g.strokeStyle = '#bbb'; g.lineWidth = 2;
  for (let i = 0; i < 10; i++) { g.beginPath(); g.moveTo(i * 51, 0); g.lineTo(i * 51 + 25, 256); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
