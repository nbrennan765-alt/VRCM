// ============================================================
// referee.js — THE REFEREE + 2 ASSISTANT REFEREES (0.5)
//
// The REFEREE runs the "diagonal": he follows play from 10+ metres away, on the opposite side
// to the assistant who is watching that half, and keeps out of the way of the ball and the players
// (but if the ball does hit him it bounces off him, like in real football).
// He blows the whistle with his hand at his mouth and signals every decision with his arm:
//   foul → points the way the free kick goes · penalty → points to the spot
//   offside → arm straight up · throw-in / corner / goal kick → points to it
//   goal → points back to the centre circle · half-time / full-time → arm up
//   free kicks near goal: he sprays the VANISHING SPRAY (ball spot + the wall line, 9.15 m)
//   CARDS: runs to the player and holds up a yellow or red card (2 yellows = red = sent off)
// The two ASSISTANTS run along the touchlines, level with the offside line (the 2nd-last
// defender), one for each half. They raise the flag for offside and point it for throw-ins,
// corners and goal kicks on their side.
// Kits: the referees wear the colour that clashes least with both teams and both keepers.
// ============================================================
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const REF_KITS = [
  { shirt: '#17191f', shorts: '#17191f', socks: '#17191f', trim: '#d1d5db', pattern: 'plain' },   // black
  { shirt: '#e11d48', shorts: '#17191f', socks: '#17191f', trim: '#17191f', pattern: 'plain' },   // red
  { shirt: '#38bdf8', shorts: '#17191f', socks: '#17191f', trim: '#17191f', pattern: 'plain' },   // light blue
  { shirt: '#7c3aed', shorts: '#17191f', socks: '#17191f', trim: '#e5e7eb', pattern: 'plain' },   // purple
  { shirt: '#f97316', shorts: '#17191f', socks: '#17191f', trim: '#17191f', pattern: 'plain' },   // orange
];
// fictional referees
const NAMES = ['K. Osei', 'R. Calloway', 'D. Ferris', 'P. Whitmore', 'L. Marston', 'T. Quigley', 'A. Lindqvist', 'C. Brannigan', 'M. Adeyemi', 'J. Corrigan', 'S. Varga', 'E. Holloway'];

