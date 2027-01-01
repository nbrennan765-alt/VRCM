// ============================================================
// feet.js — your two controllers become your two boots.
// The boot follows the controller (after calibration). When a
// boot overlaps the ball, the ball gets an impulse from the
// boot's real velocity at the contact point: angle, strength,
// height of contact and glancing touches (spin) all matter.
// ============================================================
import * as THREE from 'three';
import { mergeByMaterial } from './merge.js';
import { bootField, bootUpperMesh, upperMaterial } from './bootmesh.js';
import { camoCanvas } from './hats.js';
import { CONFIG, r01 } from './config.js';
import { closestOnSegment } from './ball.js';

const F = CONFIG.feet;
const nI = new THREE.Vector3();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), n = new THREE.Vector3(),
  heel = new THREE.Vector3(), toe = new THREE.Vector3(), cp = new THREE.Vector3(),
  effV = new THREE.Vector3(), vrel = new THREE.Vector3(), vt = new THREE.Vector3(), J = new THREE.Vector3();

// boot size (model + hitbox): a bit bigger than a real boot so it's easy to see and hit, like VRFS
export const BOOT_SCALE = 1.45;
// ankle = top of the boot collar, in boot space (boot is scaled BOOT_SCALE); the sock starts here
export const ANKLE = new THREE.Vector3(0, 0.083, 0.124);
const POWER_Q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -1.35); // toe straight down
const ankleW = new THREE.Vector3(), cTmp = new THREE.Vector3();
export const yawQuat = (yaw, out = new THREE.Quaternion()) => out.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
const bootQ = new THREE.Quaternion(), cpTmp = new THREE.Vector3(), segD = new THREE.Vector3();
// (1.0) CURVED INSIDE of the boot: a tiny cup, like a real curler's foot wrapping round the ball
const CUP_BEND = 0.16, CUP_Z = 0.01, CUP_FOLLOW = 0.18, CUP_WHIP = 0.8, CUP_WRONG = 0.7;   // (5.0) follows your swing less (less sticky), whips more
const invQ = new THREE.Quaternion(), nl = new THREE.Vector3(), upB = new THREE.Vector3();
// closest point on segment a-b to p (into out); returns how far along (0..1)
function closestParam(a, b, p, out) {
  segD.subVectors(b, a);
  const L2 = segD.lengthSq();
  const u = L2 > 1e-9 ? Math.min(1, Math.max(0, segD.dot(out.subVectors(p, a)) / L2)) : 0;
  out.copy(a).addScaledVector(segD, u);
  return u;
}
// The boot hitbox, built from the same shape as the boot model (same scale as the model).
// Points along the boot heel → toe, each with a radius that fits the boot's height there.
let BOOT_PARTS = null;
function bootParts() {
  if (BOOT_PARTS) return BOOT_PARTS;
  const S = BOOT_SCALE, soleTop = -F.radius + 0.013 * BOOT_SCALE, margin = 0.008; // small margin for tracking wobble
  BOOT_PARTS = [0.04, 0.2, 0.42, 0.66, 0.9].map((t) => {
    const h = bootHeight(t) * S, w = bootHalfW(t) * S;
    const r = Math.min(h / 2, w) + margin;
    return { p: new THREE.Vector3(0, soleTop + Math.max(r - margin, h / 2) - 0.004, S * (-BOOT_LEN / 2 + t * BOOT_LEN)), r };
  });
  return BOOT_PARTS;
}

