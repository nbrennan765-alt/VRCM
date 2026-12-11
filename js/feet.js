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

  setColor(hex) {
    const m = this.mesh.userData.upperMat;
    if (m.map) m.map.dispose();
    m.map = bootTexture(hex); m.needsUpdate = true;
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
  // boots follow the controllers anywhere — up high for volleys and overhead kicks too
  out.y = F.radius + lift * F.heightScale;
  return out;
}

// Speckled boot texture: the main colour covered in tiny white, pink and dark flecks
// (like the turquoise speed boots in VRFS). Re-made whenever you change boot colour.
function bootTexture(baseHex) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const base = new THREE.Color(baseHex);
  g.fillStyle = '#' + base.getHexString(); g.fillRect(0, 0, S, S);
  const dark = '#' + base.clone().multiplyScalar(0.7).getHexString();
  const light = '#' + base.clone().lerp(new THREE.Color(0xffffff), 0.45).getHexString();
  const dot = (col, n, rMin, rMax, a) => {
    g.fillStyle = col; g.globalAlpha = a;
    for (let i = 0; i < n; i++) {
      const x = Math.random() * S, y = Math.random() * S, r = rMin + Math.random() * (rMax - rMin);
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.beginPath(); g.ellipse(x + ox, y + oy, r, r * (0.5 + Math.random() * 0.6), Math.random() * 3, 0, Math.PI * 2); g.fill(); }
    }
  };
  dot(light, 300, 1.4, 3.6, 0.6);     // soft highlights
  dot(dark, 260, 1, 2.8, 0.5);        // shadows in the knit
  dot('#ffffff', 420, 0.9, 2.3, 0.95); // white flecks
  dot('#f9a8d4', 220, 0.9, 2.1, 0.95); // pink flecks
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 4); t.anisotropy = 8;
  return t;
}

// Shading painted into the boot: darker toward the sole, brighter along the top.
function shadeBoot(geo) {
  const pa = geo.attributes.position, cols = new Float32Array(pa.count * 3);
  for (let i = 0; i < pa.count; i++) {
    const up = THREE.MathUtils.clamp(pa.getY(i) / 0.06, 0, 1);
    const v = 0.58 + 0.42 * Math.min(1, up * 1.5);
    cols[i * 3] = cols[i * 3 + 1] = cols[i * 3 + 2] = v;
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
}

function makeBoot(side) {
  // VRFS-style speed boot (original VRCM design): low, sleek, pointed toe, no sock collar —
  // the shin goes straight into the boot. Bright upper, pinky-red heel, dark soleplate.
  const grp = new THREE.Group();
  const body = new THREE.Group();
  const upperMat = new THREE.MeshStandardMaterial({ map: bootTexture(0x19c6d0), vertexColors: true, roughness: 0.48, metalness: 0.0, envMapIntensity: 0.3 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0x0d1626, roughness: 0.45 });
  
  const y0 = -F.radius;
  const mirror = side === 'left' ? -1 : 1;

  // footprint: slimmer, with a more pointed toe
  const foot = (k = 1) => {
    const sh = new THREE.Shape(), X = (x) => x * k * mirror, Y = (y) => y * k;
    sh.moveTo(X(0), Y(-0.135));
    sh.quadraticCurveTo(X(0.037), Y(-0.135), X(0.035), Y(-0.09));
    sh.lineTo(X(0.038), Y(0));
    sh.quadraticCurveTo(X(0.046), Y(0.07), X(0.03), Y(0.118));
    sh.quadraticCurveTo(X(0.008), Y(0.152), X(-0.02), Y(0.125));
    sh.quadraticCurveTo(X(-0.041), Y(0.065), X(-0.038), Y(0));
    sh.lineTo(X(-0.033), Y(-0.09));
    sh.quadraticCurveTo(X(-0.035), Y(-0.135), X(0), Y(-0.135));
    return sh;
  };
  const toFootSpace = (geo) => { geo.rotateX(-Math.PI / 2); return geo; };

  const plate = new THREE.Mesh(toFootSpace(new THREE.ExtrudeGeometry(foot(0.94), { depth: 0.01, bevelEnabled: false, curveSegments: 12 })), plateMat);
  plate.position.y = y0; body.add(plate);

  // upper: smooth rounded extrusion, low at the toe, rising to the ankle
  const ug = toFootSpace(new THREE.ExtrudeGeometry(foot(0.88), { depth: 0.01, bevelEnabled: true, bevelThickness: 0.034, bevelSize: 0.009, bevelSegments: 8, curveSegments: 18 }));
  const pa = ug.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
    const heel = THREE.MathUtils.clamp((z + 0.135) / 0.27, 0, 1);       // 0 = toe, 1 = heel
    if (y > 0) pa.setY(i, y * (0.55 + 1.15 * Math.pow(heel, 1.6)));       // low, pointed toe rising to the ankle
    else pa.setY(i, y * 0.22);                                            // flat underside
    const toe = 1 - heel;
    pa.setX(i, x * 0.86 * (1 - 0.32 * Math.pow(toe, 2.2)));               // long, slim, narrower toward the tip
  }
  ug.computeVertexNormals();
  shadeBoot(ug);
  const upper = new THREE.Mesh(ug, upperMat);
  upper.position.y = y0 + 0.01 + 0.034 * 0.22; body.add(upper);

  // studs
  for (const [sx, sz, round] of [[-0.022, -0.1, 0], [0.022, -0.1, 0], [-0.028, -0.04, 0], [0.028, -0.04, 0], [0, -0.07, 0], [-0.02, 0.085, 1], [0.02, 0.085, 1]]) {
    const st = round
      ? new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.011, 8), plateMat)
      : new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.011, 0.02), plateMat);
    st.position.set(sx * mirror, y0 - 0.004, sz); body.add(st);
  }

  const glow = new THREE.Mesh(
    new THREE.RingGeometry(0.16, 0.2, 24),
    new THREE.MeshBasicMaterial({ color: 0xffa500, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })
  );
  glow.rotation.x = -Math.PI / 2; glow.position.y = y0 + 0.01; glow.visible = false;
  grp.add(body, glow);
  grp.userData.body = body; grp.userData.glow = glow; grp.userData.upperMat = upperMat;
  return grp;
}
