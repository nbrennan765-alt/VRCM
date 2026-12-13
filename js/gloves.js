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
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PALM_R = 0.085;            // contact sphere of each glove
const GRAB_RANGE = 0.17;         // palm-to-ball-surface distance you can catch from
const v = new THREE.Vector3(), n = new THREE.Vector3(), rel = new THREE.Vector3();

// ---------- the glove model (original VRCM design) ----------
// Built from smooth rounded parts that are merged into ONE mesh per glove (one draw call) and
// painted with vertex colours: grey latex palm that wraps round the finger sides ("roll finger"),
// black backhand, gold trim where they meet, a gold stripe on the back, a shaped cuff and a wrist strap.
const COL = { latex: new THREE.Color('#c9ced6'), back: new THREE.Color('#15161a'), gold: new THREE.Color('#d4a017'),
  cuff: new THREE.Color('#25282e'), dark: new THREE.Color('#0d0e11') };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
function part(geo, pos, quat = null, scale = null) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  geo.deleteAttribute('uv');
  _m.compose(pos, quat || _q.identity(), scale || new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(_m);
  return geo;
}
function paint(geo, fn) {
  const P = geo.attributes.position, N = geo.attributes.normal, c = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const col = fn(N.getX(i), N.getY(i), N.getZ(i), P.getX(i), P.getY(i), P.getZ(i));
    c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}
// a capsule from point a, pointing along dir, length len (ends included), radius r, squashed by sx/sy
function capsule(r, len, a, dir, squash = null) {
  const geo = new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 6, 16);
  if (squash) geo.scale(squash.x, 1, squash.z);
  const q = new THREE.Quaternion().setFromUnitVectors(_up, dir.clone().normalize());
  return part(geo, a.clone().addScaledVector(dir.clone().normalize(), len / 2), q);
}
// a smooth ring/tube along z made by spinning a (radius, z) profile
function tube(profile, segs = 28) {
  const geo = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), segs);
  geo.rotateX(Math.PI / 2);   // lathe axis y → glove z (y → z, so the profile's h becomes z)
  return part(geo, new THREE.Vector3());
}

function makeGlove(side) {
  const s = side === 'left' ? 1 : -1;   // palm faces inward: +x on the left hand, -x on the right
  const parts = [];
  // palm side test: how much a surface faces the palm direction (+s·x)
  const seam = (k, latexFrom, trim) => (k > latexFrom ? COL.latex : k > latexFrom - trim ? COL.gold : COL.back);
  // hand: a padded rounded block (x = thickness, y = width, z = length); fingers point -z
  parts.push(paint(part(new RoundedBoxGeometry(0.046, 0.094, 0.098, 5, 0.019), new THREE.Vector3(0, -0.002, -0.046)),
    (nx) => seam(nx * s, 0.45, 0.16)));
  // four fat padded fingers, gently curled toward the palm, latex wrapping round the sides
  const lens = [0.074, 0.082, 0.076, 0.062], ys = [0.034, 0.0115, -0.0115, -0.034];
  for (let i = 0; i < 4; i++) {
    const dir = new THREE.Vector3(s * 0.11, (ys[i] > 0 ? 1 : -1) * Math.abs(ys[i]) * 0.9, -1);
    parts.push(paint(capsule(0.0122, lens[i], new THREE.Vector3(s * 0.002, ys[i], -0.084), dir, new THREE.Vector3(1.08, 1, 0.94)),
      (nx) => seam(nx * s, -0.12, 0.2)));
  }
  // thumb: up and forward, curling in toward the palm
  const tdir = new THREE.Vector3(s * 0.34, 0.26, -0.9);
  parts.push(paint(capsule(0.0138, 0.064, new THREE.Vector3(s * 0.01, 0.042, -0.018), tdir, new THREE.Vector3(1.05, 1, 1)),
    (nx, ny) => seam(nx * s * 0.75 - ny * 0.6, -0.05, 0.2)));
  // gold stripe across the back of the hand (from the little-finger side of the wrist to the index knuckle)
  parts.push(paint(capsule(0.0065, 0.09, new THREE.Vector3(-s * 0.0225, -0.036, -0.012), new THREE.Vector3(0, 0.62, -0.78), new THREE.Vector3(0.32, 1, 1)),
    () => COL.gold));
  // cuff: a shaped, slightly flared sleeve with a rounded gold rim at the open end
  parts.push(paint(tube([[0.034, -0.004], [0.0405, 0.003], [0.0425, 0.03], [0.0445, 0.068], [0.0462, 0.082], [0.0445, 0.0885], [0.0395, 0.09], [0.036, 0.086]]),
    (nx, ny, nz, x, y, z) => (z > 0.0835 ? COL.gold : COL.cuff)));
  // wrist strap: a wide gold band round the cuff (darker on its rounded edges)…
  parts.push(paint(tube([[0.0425, 0.008], [0.0472, 0.0115], [0.0478, 0.04], [0.0448, 0.0435]]),
    (nx, ny, nz, x, y, z) => (z < 0.009 || z > 0.0425 ? COL.dark : COL.gold)));
  // …and its pull tab on the back of the wrist
  parts.push(paint(part(new RoundedBoxGeometry(0.011, 0.03, 0.03, 2, 0.005), new THREE.Vector3(-s * 0.0475, -0.004, 0.026)),
    (nx) => (nx * -s > 0.6 ? COL.gold : COL.dark)));
  const geo = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.04, envMapIntensity: 0.5, side: THREE.DoubleSide });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, mat));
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