export class Foot {
  constructor(scene, side /* 'left' | 'right' */) {
    this.side = side;
    this.pos = new THREE.Vector3(side === 'left' ? -0.15 : 0.15, F.radius, 0);
    this.prev = this.pos.clone();
    this.vel = new THREE.Vector3();
    // (1.0) the speed the KICK uses: a flick of just your wrist (the boot swinging round your hand while your
    // hand hardly moves) only counts about a third — so it pops the ball up and a little forward, like VRFS,
    // instead of firing it away. A real swing of your arm counts fully, so shots are as strong as before.
    this.kvel = new THREE.Vector3(); this.ctrlPrev = new THREE.Vector3(); this.ctrlVel = new THREE.Vector3(); this.hasCtrl = false;
    this.boost = 1;   // (0.8) calmer boots swing less, so their kicks get a little top-up (main.js sets it; 1 = none)
    // LEG orientation = your controller's full rotation (turn, tilt AND roll), like VRFS:
    // the boot and sock are one piece that copies the controller exactly.
    this.q = new THREE.Quaternion();
    this.bootQ = new THREE.Quaternion();          // = q, or toe pointed straight down in the power stance
    this.center = this.pos.clone(); this.prevCenter = this.pos.clone(); // where the boot actually is
    this.shinA = new THREE.Vector3(); this.shinB = new THREE.Vector3(); this.hasShin = false; // set by legs.js
    this.power = false;   // power-kick stance (trigger held near the ball)
    this.cool = 0;
    this.visible = true;
    this.scene = scene; this.shape = 'classic'; this.paint = [0x19c6d0, {}];
    this.mesh = makeBoot(side);
    scene.add(this.mesh, this.mesh.userData.glow); // glow ring stays flat on the floor
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.09, 14),
      new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false })
    );
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.scale.set(1, 1.8, 1);
    scene.add(this.shadow);
  }

  get yaw() { v1.set(0, 0, -1).applyQuaternion(this.q); return Math.atan2(-v1.x, -v1.z); }

  // Move the boot to a new target for this frame. q = leg rotation (THREE.Quaternion).
  setTarget(target, q, dt, power, ctrl = null) {
    if (!Number.isFinite(target.x) || !Number.isFinite(target.y) || !Number.isFinite(target.z)) return; // keep last good spot
    if (!q || !Number.isFinite(q.w)) q = this.q;
    this.prev.copy(this.pos);
    this.pos.copy(target);
    this.q.copy(q);
    const stanceChanged = power !== this.power;
    this.power = power;
    this.prevCenter.copy(this.center);
    this.computePose();
    if (stanceChanged) this.prevCenter.copy(this.center).add(this.prev).sub(this.pos); // no fake sweep when the stance flips
    // (boots are allowed to go under the floor, like VRFS — no floor clamp here)
    v1.subVectors(this.pos, this.prev).divideScalar(Math.max(dt, 1e-4));
    this.vel.lerp(v1, 0.7); // light smoothing — keeps fast swings fast
    if (ctrl) {
      if (this.hasCtrl) { v1.subVectors(ctrl, this.ctrlPrev).divideScalar(Math.max(dt, 1e-4)); this.ctrlVel.lerp(v1, 0.7); }
      this.ctrlPrev.copy(ctrl); this.hasCtrl = true;
    } else { this.hasCtrl = false; this.ctrlVel.copy(this.vel); }
    this.cool = Math.max(0, this.cool - dt);
  }

  // Power stance (trigger held near the ball): the boot points STRAIGHT DOWN from the ankle,
  // like VRFS, so you strike through the ball with your laces. Normal: boot = leg rotation.
  computePose() {
    if (this.power) {
      ankleW.copy(ANKLE).applyQuaternion(this.q).add(this.pos);            // ankle stays where it was
      this.bootQ.copy(this.q).multiply(POWER_Q);
      this.center.copy(ankleW).sub(v2.copy(ANKLE).applyQuaternion(this.bootQ));
    } else {
      this.bootQ.copy(this.q);
      this.center.copy(this.pos);
    }
  }

  // Tracking glitch (controller lost or jumped): move the boot there with no swing speed,
  // and ignore the ball for a moment so a glitch never kicks it or slips under it.
  teleport(target, q, dt, power) {
    this.setTarget(target, q, dt, power);
    this.prev.copy(this.pos); this.prevCenter.copy(this.center); this.vel.set(0, 0, 0); this.ctrlVel.set(0, 0, 0);
  }

  // One physics substep against the ball. Returns contact speed (m/s) or 0.
  // Checks the boot first, then the sock/shin (the shin can block and knock the ball too).
  collide(ball, t, rigVel) {
    // Hitbox = the boot's real shape (like VRFS): a chain of capsules that is low and thin
    // at the toe, taller over the laces and at the heel, tilted and turned with the boot.
    const c = cTmp.lerpVectors(this.prevCenter, this.center, t);
    if (c.y < -0.01) c.y = -0.01;   // the boot can LOOK under the grass, but it still meets a ball on the grass
    bootQ.copy(this.bootQ);
    const parts = bootParts();
    let best = -1, r = 0, shin = false;
    for (let i = 0; i < parts.length - 1; i++) {
      const A = parts[i], B = parts[i + 1];
      heel.copy(A.p).applyQuaternion(bootQ).add(c);
      toe.copy(B.p).applyQuaternion(bootQ).add(c);
      const u = closestParam(heel, toe, ball.pos, cpTmp);
      const rr = A.r + (B.r - A.r) * u;
      const pen = ball.r + rr - cpTmp.distanceTo(ball.pos);
      if (pen > best) { best = pen; r = rr; cp.copy(cpTmp); }
    }
    if (best <= 0 && this.hasShin) {
      closestOnSegment(this.shinA, this.shinB, ball.pos, cpTmp);
      const pen = ball.r + F.shinRadius - cpTmp.distanceTo(ball.pos);
      if (pen > 0) { best = pen; r = F.shinRadius; shin = true; cp.copy(cpTmp); }
    }
    n.subVectors(ball.pos, cp);
    const d = n.length();
    const min = ball.r + r;
    if (d >= min || d < 1e-6) return 0;
    n.divideScalar(d);
    // (0.8) ball off the grass: keepy-ups, volleys, cushioning a dropping ball
    // (1.0 "the ball bounces when I dribble"): a ball that has only crept a few cm up your boot while you
    // dribble is NOT "in the air" — before, that turned soft touches into juggling touches and it hopped
    // more and more. In the air = dropping onto you, well off the grass, your foot held up, or just flicked.
    const preVx = ball.vel.x, preVz = ball.vel.z, preVy = ball.vel.y, lowBall = ball.pos.y < ball.r + 0.04;
    const air = !lowBall && (preVy < -0.8 || ball.pos.y > ball.r + 0.13 || this.center.y > 0.17 || (ball.flickT || 0) > 0);

    // push the ball out of the boot
    // (1.0) a ball on the grass touched on its side is pushed out SIDEWAYS along the grass — pushing it out
    // along the (slightly upward) boot surface lifted it a little every frame, so it climbed your boot
    if (!air && !shin && !this.power && ball.pos.y < ball.r + 0.03 && n.y > 0 && n.y < 0.6 && min > Math.abs(ball.r - cp.y)) {
      const hn = Math.hypot(n.x, n.z), dy = ball.r - cp.y, hd = Math.sqrt(min * min - dy * dy) + 0.001;
      ball.pos.set(cp.x + n.x / hn * hd, ball.r, cp.z + n.z / hn * hd);
    } else ball.pos.copy(cp).addScaledVector(n, min + 0.001);
    if (ball.pos.y < ball.r) ball.pos.y = ball.r;

    // boot velocity: body movement 1:1, controller swing amplified (real legs swing faster than arms)
    const shoot = r01(CONFIG.ratings.shooting), drib = r01(CONFIG.ratings.dribbling);
    // Like VRFS: you don't need the trigger to strike it hard. Soft touches stay soft
    // (good for dribbling), but a fast swing hits nearly as hard as a power shot.
    // Holding the trigger (power stance) only adds a little more.
    // the boot you see moves 1:1 with your hand, but a leg swings faster than an arm:
    // the kick uses your swing × swingGain (your body's own running speed counts 1:1)
    // (1.0) wrist flicks count less (see kvel above): hand moving slowly → only ~35 % of the boot's swing round it
    const cv = this.hasCtrl ? this.ctrlVel : this.vel;   // (no hand known — desktop, tests — the boot's own speed counts fully)
    const handSp = Math.hypot(cv.x - rigVel.x, cv.y - rigVel.y, cv.z - rigVel.z);
    // (2.0) stricter: only a real arm swing (hand over ~2.5 m/s) counts the wrist fully — arms bobbing while you sprint don't
    const rotK = 0.3 + 0.7 * THREE.MathUtils.smoothstep(handSp, 1.5, 3.5);
    this.kvel.subVectors(this.vel, cv).multiplyScalar(rotK).add(cv);
    const rawRel = v1.subVectors(this.kvel, rigVel), rawSp = rawRel.length();
    const SG = F.swingGain * this.boost;
    const swing = rawSp * SG;
    const hard = THREE.MathUtils.smoothstep(swing, 3.0, 11.0);
    // (0.8) RISING SWING = LIFT: how much your boot is moving UP as it goes through the ball
    // (like getting your foot under it for a lofted pass or a chip). A flat swing stays low.
    const rise = rawSp > 0.5 ? THREE.MathUtils.smoothstep(rawRel.y / Math.max(0.5, Math.hypot(rawRel.x, rawRel.z)), 0.12, 0.75) : 0;
    // (0.8) FLICK-UPS + KEEPY-UPS: a boot going mostly STRAIGHT UP under the ball (toe under a ball on
    // the grass, or the laces under a dropping ball) pops it up — the quicker the lift, the higher.
    // Kicks never count (they move forward a lot more than up), so shots and passes are unchanged.
    const upSp = rawRel.y, hsp = Math.hypot(rawRel.x, rawRel.z), rawX = rawRel.x, rawZ = rawRel.z;   // (rawRel is a temp that gets reused below)
    // (5.0) only a swing that is mostly STRAIGHT UP is a flick — a chip (forward AND up) used to be caught here,
    // which sent it really high and only a little bit forward
    const lift = this.power || shin || upSp < 0.4 ? 0 : THREE.MathUtils.smoothstep(upSp, 0.5, 1.6) * THREE.MathUtils.smoothstep(upSp / Math.max(0.3, hsp), 1.1, 2.0) *
      THREE.MathUtils.smoothstep(n.y, 0.08, 0.3) * (1 - THREE.MathUtils.smoothstep(hsp, 1.2, 2.4));
    // (0.8) REAL KICK PHYSICS: the ball only gets part of the boot's speed — a leg has a mass
    // (about 1.2 kg loose, 3 kg in a hard locked-ankle strike) and the ball 0.43 kg. The gains are
    // raised to match, so a full swing hits as hard as before, but medium swings are a bit gentler.
    // (0.8) a leg held up for a ball in the air is firmer than a loose one brushing the grass, so juggling
    // and air touches bounce properly instead of dying on your boot (soft touches on the grass a bit too)
    const legM = shin ? 1.5 : THREE.MathUtils.lerp(air ? 2.6 : 1.6, 3.0, this.power ? 1 : hard), massK = legM / (legM + 0.43);
    const full = F.powerGain * (0.8 + 0.45 * shoot) / 0.875;
    const gain = shin ? 1.0 : this.power ? full * 1.1 : THREE.MathUtils.lerp(F.touchGain / 0.80, full * 0.88, hard);
    effV.subVectors(this.kvel, rigVel).multiplyScalar(gain * SG);
    // lifting your hand on its own doesn't launch the ball (but a rising SWING lifts it — see 'rise')
    if (!this.power) effV.y *= THREE.MathUtils.lerp(0.3, 0.75, rise);
    effV.add(rigVel);

    // (1.0) CURVED INSIDE: on the inside of the boot (the side you curl it with) the surface is cupped a
    // tiny bit, so the ball is pushed a little toward the middle of the foot instead of pinging off the
    // toe or heel, and it follows your swing a bit more (the cup holds it for a moment)
    let cupW = 0;
    if (!shin) {
      invQ.copy(bootQ).invert();
      nl.copy(n).applyQuaternion(invQ);
      cupW = THREE.MathUtils.smoothstep(nl.x * (this.side === 'right' ? -1 : 1), 0.45, 0.8) * (1 - THREE.MathUtils.smoothstep(Math.abs(nl.y), 0.55, 0.85));
      if (cupW > 0) {
        const lz = v2.subVectors(cp, c).applyQuaternion(invQ).z;
        nl.z += CUP_BEND * cupW * THREE.MathUtils.clamp((CUP_Z - lz) / 0.15, -1, 1);
        n.copy(nl.normalize()).applyQuaternion(bootQ);
        const sh = Math.hypot(rawX, rawZ), nh = Math.hypot(n.x, n.z);
        if (sh > 1 && nh > 0.3 && (n.x * rawX + n.z * rawZ) / (sh * nh) > 0.3) {
          const k = CUP_FOLLOW * cupW, hx = n.x / nh + k * rawX / sh, hz = n.z / nh + k * rawZ / sh, hl = Math.hypot(hx, hz);
          n.x = hx / hl * nh; n.z = hz / hl * nh;
        }
      }
    }

    vrel.subVectors(ball.vel, effV);
    const vn = vrel.dot(n);
    if (vn >= 0 || this.cool > 0) return 0; // already separating

    // (0.8) SOFT → HARD with NO JUMP: touches blend smoothly into kicks (before, a touch a tiny
    // bit too hard suddenly went from a 2 m/s dribble to an 8 m/s kick)
    // (0.8 "the ball felt heavy until you really hit it"): touches now turn into kicks earlier and more
    // evenly (1–4 m/s instead of 1.6–5), so a medium swing moves the ball a medium amount
    const firm = shin || this.power ? 1 : THREE.MathUtils.smoothstep(-vn, 1.0, 4.0);
    // soft touches: better dribblers take a bit of the bounce out and keep it closer — but the ball is
    // never "dead" (it used to bounce off your boot at only 8–45 %); in the air it's livelier still (juggling)
    // (5.0) "the ball sticks to my foot": soft touches on the grass come off the boot a bit more (was 0.55 → 0.3)
    const softE = air ? THREE.MathUtils.lerp(0.6, 0.45, drib) : THREE.MathUtils.lerp(0.6, 0.45, drib);
    let e = shin ? 0.35 : this.power ? 0.66 : THREE.MathUtils.lerp(softE, THREE.MathUtils.lerp(F.touchBounce, 0.62, hard), firm);
    // grip between boot and ball
    const mu = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.22, 0.42, drib), THREE.MathUtils.lerp(0.4, 0.6, hard), firm);   // (5.0) soft touches grip less (was up to 0.6: the ball followed your boot)

    // HOW HIGH IT GOES: the push can only point so far upward. A flat strike — even a hard one
    // through the middle — stays low (no more balls in the stands by accident). A RISING swing
    // (or scooping under it with the boot below the grass) is what lifts it: lofted passes, chips, lobs.
    const scoop = !this.power && !shin && this.center.y < 0.02 && n.y > 0.6; // toe under the ball, boot below the grass
    const flatUp = shin ? 0.25 : this.power ? 0.2 : THREE.MathUtils.lerp(0.1, 0.17, hard);
    // (5.0) CHIPS go FORWARD more: the steepest a chip leaves your boot is about 38° (it was 46-50°, so it went up more than along)
    let maxUp = scoop ? Math.max(0.6, flatUp + 0.46 * rise) : flatUp + (shin ? 0 : 0.46 * rise);
    // (0.8) a ball in the air touched from below goes UP (keepy-ups, cushioning) — before, the cap turned
    // that into a sideways shove. Hard volleys still stay low-ish like before.
    if (air && !this.power) maxUp = THREE.MathUtils.lerp(1, maxUp, hard);
    nI.copy(n);
    if (nI.y > maxUp) { const hl = Math.hypot(nI.x, nI.z) || 1; const k = Math.sqrt(1 - maxUp * maxUp) / hl; nI.set(nI.x * k, maxUp, nI.z * k); }
    let vnI = vrel.dot(nI);
    if (vnI > -0.05) { nI.copy(n); vnI = vn; e = Math.min(e, 0.15); } // e.g. lifting a boot up under the ball: a soft pop, no launch
    vt.copy(vrel).addScaledVector(nI, -vnI);         // sliding part of the contact
    const Jn = -(1 + e) * massK * vnI;               // push (as a change of ball speed)
    ball.vel.addScaledVector(nI, Jn);
    // (0.8) FRICTION LIKE A REAL BALL (Coulomb): the boot can only grip as hard as it pushes
    // (μ × push), and never more than it takes to stop the boot sliding over the ball
    // (a hollow ball: 0.4 × the sliding speed). Before, a swipe could give 13+ turns a second
    // and kill the ball's speed; now curl is steady: about 3-6 turns a second for a good curler.
    const vts = vt.length();
    const jt = Math.min(mu * Jn, 0.4 * massK * vts);
    if (vts > 1e-4) J.copy(vt).multiplyScalar(-jt / vts); else J.set(0, 0, 0);
    ball.vel.add(J);
    // (5.0) AIM: a real foot wraps round the ball for about 10 ms, so a proper swing sends the ball much closer to
    // where you swing than a glancing hit on a hard boot shape did. Before, a kick that clipped the side of
    // the boot flew off at 30-45° (out for a throw-in). Now a hard swing keeps it within about 12° of your swing.
    let aimCut = 0;
    {
      const ax = effV.x - preVx, az = effV.z - preVz, as = Math.hypot(ax, az);
      const dvx = ball.vel.x - preVx, dvz = ball.vel.z - preVz, dvs = Math.hypot(dvx, dvz);
      const aimK = (shin ? 0.6 : 1) * hard * THREE.MathUtils.smoothstep(as, 3, 7);
      if (aimK > 0.01 && dvs > 1 && as > 1) {
        const ang = Math.atan2(ax * dvz - az * dvx, ax * dvx + az * dvz);   // swing → kick, signed
        if (Math.abs(ang) < 1.75) {
          let na = ang * THREE.MathUtils.lerp(1, 0.35, aimK);
          const lim = THREE.MathUtils.lerp(Math.PI, 0.21, aimK);
          na = THREE.MathUtils.clamp(na, -lim, lim);
          const d = na - ang, cs = Math.cos(d), sn = Math.sin(d);
          aimCut = Math.min(1, Math.abs(d) / 0.4);
          ball.vel.x = preVx + dvx * cs - dvz * sn; ball.vel.z = preVz + dvx * sn + dvz * cs;
        }
      }
    }
    // friction at the contact point spins the ball (curl off the inside/outside of the boot)
    // (hollow ball: spin = 1.5 × sideways impulse / radius)
    // (a real boot also WRAPS round the ball during the ~10 ms contact, which adds curl that a
    //  simple contact can't — curlWrap puts that back, so a good inside-foot curler spins ~5 turns/s)
    v1.copy(n).multiplyScalar(-ball.r).cross(J).multiplyScalar(1.5 / (ball.r * ball.r));
    // (5.0) more curl off the INSIDE and OUTSIDE of the boot (swipe across it); a mis-hit off the laces curls less
    if (!shin) {
      invQ.copy(bootQ).invert(); nl.copy(n).applyQuaternion(invQ);
      const sideK = THREE.MathUtils.smoothstep(Math.abs(nl.x), 0.5, 0.85);
      v1.y *= THREE.MathUtils.lerp(1.1, F.curlWrap ?? 2, sideK);   // (only the sideways curl — not backspin, so strikes don't float up)
      if (cupW === 0) v1.y *= 1 - 0.7 * aimCut;   // a clipped laces kick slices less (so it doesn't bend off to the side line)
    }
    if (cupW > 0) {
      // (1.0) the cupped inside WHIPS it: curl the natural way (right foot = right to left) gets stronger,
      // and curl the wrong way (the ball sliding off toward your heel) is mostly cancelled
      upB.set(0, 1, 0).applyQuaternion(bootQ);
      const nat = this.side === 'right' ? 1 : -1, sU = v1.dot(upB);
      // (5.0) swiping ACROSS the ball with the inside of your boot used to curl it the wrong way (or hardly at all);
      // now the inside of the boot always curls it the natural way (right foot: right to left), like VRFS
      v1.addScaledVector(upB, sU * nat >= 0 ? sU * CUP_WHIP * cupW : -sU * (1 + CUP_WRONG) * cupW);
      const minS = 24 * cupW * hard, sN = v1.dot(upB) * nat;   // a proper strike with the inside always has some curl
      if (sN < minS) v1.addScaledVector(upB, (minS - sN) * nat);
    }
    if (!this.power) ball.spin.multiplyScalar(THREE.MathUtils.lerp(0.85, 0.4, firm));   // a new strike mostly replaces old spin
    else ball.spin.multiplyScalar(0.4);
    ball.spin.add(v1);
    // (5.0) CHIPS get BACKSPIN (getting your toe under the ball): it floats forward and drops, instead of going straight up
    if (!this.power && !shin && (scoop || rise > 0.3) && n.y > 0.3) {
      const vx = ball.vel.x, vz = ball.vel.z, vh = Math.hypot(vx, vz);
      if (vh > 1) {
        const bs = 30 * Math.max(scoop ? 0.8 : 0, rise) * THREE.MathUtils.smoothstep(n.y, 0.3, 0.7) * Math.min(1, Jn / 6);
        ball.spin.x += -vz / vh * bs; ball.spin.z += vx / vh * bs;   // axis = travel × up → lift
      }
    }
    const sw = ball.spin.length(); if (sw > 63) ball.spin.multiplyScalar(63 / sw);   // ~10 turns a second at most (a real top free kick)

    if (lift > 0) {
      // up: about 1.5 × how fast your boot goes up (hand 2 m/s ≈ knee high, 3 m/s ≈ chest high), better dribblers a bit more
      const vyT = Math.min(6, upSp * SG * THREE.MathUtils.lerp(1.1, 1.3, drib));
      if (ball.vel.y < vyT) ball.vel.y = THREE.MathUtils.lerp(ball.vel.y, vyT, lift);
      // along: it follows your boot, plus a little pop off the toe — so it goes UP, not away
      const nh = Math.hypot(n.x, n.z), pop = 0.3 / Math.max(nh, 0.3);
      const tx = rigVel.x + rawX + n.x * pop, tz = rigVel.z + rawZ + n.z * pop, k = 0.85 * lift;
      ball.vel.x += (tx - ball.vel.x) * k; ball.vel.z += (tz - ball.vel.z) * k;
      ball.spin.multiplyScalar(1 - 0.7 * lift);   // a clean pop, no wild spin
      if (lift > 0.3) ball.flickT = 0.6;          // (1.0) it's a flick: the next touches are air touches
      // (2.0) even when you SPRINT, a flick goes UP and stays with you: at most ~2.6 m/s (9 km/h) away from you
      const fx = ball.vel.x - rigVel.x, fz = ball.vel.z - rigVel.z, fs = Math.hypot(fx, fz), fcap = THREE.MathUtils.lerp(30, 2.6, lift);
      if (fs > fcap) { const kk = fcap / fs; ball.vel.x = rigVel.x + fx * kk; ball.vel.z = rigVel.z + fz * kk; }
    }

    // DRIBBLING (VRFS-style close control): a soft touch while you run keeps the ball
    // just ahead of you instead of firing it away — its speed relative to you is capped,
    // it stays on the grass, and better dribblers keep it tighter. (0.8: fades out smoothly
    // as the touch gets firmer, instead of switching off all at once)
    const dw = shin || this.power ? 0 : (1 - firm) * (1 - lift) * (air ? 0 : 1);
    if (dw > 0) {
      // m/s faster than you, at most — plus most of your own boot speed, so a deliberate push goes further
      // than a brush while you run (0.8: it used to be a flat limit, which made touches feel heavy)
      const maxRel = THREE.MathUtils.lerp(3.0, 2.0, drib) + 0.9 * hsp;   // (5.0) was 2.4 → 1.3: the ball stayed glued to you
      const rx = ball.vel.x - rigVel.x, rz = ball.vel.z - rigVel.z, rs = Math.hypot(rx, rz);
      if (rs > maxRel) { const k = THREE.MathUtils.lerp(rs, maxRel, dw) / rs; ball.vel.x = rigVel.x + rx * k; ball.vel.z = rigVel.z + rz * k; }
      // (a soft touch can't ADD pop — but it doesn't kill a flick already going up)
      // (1.0) on the grass it stays on the grass: hardly any lift, and it isn't driven down into the grass
      // either (a ball pushed down bounced back up — "the ball starts bouncing when I dribble")
      const vyCap = (ball.flickT || 0) > 0 ? Math.max(0.6, preVy) : lowBall ? 0.12 : 0.3;
      if (ball.vel.y > vyCap) ball.vel.y = THREE.MathUtils.lerp(ball.vel.y, vyCap, dw);   // no popping up on a dribble
      if (ball.vel.y < -0.3 && ball.pos.y < ball.r + 0.06) ball.vel.y = THREE.MathUtils.lerp(ball.vel.y, -0.3, dw);
      ball.spin.multiplyScalar(1 - 0.5 * dw);
      if (dw > 0.5) ball.dribbleT = 0.45;                            // brief "ball at your feet" grip (ball.js)
    }

    // sole-of-the-boot trap: stepping on top of the ball stops it
    // (5.0) only a slow, deliberate drag holds the ball (a boot swinging over the top no longer takes the ball with it)
    if (n.y < -0.55 && !this.power && !shin) {
      const drag = (0.35 + 0.3 * drib) * (1 - THREE.MathUtils.smoothstep(hsp, 1.5, 3.0));
      ball.vel.x = THREE.MathUtils.lerp(ball.vel.x, effV.x, drag);
      ball.vel.z = THREE.MathUtils.lerp(ball.vel.z, effV.z, drag);
      ball.spin.multiplyScalar(0.3);
    }

    // lower shooting rating = slightly less true strikes
    if (this.power && !shin) {
      const err = (1 - shoot) * 0.05;
      const sp = ball.vel.length();
      ball.vel.x += (Math.random() - 0.5) * err * sp;
      ball.vel.y += (Math.random() - 0.5) * err * sp * 0.5;
      ball.vel.z += (Math.random() - 0.5) * err * sp;
    }

    // (2.0) TOP SPEEDS: off the LACES (or a power strike) the ball goes 150 km/h at most; off the inside of the
    // boot (and the outside, toe, heel or shin) 100 km/h at most — even when you're sprinting
    {
      invQ.copy(bootQ).invert(); nl.copy(n).applyQuaternion(invQ);
      const laces = !shin && (this.power || nl.y > 0.4), cap = (laces ? 150 : 100) / 3.6, sp = ball.vel.length();
      if (sp > cap) ball.vel.multiplyScalar(cap / sp);
    }

    if (-vn > 3) this.cool = 0.07; // stop one swing hitting twice
    return -vn;
  }

  // Boot design. Each part can be set, ready for a boot shop:
  //   upper (main colour), accent (side flash + pull tab), panel (laces panel + heel), plate (sole)
  setColor(hex, design = {}) { this.paint = [hex, design]; paintBoot(this.mesh, hex, design); }
  // (1.0) BOOT SHAPE (Locker): Classic, Knit or Flow — only the look changes, the hitbox is the same
  setShape(shape) {
    shape = ALL_SHAPES.includes(shape) ? shape : 'classic';
    if (shape === this.shape) return;
    this.shape = shape;
    const old = this.mesh, glow = old.userData.glow;
    this.scene.remove(old, glow);
    disposeBoot(old);
    this.mesh = makeBoot(this.side, shape);
    this.mesh.visible = old.visible;
    this.scene.add(this.mesh, this.mesh.userData.glow);
    paintBoot(this.mesh, this.paint[0], this.paint[1]);
    this.sync();
  }

  sync() {
    this.mesh.visible = this.visible;
    this.mesh.position.copy(this.center);
    this.mesh.quaternion.copy(this.bootQ);
    // (2.0) no orange ring when you use your instep, and no dark shadow under the boot any more
    this.mesh.userData.glow.visible = false;
    this.shadow.visible = false;
  }
}

