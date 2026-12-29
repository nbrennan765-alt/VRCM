// ============================================================
// fullreplay.js — (2.0) FULL GAME REPLAYS
//   While you play a match (career / offline) or an online game, the whole game is remembered,
//   15 times a second, for up to 30 minutes: the ball, every player (AI players, the referees,
//   other online players and their own balls) and YOU (your head and boots, so you can see
//   yourself like other players do).
//   Then you can watch it back as a FREE CAMERA: fly anywhere round the pitch, pause, play at
//   2× speed to find the moment, jump back 10 seconds, and go back to normal speed for the clip.
//   It only stores numbers (no video), and the recording costs almost nothing per frame.
// ============================================================
import * as THREE from 'three';
import { RemotePlayer, PRACTICE_KIT } from './remote.js';

export const FR_HZ = 15;
const CH = 900;                        // frames per memory chunk (1 minute)
const KEEP = FR_HZ * 60 * 30;          // keep the last 30 minutes
const ACT = 15;                        // per AI player / official: x y z · rx ry rz · visible · hips, knees, arms (8)
const POSE = 29;                       // per person: visible · head xyz · head quat · facing · left boot xyz+quat · right boot xyz+quat · height · (2.0) celebration: amount, sleeves ×2, lean, bank
const CORE = 10;                       // ball xyz + quat · match minute · score
const XB = 8;                          // a player's own ball: visible · xyz · quat

const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
const lerp = (a, b, k) => a + (b - a) * k;
const lerpAng = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; };

// numbers for one kind of thing, kept in 1-minute chunks (old chunks are dropped after 30 minutes)
class Track {
  constructor(per) { this.per = per; this.chunks = new Map(); }
  at(f, make = false) {
    const c = Math.floor(f / CH);
    let a = this.chunks.get(c);
    if (!a) { if (!make) return null; a = new Float32Array(CH * this.per); this.chunks.set(c, a); }
    return [a, (f - c * CH) * this.per];
  }
  drop(f0) { const c0 = Math.floor(f0 / CH); for (const k of [...this.chunks.keys()]) if (k < c0) this.chunks.delete(k); }
}

