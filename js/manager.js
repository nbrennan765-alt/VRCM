// ============================================================
// manager.js — MANAGER CAREER (4.0)
// You're the manager, not a player. Your own save (separate from your player career), the same
// leagues, cups and clubs. You pick the starting 11 and the bench from an 18-man squad, the
// formation and the tactics (attack / balanced / defend, pressing, set-piece takers), give a team
// talk before the game and at half-time (3 things to say — it changes how they play), then watch
// from the touchline and make the subs. Players get tired if they play every week (rotate!).
// ============================================================
import { Career, squadOf, hashS, FIRST, LAST, SHIRT, SLOT_POS, simulate, simulateCup } from './career.js';
import { teamById } from './teams.js';
import { FORMATIONS, formationOf } from './formations.js';

const MKEY = 'vrcm.manager.v1';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const SHAPES = ['433', '442', '4231', '352', '532', '41212'];
export const MAX_SUBS = 5;

// ---------- TACTICS: how they change the team's way of playing (match.js teamStyle) ----------
//   push: how far up the team moves when attacking · drop: how deep it sits when defending (− = deeper)
//   forward: how often passes go forward · shootMul: how keen to shoot · need: how many passes before a shot
//   press: a second player hunts the ball in their half · tackleMul: tackle strength (and fouls)
export const MENTALITY = {
  attack: { name: 'Attacking', sub: 'Push up, shoot more', push: 4, drop: 4, forward: 1.3, shootMul: 1.15, need: -1 },
  balanced: { name: 'Balanced', sub: 'The club\'s normal game' },
  defend: { name: 'Defensive', sub: 'Sit deep, stay solid', push: -4, drop: -6, forward: 0.8, shootMul: 0.85, need: 1 },
};
export const PRESSING = {
  high: { name: 'Press high', sub: 'Win it back fast', press: true, push: 2, tackleMul: 1.1 },
  normal: { name: 'Normal', sub: 'The club\'s normal pressing' },
  low: { name: 'Sit back', sub: 'Let them have it, stay in shape', press: false, drop: -3, tackleMul: 0.95 },
};
export function applyTactics(base, T) {
  const s = { ...base };
  for (const X of [MENTALITY[T.mentality] || {}, PRESSING[T.press] || {}]) {
    for (const [k, v] of Object.entries(X)) {
      if (k === 'name' || k === 'sub') continue;
      if (k === 'forward' || k === 'shootMul' || k === 'tackleMul') s[k] = (s[k] ?? 1) * v;
      else if (k === 'press') s.press = v;
      else s[k] = (s[k] ?? 0) + v;
    }
  }
  return s;
}

// ---------- TEAM TALKS: 3 things to say (before the game, and at half-time depending on the score) ----------
// m = [low, high] morale: a fire-up or a calm word usually helps; having a go at them is a gamble —
// they either get angry and play much better, or their heads drop and they play worse.
export const TALKS = {
  pre: [
    { say: 'Go out there and win this!', kind: 'fire', m: [1.4, 2.4] },
    { say: 'No pressure. Enjoy it and play our game.', kind: 'calm', m: [0.8, 1.4] },
    { say: 'You lot had better not embarrass me today!', kind: 'risky', m: [-2.5, 3] },
  ],
  win: [
    { say: 'Brilliant! Keep doing exactly that.', kind: 'calm', m: [0.8, 1.6] },
    { say: 'Don\'t you dare get comfortable!', kind: 'fire', m: [1.2, 2.2] },
    { say: 'That was sloppy, even if we\'re winning.', kind: 'risky', m: [-2, 2.5] },
  ],
  draw: [
    { say: 'We can win this. Go and get that goal!', kind: 'fire', m: [1.4, 2.4] },
    { say: 'Stay calm. Keep the ball, it will come.', kind: 'calm', m: [0.8, 1.4] },
    { say: 'Not good enough! I want much more!', kind: 'risky', m: [-2.5, 3] },
  ],
  lose: [
    { say: 'Heads up! We can turn this around.', kind: 'fire', m: [1.5, 2.6] },
    { say: 'Calm down. One goal at a time.', kind: 'calm', m: [0.8, 1.6] },
    { say: 'That was embarrassing. Sort it out!', kind: 'risky', m: [-3, 3.5] },
  ],
};
export function talkSet(us = null, them = null) { return us === null ? TALKS.pre : us > them ? TALKS.win : us < them ? TALKS.lose : TALKS.draw; }
export function talkResult(opt, r = Math.random) { return opt.kind === 'risky' ? (r() < 0.5 ? opt.m[0] : opt.m[1]) : opt.m[0] + (opt.m[1] - opt.m[0]) * r(); }
export function talkReaction(v) {
  return v >= 2.5 ? 'They\'re fired up! They look ready to run through walls.' : v >= 1.2 ? 'The players look up for it.' : v > 0 ? 'The players nod.'
    : v > -1.5 ? 'A few heads drop...' : 'That went down badly. Heads have dropped!';
}