// 0.6 — the boot is FIXED TO ITS CONTROLLER, like VRFS (nothing is tied to your head or body).
// Think of the controller as your knee and the boot hanging off it on a stiff leg: when you
// calibrate (stand straight, arms down, A + X) the boot is flat on the floor with your ankle straight
// under the controller. From then on the boot keeps exactly that same distance AND angle to the controller,
// whatever you do: swing your arm forward and the boot swings out in front of you, raise your
// arm up and the boot goes up over your head, tilt the controller and the boot tilts with it.
// It works however you hold the controllers (the right way up or upside down / inverted):
// just calibrate holding them the way you play.
//   legQ = the boot's rotation (controller rotation × calibrated rest rotation, see main.js)
// (1.0) The controller tracks your LEG inside the boot: the stiff leg runs from the controller down to
// your ANKLE (where the sock goes into the boot), and the boot hangs off the ankle. So when you twist
// or tilt the controller the boot turns round your ankle, like a real foot — not round the middle of the boot.
const LEG = new THREE.Vector3(), ANK = new THREE.Vector3();
// (1.0) how far up the leg your controller is (ankle → hand): the leg is drawn this long, so it reaches
// your hand and turns round it — like VRFS, where the controller is IN the leg
export function legReach(calib, side) { return Math.max(0.2, calib.restY[side] - F.radius + (calib.heightTrim || 0)) - ANKLE.y; }
export function footTarget(out, ctrlWorld, legQ, calib, side) {
  const len = Math.max(0.2, calib.restY[side] - F.radius + (calib.heightTrim || 0));   // controller → boot, set by calibration
  LEG.set(0, -(len - ANKLE.y), 0).applyQuaternion(legQ);   // "down the leg" to the ankle, turned with the controller
  ANK.copy(ANKLE).applyQuaternion(legQ);
  out.copy(ctrlWorld).add(LEG).sub(ANK);                    // the boot hangs off the ankle
  if (out.y < -0.35) out.y = -0.35;   // (it can go under the floor, like VRFS — but not so far it gets lost)
  return out;
}

