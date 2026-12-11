// ============================================================
// match.js — 11 v 11 matches.
// Your team (team 0) attacks the +x goal; the opponents (team 1)
// attack -x. You play one position; 10 AI teammates and 11 AI
// opponents play the rest in a 4-3-3.
//
// AI: holds formation shape (shifting with the ball), the nearest
// player chases the ball, and on the ball chooses to shoot, pass
// or dribble. Keepers position, dive, catch or parry, and kick out.
// Rules: kick-off, goals, throw-ins, corners, goal kicks, half-time,
// full time. (No offside or fouls yet.)
// ============================================================
import * as THREE from 'three';
import { CONFIG } from './config.js';

const L = CONFIG.pitch.length, W = CONFIG.pitch.width, G = 9.81;
const GW = CONFIG.goal.width, GH = CONFIG.goal.height;
// 4-3-3 shape. [forward, across] in half-pitch units; forward is toward the goal you attack.
export const FORMATION = [
  [-0.95, 0], [-0.62, -0.66], [-0.66, -0.24], [-0.66, 0.24], [-0.62, 0.66],
  [-0.28, -0.34], [-0.42, 0], [-0.28, 0.34], [0.02, -0.64], [0.1, 0], [0.02, 0.64],
];
const LINE = ['GK', 'DEF', 'DEF', 'DEF', 'DEF', 'MID', 'MID', 'MID', 'FWD', 'FWD', 'FWD'];
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;

// ---------- player models (simple athletic mannequins in team kit) ----------
const GEO = {
  torso: new THREE.CapsuleGeometry(0.17, 0.42, 4, 10),
  shorts: new THREE.CylinderGeometry(0.19, 0.2, 0.26, 10),
  thigh: (() => { const g = new THREE.CylinderGeometry(0.075, 0.06, 0.45, 8); g.translate(0, -0.225, 0); return g; })(),
  shin: (() => { const g = new THREE.CylinderGeometry(0.058, 0.045, 0.45, 8); g.translate(0, -0.225, 0); return g; })(),
  boot: (() => { const g = new THREE.BoxGeometry(0.1, 0.07, 0.26); g.translate(0, -0.035, 0.05); return g; })(),
  arm: (() => { const g = new THREE.CylinderGeometry(0.05, 0.04, 0.62, 8); g.translate(0, -0.31, 0); return g; })(),
  sleeve: (() => { const g = new THREE.CylinderGeometry(0.065, 0.06, 0.2, 8); g.translate(0, -0.1, 0); return g; })(),
  head: new THREE.SphereGeometry(0.11, 14, 10),
  neck: new THREE.CylinderGeometry(0.05, 0.055, 0.1, 8),
};
const SKIN = new THREE.MeshLambertMaterial({ color: 0x2d2f34 });
function kitMats(kit) {
  return {
    shirt: new THREE.MeshLambertMaterial({ color: kit.shirt }),
    shorts: new THREE.MeshLambertMaterial({ color: kit.shorts }),
    sock: new THREE.MeshLambertMaterial({ color: kit.shirt }),
    boot: new THREE.MeshLambertMaterial({ color: kit.boot || 0x111111 }),
  };
}
function buildPlayer(m) {
  const root = new THREE.Group();
  const torso = new THREE.Mesh(GEO.torso, m.shirt); torso.position.y = 1.27; torso.scale.set(1.15, 1, 0.8); root.add(torso);
  const shorts = new THREE.Mesh(GEO.shorts, m.shorts); shorts.position.y = 0.92; shorts.scale.set(1.05, 1, 0.8); root.add(shorts);
  const neck = new THREE.Mesh(GEO.neck, SKIN); neck.position.y = 1.58; root.add(neck);
  const head = new THREE.Mesh(GEO.head, SKIN); head.position.y = 1.7; head.scale.set(0.95, 1.08, 1); root.add(head);
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.1, 0.92, 0); root.add(hip);
    hip.add(new THREE.Mesh(GEO.thigh, SKIN));
    const knee = new THREE.Group(); knee.position.y = -0.45; hip.add(knee);
    const shin = new THREE.Mesh(GEO.shin, m.sock); knee.add(shin);
    const boot = new THREE.Mesh(GEO.boot, m.boot); boot.position.y = -0.45; knee.add(boot);
    legs.push({ hip, knee });
    const sh = new THREE.Group(); sh.position.set(s * 0.25, 1.48, 0); root.add(sh);
    sh.add(new THREE.Mesh(GEO.arm, SKIN)); sh.add(new THREE.Mesh(GEO.sleeve, m.shirt));
    sh.rotation.z = s * 0.12; arms.push(sh);
  }
  root.userData = { legs, arms };
  return root;
}