// ---------- players: out of position and tired = worse ----------
const LINES = ['DEF', 'MID', 'FWD'];
export function posPenalty(line, slotLine) {
  if (line === slotLine) return 0;
  if (line === 'GK' || slotLine === 'GK') return 25;
  return Math.abs(LINES.indexOf(line) - LINES.indexOf(slotLine)) === 1 ? 5 : 9;
}
// a player in his own position (or one the slot allows — a left-back at left wing-back) has no penalty
export const slotPenalty = (p, slot) => (p.pos === slot.pos || (slot.alt || []).includes(p.pos) ? 0 : posPenalty(p.line, slot.line));
export const fitPenalty = (fit) => (fit >= 90 ? 0 : (90 - fit) * 0.3);

// the 18-man squad: the club's 11 (the same names as in your player career) + 7 reserves
function nameFor(clubId, k, used) {
  let n, last, i = 0;
  do { const h = hashS(clubId + ':mgr:' + k + ':' + i++); last = LAST[(h >>> 8) % LAST.length]; n = `${FIRST[h % FIRST.length]} ${last}`; } while (used.has(last) && i < 40);
  used.add(last); return n;
}
const RESERVES = [['GK', 'GK', 13], ['DEF', 'CB', 15], ['DEF', 'RB', 16], ['MID', 'CM', 14], ['MID', 'CAM', 18], ['FWD', 'ST', 19], ['FWD', 'LW', 17]];
export function buildSquad(clubId, shape = '433') {
  // (the first 11 play the positions of the club's own shape; no two players share a surname)
  const sq = squadOf(clubId), used = new Set(sq.map((p) => p.name.split(' ').pop())), out = [], fs = (FORMATIONS[shape] || FORMATIONS['433']).slots;
  sq.forEach((p, slot) => out.push({ id: 'f' + slot, name: p.name, line: p.line, pos: fs[slot].pos || SLOT_POS[slot], num: SHIRT[slot], off: p.off, star: slot === sq.star, fit: 100 }));
  RESERVES.forEach(([line, pos, num], i) => out.push({ id: 'r' + i, name: nameFor(clubId, i, used), line, pos, num, off: -3 - (hashS(clubId + ':roff' + i) % 5), fit: 100 }));
  return out;
}

export class ManagerCareer extends Career {
  constructor() { super(MKEY); }
  get M() { return this.data && this.data.mgr; }

  startManager(clubId, difficulty = 'intermediate') {
    this.start('CM', clubId, difficulty);   // (the same leagues, cups and fixtures as a player career)
    const D = this.data; D.manager = true;
    const shape = formationOf(teamById(clubId));
    D.mgr = { squad: buildSquad(clubId, SHAPES.includes(shape) ? shape : '433'), lineup: null, stats: { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }, trophies: 0,
      tactics: { shape: SHAPES.includes(shape) ? shape : '433', mentality: 'balanced', press: 'normal', takers: { pen: null, fk: null, corner: null } } };
    D.mgr.lineup = this.bestXI(D.mgr.tactics.shape);
    this.save();
  }

  // ---- the squad ----
  player(id) { return this.M.squad.find((p) => p.id === id) || null; }
  rating(p) {
    const D = this.data, drift = (hashS(D.club + ':' + p.id + ':s' + D.season) % 3) - 1;
    return clamp(Math.round((D.strengths[D.club] ?? 70) + p.off + drift), 45, 97);
  }
  matchRating(p, slot) { return clamp(Math.round(this.rating(p) - slotPenalty(p, slot) - fitPenalty(p.fit)), 40, 97); }
  get slots() { return FORMATIONS[this.M.tactics.shape].slots; }
  get benchIds() { const L = new Set(this.M.lineup); return this.M.squad.filter((p) => !L.has(p.id)).map((p) => p.id); }
  // the best 11 for a shape: the best (player, position) pair first, then the next best… so a holding midfielder
  // plays in midfield, not at wing-back. Tired / out-of-position players count lower; keep = the 11 you'd picked
  // (they're kept if they fit, so changing the formation doesn't throw your team away)
  bestXI(shape = this.M.tactics.shape, from = null, keep = null) {
    const slots = FORMATIONS[shape].slots, pool = (from || this.M.squad.map((p) => p.id)).map((id) => this.player(id)).filter(Boolean), out = new Array(11).fill(null);
    const natural = (p, sl) => p.pos === sl.pos || (sl.alt || []).includes(p.pos);
    const score = (p, sl) => this.rating(p) - slotPenalty(p, sl) * 3 - fitPenalty(p.fit) - (natural(p, sl) ? 0 : 4) + (keep && keep.includes(p.id) ? 4 : 0);
    const free = new Set(slots.map((_, i) => i));
    while (free.size && pool.length) {
      let best = null, bs = -1e9;
      for (const i of free) for (const p of pool) { const sc = score(p, slots[i]); if (sc > bs) { bs = sc; best = [i, p]; } }
      out[best[0]] = best[1].id; free.delete(best[0]); pool.splice(pool.indexOf(best[1]), 1);
    }
    // then swap any two who'd both be better in each other's spot (so a striker doesn't end up at centre-back)
    const pen = (id, i) => { const p = this.player(id); return p ? slotPenalty(p, slots[i]) * 4 + (p.pos === slots[i].pos ? 0 : 1) : 0; };
    for (let pass = 0, better = true; better && pass < 6; pass++) {
      better = false;
      for (let a = 0; a < 11; a++) for (let b = a + 1; b < 11; b++) {
        if (!out[a] || !out[b]) continue;
        if (pen(out[a], b) + pen(out[b], a) < pen(out[a], a) + pen(out[b], b)) { [out[a], out[b]] = [out[b], out[a]]; better = true; }
      }
    }
    return out;
  }
  autoPick() { this.M.lineup = this.bestXI(); this.save(); }
  // swap: a starting position gets a squad player (if he was starting somewhere else, the two swap)
  setSlot(slot, id) {
    const L = this.M.lineup, was = L.indexOf(id);
    if (was >= 0) [L[slot], L[was]] = [L[was], L[slot]]; else L[slot] = id;
    this.save();
  }
  setShape(shape) {
    if (!FORMATIONS[shape]) return;
    this.M.tactics.shape = shape;
    this.M.lineup = this.bestXI(shape, null, this.M.lineup);   // your 11 in the best spots (a better-fitting bench player can come in)
    this.save();
  }
  setTactic(k, v) { if (k === 'shape') return this.setShape(v); this.M.tactics[k] = v; this.save(); }
  setTaker(kind, id) { this.M.tactics.takers[kind] = this.M.tactics.takers[kind] === id ? null : id; this.save(); }