// OG boot: the same red / black / grey / white camo as the OG bucket hat
function ogCamoTexture() {
  const { c, g } = camoCanvas(512, 512, ['#141414', '#4b4b4b', '#e9e9e9', '#c8101b'], 11);
  // fine knit lines so it still reads as a boot upper
  g.globalAlpha = 0.12; g.strokeStyle = '#ffffff'; g.lineWidth = 1;
  for (let y = 0; y < 512; y += 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y + 3); g.stroke(); }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1.6, 1.6); t.anisotropy = 8;
  return t;
}

// (0.8) CROWN STORM: glossy black with purple + violet lightning slashes, sharp white blades
// and a white crown on the outside of the heel. Unlike the other patterns this picture covers the
// WHOLE boot once (it isn't repeated): x = round the boot (0 = outside edge of the sole, 0.5 = over
// the laces, 1 = inside edge), y = heel (top of the picture) → toe (bottom).
// Things drawn here look about 0.7× as wide on the boot, so shapes are drawn wider to make up for it.
function crownStormTexture() {
  const W = 1024, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#09090d'; g.fillRect(0, 0, W, H);
  // cracked, scaly finish (like the shiny black in the picture)
  let seed = 42; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 900; i++) {
    const x = rnd() * W, y = rnd() * H, r = 6 + rnd() * 16, sides = 5 + Math.floor(rnd() * 3), rot = rnd() * 6;
    g.beginPath();
    for (let k = 0; k <= sides; k++) { const a = rot + k / sides * Math.PI * 2, rr = r * (0.75 + rnd() * 0.4); g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr * 1.4, y + Math.sin(a) * rr); }
    g.strokeStyle = `rgba(150,150,190,${0.05 + rnd() * 0.08})`; g.lineWidth = 1.2; g.stroke();
    if (rnd() < 0.15) { g.fillStyle = 'rgba(255,255,255,0.035)'; g.fill(); }
  }
  // a slash: a long blade, sharp at the toe end, wide at the heel end. Drawn on the outside
  // and mirrored to the inside (x → 1 - x), so both sides of each boot match
  const blade = (tx, ty, bx, by, w, col, a = 1) => {
    for (const m of [0, 1]) {
      const X = (x) => (m ? 1 - x : x) * W, Y = (y) => y * H;
      const dx = bx - tx, dy = by - ty, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
      const grd = g.createLinearGradient(X(tx), Y(ty), X(bx), Y(by));
      grd.addColorStop(0, col.replace('A', 0)); grd.addColorStop(0.25, col.replace('A', a)); grd.addColorStop(1, col.replace('A', a));
      g.fillStyle = grd; g.beginPath();
      g.moveTo(X(tx), Y(ty));
      g.lineTo(X(bx + nx * w * 0.5), Y(by + ny * w * 0.5));
      g.lineTo(X(bx + nx * w * 0.1 - dx * 0.06), Y(by + ny * w * 0.1 - dy * 0.06));
      g.lineTo(X(bx - nx * w * 0.5), Y(by - ny * w * 0.5));
      g.closePath(); g.fill();
    }
  };
  // purple + violet slashes along the sides (toe-low → heel-high), some reaching over the toe
  const P = 'rgba(147,51,234,A)', V = 'rgba(124,58,237,A)', L = 'rgba(192,132,252,A)', B = 'rgba(79,70,229,A)', Wt = 'rgba(245,245,250,A)';
  blade(0.03, 0.97, 0.2, 0.42, 0.05, V);
  blade(0.06, 0.92, 0.3, 0.36, 0.06, P);
  blade(0.02, 0.8, 0.16, 0.3, 0.035, L, 0.9);
  blade(0.1, 0.99, 0.36, 0.6, 0.05, B);
  blade(0.12, 0.7, 0.3, 0.12, 0.07, P);
  blade(0.04, 0.6, 0.12, 0.14, 0.04, V);
  blade(0.2, 0.98, 0.42, 0.75, 0.03, L, 0.85);
  // sharp white blades (thin, angular — not anyone's logo)
  blade(0.05, 0.88, 0.24, 0.5, 0.045, Wt);
  blade(0.1, 0.66, 0.24, 0.32, 0.04, Wt);
  blade(0.24, 0.99, 0.4, 0.82, 0.025, Wt, 0.9);
  // purple glow along the bottom edge
  for (const m of [0, 1]) {
    const grd = g.createLinearGradient(m ? W : 0, 0, m ? W - 90 : 90, 0);
    grd.addColorStop(0, 'rgba(147,51,234,0.55)'); grd.addColorStop(1, 'rgba(147,51,234,0)');
    g.fillStyle = grd; g.fillRect(m ? W - 90 : 0, 0, 90, H);
  }
  // the white crown on the outside of the heel
  const crown = (cx, cy, s) => {
    g.save(); g.translate(cx, cy); g.scale(s * 1.42, s);
    g.fillStyle = '#f5f5fa'; g.shadowColor = 'rgba(168,85,247,0.8)'; g.shadowBlur = 8;
    g.beginPath(); g.moveTo(-1, 0.45); g.lineTo(-1.1, -0.55); g.lineTo(-0.5, 0.0); g.lineTo(0, -0.95); g.lineTo(0.5, 0.0); g.lineTo(1.1, -0.55); g.lineTo(1, 0.45); g.closePath(); g.fill();
    g.fillRect(-1.05, 0.6, 2.1, 0.32);
    for (const x of [-1.1, 0, 1.1]) { g.beginPath(); g.arc(x, x ? -0.62 : -1.02, 0.16, 0, Math.PI * 2); g.fill(); }
    g.restore();
  };
  crown(0.235 * W, 0.235 * H, 30);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.5, 1 / 3); t.anisotropy = 8;
  return t;
}

// Crown Storm ankle collar: black knit, a glowing purple top edge and a white crown on each side + the back
// (u = round the collar from the back of the heel, v = bottom → top)
function crownStormCollar() {
  const W = 1024, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#0b0b10'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(160,160,200,0.10)'; g.lineWidth = 2;
  for (let x = 0; x < W; x += 7) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }   // knit ribs
  const grd = g.createLinearGradient(0, 0, 0, 46); grd.addColorStop(0, '#a855f7'); grd.addColorStop(1, 'rgba(124,58,237,0)');
  g.fillStyle = grd; g.fillRect(0, 0, W, 46);
  const crown = (cx, cy, s) => {
    g.save(); g.translate(cx, cy); g.scale(s * 1.15, s);
    g.fillStyle = '#f5f5fa'; g.shadowColor = 'rgba(168,85,247,0.9)'; g.shadowBlur = 10;
    g.beginPath(); g.moveTo(-1, 0.45); g.lineTo(-1.1, -0.55); g.lineTo(-0.5, 0.0); g.lineTo(0, -0.95); g.lineTo(0.5, 0.0); g.lineTo(1.1, -0.55); g.lineTo(1, 0.45); g.closePath(); g.fill();
    g.fillRect(-1.05, 0.6, 2.1, 0.32);
    for (const x of [-1.1, 0, 1.1]) { g.beginPath(); g.arc(x, x ? -0.62 : -1.02, 0.16, 0, Math.PI * 2); g.fill(); }
    g.restore();
  };
  for (const u of [0.25, 0.75]) crown(u * W, 140, 46);   // both sides
  crown(0, 140, 34); crown(W, 140, 34);                   // the back (the picture wraps round)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// Boot texture: the main colour with flowing white streaks and tiny pink/white flecks
// (like the turquoise speed boots in VRFS). Re-made whenever you change boot colour.
function bootTexture(baseHex, pattern, shape) {
  // (1.0) the picture is projected (it tiles), so it must repeat smoothly
  const rep = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
  if (pattern === 'ogcamo') return rep(ogCamoTexture());
  if (pattern === 'crownstorm') return rep(crownStormTexture());
  return rep(plainBootTexture(baseHex, shape));
}
function plainBootTexture(baseHex, shape) {
  if (shape === 'flow') return nebulaTexture(baseHex);
  if (shape === 'blaze') return facetTexture(baseHex);
  if (shape === 'edge') return edgeTexture(baseHex);
  if (shape === 'viper') return edgeTexture(baseHex, true);
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const base = new THREE.Color(baseHex);
  g.fillStyle = '#' + base.getHexString(); g.fillRect(0, 0, S, S);
  const dark = '#' + base.clone().multiplyScalar(0.72).getHexString();
  const light = '#' + base.clone().lerp(new THREE.Color(0xffffff), 0.5).getHexString();
  // flowing streaks (wrap-around so the texture tiles)
  const streak = (col, n, w, a) => {
    g.strokeStyle = col; g.globalAlpha = a; g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const y0 = Math.random() * S, amp = 6 + Math.random() * 18, fr = (1 + Math.floor(Math.random() * 3)) * Math.PI * 2 / S;
      const ph = Math.random() * 6, len = 60 + Math.random() * 220, x0 = Math.random() * S;
      g.lineWidth = w * (0.5 + Math.random());
      for (const oy of [-S, 0, S]) {
        g.beginPath();
        for (let x = 0; x <= len; x += 6) {
          const X = x0 + x, Y = y0 + oy + Math.sin(X * fr + ph) * amp + x * 0.12;
          for (const ox of [0]) { if (x === 0) g.moveTo(X % S, Y); else g.lineTo(X % S, Y); }
          if (X % S < 6 && x > 0) { g.stroke(); g.beginPath(); g.moveTo(X % S, Y); }
        }
        g.stroke();
      }
    }
  };
  streak(dark, 40, 4, 0.35);
  streak(light, 30, 3, 0.4);
  streak('#ffffff', 28, 1.6, 0.7);
  const dot = (col, n, rMin, rMax, a) => {
    g.fillStyle = col; g.globalAlpha = a;
    for (let i = 0; i < n; i++) {
      const x = Math.random() * S, y = Math.random() * S, r = rMin + Math.random() * (rMax - rMin);
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.beginPath(); g.ellipse(x + ox, y + oy, r, r * (0.5 + Math.random() * 0.6), Math.random() * 3, 0, Math.PI * 2); g.fill(); }
    }
  };
  dot('#ffffff', 260, 1, 2.4, 0.9);   // white flecks
  dot('#f472b6', 260, 1, 2.6, 0.95);  // pink flecks
  if (shape === 'knit') {
    // (1.0) Knit: fine diagonal knit ribs all over
    g.lineWidth = 2;
    for (let i = -S; i < S * 2; i += 8) {
      g.globalAlpha = 0.16; g.strokeStyle = '#000000'; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + S, S); g.stroke();
      g.globalAlpha = 0.12; g.strokeStyle = '#ffffff'; g.beginPath(); g.moveTo(i + 4, 0); g.lineTo(i + 4 + S, S); g.stroke();
    }
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2.5, 2.5); t.anisotropy = 8;
  return t;
}


