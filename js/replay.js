// ============================================================
// replay.js — (0.9) GOAL REPLAYS
//   During a match we remember where everything is, 30 times a second, for the last 8 seconds:
//   the ball, every player (position, facing, lean, legs and arms) and your boots.
//   After a goal (once the celebration has started) the last few seconds play again in SLOW
//   MOTION, right there on the pitch around you: the real players and ball move back through
//   what happened, and your boots show as see-through "ghosts". Nothing extra is drawn (no
//   second camera), so it costs no frames. Then everyone goes back to where they were.
// ============================================================
import * as THREE from 'three';

const HZ = 30, SECS = 8, N = HZ * SECS;
const PER = 17;   // floats per player
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
const lerp = (a, b, f) => a + (b - a) * f;
const lerpAng = (a, b, f) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * f; };

export class Replay {
  constructor() { this.buf = null; this.count = 0; this.acc = 0; this.play = null; this.ghosts = null; }
  get playing() { return !!this.play; }
  layout(match) { return 7 + match.players.length * PER + 14; }
  // write the state of the match into slot o of array b
  write(b, o, match, ball, feet) {
    b[o] = ball.pos.x; b[o + 1] = ball.pos.y; b[o + 2] = ball.pos.z;
    const q = ball.mesh.quaternion; b[o + 3] = q.x; b[o + 4] = q.y; b[o + 5] = q.z; b[o + 6] = q.w;
    let k = o + 7;
    for (const p of match.players) {
      const m = p.mesh, U = m.userData;
      b[k] = m.position.x; b[k + 1] = m.position.y; b[k + 2] = m.position.z;
      b[k + 3] = m.rotation.x; b[k + 4] = m.rotation.y; b[k + 5] = m.rotation.z; b[k + 6] = m.visible ? 1 : 0;
      b[k + 7] = U.legs[0].hip.rotation.x; b[k + 8] = U.legs[1].hip.rotation.x; b[k + 9] = U.legs[0].knee.rotation.x; b[k + 10] = U.legs[1].knee.rotation.x;
      b[k + 11] = U.arms[0].rotation.x; b[k + 12] = U.arms[1].rotation.x; b[k + 13] = U.arms[0].rotation.z; b[k + 14] = U.arms[1].rotation.z;
      b[k + 15] = p.pos.x; b[k + 16] = p.pos.z;
      k += PER;
    }
    for (const side of ['left', 'right']) {
      const m = feet[side].mesh;
      b[k] = m.position.x; b[k + 1] = m.position.y; b[k + 2] = m.position.z;
      b[k + 3] = m.quaternion.x; b[k + 4] = m.quaternion.y; b[k + 5] = m.quaternion.z; b[k + 6] = m.quaternion.w;
      k += 7;
    }
  }
  // every frame of a match (not while a replay is playing)
  record(dt, match, ball, feet) {
    if (this.play) return;
    const L = this.layout(match);
    if (!this.buf || this.L !== L) { this.L = L; this.buf = new Float32Array(N * L); this.count = 0; }
    this.acc += dt;
    if (this.acc < 1 / HZ && this.count > 0) return;
    this.acc = Math.min(this.acc - 1 / HZ, 1 / HZ);
    this.write(this.buf, (this.count % N) * L, match, ball, feet);
    this.count++;
  }
  // a goal: remember when (the replay shows a few seconds before it, and a moment after)
  mark() { this.goalAt = this.count; }
  // start the slow-motion replay: `before` seconds before the goal to `after` seconds after it
  start(match, ball, feet, scene, before = 3.4, after = 0.9, speed = 0.5) {
    if (!this.buf || this.goalAt == null) return false;
    const first = Math.max(this.count - N + 1, this.goalAt - Math.round(before * HZ), 0);
    const last = Math.min(this.count - 1, this.goalAt + Math.round(after * HZ));
    if (last - first < HZ) return false;
    this.saved = new Float32Array(this.L); this.write(this.saved, 0, match, ball, feet);   // to put everything back afterwards
    this.play = { first, last, t: 0, speed, match, ball, feet };
    this.ghostFeet(feet, scene, true);
    this.apply(first, first, 0);
    return true;
  }
  // see-through copies of your boots, to show your part in the goal
  ghostFeet(feet, scene, on) {
    if (on && !this.ghosts) {
      this.ghosts = ['left', 'right'].map((side) => {
        const src = feet[side].mesh, ud = src.userData;
        src.userData = {};                           // (don't copy the boot's links to other objects)
        const g = src.clone(true);
        src.userData = ud;
        g.traverse((o) => {
          if (o.material) { o.material = (Array.isArray(o.material) ? o.material : [o.material]).map((mm) => { const c = mm.clone(); c.transparent = true; c.opacity = 0.55; c.depthWrite = false; return c; }); if (o.material.length === 1) o.material = o.material[0]; }
        });
        scene.add(g); return g;
      });
    }
    if (this.ghosts) for (const g of this.ghosts) g.visible = on;
  }
  // put everything where it was at frame a (blended toward frame b by f)
  apply(a, b2, f, arr = null) {
    const P = this.play, B = arr || this.buf, L = this.L;
    const oa = arr ? 0 : (a % N) * L, ob = arr ? 0 : (b2 % N) * L;
    const { match, ball } = P;
    ball.pos.set(lerp(B[oa], B[ob], f), lerp(B[oa + 1], B[ob + 1], f), lerp(B[oa + 2], B[ob + 2], f));
    qa.set(B[oa + 3], B[oa + 4], B[oa + 5], B[oa + 6]); qb.set(B[ob + 3], B[ob + 4], B[ob + 5], B[ob + 6]);
    ball.mesh.quaternion.copy(qa.slerp(qb, f));
    ball.sync();
    let ka = oa + 7, kb = ob + 7;
    for (const p of match.players) {
      const m = p.mesh, U = m.userData;
      m.position.set(lerp(B[ka], B[kb], f), lerp(B[ka + 1], B[kb + 1], f), lerp(B[ka + 2], B[kb + 2], f));
      m.rotation.x = lerp(B[ka + 3], B[kb + 3], f); m.rotation.y = lerpAng(B[ka + 4], B[kb + 4], f); m.rotation.z = lerp(B[ka + 5], B[kb + 5], f);
      m.visible = (f < 0.5 ? B[ka + 6] : B[kb + 6]) > 0.5;
      U.legs[0].hip.rotation.x = lerp(B[ka + 7], B[kb + 7], f); U.legs[1].hip.rotation.x = lerp(B[ka + 8], B[kb + 8], f);
      U.legs[0].knee.rotation.x = lerp(B[ka + 9], B[kb + 9], f); U.legs[1].knee.rotation.x = lerp(B[ka + 10], B[kb + 10], f);
      U.arms[0].rotation.x = lerp(B[ka + 11], B[kb + 11], f); U.arms[1].rotation.x = lerp(B[ka + 12], B[kb + 12], f);
      U.arms[0].rotation.z = lerp(B[ka + 13], B[kb + 13], f); U.arms[1].rotation.z = lerp(B[ka + 14], B[kb + 14], f);
      p.pos.x = lerp(B[ka + 15], B[kb + 15], f); p.pos.z = lerp(B[ka + 16], B[kb + 16], f);
      ka += PER; kb += PER;
    }
    if (this.ghosts && !arr) {
      for (const g of this.ghosts) {
        g.position.set(lerp(B[ka], B[kb], f), lerp(B[ka + 1], B[kb + 1], f), lerp(B[ka + 2], B[kb + 2], f));
        qa.set(B[ka + 3], B[ka + 4], B[ka + 5], B[ka + 6]); qb.set(B[kb + 3], B[kb + 4], B[kb + 5], B[kb + 6]);
        g.quaternion.copy(qa.slerp(qb, f));
        ka += 7; kb += 7;
      }
    }
    match.drawShadows();
  }
  // each frame while it plays; returns false when it's over
  step(dt) {
    const P = this.play; if (!P) return false;
    P.t += dt * HZ * P.speed;
    const fr = P.first + P.t;
    if (fr >= P.last) { this.stop(); return false; }
    const a = Math.floor(fr);
    this.apply(a, Math.min(a + 1, P.last), fr - a);
    return true;
  }
  get progress() { const P = this.play; return P ? Math.min(1, P.t / Math.max(1, P.last - P.first)) : 0; }
  // the end (or skipped): everyone back to where they were before the replay
  stop() {
    const P = this.play; if (!P) return;
    this.apply(0, 0, 0, this.saved);
    this.ghostFeet(P.feet, null, false);
    this.play = null; this.goalAt = null;
  }
  // a new match: forget the old one
  reset() { if (this.play) this.stop(); this.count = 0; this.goalAt = null; this.acc = 0; }
}