const cd = (a, b) => { const A = new THREE.Color(a), B = new THREE.Color(b); return Math.hypot(A.r - B.r, A.g - B.g, A.b - B.b); };
export function pickRefKit(avoid) {
  let best = REF_KITS[0], bs = -1;
  for (const k of REF_KITS) { const s = Math.min(...avoid.map((c) => cd(k.shirt, c))); if (s > bs) { bs = s; best = k; } }
  return best;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

// one official: a player model in the referee kit that can walk, run and signal
class Official {
  constructor(H, mats, holds) {
    this.mesh = H.buildPlayer(mats, 0, false, { noNumber: true, boot: 0x111111, hair: undefined });
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.cool = 0; this.jumpY = 0; this.phase = Math.random() * 6;
    const { arms } = this.mesh.userData;
    this.elbows = this.mesh.userData.elbows || arms.map((a) => a.children.find((c) => c.isGroup || c.isBone));
    this.queue = [];              // signals: [{ kind, dur, t, dir, card }]
    this.face = null;             // a point to look at (else the ball)
    if (holds) this.elbows[0].add(holds);   // whistle / flag in the RIGHT hand (arms[0] is the right arm)
  }
  // signals play one after the other
  signal(...list) { this.queue = list.map((s) => ({ t: 0, dur: 1.5, ...s })); }
  get busy() { return this.queue.length > 0; }
  // walk / jog / sprint towards a spot
  move(target, dt, others, maxSp = 6.4, track = false) {
    const dx = target.x - this.pos.x, dz = target.z - this.pos.z, d = Math.hypot(dx, dz);
    const want = d < 0.35 ? 0 : track ? Math.min(maxSp, d * 1.8) : Math.min(maxSp, d < 2.5 ? d * 1.1 : d > 14 ? maxSp : 4.2);
    _v.set(d > 0.01 ? (dx / d) * want : 0, 0, d > 0.01 ? (dz / d) * want : 0);
    this.vel.lerp(_v, Math.min(1, dt * (track ? 6 : 3.2)));
    this.pos.addScaledVector(this.vel, dt);
    // don't walk through the players (or you)
    for (const q of others) {
      if (!q) continue;
      const ox = this.pos.x - q.pos.x, oz = this.pos.z - q.pos.z, od = Math.hypot(ox, oz);
      if (od < 1.4 && od > 0.01) { this.pos.x += (ox / od) * (1.4 - od) * 0.6; this.pos.z += (oz / od) * (1.4 - od) * 0.6; }
    }
  }
  // legs, facing, arms (running swing, or the current signal)
  animate(dt, look) {
    const m = this.mesh, { legs, arms, head } = m.userData, sp = Math.hypot(this.vel.x, this.vel.z);
    this.phase += sp * dt * 2;
    const swing = Math.min(1, sp / 6) * 0.75;
    legs[0].hip.rotation.x = Math.sin(this.phase) * swing; legs[1].hip.rotation.x = -Math.sin(this.phase) * swing;
    legs[0].knee.rotation.x = Math.max(0, -Math.sin(this.phase)) * swing * 1.2; legs[1].knee.rotation.x = Math.max(0, Math.sin(this.phase)) * swing * 1.2;
    // face the play; only when sprinting does he face where he is running
    const tgt = this.face || look;
    const fx = sp > 5 ? this.vel.x : tgt.x - this.pos.x, fz = sp > 5 ? this.vel.z : tgt.z - this.pos.z;
    if (Math.abs(fx) + Math.abs(fz) > 0.01) {
      let dr = Math.atan2(fx, fz) - m.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      m.rotation.y += dr * Math.min(1, dt * 7);
    }
    m.position.set(this.pos.x, 0, this.pos.z);
    head.rotation.y = 0;
    // arms: the signal at the front of the queue, else swinging
    const S = this.queue[0];
    for (const e of this.elbows) e.rotation.x = -0.35;
    arms[0].rotation.set(-Math.sin(this.phase) * swing * 0.8, 0, -0.1);
    arms[1].rotation.set(Math.sin(this.phase) * swing * 0.8, 0, 0.1);
    if (this.card) this.card.visible = false;
    if (!S) return;
    S.t += dt;
    const R = arms[0];
    if (S.kind === 'whistle') {               // right hand up to the mouth
      R.rotation.set(-1.0, 0, 0.85); this.elbows[0].rotation.x = -2.25;
    } else if (S.kind === 'up' || S.kind === 'card') {   // arm straight up (with a card in it)
      R.rotation.set(Math.PI - 0.12, 0, -0.08); this.elbows[0].rotation.x = 0;
      if (S.kind === 'card' && this.card) { this.card.visible = true; this.card.material.color.set(S.card === 'red' ? 0xdc2626 : 0xfacc15); }
    } else if (S.kind === 'point' || S.kind === 'point2') {   // arm pointing at a spot (world direction)
      const yaw = m.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
      _w.copy(S.dir).normalize();
      const lx = _w.x * c - _w.z * s, lz = _w.x * s + _w.z * c;
      R.rotation.set(Math.atan2(-lz, -_w.y), 0, Math.asin(clamp(lx, -1, 1))); this.elbows[0].rotation.x = 0;
    } else if (S.kind === 'arms') {           // full time: both arms up
      R.rotation.set(Math.PI - 0.3, 0, -0.25); arms[1].rotation.set(Math.PI - 0.3, 0, 0.25);
      this.elbows[0].rotation.x = this.elbows[1].rotation.x = 0;
    }
    if (S.t >= S.dur) { const done = this.queue.shift(); done.then?.(); }
  }
}

// the ADDED-TIME BOARD (0.6): a light-up board the fourth official holds over his head
function addedBoard() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.MeshBasicMaterial({ map: tex }), frame = new THREE.MeshLambertMaterial({ color: 0x1f2937 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.05), [frame, frame, frame, frame, face, face]);
  board.draw = (n) => {
    const g = c.getContext('2d');
    g.fillStyle = '#050505'; g.fillRect(0, 0, 256, 160);
    g.fillStyle = '#e5e7eb'; g.font = '800 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('ADDED TIME', 128, 22);
    g.fillStyle = '#22c55e'; g.shadowColor = '#22c55e'; g.shadowBlur = 16; g.font = '900 104px monospace';
    g.fillText(`+${n}`, 128, 96); g.shadowBlur = 0;
    tex.needsUpdate = true;
  };
  // SUBSTITUTIONS (0.7): the player coming off in red, the one coming on in green
  board.drawSub = (off, on) => {
    const g = c.getContext('2d');
    g.fillStyle = '#050505'; g.fillRect(0, 0, 256, 160);
    g.font = '800 20px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#fca5a5'; g.fillText('OFF', 66, 20); g.fillStyle = '#86efac'; g.fillText('ON', 190, 20);
    g.fillStyle = '#374151'; g.fillRect(127, 30, 2, 118);
    g.font = '900 90px monospace';
    g.fillStyle = '#ef4444'; g.shadowColor = '#ef4444'; g.shadowBlur = 16; g.fillText(String(off), 66, 96);
    g.fillStyle = '#22c55e'; g.shadowColor = '#22c55e'; g.fillText(String(on), 190, 96); g.shadowBlur = 0;
    tex.needsUpdate = true;
  };
  return board;
}