// (1.0) FLOW boots (like the VIFA reference): a glossy "galaxy" — soft clouds of lighter and deeper shades
// of the colour, with tiny white and gold sparkles
function nebulaTexture(baseHex) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), base = new THREE.Color(baseHex);
  const hsl = {}; base.getHSL(hsl);
  const deep = new THREE.Color().setHSL((hsl.h + 0.05) % 1, Math.min(1, hsl.s * 1.05), hsl.l * 0.62);   // a deeper, slightly purpler shade
  const light = base.clone().lerp(new THREE.Color(0xffffff), 0.32);
  g.fillStyle = '#' + base.getHexString(); g.fillRect(0, 0, S, S);
  const cloud = (col, n, rMin, rMax, a) => {
    for (let i = 0; i < n; i++) {
      const x = Math.random() * S, y = Math.random() * S, r = rMin + Math.random() * (rMax - rMin);
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        gr.addColorStop(0, `rgba(${(col.r * 255) | 0},${(col.g * 255) | 0},${(col.b * 255) | 0},${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  };
  cloud(deep, 16, 60, 150, 0.55);
  cloud(light, 18, 40, 120, 0.45);
  cloud(new THREE.Color(0xffffff), 8, 20, 60, 0.18);
  for (const [col, n, a] of [['#ffffff', 220, 0.95], ['#fde68a', 90, 0.9]]) {   // sparkles
    g.fillStyle = col; g.globalAlpha = a;
    for (let i = 0; i < n; i++) { const x = Math.random() * S, y = Math.random() * S, r = 0.6 + Math.random() * 1.6; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// (2.0) BLAZE upper: a faceted, slightly 3D look — little triangles in lighter and darker shades of the colour
function facetTexture(baseHex) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), base = new THREE.Color(baseHex);
  g.fillStyle = '#' + base.getHexString(); g.fillRect(0, 0, S, S);
  const N = 16, cell = S / N, light = base.clone().lerp(new THREE.Color(0xffffff), 0.55), dark = base.clone().multiplyScalar(0.78);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = i * cell, y = j * cell, flip = (i + j) % 2;
    for (const k of [0, 1]) {
      const r = Math.random(), col = r < 0.45 ? light : r < 0.8 ? dark : base;
      g.globalAlpha = 0.18 + Math.random() * 0.22; g.fillStyle = '#' + col.getHexString();
      g.beginPath();
      if (flip ? k : !k) { g.moveTo(x, y); g.lineTo(x + cell, y); g.lineTo(x, y + cell); }
      else { g.moveTo(x + cell, y); g.lineTo(x + cell, y + cell); g.lineTo(x, y + cell); }
      g.closePath(); g.fill();
    }
  }
  g.globalAlpha = 0.25; g.strokeStyle = '#' + base.clone().multiplyScalar(0.7).getHexString(); g.lineWidth = 1;   // faint seams
  for (let i = 0; i <= N; i++) { g.beginPath(); g.moveTo(i * cell, 0); g.lineTo(i * cell - S, S); g.stroke(); g.beginPath(); g.moveTo(i * cell + S, 0); g.lineTo(i * cell, S); g.stroke(); }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// (1.0) the Flow soleplate: a fine grippy dot texture
let KNURL = null;
function knurlTexture() {
  if (KNURL) return KNURL;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S);
  g.fillStyle = '#b8b2cc';
  for (let y = 0; y < S; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < S; x += 8) { g.beginPath(); g.arc(x + 2, y + 2, 1.8, 0, Math.PI * 2); g.fill(); }
  KNURL = new THREE.CanvasTexture(c); KNURL.wrapS = KNURL.wrapT = THREE.RepeatWrapping; KNURL.repeat.set(55, 55); KNURL.colorSpace = THREE.SRGBColorSpace; KNURL.userData.shared = true;
  return KNURL;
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

// ---- boot shape (shared by the upper and all the details on it) ----
// t: 0 = toe tip, 1 = back of the heel. a: 0 = right side, PI/2 = top, PI = left side.
const BOOT_LEN = 0.27;
const sstep = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
function bootHalfW(t) {
  let w = 0.03 + 0.014 * sstep(0.02, 0.3, t) - 0.008 * sstep(0.55, 0.95, t); // widest at the ball of the foot
  if (t < 0.14) w *= Math.sqrt(Math.max(0, 1 - Math.pow(1 - t / 0.14, 2)));     // rounded toe
  if (t > 0.93) w *= Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.93) / 0.07, 2))); // rounded heel
  return Math.max(w, 0.0005);
}
function bootHeight(t) {
  let h = 0.026 + 0.03 * sstep(0.08, 0.5, t) + 0.024 * sstep(0.5, 0.85, t);    // toe → instep → ankle
  if (t < 0.14) h *= 0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - Math.pow(1 - t / 0.14, 2)));
  if (t > 0.93) h *= 0.6 + 0.4 * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.93) / 0.07, 2)));
  return Math.max(h, 0.001);
}
// (1.0) BOOT SHAPES. The hitbox always uses the Classic shape above (bootParts), so every shape plays
// the same — only the look changes.
//   knit: a slim speed boot — lower, longer toe, laceless knit upper, tall knit sock collar
//   flow: a rounder, fuller laceless boot — two-tone (frosted heel), wide midfoot band, short collar
//   blaze (2.0): a laced speed boot with a TALL knitted sock collar in its own colour, a faceted upper and
//   flame slashes over the heel (no logos)
export const BOOT_SHAPES = ['classic', 'knit', 'flow', 'blaze'];   // (the shapes in the Locker's SHAPE picker)
export const ALL_SHAPES = [...BOOT_SHAPES, 'edge', 'viper'];                  // (2.0) + shapes that come with one special boot
function knitHalfW(t) {
  let w = 0.028 + 0.016 * sstep(0.05, 0.34, t) - 0.009 * sstep(0.55, 0.95, t);
  if (t < 0.2) w *= Math.pow(Math.max(0, 1 - Math.pow(1 - t / 0.2, 2)), 0.62);     // longer, slimmer toe
  if (t > 0.93) w *= Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.93) / 0.07, 2)));
  return Math.max(w, 0.0005);
}
function knitHeight(t) {
  let h = 0.021 + 0.029 * sstep(0.12, 0.55, t) + 0.028 * sstep(0.55, 0.88, t) + 0.006 * sstep(0.58, 0.86, t);   // low toe, up to a high ankle (meets the collar)
  if (t < 0.17) h *= 0.3 + 0.7 * Math.sqrt(Math.max(0, 1 - Math.pow(1 - t / 0.17, 2)));
  if (t > 0.93) h *= 0.6 + 0.4 * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.93) / 0.07, 2)));
  return Math.max(h, 0.001);
}
function flowHalfW(t) {
  // (1.0, like the VIFA reference) a full, rounded, "pebble" boot: wide all the way to a big round toe
  let w = 0.034 + 0.013 * sstep(0.0, 0.26, t) - 0.008 * sstep(0.58, 0.95, t);
  if (t < 0.15) w *= Math.pow(Math.max(0, 1 - Math.pow(1 - t / 0.15, 2)), 0.42);      // big, blunt, round toe
  if (t > 0.93) w *= Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.93) / 0.07, 2)));
  return Math.max(w, 0.0005);
}
function flowHeight(t) {
  let h = 0.037 + 0.022 * sstep(0.04, 0.45, t) + 0.018 * sstep(0.5, 0.85, t);         // a tall, rounded toe box
  if (t < 0.15) h *= 0.5 + 0.5 * Math.pow(Math.max(0, 1 - Math.pow(1 - t / 0.15, 2)), 0.45);
  if (t > 0.93) h *= 0.6 + 0.4 * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.93) / 0.07, 2)));
  return Math.max(h, 0.001);
}
const PROFILES = { classic: { w: bootHalfW, h: bootHeight }, knit: { w: knitHalfW, h: knitHeight }, flow: { w: flowHalfW, h: flowHeight }, blaze: { w: knitHalfW, h: knitHeight }, edge: { w: knitHalfW, h: knitHeight }, viper: { w: knitHalfW, h: knitHeight } };
// (1.0 smooth boots) each shape's sock collar: a tube from inside the boot (y0) up to its top (y1), blended
// smoothly into the upper (k), with an opening for the leg. rb/rt = radius at the bottom/top, sx/sz = oval.
const COLLARS = {
  classic: { y0: 0.03, y1: 0.106, z: 0.078, rb: 0.041, rt: 0.0345, sx: 0.9, sz: 1.08, tilt: 0.22, wall: 0.0045, depth: 0.05, k: 0.014 },
  knit: { y0: 0.03, y1: 0.128, z: 0.076, rb: 0.04, rt: 0.036, sx: 0.88, sz: 1.08, tilt: 0.14, wall: 0.012, depth: 0.055, k: 0.018, lipO: 0.013, lipI: 0.012 },   // (2.0) a soft ROUNDED top
  flow: { y0: 0.03, y1: 0.09, z: 0.078, rb: 0.043, rt: 0.037, sx: 0.92, sz: 1.08, tilt: 0.24, wall: 0.0045, depth: 0.045, k: 0.014 },
  viper: { y0: 0.03, y1: 0.118, z: 0.076, rb: 0.041, rt: 0.037, sx: 0.88, sz: 1.08, tilt: 0.15, wall: 0.012, depth: 0.054, k: 0.018, lipO: 0.013, lipI: 0.012 },   // (2.0) Viper: a mid knit collar
  edge: { y0: 0.03, y1: 0.114, z: 0.076, rb: 0.041, rt: 0.037, sx: 0.88, sz: 1.08, tilt: 0.16, wall: 0.012, depth: 0.052, k: 0.018, lipO: 0.013, lipI: 0.012 },   // (2.0) Crimson Edge: a mid sock collar
  blaze: { y0: 0.03, y1: 0.134, z: 0.076, rb: 0.041, rt: 0.037, sx: 0.88, sz: 1.08, tilt: 0.12, wall: 0.012, depth: 0.055, k: 0.018, lipO: 0.013, lipI: 0.012 },   // (2.0) a soft ROUNDED top   // (2.0) the tallest sock collar
};
let PROF = PROFILES.classic;   // the shape being built right now (makeBoot sets it)

// (1.0) the INSIDE of the boot (the side you curl it with) curves in a tiny bit round the ball
const INSIDE_CURL = 0.0026;
const insideCurl = (t) => INSIDE_CURL * sstep(0.3, 0.5, t) * (1 - sstep(0.66, 0.86, t));
function bootSurf(t, a, off, mirror) {
  const c = Math.cos(a), sn = Math.max(0, Math.sin(a)), ins = c * mirror < 0 ? insideCurl(t) * Math.pow(Math.abs(c), 0.5) : 0;
  const w = PROF.w(t) - ins + off, h = PROF.h(t) + off;
  const tz = 0.004 * Math.sin(t * Math.PI) * mirror; // slight curve toward the big toe
  return [w * Math.sign(c) * Math.pow(Math.abs(c), 0.55) + tz, h * Math.pow(sn, 0.75), -BOOT_LEN / 2 + t * BOOT_LEN];
}
// a patch of the boot surface (stripe, lace panel, heel counter…), lifted 'off' metres
// aOf(t, k) gives the angle across the patch for k in 0..1 (so patches can curve)
function bootPatch(t0, t1, aOf, off, mirror, nt = 24, na = 8) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= nt; i++) for (let j = 0; j <= na; j++) {
    const t = t0 + (t1 - t0) * i / nt;
    pos.push(...bootSurf(t, aOf(t, j / na), typeof off === 'function' ? off(t) : off, mirror)); uv.push(j / na, i / nt);   // (2.0: off can follow t)
  }
  const row = na + 1;
  for (let i = 0; i < nt; i++) for (let j = 0; j < na; j++) {
    const p = i * row + j, q = p + row;
    idx.push(p, p + 1, q, q, p + 1, q + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

// Cross-section loft for the boot upper.
function bootUpperGeometry(mirror) {
  const ST = 44, RS = 26, LEN = BOOT_LEN;
  const halfW = PROF.w, height = PROF.h;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= ST; i++) {
    const t = i / ST;
    for (let j = 0; j <= RS; j++) {
      const p = bootSurf(t, (j / RS) * Math.PI, 0, mirror);
      pos.push(...p); uv.push(j / RS * 2, t * 3);
    }
  }
  const row = RS + 1;
  for (let i = 0; i < ST; i++) for (let j = 0; j < RS; j++) {
    const a = i * row + j, b = a + row;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  // flat sole underneath
  const base = pos.length / 3;
  for (let i = 0; i <= ST; i++) {
    const t = i / ST, z = -LEN / 2 + t * LEN, w = halfW(t), wi = w - insideCurl(t);
    pos.push(mirror > 0 ? w : wi, 0, z, mirror > 0 ? -wi : -w, 0, z); uv.push(0, 0, 0, 0);
  }
  for (let i = 0; i < ST; i++) { const a = base + i * 2, b = a + 2; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  void height;
  return geo;
}

// (0.8) extra parts a design can change: stud colour (+ glow), lace colour, shiny upper
function paintExtras(u, design) {
  if (u.studMat) {
    u.studMat.color.set(design.studs ?? (u.shape === 'flow' ? 0xdcd6f0 : u.shape === 'blaze' ? (u.blazeStuds ?? 0xe11d2a) : u.shape === 'edge' || u.shape === 'viper' ? (design.accent ?? 0xe8262b) : 0xf2b705));
    u.studMat.emissive.set(design.studs ?? 0x000000); u.studMat.emissiveIntensity = design.studs ? 0.9 : 0;
  }
  if (u.laceMat) u.laceMat.color.set(design.laces ?? 0xf8fafc);
  // the ankle collar uses the upper's picture, except designs with their own collar
  if (u.collarMat) {
    if (u.collarMat.map && u.collarMat.map !== u.upperMat.map) u.collarMat.map.dispose();
    u.collarMat.map = design.pattern === 'crownstorm' ? crownStormCollar() : u.upperMat.map;
    u.collarMat.roughness = design.pattern === 'crownstorm' ? 0.75 : 0.55; u.collarMat.needsUpdate = true;
  }
  const shiny = design.gloss || u.shape === 'flow';   // (1.0) Flow is glossy, like the reference
  u.upperMat.roughness = shiny ? 0.24 : 0.42;
  u.upperMat.metalness = design.gloss ? 0.12 : 0;
  u.upperMat.envMapIntensity = shiny ? 0.95 : 0.5;
}
// Paint a boot (from makeBoot) in a colour or a Store design
export function paintBoot(mesh, hex, design = {}) {
  const u = mesh.userData, m = u.upperMat;
  if (m.map) m.map.dispose();
  m.map = bootTexture(hex, design.pattern, u.shape); m.needsUpdate = true;
  const base = new THREE.Color(hex), light = base.r * 0.3 + base.g * 0.59 + base.b * 0.11 > 0.7;
  u.accentMat.color.set(design.accent ?? (light ? 0x111827 : 0xffffff));
  u.darkMat.color.set(design.panel ?? base.clone().multiplyScalar(light ? 0.75 : 0.55));
  u.plateMat.color.set(design.plate ?? (u.shape === 'flow' ? 0xeae6f6 : 0x0f172a));   // (1.0) Flow: a light soleplate
  if (u.upperMat.userData.u) u.upperMat.userData.u.uFrost.value.set(0xffffff).lerp(base, 0.08);   // (1.0) Flow: a frosted heel with a hint of the colour
  if (u.shape === 'blaze') paintBlaze(u, base, light, design);
  if (u.shape === 'edge') paintEdge(u, design);
  if (u.shape === 'viper') paintViper(u, design);
  paintExtras(u, design);
}
// (2.0) BLAZE colours: a grey knit sock (dark grey on dark boots), black + a bright flash colour for the heel flames
// (red — or white on a red boot), studs in the flash colour, a black soleplate
function paintBlaze(u, base, light, design) {
  const hsl = {}; base.getHSL(hsl);
  const reddish = hsl.s > 0.45 && (hsl.h < 0.05 || hsl.h > 0.93);
  const flash = design.accent ?? (reddish ? 0xffffff : 0xe11d2a);
  u.upperMat.userData.u.uSock.value.set(design.sock ?? (light ? 0xb9bcc3 : 0x2b2e35));
  if (u.tongueMat) u.tongueMat.color.copy(u.upperMat.userData.u.uSock.value);
  if (u.flashMat) u.flashMat.color.set(flash);
  if (u.inkMat) u.inkMat.color.set(0x0b0b10);
  u.plateMat.color.set(design.plate ?? 0x0b0b10);
  u.blazeStuds = design.studs ?? flash;
}

// (2.0) VIPER colours: black knit collar, tongue + laces, bright green flashes, a deep green band, green studs
function paintViper(u, design) {
  const green = design.accent ?? 0x39d353;
  u.upperMat.userData.u.uSock.value.set(design.sock ?? 0x141518);
  if (u.flashMat) u.flashMat.color.set(green);
  if (u.inkMat) u.inkMat.color.set(design.second ?? 0x0c6b4e);
  if (u.laceMat) u.laceMat.color.set(0x16171a);
  if (u.tongueMat) u.tongueMat.color.set(0x0f1012);
  u.plateMat.color.set(design.plate ?? 0x0b0b10);
}
// (2.0) the Viper heel crest: a green shield with a white V and a star (VRCM's own, not a real logo)
let viperCrestTex = null;
function viperCrest() {
  if (viperCrestTex) return viperCrestTex;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const shield = (k) => { g.beginPath(); g.moveTo(64, 12 + k); g.lineTo(108 - k, 28 + k * 0.6); g.lineTo(104 - k, 70); g.quadraticCurveTo(96, 100, 64, 118 - k); g.quadraticCurveTo(32, 100, 24 + k, 70); g.lineTo(20 + k, 28 + k * 0.6); g.closePath(); };
  g.fillStyle = '#ffffff'; shield(0); g.fill();
  g.fillStyle = '#1fa64a'; shield(7); g.fill();
  g.fillStyle = '#ffffff'; g.font = '900 62px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('V', 64, 70);
  g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4 : 9; g.lineTo(64 + Math.cos(a) * r, 30 + Math.sin(a) * r); } g.closePath(); g.fill();
  viperCrestTex = new THREE.CanvasTexture(c); viperCrestTex.colorSpace = THREE.SRGBColorSpace; viperCrestTex.anisotropy = 4;
  return viperCrestTex;
}

// (2.0) CRIMSON EDGE colours: red sock collar, red piping / bands / tab, red studs, black soleplate
function paintEdge(u, design) {
  const red = design.accent ?? 0xe8262b;
  u.upperMat.userData.u.uSock.value.set(design.sock ?? red);
  if (u.flashMat) u.flashMat.color.set(red);
  u.plateMat.color.set(design.plate ?? 0x0b0b10);
  if (u.studMat) { u.studMat.color.set(design.studs ?? red); }
}
// (2.0) the Crimson Edge upper: black with a fine pressed-in pattern of little curved marks (it tiles)
function edgeTexture(baseHex, fine = false) {   // (fine: just a soft grain — the Viper's matt upper)
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), base = new THREE.Color(baseHex);
  g.fillStyle = '#' + base.getHexString(); g.fillRect(0, 0, S, S);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.lineWidth = 1.6; g.lineCap = 'round';
  const lum = base.r * 0.3 + base.g * 0.59 + base.b * 0.11, dk = lum > 0.6 ? 0.1 : lum > 0.3 ? 0.2 : 0.35;   // (light colours: softer marks)
  for (let i = 0; i < (fine ? 0 : 260); i++) {
    const x = rnd() * S, y = rnd() * S, r = 3 + rnd() * 6, a0 = rnd() * Math.PI * 2;
    for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {   // (wraps round, so it tiles)
      g.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.07)' : `rgba(0,0,0,${dk})`;
      g.beginPath(); g.arc(x + dx, y + dy, r, a0, a0 + 2.2); g.stroke();
    }
  }
  if (fine) for (let i = 0; i < 4000; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.25)'; g.fillRect(rnd() * S, rnd() * S, 1.5, 1.5); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// A boot to show off (Store displays): right boot in a design / colour
export function bootModel(design) {
  const grp = makeBoot('right', design.shape || 'classic');   // (2.0: a boot with its own shape shows it)
  const u = grp.userData;
  if (u.upperMat.map) u.upperMat.map.dispose();
  u.upperMat.map = bootTexture(design.upper, design.pattern, u.shape);
  u.accentMat.color.set(design.accent); u.darkMat.color.set(design.panel); u.plateMat.color.set(design.plate);
  if (u.shape === 'edge') paintEdge(u, design);
  if (u.shape === 'viper') paintViper(u, design);
  paintExtras(u, design);
  grp.userData.body.position.y = 0;
  return grp;
}

// (2.0) a patch where every point picks its own place on the boot: fn(u, v) → [t, angle] (u, v from 0 to 1)
function surfPatch(fn, off, mirror, nu = 24, nv = 3) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const [t, a] = fn(i / nu, j / nv);
    pos.push(...bootSurf(t, a, typeof off === 'function' ? off(t, a) : off, mirror)); uv.push(j / nv, i / nu);
  }
  const row = nv + 1;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const p = i * row + j, q = p + row;
    idx.push(p, p + 1, q, q, p + 1, q + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
export function makeBoot(side, shape = 'classic') {
  shape = ALL_SHAPES.includes(shape) ? shape : 'classic';
  PROF = PROFILES[shape];
  try { return buildBoot(side, shape); } finally { PROF = PROFILES.classic; }
}
function buildBoot(side, shape) {
  // (1.0) original VRCM speed boot: rounded upper with laces, a tall knitted sock collar the sock goes
  // into (coloured rim + front and back pull loops), the inside curved in a tiny bit, dark soleplate + gold studs.
  const grp = new THREE.Group();
  const body = new THREE.Group();
  // (1.0) the picture is projected onto the smooth boot from 3 sides; Flow fades to a frosted heel
  const upperMat = upperMaterial(shape === 'flow' ? { frost: true, f0: 0.05, f1: 0.1, slope: 0.32 } : shape === 'blaze' ? { sock: true, sockY: 0.084 } : shape === 'edge' ? { sock: true, sockY: 0.079 } : shape === 'viper' ? { sock: true, sockY: 0.082 } : {});
  upperMat.map = bootTexture(0x19c6d0, null, shape);
  const plateMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });
  const studMat = new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.35, metalness: 0.5, envMapIntensity: 0.6 });

  const y0 = -F.radius / BOOT_SCALE; // body is scaled below, so the sole sits on the floor
  const mirror = side === 'left' ? -1 : 1;

  // footprint: rounded toe, a little wider than before
  const foot = (k = 1) => {
    const sh = new THREE.Shape(), X = (x) => x * k * mirror, Y = (y) => y * k;
    sh.moveTo(X(0), Y(-0.135));
    sh.quadraticCurveTo(X(0.041), Y(-0.135), X(0.04), Y(-0.09));
    sh.lineTo(X(0.043), Y(0));
    sh.quadraticCurveTo(X(0.05), Y(0.075), X(0.032), Y(0.12));
    sh.quadraticCurveTo(X(0.008), Y(0.15), X(-0.02), Y(0.128));
    sh.quadraticCurveTo(X(-0.045), Y(0.07), X(-0.042), Y(0));
    sh.lineTo(X(-0.037), Y(-0.09));
    sh.quadraticCurveTo(X(-0.039), Y(-0.135), X(0), Y(-0.135));
    return sh;
  };
  const toFootSpace = (geo) => { geo.rotateX(-Math.PI / 2); return geo; };

  const plate = new THREE.Mesh(toFootSpace(new THREE.ExtrudeGeometry(foot(0.95), { depth: 0.013, bevelEnabled: false, curveSegments: 12 })), plateMat);
  plate.position.y = y0; body.add(plate);

  // upper: a real football-boot shape, built from cross-sections heel → toe
  // (low rounded toe box, rising over the laces/instep to a firm heel counter)
  // (1.0) ONE smooth shape: the upper flowing up into its sock collar (made once per shape + side)
  const C = COLLARS[shape];
  const ug = bootUpperMesh(shape + ':' + side, { w: PROF.w, h: PROF.h, len: BOOT_LEN, mirror, curl: (t) => insideCurl(t) * 0.7, collar: C });
  const upper = new THREE.Mesh(ug, upperMat);
  upper.position.y = y0 + 0.011; body.add(upper);
  // the collar's own frame (for its rim and tabs)
  const cg = new THREE.Group(); cg.position.set(0, y0 + 0.011 + C.y0, C.z); cg.rotation.x = C.tilt; body.add(cg);
  const CHT = C.y1 - C.y0, CR = C.rt;
  const ringG = (w) => new THREE.TorusGeometry(CR - C.wall * 0.5, w, 6, 40).rotateX(Math.PI / 2).scale(C.sx, 1, C.sz);

  // ---- real-boot details (all original VRCM design, no real brand marks) ----
  const uy = y0 + 0.011;
  const det = new THREE.Group(); det.position.y = uy; body.add(det);
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, envMapIntensity: 0.4, side: THREE.DoubleSide });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0e7f86, roughness: 0.6, envMapIntensity: 0.3, side: THREE.DoubleSide });
  const T = Math.PI / 2;
  let laceMat = null, collarMat = null, frostMat = null, tongueMat = null, flashMat = null, inkMat = null;
  if (shape === 'classic') {
  laceMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7, side: THREE.DoubleSide });
  const T = Math.PI / 2;
  // lace panel / tongue down the middle of the instep
  det.add(new THREE.Mesh(bootPatch(0.3, 0.66, (t, k) => T - 0.42 + 0.84 * k, 0.0015, mirror, 20, 6), darkMat));
  // laces: six flat laces across the panel
  for (let i = 0; i < 6; i++) {
    const tc = 0.33 + i * 0.058;
    det.add(new THREE.Mesh(bootPatch(tc - 0.009, tc + 0.009, (t, k) => T - 0.36 + 0.72 * k, 0.0038, mirror, 2, 8), laceMat));
  }
  // side detail (original VRCM look): twin pinstripes running along both sides,
  // parallel to the sole, fading out toward the toe
  for (const side of [0, 1]) for (const [ac, wdt] of [[0.3, 0.07], [0.44, 0.035]]) {
    det.add(new THREE.Mesh(bootPatch(0.22, 0.9, (t, k) => {
      const a = ac - wdt / 2 + wdt * k * Math.min(1, (t - 0.22) / 0.12);
      return side === 0 ? a : Math.PI - a;
    }, 0.0012, mirror, 30, 2), accentMat));
  }
  // toe stitching line
  det.add(new THREE.Mesh(bootPatch(0.155, 0.165, (t, k) => 0.25 + (Math.PI - 0.5) * k, 0.0014, mirror, 1, 12), darkMat));

  // (1.0) the tall knitted sock collar is part of the smooth upper now: a coloured rim round the opening,
  // and pull loops at the front and back
  const rim = new THREE.Mesh(ringG(0.0032), accentMat); rim.position.y = CHT; cg.add(rim);
  const loopG = new THREE.TorusGeometry(0.0075, 0.0024, 4, 10, Math.PI);   // small fabric pull loops
  for (const [z, tilt] of [[-CR * 1.08 * C.sz, -0.45], [CR * 1.08 * C.sz, 0.45]]) {   // front + back, leaning out a little
    const tab = new THREE.Mesh(loopG, accentMat);
    tab.position.set(0, CHT - 0.002, z); tab.rotation.x = tilt; cg.add(tab);
  }
  } else if (shape === 'knit') {
    // (1.0) KNIT SPEED BOOT: laceless knit upper (fine diagonal ribs), one sweeping speed line on each
    // side, and a TALL knit sock collar made of the same knit, flowing up out of the boot
    for (const sd of [0, 1]) {
      det.add(new THREE.Mesh(bootPatch(0.2, 0.86, (t, k) => {
        const a = 0.16 + 0.5 * sstep(0.2, 0.86, t) + 0.05 * k;           // rises from the toe toward the collar
        return sd === 0 ? a : Math.PI - a;
      }, 0.0012, mirror, 30, 2), accentMat));
    }
    // (2.0) no hard rim any more: the collar's top is rounded off
    const tab = new THREE.Mesh(new THREE.TorusGeometry(0.008, 0.0024, 4, 10, Math.PI), accentMat);   // one pull tab at the back
    tab.position.set(0, CHT - 0.009, CR * 1.02 * C.sz); tab.rotation.x = 0.4; cg.add(tab);   // (2.0: sits on the rounded top)
  } else if (shape === 'edge') {
    // (2.0) CRIMSON EDGE (a special boot for AJayy + Doxyy): laceless black upper, a RED piped centre panel from
    // the collar down to a rounded point near the toe, red bands wrapping round the forefoot and sides (they
    // stop at the panel, and run right across the toe in front of it), a red knit sock collar and a red heel tab.
    flashMat = new THREE.MeshStandardMaterial({ color: 0xe8262b, roughness: 0.38, envMapIntensity: 0.5, side: THREE.DoubleSide });
    const fld = bootField({ w: PROF.w, h: PROF.h, len: BOOT_LEN, mirror, curl: (t) => insideCurl(t) * 0.7, collar: C });
    const topAt = (t) => { const z = -BOOT_LEN / 2 + t * BOOT_LEN; let lo = 0, hi = 0.2; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (fld(0, m, z) < 0) lo = m; else hi = m; } return lo; };
    const lift = (extra) => (t) => Math.min(0.008, Math.max(0, topAt(t) - PROF.h(t))) * 0.9 + extra;
    // the centre panel: half its width (as an angle round the boot) at each point along it
    const P0 = 0.14, P1 = 0.66;
    const half = (t) => t <= P0 ? 0 : 0.6 * Math.pow(Math.min(1, (t - P0) / (P1 - P0)), 0.55);
    const PW = 0.07;   // the piping's width (radians)
    for (const sd of [-1, 1]) {
      det.add(new THREE.Mesh(surfPatch((u, v) => {
        const t = P0 + (P1 - P0) * u, a = T + sd * (half(t) + (v - 0.5) * PW * (0.4 + 0.6 * Math.min(1, u * 4)));
        return [t, a];
      }, lift(0.0016), mirror, 36, 2), flashMat));
    }
    // the bands: arcs round the boot, the middle further toward the toe (they bow forward)
    const BW = 0.034;
    const bandT = (tc, a) => tc + 0.07 * (1 - Math.sin(a));
    for (const tc of [0.03, 0.115, 0.2, 0.29, 0.38, 0.47]) {
      // where the band meets the panel (it stops just outside the piping)
      let aEdge = 0;
      if (half(tc) > 0.02) { let a = T - half(tc); for (let i = 0; i < 6; i++) a = T - half(bandT(tc, a)) - PW * 0.9; aEdge = a; }
      const pieces = aEdge > 0.08 ? [[0.06, aEdge], [Math.PI - aEdge, Math.PI - 0.06]] : [[0.06, Math.PI - 0.06]];
      for (const [a0, a1] of pieces) {
        det.add(new THREE.Mesh(surfPatch((u, v) => {
          const a = a0 + (a1 - a0) * u; return [bandT(tc, a) + (v - 0.5) * BW, a];
        }, lift(0.0013), mirror, 26, 2), flashMat));
      }
    }
    // a red pull tab at the back of the collar
    const tab = new THREE.Mesh(new THREE.TorusGeometry(0.0085, 0.0028, 4, 10, Math.PI), flashMat);
    tab.position.set(0, CHT - 0.008, CR * 1.02 * C.sz); tab.rotation.x = 0.4; cg.add(tab);
  } else if (shape === 'viper') {
    // (2.0) VIPER (a special boot for AJayy + Doxyy): a black laced boot with a black knit collar, black tongue
    // and laces, bright green lightning flashes sweeping back along both sides (over a deep green band low
    // down), a green heel crest (VRCM's own) and green studs. No real logos.
    laceMat = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.7, side: THREE.DoubleSide });
    tongueMat = new THREE.MeshStandardMaterial({ color: 0x0f1012, roughness: 0.9, side: THREE.DoubleSide });
    flashMat = new THREE.MeshStandardMaterial({ color: 0x39d353, roughness: 0.35, envMapIntensity: 0.55, side: THREE.DoubleSide });
    inkMat = new THREE.MeshStandardMaterial({ color: 0x0c6b4e, roughness: 0.35, envMapIntensity: 0.55, side: THREE.DoubleSide });
    const fld = bootField({ w: PROF.w, h: PROF.h, len: BOOT_LEN, mirror, curl: (t) => insideCurl(t) * 0.7, collar: C });
    const topAt = (t) => { const z = -BOOT_LEN / 2 + t * BOOT_LEN; let lo = 0, hi = 0.2; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (fld(0, m, z) < 0) lo = m; else hi = m; } return lo; };
    const lift = (extra) => (t) => Math.min(0.009, Math.max(0, topAt(t) - PROF.h(t))) + extra;
    det.add(new THREE.Mesh(bootPatch(0.33, 0.64, (t, k) => T - 0.34 + 0.68 * k, lift(0.0018), mirror, 20, 6), tongueMat));
    for (let i = 0; i < 6; i++) {   // laces across the tongue
      const tc = 0.36 + i * 0.05;
      det.add(new THREE.Mesh(bootPatch(tc - 0.0075, tc + 0.0075, (t, k) => T - 0.42 + 0.84 * k, lift(0.0042), mirror, 2, 8), laceMat));
    }
    // the flashes, both sides: angle a goes up the side (0 = sole, T = top); t along the boot (0 = toe, 1 = heel)
    for (const sd of [0, 1]) {
      const side = (a) => (sd === 0 ? a : Math.PI - a);
      // a deep green band low down, from the midfoot to the heel (wider at the back)
      det.add(new THREE.Mesh(surfPatch((u, v) => { const t = 0.24 + 0.7 * u; return [t, side(0.07 + (0.05 + 0.3 * u * u) * v)]; }, 0.0016, mirror, 28, 3), inkMat));
      // big bright green flashes sweeping back and up: pointed at the front, wide at the back (kept below the collar)
      for (const [t0, t1, a0, a1, w0, w1] of [[0.18, 0.86, 0.3, 0.52, 0.02, 0.38], [0.34, 0.66, 0.82, 1.0, 0.02, 0.2], [0.5, 0.82, 0.62, 0.74, 0.02, 0.14]]) {
        det.add(new THREE.Mesh(surfPatch((u, v) => {
          const t = t0 + (t1 - t0) * u, f = u * u * (3 - 2 * u), a = a0 + (a1 - a0) * f;
          return [t, side(a + (v - 0.5) * (w0 + (w1 - w0) * Math.pow(u, 0.8)))];
        }, 0.0024, mirror, 30, 4), flashMat));
      }
    }
    // the crest on both sides of the knit collar, near the back
    const crestMat = new THREE.MeshStandardMaterial({ map: viperCrest(), transparent: true, alphaTest: 0.4, roughness: 0.5 });
    for (const sx of [-1, 1]) {
      const crest = new THREE.Mesh(new THREE.PlaneGeometry(0.024, 0.024), crestMat), ang = 0.35, rH = C.rb + (C.rt - C.rb) * 0.42;   // (a little round toward the back)
      crest.position.set(sx * Math.cos(ang) * (rH * C.sx + 0.004), CHT * 0.42, Math.sin(ang) * (rH * C.sz + 0.004));
      crest.rotation.y = sx * (Math.PI / 2 - ang * 0.9); cg.add(crest);
    }
  } else if (shape === 'blaze') {
    // (2.0) BLAZE: laced speed boot — a knit tongue in the sock's colour with six laces across it, flame slashes
    // (black + a bright flash colour) streaking back over the heel on both sides, a dark stripe up the back
    // of the tall sock collar, and bladed studs. No logos.
    laceMat = new THREE.MeshStandardMaterial({ color: 0xf1f2f4, roughness: 0.7, side: THREE.DoubleSide });
    tongueMat = new THREE.MeshStandardMaterial({ color: 0xd6d8dd, roughness: 0.85, side: THREE.DoubleSide });
    flashMat = new THREE.MeshStandardMaterial({ color: 0xe11d2a, roughness: 0.4, envMapIntensity: 0.5, side: THREE.DoubleSide });
    inkMat = new THREE.MeshStandardMaterial({ color: 0x0b0b10, roughness: 0.45, envMapIntensity: 0.4, side: THREE.DoubleSide });
    // the smooth upper bulges up a little where it blends into the collar: measure how high its top really is,
    // so the tongue and laces sit right on it
    const fld = bootField({ w: PROF.w, h: PROF.h, len: BOOT_LEN, mirror, curl: (t) => insideCurl(t) * 0.7, collar: C });
    const topAt = (t) => { const z = -BOOT_LEN / 2 + t * BOOT_LEN; let lo = 0, hi = 0.2; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (fld(0, m, z) < 0) lo = m; else hi = m; } return lo; };
    const lift = (extra) => (t) => Math.min(0.009, Math.max(0, topAt(t) - PROF.h(t))) + extra;   // (the laces stop where the collar starts)
    det.add(new THREE.Mesh(bootPatch(0.35, 0.635, (t, k) => T - 0.34 + 0.68 * k, lift(0.0018), mirror, 20, 6), tongueMat));
    for (let i = 0; i < 6; i++) {   // laces, a little rounded (cord), across the tongue
      const tc = 0.375 + i * 0.047;
      det.add(new THREE.Mesh(bootPatch(tc - 0.0075, tc + 0.0075, (t, k) => T - 0.42 + 0.84 * k, lift(0.0042), mirror, 2, 8), laceMat));
    }
    // heel flames: slanted slashes rising from the lower midfoot to the top of the heel, alternating colours
    for (const sd of [0, 1]) for (let i = 0; i < 9; i++) {
      const ts = 0.5 + i * 0.04, a0 = 0.06 + 0.05 * (i % 3), len = 0.995 - ts;
      det.add(new THREE.Mesh(bootPatch(ts, 0.995, (t, k) => {
        const f = (t - ts) / len, a = a0 + f * (1.05 - a0) * (0.62 + 0.05 * (i % 4)) + (k - 0.5) * (0.05 + 0.3 * f) * (1 - f * 0.35);
        return sd === 0 ? a : Math.PI - a;
      }, 0.0028 + 0.0003 * i, mirror, 22, 3), i % 2 ? inkMat : flashMat));
    }
    // a dark stripe up the back of the collar (the top is rounded off, no rim)
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.009, CHT * 0.78, 0.004), inkMat);   // (2.0: stops below the rounded top)
    stripe.position.set(0, CHT * 0.4, CR * C.sz + 0.0035); cg.add(stripe);
  } else {
    // (1.0) FLOW BOOT: rounder and fuller, laceless — the front in the boot's colour, a FROSTED (light) heel
    // and collar with a slanted edge, a wide band over the midfoot, and a short knit collar
    frostMat = upperMat;   // (the frosted heel is a fade in the upper's own material now)
    const rim = new THREE.Mesh(ringG(0.0034), accentMat); rim.position.y = CHT; cg.add(rim);
    // a heel strap down the back (in the boot's deep shade), like the reference
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.05, 0.005), darkMat);
    strap.position.set(0, CHT - 0.016, CR * C.sz + 0.003); strap.rotation.x = -0.05; cg.add(strap);
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.0075, 0.0026, 4, 10, Math.PI), darkMat);
    loop.position.set(0, CHT + 0.004, CR * C.sz + 0.003); cg.add(loop);
    plateMat.map = knurlTexture(); plateMat.roughness = 0.75;
  }

  // gold studs (1.0: Knit = more, angled blades · Flow = round studs)
  const STUDS = shape === 'knit' || shape === 'blaze' || shape === 'edge' || shape === 'viper'
    ? [[-0.026, -0.105, 2], [0.026, -0.105, -2], [-0.032, -0.06, 2], [0.032, -0.06, -2], [-0.03, -0.015, 2], [0.03, -0.015, -2], [0, -0.085, 0], [-0.022, 0.085, 0], [0.022, 0.085, 0]]
    : shape === 'flow'
      ? [[-0.025, -0.1, 1], [0.025, -0.1, 1], [-0.031, -0.05, 1], [0.031, -0.05, 1], [0, -0.075, 1], [0, -0.025, 1], [-0.022, 0.085, 1], [0.022, 0.085, 1]]
      : [[-0.024, -0.1, 0], [0.024, -0.1, 0], [-0.03, -0.04, 0], [0.03, -0.04, 0], [0, -0.07, 0], [-0.022, 0.085, 1], [0.022, 0.085, 1]];
  for (const [sx, sz, kind] of STUDS) {
    const st = kind === 1
      ? new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.013, 8), studMat)
      : new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.013, kind ? 0.018 : 0.022), studMat);
    st.position.set(sx * mirror, y0 - 0.005, sz); if (kind === 2 || kind === -2) st.rotation.y = 0.35 * Math.sign(kind) * mirror; body.add(st);
  }

  // bigger boot overall, centred on the collider (scaled around the middle of the foot)
  body.scale.setScalar(BOOT_SCALE);
  mergeByMaterial(body);   // (0.8) ~25 pieces → 6 meshes: your boots are always in view, so this matters

  const glow = new THREE.Mesh(
    new THREE.RingGeometry(0.16, 0.2, 24),
    new THREE.MeshBasicMaterial({ color: 0xffa500, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })
  );
  glow.rotation.x = -Math.PI / 2; glow.position.y = y0 + 0.01; glow.visible = false;
  grp.add(body);
  grp.userData.body = body; grp.userData.glow = glow; grp.userData.upperMat = upperMat;
  grp.userData.accentMat = accentMat; grp.userData.darkMat = darkMat; grp.userData.plateMat = plateMat;
  grp.userData.studMat = studMat; grp.userData.laceMat = laceMat; grp.userData.collarMat = collarMat;
  grp.userData.frostMat = frostMat; grp.userData.shape = shape;
  grp.userData.tongueMat = tongueMat; grp.userData.flashMat = flashMat; grp.userData.inkMat = inkMat;   // (2.0) Blaze
  return grp;
}
// (1.0) free a boot's pieces when it's swapped for another shape
export function disposeBoot(grp) {
  const seen = new Set();
  grp.traverse((o) => {
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();   // (the smooth upper is shared by every boot of that shape)
    for (const m of [].concat(o.material || [])) { if (!seen.has(m)) { seen.add(m); if (m.map && m.map !== grp.userData.upperMat.map && !m.map.userData.shared) m.map.dispose(); m.dispose(); } }
  });
  const u = grp.userData;
  if (u.upperMat.map) u.upperMat.map.dispose();
  if (u.upperMat.bumpMap) u.upperMat.bumpMap = null;   // (shared knit picture — kept)
  if (u.glow) { u.glow.geometry.dispose(); u.glow.material.dispose(); }
}
// (1.0) fine diagonal knit ribs (made once, shared by every Knit boot)
let KNIT_BUMP = null;
function knitBump() {
  if (KNIT_BUMP) return KNIT_BUMP;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  g.strokeStyle = '#d0d0d0'; g.lineWidth = 3;
  for (let i = -S; i < S * 2; i += 10) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + S * 0.6, S); g.stroke(); }
  g.strokeStyle = '#3a3a3a'; g.lineWidth = 2;
  for (let i = -S + 5; i < S * 2; i += 10) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + S * 0.6, S); g.stroke(); }
  KNIT_BUMP = new THREE.CanvasTexture(c); KNIT_BUMP.wrapS = KNIT_BUMP.wrapT = THREE.RepeatWrapping; KNIT_BUMP.repeat.set(2, 2);
  return KNIT_BUMP;
}
// (1.0) a patch from a SLANTED edge (t = tStart(angle)) back to the heel, all the way round the boot
function bootPatchSlant(tStart, off, mirror, nt = 16, na = 20) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= na; j++) {
    const a = 0.02 + (Math.PI - 0.04) * j / na, t0 = tStart(a);
    for (let i = 0; i <= nt; i++) { const t = t0 + (1 - t0) * i / nt; pos.push(...bootSurf(t, a, off, mirror)); uv.push(j / na, i / nt); }
  }
  const row = nt + 1;
  for (let j = 0; j < na; j++) for (let i = 0; i < nt; i++) {
    const p = j * row + i, q = p + row;
    idx.push(p, q, p + 1, p + 1, q, q + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals(); shadeBoot(geo);
  return geo;
}