export class Match {
  // opts: { scene, teams:[clubA, clubB], kits:[kitA, kitB], strengths:[sA, sB], userSlot, minutes, homeIs: 0|1, onGoal, onWhistle }
  constructor(opts) {
    this.o = opts;
    this.scene = opts.scene;
    this.group = new THREE.Group(); this.scene.add(this.group);
    this.score = [0, 0];
    this.clock = 0;                        // real seconds played
    this.length = opts.minutes * 60;       // real seconds for 90 minutes
    this.half = 1;
    this.finished = false;
    this.frozen = true;                    // ball held still (kick-offs, restarts)
    this.restart = null;                   // { kind, team, spot, t, taker }
    this.held = null;                      // keeper holding the ball
    this.touches = [];                     // [{ team, user, p, t }]
    this.userStats = { goals: 0, assists: 0, touches: 0 };
    this.lastTouch = { team: 0, user: false, p: null, t: 0 };
    this.shot = null;                      // current shot keepers are reacting to
    this.colliders = [];
    this.message = ''; this.msgT = 0;
    this.players = [];
    const mats = opts.kits.map(kitMats);
    const gkMats = [kitMats({ shirt: '#22c55e', shorts: '#111827' }), kitMats({ shirt: '#facc15', shorts: '#111827' })];
    for (let team = 0; team < 2; team++) {
      for (let slot = 0; slot < 11; slot++) {
        if (team === 0 && slot === opts.userSlot) continue; // that's you
        const s = opts.strengths[team] + rnd(-3, 3);
        const mesh = buildPlayer(slot === 0 ? gkMats[team] : mats[team]);
        this.group.add(mesh);
        const p = { team, slot, line: LINE[slot], gk: slot === 0, mesh, skill: s,
          speed: (5.6 + (s - 60) * 0.06) * rnd(0.96, 1.04), pos: new THREE.Vector3(), vel: new THREE.Vector3(), cool: 0, phase: Math.random() * 6 };
        this.players.push(p);
        this.colliders.push({ p, a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0.2, soft: true, bounce: 0.3 });
      }
    }
    this.kickoff(0, true);
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.material && o.material !== SKIN) o.material.dispose?.(); });
  }

  dir(team) { return team === 0 ? 1 : -1; }
  // formation position for a player (world coordinates), optionally shifted by the game state
  homePos(team, slot, out, ball, attacking) {
    const d = this.dir(team), [fx, fz] = FORMATION[slot];
    let x = fx * (L / 2 - 2), z = fz * (W / 2 - 4);
    if (ball) {
      const bx = ball.x * d, bz = ball.z * d;
      x += bx * 0.5 + (attacking ? 13 : -3);
      z += (bz - z) * 0.22;
      const maxX = { GK: -L / 2 + 2, DEF: 8, MID: 30, FWD: L / 2 - 8 }[LINE[slot]];
      x = clamp(x, -L / 2 + 4, maxX);
      if (LINE[slot] === 'DEF') x = Math.max(x, -L / 2 + 6);
    }
    return out.set(x * d, 0, z * d);
  }

  // all players of a team (AI + you), for passing decisions
  mates(team, user) {
    const list = this.players.filter((p) => p.team === team);
    if (team === 0 && user) list.push(user);
    return list;
  }

  // ---------- kick-offs & restarts ----------
  kickoff(team, first = false) {
    const v = new THREE.Vector3();
    for (const p of this.players) {
      this.homePos(p.team, p.slot, v);
      v.x = this.dir(p.team) > 0 ? Math.min(v.x, -1) : Math.max(v.x, 1); // own half
      p.pos.copy(v); p.vel.set(0, 0, 0);
    }
    const taker = this.players.find((p) => p.team === team && p.slot === 9);
    if (taker) taker.pos.set(-this.dir(team) * 0.5, 0, 0);
    this.restart = { kind: 'kickoff', team, spot: new THREE.Vector3(0, CONFIG.ball.radius, 0), t: first ? 2.5 : 1.8, taker };
    this.frozen = true; this.held = null; this.shot = null;
    this.say(first ? 'Kick-off!' : 'Kick-off');
  }

  setRestart(kind, team, spot) {
    const near = this.players.filter((p) => p.team === team && (kind === 'goalkick' ? p.gk : !p.gk))
      .sort((a, b) => a.pos.distanceTo(spot) - b.pos.distanceTo(spot))[0];
    this.restart = { kind, team, spot, t: 1.6, taker: near };
    this.frozen = true; this.shot = null;
    this.say({ throw: 'Throw-in', corner: 'Corner', goalkick: 'Goal kick' }[kind]);
  }

  say(t) { this.message = t; this.msgT = 2.2; }

  // you pressed A: "pass it to me!" — the teammate on the ball will pass to you
  callForBall() { this.callT = 2.5; this.say('Calling for the ball!'); }

  // the player touched the ball (called by main)
  userTouch(time) {
    this.registerTouch(0, true, null, time);
    this.userStats.touches++;
    if (this.frozen && this.restart && this.restart.team === 0) { this.frozen = false; this.restart = null; }
  }
  registerTouch(team, user, p, t) {
    this.lastTouch = { team, user, p, t };
    const prev = this.touches[this.touches.length - 1];
    if (!prev || prev.user !== user || prev.p !== p) this.touches.push({ team, user, p, t });
    if (this.touches.length > 12) this.touches.shift();
  }

  // ---------- AI actions (they move the ball by kicking it) ----------
  kickTo(p, ball, target, speed, lift, time) {
    const dx = target.x - ball.pos.x, dz = target.z - ball.pos.z, d = Math.hypot(dx, dz) || 1;
    const err = (1 - clamp(p.skill, 40, 99) / 100) * 0.1;
    const a = Math.atan2(dz, dx) + rnd(-err, err);
    ball.vel.set(Math.cos(a) * speed, lift, Math.sin(a) * speed);
    ball.spin.set(0, rnd(-8, 8), 0);
    if (ball.pos.y < ball.r + 0.01) ball.pos.y = ball.r + 0.02;
    p.cool = 0.5;
    this.registerTouch(p.team, false, p, time);
    this.o.onKick?.(speed);
  }
  // time-of-flight based lob to land at target
  lob(p, ball, target, time, flightSpeed = 17) {
    const d = Math.hypot(target.x - ball.pos.x, target.z - ball.pos.z);
    const t = d / flightSpeed;
    this.kickTo(p, ball, target, flightSpeed * 0.93, 0.5 * G * t, time);
  }
  pass(p, ball, mate, time, user) {
    const mv = mate === user ? user.vel : mate.vel;
    // play forwards in behind: lead the pass toward goal
    const lead = (mate === user || mate.line === 'FWD') ? this.dir(p.team) * 4 : 0;
    const tgt = new THREE.Vector3(mate.pos.x + mv.x * 0.6 + lead, 0, mate.pos.z + mv.z * 0.6);
    const d = Math.hypot(tgt.x - ball.pos.x, tgt.z - ball.pos.z);
    if (d > 26 || this.laneBlocked(p.team, ball.pos, tgt)) this.lob(p, ball, tgt, time, clamp(d * 0.6, 12, 22));
    else this.kickTo(p, ball, tgt, clamp(d * 0.55 + 7, 9, 21), 0.4, time);
    if (mate !== user) mate.receiveT = 2;
  }
  laneBlocked(team, from, to) {
    const dx = to.x - from.x, dz = to.z - from.z, l2 = dx * dx + dz * dz || 1;
    return this.players.some((o) => {
      if (o.team === team) return false;
      const t = clamp(((o.pos.x - from.x) * dx + (o.pos.z - from.z) * dz) / l2, 0, 1);
      return Math.hypot(from.x + dx * t - o.pos.x, from.z + dz * t - o.pos.z) < 1.4 && t > 0.05;
    });
  }
  shoot(p, ball, time) {
    const gx = this.dir(p.team) * (L / 2 + 0.5);
    const tz = rnd(-GW / 2 + 0.4, GW / 2 - 0.4), ty = rnd(0.2, 2.1);
    const d = Math.hypot(gx - ball.pos.x, tz - ball.pos.z);
    const speed = clamp(16 + (p.skill - 55) * 0.3, 15, 30);
    const t = d / speed;
    this.kickTo(p, ball, new THREE.Vector3(gx, 0, tz), speed, (ty - ball.pos.y) / t + 0.5 * G * t * 0.85, time);
    this.shot = { team: p.team, decided: false };
  }

  decide(p, ball, time, user) {
    const d = this.dir(p.team);
    const goalX = d * L / 2;
    const toGoal = Math.hypot(goalX - p.pos.x, ball.pos.z);
    const opps = this.players.filter((o) => o.team !== p.team);
    if (p.team === 1 && user) opps.push(user);
    const nearestOpp = Math.min(...opps.map((o) => Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z)));
    // you're calling for it: give it to you
    if (p.team === 0 && user && this.callT > 0) {
      const du = Math.hypot(user.pos.x - p.pos.x, user.pos.z - p.pos.z);
      if (du > 2 && du < 50) { this.callT = 0; return this.pass(p, ball, user, time, user); }
    }
    // shoot?
    if (toGoal < 34 && Math.random() < (toGoal < 14 ? 0.92 : toGoal < 22 ? 0.7 : p.line === 'FWD' ? 0.45 : 0.22)) return this.shoot(p, ball, time);
    // pass?
    const pressured = nearestOpp < 3;
    if (pressured || Math.random() < (p.line === 'DEF' ? 0.75 : p.line === 'MID' ? 0.5 : 0.25)) {
      let best = null, bestS = -1e9;
      for (const m of this.mates(p.team, user)) {
        if (m === p) continue;
        const dist = Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z);
        if (dist < 5 || dist > 42) continue;
        const progress = (m.pos.x - p.pos.x) * d;
        const open = Math.min(...opps.map((o) => Math.hypot(o.pos.x - m.pos.x, o.pos.z - m.pos.z)));
        let s = progress * 0.8 + Math.min(open, 8) * 1.2 - dist * 0.06 + (m === user ? 3 : 0) + rnd(0, 3);
        if (this.laneBlocked(p.team, ball.pos, m.pos)) s -= 6;
        if (m.gk) s -= 12;
        if (s > bestS) { bestS = s; best = m; }
      }
      if (best && (pressured || bestS > 4)) return this.pass(p, ball, best, time, user);
    }
    // dribble: push the ball ahead, steering away from the nearest opponent
    const ahead = new THREE.Vector3(d, 0, 0);
    const threat = opps.filter((o) => (o.pos.x - p.pos.x) * d > 0).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
    if (threat && threat.pos.distanceTo(p.pos) < 6) ahead.z += Math.sign(p.pos.z - threat.pos.z || rnd(-1, 1)) * 0.8;
    ahead.z += (-p.pos.z / (W / 2)) * 0.4; // drift back infield
    ahead.normalize();
    const free = !threat || threat.pos.distanceTo(p.pos) > 5;
    const sp = Math.max(3.5, p.vel.length()) + (free ? 2.2 : 0.9); // run into space, or keep it close under pressure
    ball.vel.set(ahead.x * sp, 0, ahead.z * sp);
    p.cool = 0.28;
    this.registerTouch(p.team, false, p, time);
  }

  // ---------- main update (call before ball physics) ----------
  update(dt, ball, user, time) {
    if (this.finished) return;
    this.msgT = Math.max(0, this.msgT - dt);
    this.callT = Math.max(0, (this.callT || 0) - dt);
    // clock (stops during kick-off waits)
    if (!(this.restart && this.restart.kind === 'kickoff')) this.clock += dt;
    const minute = Math.min(90, Math.floor((this.clock / this.length) * 90));
    if (this.half === 1 && minute >= 45 && !this.halfTimeDone) {
      this.halfTimeDone = true; this.half = 2; this.say('Half-time'); this.o.onWhistle?.('half');
      this.kickoff(1);
    }
    if (minute >= 90) { this.finished = true; this.frozen = true; this.say('Full time'); this.o.onWhistle?.('full'); return; }
    this.minute = minute;

    // restarts: ball sits still on the spot until the taker plays it
    const R = this.restart;
    if (R) {
      ball.pos.copy(R.spot); ball.vel.set(0, 0, 0); ball.spin.set(0, 0, 0);
      R.t -= dt;
      if (R.taker) R.taker.pos.lerp(new THREE.Vector3(R.spot.x - this.dir(R.team) * 0.7, 0, R.spot.z), Math.min(1, dt * 3));
      const userTakes = R.team === 0 && (!R.taker || (user && user.pos.distanceTo(R.spot) < R.taker.pos.distanceTo(R.spot)));
      if (R.t <= 0 && !userTakes && R.taker) this.takeRestart(R, ball, user, time);
      if (R.t <= -6 && userTakes) this.takeRestart({ ...R, taker: this.players.find((p) => p.team === R.team && !p.gk) }, ball, user, time); // you took too long
    }
    // keeper holding the ball
    if (this.held) {
      const k = this.held;
      ball.pos.set(k.pos.x + this.dir(k.team) * 0.35, 1.1, k.pos.z); ball.vel.set(0, 0, 0);
      k.holdT -= dt;
      if (k.holdT <= 0) {
        this.held = null;
        const targets = this.players.filter((p) => p.team === k.team && !p.gk && p.line !== 'FWD');
        const m = targets[(Math.random() * targets.length) | 0];
        this.lob(k, ball, m.pos, time, 18);
      }
    }

    // who chases the ball? nearest AI on each team (your team: only if you aren't closer)
    const pred = new THREE.Vector3(ball.pos.x + ball.vel.x * 0.35, 0, ball.pos.z + ball.vel.z * 0.35);
    const chaser = [null, null];
    for (let team = 0; team < 2; team++) {
      let best = null, bd = 1e9;
      for (const p of this.players) {
        if (p.team !== team || p.gk) continue;
        const d = p.pos.distanceTo(pred) - (p.receiveT > 0 ? 6 : 0);
        if (d < bd) { bd = d; best = p; }
      }
      if (team === 0 && user && user.pos.distanceTo(pred) < bd - 1) best = null;
      chaser[team] = best;
    }
    const possTeam = this.lastTouch.team;
    const tmp = new THREE.Vector3();
    for (const p of this.players) {
      p.cool = Math.max(0, p.cool - dt); p.receiveT = Math.max(0, (p.receiveT || 0) - dt);
      let target, run = false;
      if (p.gk) target = this.keeper(p, ball, dt, time);
      else if (R && R.taker === p) target = null;
      else if (chaser[p.team] === p && !R && !this.held) { target = pred.clone(); run = true; }
      else { target = this.homePos(p.team, p.slot, tmp, ball.pos, possTeam === p.team).clone(); run = p.pos.distanceTo(target) > 8; }
      if (target) this.steer(p, target, run ? p.speed : Math.min(p.speed, 5), dt);
      // separation from teammates
      for (const q of this.players) if (q !== p && q.team === p.team) {
        const dx = p.pos.x - q.pos.x, dz = p.pos.z - q.pos.z, d = Math.hypot(dx, dz);
        if (d < 1.3 && d > 0.01) { p.pos.x += (dx / d) * (1.3 - d) * 0.5; p.pos.z += (dz / d) * (1.3 - d) * 0.5; }
      }
      // on the ball: decide what to do
      if (this.callT > 0 && p.team === 0) p.cool = Math.min(p.cool, 0.05);
      if (!R && !this.held && !p.gk && p.cool <= 0) {
        const d = Math.hypot(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z);
        if (d < 0.9 && ball.pos.y < 0.9) {
          // tackling: if an opponent is dribbling it, it's a 50/50-ish challenge, not a free steal
          const lt = this.lastTouch;
          const carrier = lt.team !== p.team && time - lt.t < 0.8 ? (lt.user ? user : lt.p) : null;
          if (carrier && Math.hypot(carrier.pos.x - ball.pos.x, carrier.pos.z - ball.pos.z) < 1.6) {
            const chance = clamp(lt.user ? 0.3 : 0.4 + (p.skill - carrier.skill) * 0.02, 0.15, 0.7);
            if (Math.random() > chance) { p.cool = 0.7; this.animate(p, ball, dt); continue; }
          }
          this.decide(p, ball, time, user);
        }
      }
      this.animate(p, ball, dt);
    }
    // keep everyone on the pitch
    for (const p of this.players) { p.pos.x = clamp(p.pos.x, -L / 2 - 1, L / 2 + 1); p.pos.z = clamp(p.pos.z, -W / 2 - 1, W / 2 + 1); }
    // body colliders follow the players
    for (const c of this.colliders) { c.a.set(c.p.pos.x, 0.3, c.p.pos.z); c.b.set(c.p.pos.x, 1.5, c.p.pos.z); }
    if (!R && !this.held) this.checkBall(ball, time);
  }

  steer(p, target, maxSp, dt) {
    const dx = target.x - p.pos.x, dz = target.z - p.pos.z, d = Math.hypot(dx, dz);
    const want = d < 0.3 ? 0 : Math.min(maxSp, d * 2.2);
    const tx = d > 0 ? (dx / d) * want : 0, tz = d > 0 ? (dz / d) * want : 0;
    const acc = 9 * dt;
    const ex = tx - p.vel.x, ez = tz - p.vel.z, el = Math.hypot(ex, ez);
    if (el <= acc) p.vel.set(tx, 0, tz); else { p.vel.x += (ex / el) * acc; p.vel.z += (ez / el) * acc; }
    p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt;
  }

  // goalkeeper brain: returns where to stand; handles diving/catching
  keeper(p, ball, dt, time) {
    const d = this.dir(p.team), lineX = -d * (L / 2 - 1.1);
    let tz = clamp(ball.pos.z * 0.25, -2.6, 2.6), tx = lineX;
    // shot coming at my goal? predict where it crosses the line
    const v = ball.vel, toward = -v.x * d;
    if (toward > 7) {
      const t = (lineX - ball.pos.x) / v.x;
      if (t > 0 && t < 1.8) {
        const zc = ball.pos.z + v.z * t, yc = ball.pos.y + v.y * t - 0.5 * G * t * t;
        if (Math.abs(zc) < GW / 2 + 1 && yc < GH + 0.6) { tz = clamp(zc, -GW / 2, GW / 2); p.dive = true; }
      }
    } else p.dive = false;
    // loose ball in my box and I'm closest: come and get it
    const inBox = Math.abs(ball.pos.z) < 18 && (ball.pos.x * -d) > L / 2 - 16;
    if (inBox && ball.vel.length() < 9 && !p.dive) {
      const closer = this.players.some((o) => o !== p && o.pos.distanceTo(ball.pos) < p.pos.distanceTo(ball.pos) - 1);
      if (!closer) { tx = ball.pos.x; tz = ball.pos.z; }
    }
    this.steer(p, new THREE.Vector3(tx, 0, tz), p.dive ? 7.5 : 6, dt);
    // reach the ball?
    const reach = 0.85 + (p.skill - 60) * 0.008;
    const hy = clamp(ball.pos.y, 0.3, 2.3);
    const dd = Math.hypot(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z, ball.pos.y - hy);
    if (dd < reach && p.cool <= 0 && !this.held) {
      const sp = ball.vel.length();
      let save = true;
      if (sp > 10 && this.shot && !this.shot.decided) {
        this.shot.decided = true;
        save = Math.random() < clamp(0.45 + (p.skill - 75) * 0.015 - (sp - 18) * 0.03, 0.12, 0.8);
      } else if (this.shot && this.shot.decided && sp > 10) save = false; // already beaten
      if (save) {
        if (sp < 21) { this.held = p; p.holdT = 1.3; this.say(sp > 10 ? 'Great save!' : ''); }
        else { // parry it away
          ball.vel.set(d * rnd(3, 7), rnd(2, 5), (Math.random() < 0.5 ? -1 : 1) * rnd(5, 9));
          this.say('Saved!');
        }
        this.shot = null; p.cool = 0.8;
        this.registerTouch(p.team, false, p, time);
      }
    }
    return null;
  }

  animate(p, ball, dt) {
    const sp = Math.hypot(p.vel.x, p.vel.z);
    p.phase += sp * dt * 2;
    const swing = Math.min(1, sp / 6) * 0.75;
    const { legs, arms } = p.mesh.userData;
    legs[0].hip.rotation.x = Math.sin(p.phase) * swing; legs[1].hip.rotation.x = -Math.sin(p.phase) * swing;
    legs[0].knee.rotation.x = Math.max(0, -Math.sin(p.phase)) * swing * 1.2; legs[1].knee.rotation.x = Math.max(0, Math.sin(p.phase)) * swing * 1.2;
    arms[0].rotation.x = -Math.sin(p.phase) * swing * 0.8; arms[1].rotation.x = Math.sin(p.phase) * swing * 0.8;
    // face where you're running, or the ball when standing
    const fx = sp > 0.6 ? p.vel.x : ball.pos.x - p.pos.x, fz = sp > 0.6 ? p.vel.z : ball.pos.z - p.pos.z;
    const want = Math.atan2(fx, fz);
    let dr = want - p.mesh.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    p.mesh.rotation.y += dr * Math.min(1, dt * 8);
    // keepers stretch out when diving
    p.mesh.rotation.z = p.gk && p.dive ? THREE.MathUtils.lerp(p.mesh.rotation.z, Math.sign(p.vel.z * this.dir(p.team) || 1) * 0.9, dt * 6) : THREE.MathUtils.lerp(p.mesh.rotation.z, 0, dt * 6);
    p.mesh.position.set(p.pos.x, 0, p.pos.z);
  }

  takeRestart(R, ball, user, time) {
    const p = R.taker, d = this.dir(R.team);
    this.restart = null; this.frozen = false;
    if (!p) return;
    const mates = this.mates(R.team, user).filter((m) => m !== p && !m.gk);
    const nearest = mates.sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos));
    if (R.kind === 'kickoff') {
      const back = nearest.find((m) => (m.pos.x - p.pos.x) * d < 0) || nearest[0];
      this.kickTo(p, ball, back.pos, 9, 0.2, time);
    } else if (R.kind === 'throw') {
      this.lob(p, ball, (nearest[0] || p).pos, time, 11);
    } else if (R.kind === 'corner') {
      this.lob(p, ball, new THREE.Vector3(d * (L / 2 - rnd(6, 11)), 0, rnd(-7, 7)), time, 20);
    } else { // goal kick: long ball forward
      const fw = mates.filter((m) => m.line !== 'DEF');
      this.lob(p, ball, fw[(Math.random() * fw.length) | 0].pos, time, 22);
    }
  }

  // goals and out of play
  checkBall(ball, time) {
    const p = ball.pos, r = ball.r;
    if (Math.abs(p.x) > L / 2 + r && Math.abs(p.z) < GW / 2 && p.y < GH) {
      const team = p.x > 0 ? 0 : 1;
      this.score[team]++;
      // credit: who scored / assisted (for your stats)
      const last = this.touches[this.touches.length - 1];
      let scorer = '', assist = false;
      if (last && last.team === team && last.user) { this.userStats.goals++; scorer = 'you'; }
      else if (last && last.team === team) {
        const prev = this.touches[this.touches.length - 2];
        if (prev && prev.user && prev.team === team && time - prev.t < 12) { this.userStats.assists++; assist = true; }
      }
      this.say(team === 0 ? (scorer === 'you' ? 'GOAL! You scored!' : assist ? 'GOAL! Your assist!' : 'GOAL!') : 'Goal conceded');
      this.o.onGoal?.(team, this.score);
      this.frozen = true;
      this.pendingKick = { team: 1 - team, t: 3 };
      this.restart = { kind: 'wait', team: 1 - team, spot: new THREE.Vector3(0, r, 0), t: 99, taker: null };
      setTimeout(() => { if (!this.finished) this.kickoff(1 - team); }, 3000);
      return;
    }
    if (Math.abs(p.z) > W / 2 + r) {
      const team = 1 - this.lastTouch.team;
      this.setRestart('throw', team, new THREE.Vector3(clamp(p.x, -L / 2 + 1, L / 2 - 1), r, Math.sign(p.z) * (W / 2 + 0.2)));
      return;
    }
    if (Math.abs(p.x) > L / 2 + r) {
      const defending = p.x > 0 ? 1 : 0;
      if (this.lastTouch.team === defending) {
        this.setRestart('corner', 1 - defending, new THREE.Vector3(Math.sign(p.x) * (L / 2 - 0.3), r, Math.sign(p.z || 1) * (W / 2 - 0.3)));
      } else {
        this.setRestart('goalkick', defending, new THREE.Vector3(Math.sign(p.x) * (L / 2 - 5.5), r, Math.sign(p.z || 1) * 3));
      }
    }
  }

  // match rating for you, out of 10
  userRating(won, lost, cleanSheet, line) {
    const s = this.userStats;
    return clamp(6 + s.goals + s.assists * 0.7 + Math.min(0.8, s.touches * 0.03) + (won ? 0.5 : lost ? -0.4 : 0) + (cleanSheet && (line === 'GK' || line === 'DEF') ? 0.6 : 0), 3, 10);
  }
}