  // ---- what the match uses (the same names as the player career: squad / myShape / mySlot) ----
  get myShape() { return this.M ? this.M.tactics.shape : super.myShape; }
  get mySlot() { return -1; }   // (you're not on the pitch)
  squad(id, shape) {
    if (!this.M || id !== this.data.club) return super.squad(id, shape);
    const slots = this.slots;
    return this.M.lineup.map((pid, slot) => {
      const p = this.player(pid);
      return { slot, num: p.num, pos: slots[slot].label, name: p.name, rating: this.matchRating(p, slots[slot]), star: !!p.star, mid: p.id, line: p.line, fit: p.fit, own: p.pos };
    });
  }
  // the team's strength for a simulated game: the average of the 11 picked (tired / out of position = lower)
  get lineupStrength() { const S = this.squad(this.data.club); return S.reduce((a, p) => a + p.rating, 0) / S.length; }

  // ---- a player career's own things a manager doesn't have ----
  bodyAfter() {} tidyBody() {} contractYear() {} summerRest() {}
  get injured() { return false; }
  get fitness() { return 100; }
  pressNow() { return null; }
  makeRumours(perf) { return (super.makeRumours(perf) || []).filter((r) => !r.you); }   // (no transfer talk about YOU: you're the boss)

  // after a match: who played gets tired (90 minutes = −16, less for a sub), then everyone gets some back over
  // the week (more when they're very tired). Someone who plays every game settles at about 80% — a bit
  // slower; one game's rest and he's nearly fresh again.
  afterMatch(mine, theirs, mins = {}) {
    const M = this.M, S = M.stats; S.p++; S.gf += mine; S.ga += theirs;
    if (mine > theirs) S.w++; else if (mine < theirs) S.l++; else S.d++;
    for (const p of M.squad) {
      const m = mins[p.id] || 0, used = m > 0 ? Math.max(3, Math.round(16 * Math.min(90, m) / 90)) : 0, f = p.fit - used;
      p.fit = clamp(Math.round(f + 7 + (100 - f) * 0.25), 30, 100);
    }
    this.save();
  }
  // QUICK SIM a whole match from the hub: your 11 (and how tired they are) decide how strong you are
  skipMatch() {
    const tie = this.specialTie(), fx = tie || this.nextFixture(); if (!fx) return null;
    const D = this.data, S = { ...D.strengths, [D.club]: Math.round(this.lineupStrength) };
    let hg, ag, pens = null;
    if (tie && tie.knockout) ({ hg, ag, pens } = simulateCup(fx.home, fx.away, S));
    else [hg, ag] = simulate(fx.home, fx.away, S);
    const perf = { goals: 0, assists: 0, rating: 0, skipped: true };
    const res = tie ? (tie.comp === 'elite' ? this.finishEliteMatch(hg, ag, perf, pens) : this.finishCupMatch(hg, ag, perf, pens)) : this.finishMatch(hg, ag, perf);
    const mine = fx.isHome ? hg : ag, theirs = fx.isHome ? ag : hg;
    this.afterMatch(mine, theirs, Object.fromEntries(this.M.lineup.map((id) => [id, 90])));
    return { ...res, hg, ag, fx, tie };
  }
  newSeason() {
    const r = super.newSeason();
    for (const p of this.M.squad) p.fit = 100;   // (a summer's rest)
    this.save();
    return r;
  }
}