// the moving people of an offline match: the 21 AI players, then the referee and his assistants
export function matchActors(m) {
  const out = m.players.filter((p) => !p.late).map((p) => p.mesh);
  if (m.ref && m.ref.all) for (const o of m.ref.all) out.push(o.mesh);
  if (m.ref && m.ref.fourth) out.push(m.ref.fourth.mesh);
  for (const p of m.players) if (p.late) out.push(p.mesh);   // (2.0) the sub who came on for you: last, so nobody else's numbers move
  return out;
}
function writeActor(A, o, m) {
  A[o] = m.position.x; A[o + 1] = m.position.y; A[o + 2] = m.position.z;
  A[o + 3] = m.rotation.x; A[o + 4] = m.rotation.y; A[o + 5] = m.rotation.z; A[o + 6] = m.visible ? 1 : 0;
  const U = m.userData;
  if (U && U.legs && U.arms) {
    A[o + 7] = U.legs[0].hip.rotation.x; A[o + 8] = U.legs[1].hip.rotation.x; A[o + 9] = U.legs[0].knee.rotation.x; A[o + 10] = U.legs[1].knee.rotation.x;
    A[o + 11] = U.arms[0].rotation.x; A[o + 12] = U.arms[1].rotation.x; A[o + 13] = U.arms[0].rotation.z; A[o + 14] = U.arms[1].rotation.z;
  }
}
function readActor(A, oa, B, ob, k, m) {
  m.position.set(lerp(A[oa], B[ob], k), lerp(A[oa + 1], B[ob + 1], k), lerp(A[oa + 2], B[ob + 2], k));
  m.rotation.x = lerp(A[oa + 3], B[ob + 3], k); m.rotation.y = lerpAng(A[oa + 4], B[ob + 4], k); m.rotation.z = lerp(A[oa + 5], B[ob + 5], k);
  m.visible = (k < 0.5 ? A[oa + 6] : B[ob + 6]) > 0.5;
  const U = m.userData;
  if (U && U.legs && U.arms) {
    U.legs[0].hip.rotation.x = lerp(A[oa + 7], B[ob + 7], k); U.legs[1].hip.rotation.x = lerp(A[oa + 8], B[ob + 8], k);
    U.legs[0].knee.rotation.x = lerp(A[oa + 9], B[ob + 9], k); U.legs[1].knee.rotation.x = lerp(A[oa + 10], B[ob + 10], k);
    U.arms[0].rotation.x = lerp(A[oa + 11], B[ob + 11], k); U.arms[1].rotation.x = lerp(A[oa + 12], B[ob + 12], k);
    U.arms[0].rotation.z = lerp(A[oa + 13], B[ob + 13], k); U.arms[1].rotation.z = lerp(A[oa + 14], B[ob + 14], k);
  }
}
// a person's pose: { h: Vector3, q: Quaternion, y, l: { p, q }, r: { p, q }, s }
function writePose(A, o, P) {
  A[o] = 1;
  A[o + 1] = P.h.x; A[o + 2] = P.h.y; A[o + 3] = P.h.z;
  A[o + 4] = P.q.x; A[o + 5] = P.q.y; A[o + 6] = P.q.z; A[o + 7] = P.q.w; A[o + 8] = P.y;
  let k = o + 9;
  for (const s of ['l', 'r']) {
    const b = P[s]; A[k] = b.p.x; A[k + 1] = b.p.y; A[k + 2] = b.p.z; A[k + 3] = b.q.x; A[k + 4] = b.q.y; A[k + 5] = b.q.z; A[k + 6] = b.q.w; k += 7;
  }
  A[o + 23] = P.s || 1.6;
  A[o + 24] = P.c || 0; A[o + 25] = P.sl ?? 0.36; A[o + 26] = P.sx || 0; A[o + 27] = P.bp || 0; A[o + 28] = P.br || 0;
}
function readPose(A, oa, B, ob, k, P) {
  const va = A[oa] > 0.5, vb = B[ob] > 0.5;
  if (!va && !vb) return false;
  if (!va) { A = B; oa = ob; k = 0; } else if (!vb) { B = A; ob = oa; k = 0; }
  P.h.set(lerp(A[oa + 1], B[ob + 1], k), lerp(A[oa + 2], B[ob + 2], k), lerp(A[oa + 3], B[ob + 3], k));
  P.q.set(A[oa + 4], A[oa + 5], A[oa + 6], A[oa + 7]).slerp(qb.set(B[ob + 4], B[ob + 5], B[ob + 6], B[ob + 7]), k);
  P.y = lerpAng(A[oa + 8], B[ob + 8], k);
  let i = 9;
  for (const s of ['l', 'r']) {
    const b = P[s];
    b.p.set(lerp(A[oa + i], B[ob + i], k), lerp(A[oa + i + 1], B[ob + i + 1], k), lerp(A[oa + i + 2], B[ob + i + 2], k));
    b.q.set(A[oa + i + 3], A[oa + i + 4], A[oa + i + 5], A[oa + i + 6]).slerp(qb.set(B[ob + i + 3], B[ob + i + 4], B[ob + i + 5], B[ob + i + 6]), k);
    i += 7;
  }
  P.s = B[ob + 23] || 1.6;
  P.c = Math.max(A[oa + 24], B[ob + 24]); P.sl = lerp(A[oa + 25], B[ob + 25], k) || 0.36; P.sx = lerp(A[oa + 26], B[ob + 26], k);
  P.bp = lerp(A[oa + 27], B[ob + 27], k); P.br = lerp(A[oa + 28], B[ob + 28], k);
  return true;
}

export class FullReplay {
  // h: { scene, newBall(style) → Ball, mainBallMat() → material }
  constructor(h) { this.h = h; this.rec = null; this.kept = null; this.acc = 0; this.v = null; }
  get active() { return !!this.v; }
  get length() { return this.rec ? (this.rec.n - this.rec.f0) / FR_HZ : 0; }