export class Referees {
  // H: { buildPlayer, kitMats, L, W }
  constructor(match, H, avoidColours) {
    this.m = match; this.H = H; this.L = H.L; this.W = H.W;
    this.name = NAMES[Math.floor(Math.random() * NAMES.length)];
    const kit = pickRefKit(avoidColours);
    const mats = H.kitMats(kit);
    // the referee: whistle + cards
    const whistle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.05), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3, metalness: 0.5 }));
    whistle.position.set(0, -0.33, 0.03);
    this.ref = new Official(H, mats, whistle);
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.105), new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide }));
    card.position.set(0, -0.4, 0.04); card.visible = false;
    this.ref.elbows[0].add(card); this.ref.card = card;
    // the assistants: a flag in the right hand
    this.ars = [1, -1].map((side) => {
      const a = new Official(H, mats, flag());
      a.side = side;                      // +1: +z touchline, watches the +x half · -1: -z touchline, the -x half
      a.pos.set(side * 20, 0, side * (this.W / 2 + 1.4));
      return a;
    });
    this.all = [this.ref, ...this.ars];
    for (const o of this.all) match.group.add(o.mesh);
    // the FOURTH OFFICIAL (0.6): by the halfway line, holds up the added-time board
    this.fourth = new Official(H, mats, null);
    this.fourth.pos.set(0, 0, -(this.W / 2 + 2.2));
    this.board = addedBoard(); this.board.visible = false; this.board.position.set(0, 2.36, 0.08);
    this.fourth.mesh.add(this.board);
    match.group.add(this.fourth.mesh);
    this.boardT = 0;
    this.ref.pos.set(2, 0, 11);
    this.spray = []; this.sprayKick = null;   // vanishing spray marks
    this.books = [];                      // bookings waiting: [{ p, kind, onShow, onDone, t }]
  }

  // added time: the fourth official holds up the board for a few seconds
  showAdded(n) { this.board.draw(n); this.board.visible = true; this.boardT = 9; }
  showSub(off, on) { this.board.drawSub(off, on); this.board.visible = true; this.boardT = 5; }

  // ---------- decisions (called by the match) ----------
  whistlePoint(dir, dur = 2.2) { this.ref.signal({ kind: 'whistle', dur: 0.55 }, { kind: 'point', dir, dur }); }
  onFoul(team, spot, inBox) {
    const d = this.m.dir(team);
    if (inBox) {    // penalty: points to the spot
      const ps = new THREE.Vector3(d * (this.L / 2 - 11), 0, 0);
      this.whistlePoint(ps.sub(this.ref.pos).setY(-Math.max(4, ps.length()) * 0.45), 2.6);
    } else this.whistlePoint(new THREE.Vector3(d, 0.12, 0));      // free kick: the way it goes
  }
  onOffside(spot) {
    this.ref.signal({ kind: 'whistle', dur: 0.55 }, { kind: 'up', dur: 2.2 });                 // indirect free kick
    const ar = this.ars.find((a) => Math.sign(spot.x) === a.side) || this.ars[0];
    ar.signal({ kind: 'up', dur: 2.6 });                                                        // flag up
  }
  onRestart(kind, team, spot) {
    const d = this.m.dir(team);
    // the referee points to it…
    const dir = kind === 'throw' ? new THREE.Vector3(d, 0.75, 0)
      : _w.copy(spot).sub(this.ref.pos).setY(0).normalize().setY(kind === 'corner' ? -0.35 : 0.05).clone();
    this.ref.signal({ kind: 'point', dir, dur: 1.8 });
    // …and the assistant on that side points his flag
    const ar = this.ars.find((a) => Math.sign(spot.x || 1) === a.side);
    if (ar && (kind !== 'throw' || Math.sign(spot.z) === ar.side)) {
      const fd = kind === 'throw' ? new THREE.Vector3(d, 0.75, 0) : kind === 'corner' ? new THREE.Vector3(0, -0.5, -ar.side) : new THREE.Vector3(ar.side, 0.1, 0);
      ar.signal({ kind: 'point', dir: fd, dur: 2 });
    }
  }
  onGoal() { this.ref.signal({ kind: 'point', dir: _w.set(-this.ref.pos.x, -1.2, -this.ref.pos.z).clone(), dur: 2.4 }); }
  onWhistle(kind) {
    if (kind === 'half') this.ref.signal({ kind: 'whistle', dur: 0.9 }, { kind: 'up', dur: 1.8 });
    else if (kind === 'full') this.ref.signal({ kind: 'whistle', dur: 1.1 }, { kind: 'arms', dur: 2.6 });
    else this.ref.signal({ kind: 'whistle', dur: 0.6 });
  }
  // CARD: run to the player, then hold the card up. kind: 'yellow' | 'second' | 'red'
  showCard(p, kind, onShow, onDone) { this.books.push({ p, kind, onShow, onDone, t: 0, shown: false, left: 0 }); }
  get book() { return this.books[0] || null; }   // (one booking at a time)

  // vanishing spray: a ring round the ball and a line where the wall must stand (fades after the kick)
  sprayFor(R) {
    this.clearSpray();
    const g = this.m.group, mat = () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.23, 0.29, 28), mat());
    ring.rotation.x = -Math.PI / 2; ring.position.set(R.spot.x, 0.016, R.spot.z); g.add(ring);
    const d = this.m.dir(R.team), goal = new THREE.Vector3(d * this.L / 2, 0, 0);
    const u = goal.sub(R.spot).setY(0).normalize(), c = R.spot.clone().addScaledVector(u, 9.15);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.09), mat());
    line.rotation.order = 'YXZ'; line.rotation.set(-Math.PI / 2, Math.atan2(-u.x, -u.z), 0);   // along the wall
    line.position.set(c.x, 0.016, c.z); g.add(line);
    this.spray = [{ mesh: ring, at: 0.3 }, { mesh: line, at: 1.4 }];
    this.sprayKick = null;
    this.wallSpot = c.clone().addScaledVector(new THREE.Vector3(-u.z, 0, u.x), 2.6 * (R.spot.z >= 0 ? -1 : 1));
  }
  clearSpray() { for (const s of this.spray) { this.m.group.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.material.dispose(); } this.spray = []; this.wallSpot = null; }

  // ---------- every frame ----------
  update(dt, ball, user) {
    // the fourth official: stands still facing the pitch (board up when there's added time)
    const F = this.fourth;
    if (F) {
      F.vel.set(0, 0, 0); F.animate(dt, _w.set(F.pos.x, 0, 0));
      if (this.boardT > 0) {
        this.boardT -= dt;
        const { arms } = F.mesh.userData;
        arms[0].rotation.set(Math.PI - 0.12, 0, -0.32); arms[1].rotation.set(Math.PI - 0.12, 0, 0.32);
        for (const e of F.elbows) e.rotation.x = 0;
        if (this.boardT <= 0) this.board.visible = false;
      }
    }
    const M = this.m, L = this.L, W = this.W, R = M.restart, b = ball.pos;
    const others = user ? [...M.players, user] : M.players;   // (2.0: no user when you came off and watch)
    const ref = this.ref, tgt = new THREE.Vector3();
    let maxSp = 6.4;
    ref.face = null;
    if (R && R.kind === 'free' && R.toGoal < 34 && !this.sprayed) { this.sprayed = true; this.sprayFor(R); }
    if (this.book) {
      // booking: go to the player, face him, card up
      const B = this.book; B.t += dt;
      tgt.copy(B.p.pos).add(_v.copy(ref.pos).sub(B.p.pos).setY(0).normalize().multiplyScalar(1.8));
      ref.face = B.p.pos;
      const near = ref.pos.distanceTo(B.p.pos) < 2.6 || B.t > 4.5;
      if (near && !B.shown) {
        B.shown = true; B.onShow?.();
        B.left = B.kind === 'second' ? 3.3 : 2.2;
        if (B.kind === 'second') ref.signal({ kind: 'card', card: 'yellow', dur: 1.3 }, { kind: 'card', card: 'red', dur: 2.0 });
        else ref.signal({ kind: 'card', card: B.kind === 'red' ? 'red' : 'yellow', dur: 2.2 });
      }
      if (B.shown) { B.left -= dt; if (B.left <= 0) { this.books.shift(); B.onDone?.(); } }
      if (near) tgt.copy(ref.pos);
    } else if (M.so) {
      tgt.set(L / 2 - 9, 0, -8); ref.face = _w.set(L / 2 - 11, 0, 0).clone(); maxSp = 4;
      if (M.so.phase === 'ready' && !this.soBlown) { this.soBlown = true; ref.signal({ kind: 'whistle', dur: 0.6 }); }
      if (M.so.phase !== 'ready') this.soBlown = false;
    } else if (M.celeb || (R && (R.kind === 'wait' || R.kind === 'kickoff'))) {
      tgt.set(2, 0, 11); ref.face = _w.set(0, 0, 0).clone();          // back to the centre circle for the kick-off
    } else if (R && R.kind === 'penalty') {
      const d = M.dir(R.team); tgt.set(d * (L / 2 - 15.5), 0, 9); ref.face = R.spot;
    } else if (R && R.kind === 'free') {
      if (this.wallSpot) { tgt.copy(this.wallSpot); }
      else { const d = M.dir(R.team); tgt.set(R.spot.x + d * 5, 0, R.spot.z - Math.sign(R.spot.z || 1) * 8); }
      ref.face = R.spot;
    } else {
      // the diagonal: lead the play, stay on the other side from the assistant, 10+ m from the ball
      let tx = clamp(b.x * 0.8 + ball.vel.x * 0.5, -L / 2 + 16, L / 2 - 16);
      let tz = clamp(-tx * 0.38 + b.z * 0.3, -W / 2 + 5, W / 2 - 5);
      let dx = tx - b.x, dz = tz - b.z, dd = Math.hypot(dx, dz);
      if (dd < 10) { if (dd < 0.1) { dx = 0; dz = -Math.sign(tx) || 1; dd = 1; } tx = b.x + (dx / dd) * 10; tz = b.z + (dz / dd) * 10; }
      tgt.set(clamp(tx, -L / 2 + 3, L / 2 - 3), 0, clamp(tz, -W / 2 + 2, W / 2 - 2));
      // a pass coming his way: step out of the line of the ball
      const sp = Math.hypot(ball.vel.x, ball.vel.z);
      if (sp > 4) {
        const ux = ball.vel.x / sp, uz = ball.vel.z / sp, rx = ref.pos.x - b.x, rz = ref.pos.z - b.z;
        const along = rx * ux + rz * uz, side = rx * uz - rz * ux;
        if (along > 0 && along < 30 && Math.abs(side) < 3) { const s = Math.sign(side) || 1; tgt.set(ref.pos.x + uz * s * 4, 0, ref.pos.z - ux * s * 4); maxSp = 6.4; }
      }
    }
    if (!(R && R.kind === 'free')) { this.sprayed = false; if (this.spray.length && this.sprayKick === null) this.sprayKick = 0; }
    ref.move(tgt, dt, others, maxSp);
    ref.animate(dt, b);
    // the vanishing spray: appears as he sprays it, vanishes a few seconds after the kick
    for (const s of this.spray) {
      if (this.sprayKick === null) { s.at -= dt; if (s.at <= 0) s.mesh.material.opacity = Math.min(0.85, s.mesh.material.opacity + dt * 3); }
      else s.mesh.material.opacity = Math.max(0, 0.85 - Math.max(0, this.sprayKick - 4) * 0.4);
    }
    if (this.sprayKick !== null && this.spray.length) { this.sprayKick += dt; if (this.sprayKick > 7) { this.clearSpray(); this.sprayKick = null; } }
    // assistants: level with the offside line in their half (shootout: one on the goal line)
    const lines = M.offLine || [0, 0];
    for (const a of this.ars) {
      const z = a.side * (W / 2 + 1.4);
      if (M.so) { if (a.side > 0) a.move(_w.set(L / 2 + 0.3, 0, 20.2), dt, [], 4); else a.move(_w.set(-3, 0, z), dt, [], 4); }
      else if (M.celeb || (R && (R.kind === 'wait' || R.kind === 'kickoff'))) a.move(_w.set(a.side * 2, 0, z), dt, [], 6);
      else {
        const x = a.side > 0 ? clamp(lines[0], 0, L / 2 - 0.5) : -clamp(lines[1], 0, L / 2 - 0.5);
        a.move(_w.set(x, 0, z), dt, [], 7, true);
      }
      a.pos.z = z;
      a.face = M.so && a.side > 0 ? _v.set(L / 2 + 0.3, 0, 0).clone() : _v.set(a.pos.x, 0, 0).clone();   // looking across the pitch
      a.animate(dt, b);
    }
  }
}

// the assistant's flag: a stick and a red-and-yellow checked flag
function flag() {
  const grp = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.6, 6), new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.5 }));
  stick.position.y = -0.55; grp.add(stick);
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#facc15' : '#dc2626'; g.fillRect(i * 16, j * 16, 16, 16); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.28), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.8 }));
  cloth.position.set(0, -0.7, 0.17); cloth.rotation.y = Math.PI / 2; grp.add(cloth);
  return grp;
}