  // ---------------- RECORDING ----------------
  // S: { key, mapId, ball, match?, names?, minute?, score?, me: pose, meLook, meKit, remotes?: Map id → RemotePlayer, xb?: Map id → { ball, style } }
  record(dt, S) {
    if (this.v || !S) { this.acc = 0; return; }
    let R = this.rec;
    if (!R || R.key !== S.key) R = this.begin(S);
    this.acc += dt;
    if (this.acc < 1 / FR_HZ && R.n > 0) return;
    this.acc = Math.min(Math.max(0, this.acc - 1 / FR_HZ), 1 / FR_HZ);
    const f = R.n++;
    R.meLook = S.meLook || R.meLook; R.meKit = S.meKit || R.meKit;
    let [A, o] = R.core.at(f, true);
    const b = S.ball, q = b.mesh.quaternion;
    A[o] = b.pos.x; A[o + 1] = b.pos.y; A[o + 2] = b.pos.z; A[o + 3] = q.x; A[o + 4] = q.y; A[o + 5] = q.z; A[o + 6] = q.w;
    A[o + 7] = S.minute || 0; A[o + 8] = S.score ? S.score[0] : -1; A[o + 9] = S.score ? S.score[1] : -1;
    [A, o] = R.me.at(f, true); if (S.me) writePose(A, o, S.me); else A[o] = 0;   // (2.0: no you = you came off and are watching)
    if (R.ai && S.match) {
      const acts = matchActors(S.match);
      [A, o] = R.ai.at(f, true);
      for (let i = 0; i < R.nAct && i < acts.length; i++) writeActor(A, o + i * ACT, acts[i]);
    }
    if (S.remotes) for (const [id, r] of S.remotes) {
      if (!r.body || !r.group.visible) continue;
      let T = R.rem.get(id);
      if (!T) { T = { track: new Track(POSE), look: null, kit: null }; R.rem.set(id, T); }
      if (r.lookArgs) { T.look = r.lookArgs[0]; T.kit = r.lookArgs[1]; }
      [A, o] = T.track.at(f, true); writePose(A, o, r.pose);
    }
    if (S.xb) for (const [id, X] of S.xb) {
      let T = R.xb.get(id);
      if (!T) { T = { track: new Track(XB), style: X.style }; R.xb.set(id, T); }
      const m = X.ball.mesh, xq = m.quaternion;
      [A, o] = T.track.at(f, true);
      A[o] = m.visible ? 1 : 0; A[o + 1] = X.ball.pos.x; A[o + 2] = X.ball.pos.y; A[o + 3] = X.ball.pos.z;
      A[o + 4] = xq.x; A[o + 5] = xq.y; A[o + 6] = xq.z; A[o + 7] = xq.w;
    }
    if (R.n - R.f0 > KEEP) {
      R.f0 = R.n - KEEP;
      for (const t of this.tracks(R)) t.drop(R.f0);
    }
  }
  tracks(R) { return [R.core, R.me, ...(R.ai ? [R.ai] : []), ...[...R.rem.values()].map((T) => T.track), ...[...R.xb.values()].map((T) => T.track)]; }
  begin(S) {
    this.dropKept();
    const R = { key: S.key, mapId: S.mapId, f0: 0, n: 0, names: S.names || null, match: S.match || null, nAct: 0, ai: null,
      core: new Track(CORE), me: new Track(POSE), meLook: S.meLook, meKit: S.meKit, rem: new Map(), xb: new Map() };
    if (S.match) { R.nAct = matchActors(S.match).length + (S.match.youOff ? 0 : 1); R.ai = new Track(R.nAct * ACT); }   // (+1: room for a sub who comes on for you)
    this.acc = 0;
    return (this.rec = R);
  }
  // a match has ended (or you quit it): keep its players (hidden) so its replay can still be watched
  keepMatch(m) {
    if (!this.rec || this.rec.match !== m || !m) return false;
    if (this.kept && this.kept !== m) this.kept.dispose();
    m.park ? m.park() : this.h.scene.remove(m.group);
    this.kept = m;
    return true;
  }
  dropKept() { if (this.kept) { if (this.v && this.v.m === this.kept) this.stop(); this.kept.dispose(); this.kept = null; } }
  // can the last game be watched here? (the same pitch, and its players still exist)
  canWatch(mapId, liveMatch) {
    const R = this.rec;
    return !!R && R.n - R.f0 >= FR_HZ * 3 && R.mapId === mapId && (!R.ai || R.match === liveMatch || R.match === this.kept);
  }

  // ---------------- WATCHING ----------------
  start(liveMatch) {
    const R = this.rec, h = this.h;
    if (!R || this.v) return false;
    const m = R.ai ? R.match : null, kept = !!m && m === this.kept;
    const V = this.v = { t: R.f0, playing: true, speed: 1, m, kept, saved: null, hidden: [] };
    if (m) {
      // the match's own players act it out (a live match is frozen while you watch; everything goes back after)
      const acts = matchActors(m);
      if (!kept) { V.saved = new Float32Array(acts.length * ACT); acts.forEach((a, i) => writeActor(V.saved, i * ACT, a)); }
      else h.scene.add(m.group);
      for (const o of m.leaving || []) if (o.p && o.p.mesh && o.p.mesh.visible) { o.p.mesh.visible = false; V.hidden.push(o.p.mesh); }
    }
    V.ball = h.newBall(null, h.mainBallMat());
    V.me = new RemotePlayer(h.scene, 'replay-you');
    V.me.setLook(R.meLook || {}, R.meKit || PRACTICE_KIT);
    V.rem = new Map();
    for (const [id, T] of R.rem) {
      const p = new RemotePlayer(h.scene, id);
      p.setLook(T.look || {}, T.kit || PRACTICE_KIT);
      V.rem.set(id, p);
    }
    V.xb = new Map();
    for (const [id, T] of R.xb) V.xb.set(id, h.newBall(T.style));
    this.apply(V.t);
    return true;
  }
  get time() { const R = this.rec, V = this.v; return R && V ? (V.t - R.f0) / FR_HZ : 0; }
  get playing() { return !!(this.v && this.v.playing); }
  get speed() { return this.v ? this.v.speed : 1; }
  toggle() { const V = this.v; if (!V) return; if (!V.playing && V.t >= this.rec.n - 1.01) V.t = this.rec.f0; V.playing = !V.playing; }
  setSpeed(s) { if (this.v) this.v.speed = s; }
  seek(secs) { const R = this.rec, V = this.v; if (!V) return; V.t = THREE.MathUtils.clamp(R.f0 + secs * FR_HZ, R.f0, R.n - 1); this.apply(V.t); }
  skip(secs) { this.seek(this.time + secs); }
  seekFrac(fr) { this.seek(fr * this.length); }
  // every frame while watching
  step(dt) {
    const R = this.rec, V = this.v; if (!V) return;
    if (V.playing) {
      V.t += dt * FR_HZ * V.speed;
      if (V.t >= R.n - 1) { V.t = R.n - 1; V.playing = false; }
    }
    this.apply(V.t);
  }
  apply(t) {
    const R = this.rec, V = this.v;
    const a = Math.max(R.f0, Math.min(R.n - 1, Math.floor(t))), b = Math.min(a + 1, R.n - 1), k = b > a ? t - a : 0;
    // the ball
    let [A, oa] = R.core.at(a), [B, ob] = R.core.at(b);
    const ball = V.ball;
    ball.pos.set(lerp(A[oa], B[ob], k), lerp(A[oa + 1], B[ob + 1], k), lerp(A[oa + 2], B[ob + 2], k));
    ball.mesh.quaternion.copy(qa.set(A[oa + 3], A[oa + 4], A[oa + 5], A[oa + 6]).slerp(qb.set(B[ob + 3], B[ob + 4], B[ob + 5], B[ob + 6]), k));
    ball.sync();
    V.minute = A[oa + 7]; V.score = A[oa + 8] >= 0 ? [A[oa + 8], A[oa + 9]] : null;
    // the AI players and referees
    if (V.m && R.ai) {
      const acts = matchActors(V.m);
      [A, oa] = R.ai.at(a); [B, ob] = R.ai.at(b);
      for (let i = 0; i < R.nAct && i < acts.length; i++) readActor(A, oa + i * ACT, B, ob + i * ACT, k, acts[i]);
      V.m.drawShadows && V.m.drawShadows();
    }
    // you, and the other online players
    const person = (track, p) => {
      const sa = track.at(a), sb = track.at(b);
      const on = !!(sa && sb) && readPose(sa[0], sa[1], sb[0], sb[1], k, p.pose);
      if (on && p.body) { p.group.visible = true; p.apply(); } else p.group.visible = false;
    };
    person(R.me, V.me);
    for (const [id, T] of R.rem) { const p = V.rem.get(id); if (p) person(T.track, p); }
    for (const [id, T] of R.xb) {
      const xb = V.xb.get(id); if (!xb) continue;
      const sa = T.track.at(a), sb = T.track.at(b);
      const on = !!(sa && sb) && sa[0][sa[1]] > 0.5;
      xb.mesh.visible = on; for (const sh of xb.shadows) sh.visible = on;
      if (!on) continue;
      const [X, ox] = sa, [Y, oy] = sb;
      xb.pos.set(lerp(X[ox + 1], Y[oy + 1], k), lerp(X[ox + 2], Y[oy + 2], k), lerp(X[ox + 3], Y[oy + 3], k));
      xb.mesh.quaternion.copy(qa.set(X[ox + 4], X[ox + 5], X[ox + 6], X[ox + 7]).slerp(qb.set(Y[oy + 4], Y[oy + 5], Y[oy + 6], Y[oy + 7]), k));
      xb.sync();
    }
  }
  // the clock and score at the moment you're watching (for the HUD)
  line() {
    const V = this.v, R = this.rec; if (!V) return '';
    const mm = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const sc = V.score && R.names ? ` · ${R.names[0]} ${V.score[0]} – ${V.score[1]} ${R.names[1]} ${Math.round(V.minute)}'` : '';
    return `REPLAY ${mm(this.time)} / ${mm(this.length)}${V.playing ? '' : ' · PAUSED'}${V.speed !== 1 ? ` · ${V.speed}×` : ''}${sc}`;
  }
  // back to the game: everything (and everyone) goes back to how it was
  stop() {
    const V = this.v; if (!V) return;
    if (V.m) {
      const acts = matchActors(V.m);
      if (V.saved) acts.forEach((a, i) => i * ACT < V.saved.length && readActor(V.saved, i * ACT, V.saved, i * ACT, 0, a));
      if (V.kept) this.h.scene.remove(V.m.group);
      else V.m.drawShadows && V.m.drawShadows();
    }
    for (const o of V.hidden) o.visible = true;
    V.ball.dispose();
    V.me.dispose();
    for (const p of V.rem.values()) p.dispose();
    for (const b of V.xb.values()) b.dispose();
    this.v = null;
  }
}
