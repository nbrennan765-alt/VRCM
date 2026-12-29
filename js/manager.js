// ============================================================
// manager.js — MANAGER CAREER (4.0)
// You're the manager, not a player. Your own save (separate from your player career), the same
// leagues, cups and clubs. You pick the starting 11 and the bench from an 18-man squad, the
// formation and the tactics (attack / balanced / defend, pressing, set-piece takers), give a team
// talk before the game and at half-time (3 things to say — it changes how they play), then watch
// from the touchline and make the subs. Players get tired if they play every week (rotate!).
// ============================================================
import { Career, squadOf, hashS, FIRST, LAST, SHIRT, SLOT_POS, simulate, simulateCup } from './career.js';
import { teamById, TEAMS } from './teams.js';
import { FORMATIONS, formationOf } from './formations.js';

const MKEY = 'vrcm.manager.v1';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const SHAPES = ['433', '442', '4231', '352', '532', '41212'];
export const MAX_SUBS = 5;

// ---------- (4.0) MONEY, CONTRACTS AND TRANSFERS ----------
// Every player has an age, a value and a contract: how many seasons, his wages (€ thousands a week),
// his role (Key player / Starter / Rotation / Backup — he gets unhappy if he doesn't get the games he
// was promised) and a release clause (any club that pays it can take him). Your club has a transfer
// budget and a wage budget. Buy and sell in the transfer windows: the summer, and January (after
// Gameweek 19, for 3 games). Contract talks happen in your office.
export const MAX_SQUAD = 25, MIN_SQUAD = 16, BENCH = 7;
export const ROLES = ['star', 'starter', 'rotation', 'backup'];
export const ROLE_NAME = { star: 'Key player', starter: 'Starter', rotation: 'Rotation', backup: 'Backup' };
export const CLAUSES = [0, 1.5, 2, 3];   // none, or × his value
// what a player is worth (€ millions): better and younger = more
export function valueOf(rating, age) {
  const ageMul = age <= 21 ? 1.4 : age <= 25 ? 1.2 : age <= 29 ? 1 : age <= 31 ? 0.7 : age <= 33 ? 0.45 : 0.25;
  return Math.max(0.02, Math.round(0.06 * Math.pow(1.17, rating - 60) * ageMul * 100) / 100);
}
// what he's paid (€ thousands a week)
export const wageOf = (rating, age) => Math.max(1, Math.round((1 + valueOf(rating, Math.min(age, 29)) * 3.2) * 2) / 2);
export const fmtM = (m) => (m >= 1 ? `€${(Math.round(m * 10) / 10).toFixed(1)}M` : `€${Math.max(0, Math.round(m * 1000))}K`);
export const fmtW = (k) => `€${k >= 10 ? Math.round(k) : Math.round(k * 2) / 2}K a week`;
export const wantYears = (age) => (age <= 23 ? 5 : age <= 27 ? 4 : age <= 30 ? 3 : age <= 32 ? 2 : 1);
const ageFor = (key, young) => (young ? 18 + (hashS(key + ':age') % 6) : 19 + (hashS(key + ':age') % 14));
const rnd = (a, b) => a + Math.random() * (b - a);
const r2 = (x) => Math.round(x * 100) / 100;
const sur = (n) => (n ? n.split(' ').slice(1).join(' ') || n : '');
// how a player's rating changes over the summer (young players get better, older ones slow down)
function growth(age) {
  const k = Math.floor(Math.random() * 3);
  return age <= 20 ? 2 + k : age <= 23 ? 1 + k : age <= 27 ? (k > 1 ? 1 : 0) : age <= 30 ? -(k > 1 ? 1 : 0) : age <= 32 ? -1 - (k > 1 ? 1 : 0) : -2 - (k > 0 ? 1 : 0);
}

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
  load() { super.load(); if (this.data && this.data.mgr) this.upgradeMgr(); }
  // (4.0) older manager saves (and a brand new one): ages, contracts, money, the bench of 7
  upgradeMgr() {
    const D = this.data, M = D.mgr; if (M.v >= 2) return;
    const s0 = D.strengths[D.club] ?? 70;
    for (const p of M.squad) {
      if (p.base === undefined) p.base = s0 + (p.off || 0);
      delete p.off;
      if (p.age === undefined) p.age = ageFor(D.club + ':' + p.id, p.id[0] === 'r');
      p.happy ??= 70; p.apps ??= 0; p.starts ??= 0; p.noStart ??= 0; p.listed ??= false;
    }
    // the roles they were promised: your best 3 starters are key players, the other starters starters, then rotation / backup
    if (!M.bench) M.bench = this.bestBench(M.lineup);
    const xi = M.lineup.filter(Boolean).slice().sort((a, b) => this.rating(this.player(b)) - this.rating(this.player(a)));
    const roleOf = (p) => (xi.indexOf(p.id) >= 0 ? (xi.indexOf(p.id) < 3 && p.line !== 'GK' ? 'star' : 'starter') : M.bench.includes(p.id) && p.line !== 'GK' ? 'rotation' : 'backup');
    for (const p of M.squad) if (!p.con) p.con = { years: 1 + (hashS(D.club + ':' + p.id + ':yrs') % 5), wage: wageOf(this.rating(p), p.age), role: roleOf(p), clause: 0 };
    M.offers ??= []; M.log ??= []; M.bought ??= []; M.abroad ??= []; M.bids ??= {}; M.noTalk ??= {}; M.nextId ??= 1;
    if (!M.money) { const w = M.squad.reduce((a, p) => a + p.con.wage, 0); M.money = { bank: r2(valueOf(s0 + 2, 26) * 2.2), cap: Math.ceil(w * 1.2 + wageOf(s0 + 3, 26) * 1.5) }; }   // (room for one or two good signings)
    M.v = 2;
  }

  startManager(clubId, difficulty = 'intermediate') {
    this.start('CM', clubId, difficulty);   // (the same leagues, cups and fixtures as a player career)
    const D = this.data; D.manager = true;
    const shape = formationOf(teamById(clubId));
    D.mgr = { squad: buildSquad(clubId, SHAPES.includes(shape) ? shape : '433'), lineup: null, stats: { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }, trophies: 0,
      tactics: { shape: SHAPES.includes(shape) ? shape : '433', mentality: 'balanced', press: 'normal', takers: { pen: null, fk: null, corner: null } } };
    D.mgr.lineup = this.bestXI(D.mgr.tactics.shape);
    this.upgradeMgr();   // (4.0: ages, contracts, money, the bench)
    this.save();
  }

  // ---- the squad ----
  player(id) { return this.M.squad.find((p) => p.id === id) || null; }
  rating(p) {
    const D = this.data, drift = (hashS(D.club + ':' + p.id + ':s' + D.season) % 3) - 1;
    return clamp(Math.round((p.base ?? (D.strengths[D.club] ?? 70) + (p.off || 0)) + drift), 40, 97);
  }
  // in a match: out of position, tired or unhappy = worse
  matchRating(p, slot) { return clamp(Math.round(this.rating(p) - slotPenalty(p, slot) - fitPenalty(p.fit) - (p.happy < 35 ? 2 : 0)), 40, 97); }
  get slots() { return FORMATIONS[this.M.tactics.shape].slots; }
  // the 7 on the bench for the next match, and the rest (reserves: not in the matchday squad)
  get benchIds() { const M = this.M; return (M.bench || []).filter((id) => this.player(id) && !M.lineup.includes(id)); }
  get reserveIds() { const L = new Set([...this.M.lineup, ...this.benchIds]); return this.M.squad.filter((p) => !L.has(p.id)).map((p) => p.id); }
  // the best 7 who aren't starting (with a keeper on the bench if there is one)
  bestBench(lineup = this.M.lineup) {
    const pool = this.M.squad.filter((p) => !lineup.includes(p.id)).sort((a, b) => (this.rating(b) - fitPenalty(b.fit)) - (this.rating(a) - fitPenalty(a.fit)));
    const B = pool.slice(0, BENCH);
    if (!B.some((p) => p.line === 'GK')) { const gk = pool.find((p) => p.line === 'GK'); if (gk && B.length) B[B.length - 1] = gk; else if (gk) B.push(gk); }
    return B.map((p) => p.id);
  }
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
  autoPick() { this.M.lineup = this.bestXI(); this.M.bench = this.bestBench(this.M.lineup); this.save(); }
  // swap: a starting position gets a squad player (if he was starting somewhere else, the two swap;
  // a bench player swaps with the one he replaces; a reserve sends him to the reserves)
  setSlot(slot, id) {
    const M = this.M, L = M.lineup, was = L.indexOf(id), cur = L[slot];
    if (was >= 0) [L[slot], L[was]] = [L[was], L[slot]];
    else { const bi = M.bench.indexOf(id); L[slot] = id; if (bi >= 0) M.bench[bi] = cur; }
    this.tidy(); this.save();
  }
  // a reserve onto the bench (or two bench players swap places)
  setBench(i, id) {
    const B = this.M.bench; if (this.M.lineup.includes(id)) return;
    const was = B.indexOf(id); if (was >= 0) [B[i], B[was]] = [B[was], B[i]]; else B[i] = id;
    this.tidy(); this.save();
  }
  // after anyone joins or leaves: no gaps in the 11, 7 on the bench, takers still at the club
  tidy() {
    const M = this.M, ids = new Set(M.squad.map((p) => p.id)), slots = this.slots;
    M.lineup = M.lineup.map((id) => (ids.has(id) ? id : null));
    M.bench = (M.bench || []).filter((id, i, a) => ids.has(id) && !M.lineup.includes(id) && a.indexOf(id) === i);
    for (let i = 0; i < 11; i++) if (!M.lineup[i]) {
      const pool = M.squad.filter((p) => !M.lineup.includes(p.id)).sort((a, b) => (this.rating(b) - slotPenalty(b, slots[i]) * 3) - (this.rating(a) - slotPenalty(a, slots[i]) * 3));
      if (pool[0]) { M.lineup[i] = pool[0].id; M.bench = M.bench.filter((x) => x !== pool[0].id); }
    }
    while (M.bench.length < BENCH) {
      const r = this.reserveIds.map((id) => this.player(id)).sort((a, b) => this.rating(b) - this.rating(a))[0];
      if (!r) break; M.bench.push(r.id);
    }
    for (const k of ['pen', 'fk', 'corner']) if (M.tactics.takers[k] && !ids.has(M.tactics.takers[k])) M.tactics.takers[k] = null;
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
    if (!this.M || id !== this.data.club) return this.otherSquad(id, shape);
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
  // (4.0) …and players who were promised games get unhappy when they don't play (resting a tired one is fine)
  afterMatch(mine, theirs, mins = {}, started = null) {
    const M = this.M, S = M.stats; S.p++; S.gf += mine; S.ga += theirs;
    if (mine > theirs) S.w++; else if (mine < theirs) S.l++; else S.d++;
    const st = started || Object.keys(mins).filter((id) => mins[id] >= 90);
    for (const p of M.squad) {
      const m = mins[p.id] || 0, used = m > 0 ? Math.max(3, Math.round(16 * Math.min(90, m) / 90)) : 0, f = p.fit - used;
      const started1 = st.includes(p.id), tired = p.fit < 75, role = p.con ? p.con.role : 'rotation';
      p.apps = (p.apps || 0) + (m > 0 ? 1 : 0); p.starts = (p.starts || 0) + (started1 ? 1 : 0); p.noStart = started1 ? 0 : (p.noStart || 0) + 1; p.noApp = m > 0 ? 0 : (p.noApp || 0) + 1;
      const d = role === 'star' ? (started1 ? 2 : tired ? 0 : -7) : role === 'starter' ? (started1 ? 2 : tired ? 0 : -5)
        : role === 'rotation' ? (m > 0 ? 2 : p.noStart >= 4 ? -3 : 0) : (m > 0 ? 1 : 0);
      p.happy = clamp(Math.round((p.happy ?? 70) + d + (70 - (p.happy ?? 70)) * 0.04), 0, 100);
      p.fit = clamp(Math.round(f + 7 + (100 - f) * 0.25), 30, 100);
    }
    this.windowTick();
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
    // (4.0) a quick sim makes 3 subs too: the 3 most tired starters come off for the bench players who need games
    const mins = Object.fromEntries(this.M.lineup.map((id) => [id, 90]));
    const tired = this.M.lineup.filter((id) => this.player(id).line !== 'GK').sort((a, b) => this.player(a).fit - this.player(b).fit).slice(0, 3);
    const need = this.benchIds.map((id) => this.player(id)).filter((p) => p.line !== 'GK').sort((a, b) => (b.noApp || 0) - (a.noApp || 0) || ROLES.indexOf(a.con.role) - ROLES.indexOf(b.con.role)).slice(0, tired.length);
    need.forEach((p, i) => { mins[tired[i]] = 68; mins[p.id] = 22; });
    this.afterMatch(mine, theirs, mins, this.M.lineup.slice());
    return { ...res, hg, ag, fx, tie };
  }
  // (4.0) a new season: prize money, everyone a year older (young players improve, old ones slow down),
  // contracts run down (0 left = he leaves), old players retire, youth players come up if the squad is small
  newSeason() {
    const M = this.M, D = this.data, pos = this.position(), sWas = D.strengths[D.club] ?? 70;
    const r = super.newSeason();
    const prize = r2(valueOf(sWas, 26) * (0.6 + (21 - pos) * 0.06) + (r.champions ? valueOf(sWas, 26) : 0) + (r.promoted ? valueOf(sWas, 26) * 0.8 : 0));
    M.money.bank = r2(M.money.bank + prize);
    const left = [], youth = [];
    for (const p of M.squad) {
      p.fit = 100; p.age++; p.base = clamp(p.base + growth(p.age), 40, 97); p.con.years--; p.apps = 0; p.starts = 0; p.noStart = 0;
      if (p.con.years <= 0) left.push({ p, why: 'contract' });
      else if (p.age >= 36 || (p.age >= 34 && Math.random() < 0.4)) left.push({ p, why: 'retired' });
    }
    for (const { p, why } of left) { this.removePlayer(p.id); this.log(why === 'retired' ? `${p.name} retired (age ${p.age})` : `${p.name} left: his contract ran out`); }
    // not enough players (or keepers)? youth players come up from the academy
    while (M.squad.length < MIN_SQUAD || M.squad.filter((p) => p.line === 'GK').length < 2) {
      const gkNeed = M.squad.filter((p) => p.line === 'GK').length < 2, line = gkNeed ? 'GK' : ['DEF', 'MID', 'FWD', 'DEF', 'MID'][youth.length % 5];
      const pos = { GK: 'GK', DEF: 'CB', MID: 'CM', FWD: 'ST' }[line], used = new Set(M.squad.map((q) => q.name.split(' ').pop()));
      const y = { id: 'y' + M.nextId++, name: nameFor(D.club, 'y' + M.nextId + D.season, used), line, pos, num: this.freeNum(), age: 17 + Math.floor(Math.random() * 2),
        base: clamp((D.strengths[D.club] ?? 70) - 12 + Math.floor(Math.random() * 7), 40, 90), fit: 100, happy: 80, apps: 0, starts: 0, noStart: 0, listed: false, joined: D.season };
      y.con = { years: 3, wage: wageOf(this.rating(y), y.age), role: 'backup', clause: 0 };
      M.squad.push(y); youth.push(y.name); this.log(`${y.name} (${y.age}, ${pos}) comes up from the youth team`);
    }
    M.offers = []; M.bids = {}; M.noTalk = {};
    M.money.cap = Math.ceil(Math.max(M.money.cap, this.wageBill * 1.08) * (r.promoted ? 1.2 : r.relegated ? 0.9 : 1.03));
    this.tidy();
    D.strengths[D.club] = clamp(Math.round(this.bestXI().reduce((a, id) => a + this.rating(this.player(id)), 0) / 11), 55, 95);
    M.seasonNote = { prize, left: left.map(({ p, why }) => `${p.name} (${why === 'retired' ? 'retired' : 'contract ended'})`), youth };
    this.windowTick();
    this.save();
    return { ...r, mgr: M.seasonNote };
  }

  // ================= (4.0) CONTRACTS, MONEY AND TRANSFERS =================
  get wageBill() { return Math.round(this.M.squad.reduce((a, p) => a + p.con.wage, 0) * 2) / 2; }
  get money() { return this.M.money; }
  log(txt) { const L = this.M.log; L.unshift({ txt, season: this.data.season, week: this.data.week }); if (L.length > 30) L.length = 30; }
  freeNum(pref) {
    const used = new Set(this.M.squad.map((p) => p.num));
    if (pref && !used.has(pref)) return pref;
    for (const n of [12, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40]) if (!used.has(n)) return n;
    return 41 + this.M.squad.length;
  }
  removePlayer(id) {
    const M = this.M; M.squad = M.squad.filter((p) => p.id !== id); M.offers = M.offers.filter((o) => o.pid !== id);
    this.tidy();
  }
  // the role he expects: the best 3 = key players, the best 11 = starters, then rotation, then backup
  // (a keeper only expects to play if he's your best keeper; the others are backups)
  expectRole(rating, exceptId = null, line = null) {
    const others = this.M.squad.filter((p) => p.id !== exceptId), better = others.filter((p) => this.rating(p) > rating && (line === 'GK' ? true : p.line !== 'GK')).length;
    if (line === 'GK' && others.some((p) => p.line === 'GK' && this.rating(p) >= rating)) return 'backup';
    return better < 3 ? 'star' : better < 11 ? 'starter' : better < 15 ? 'rotation' : 'backup';
  }
  // when the windows are open: the summer (season over, or before the first game) and January
  get window() {
    const D = this.data;
    if (this.seasonOver) return { open: true, kind: 'summer', key: `${D.season}-s`, name: 'Summer window' };
    if (D.week === 0) return { open: true, kind: 'summer', key: `${D.season}-p`, name: 'Summer window', left: 1 };
    if (D.week >= 19 && D.week < 22) return { open: true, kind: 'jan', key: `${D.season}-j`, name: 'January window', left: 22 - D.week };
    return { open: false, name: D.week < 19 ? `Opens after Gameweek 19 (in ${19 - D.week} game${19 - D.week === 1 ? '' : 's'})` : 'Opens in the summer' };
  }
  // ---- other clubs' squads: players you bought are gone (a new player takes his place), players you sold play for them ----
  otherSquad(id, shape) {
    const S = super.squad(id, shape); if (!this.M) return S;
    const M = this.M, base = squadOf(id);
    const out = S.map((p) => {
      const n = M.bought.filter((k) => k === `${id}:${p.slot}`).length;
      if (!n) return { ...p, key: `${id}:${p.slot}#0`, line: base[p.slot].line };
      const h = hashS(`${id}:${p.slot}:new${n}`);
      return { ...p, name: `${FIRST[h % FIRST.length]} ${LAST[(h >>> 8) % LAST.length]}`, rating: Math.max(45, p.rating - 3 * n), star: false, key: `${id}:${p.slot}#${n}`, line: base[p.slot].line };
    });
    for (const a of M.abroad.filter((x) => x.club === id)) {
      const c = out.filter((p) => p.line === a.line && !p.abroad).sort((x, y) => x.rating - y.rating)[0];
      if (c && c.rating < a.rating) Object.assign(c, { name: a.name, rating: a.rating, star: false, abroad: a.key, key: a.key });
    }
    return out;
  }
  // a player at another club, as the transfer market shows him
  target(club, p) {
    const D = this.data, t = teamById(club), slotPos = (FORMATIONS[formationOf(t)] || FORMATIONS['433']).slots[p.slot];
    const a = p.abroad ? this.M.abroad.find((x) => x.key === p.abroad) : null;
    const age = a ? a.age : ageFor(`${club}:${p.slot}:${p.name}`, false), value = valueOf(p.rating, age);
    return { key: p.key, club, slot: p.slot, name: p.name, line: p.line, pos: a ? a.pos : (slotPos && slotPos.pos) || p.pos, age, rating: p.rating, value,
      years: 1 + (hashS(p.key + ':' + D.season) % 4), star: !!p.star, abroad: p.abroad || null, clubName: t.name };
  }
  transferList(div, line = 'ALL') {
    const D = this.data, out = [];
    for (const t of TEAMS) {
      if (t.id === D.club || (D.divs[t.id] ?? t.div) !== div) continue;
      for (const p of this.otherSquad(t.id)) if (line === 'ALL' || p.line === line) out.push(this.target(t.id, p));
    }
    return out.sort((a, b) => b.rating - a.rating || a.value - b.value);
  }
  findTarget(key) {
    const [club] = key.split(':'); if (!teamById(club)) return null;
    const p = this.otherSquad(club).find((x) => x.key === key);
    return p ? this.target(club, p) : null;
  }
  // what his club wants for him (more for their star, less if his contract is nearly over)
  askingFee(t) {
    const D = this.data;
    let f = t.value * (t.star ? 1.5 : 1.15);
    if (t.years <= 1) f *= 0.65;
    if ((D.divs[t.club] ?? 0) === D.divs[D.club]) f *= 1.1;   // (a rival in your league)
    return r2(Math.max(0.02, f));
  }
  // YOUR BID: they accept, ask for more, or say no (3 tries a window). He might not want to come down a level.
  bid(t, fee) {
    const M = this.M, D = this.data, W = this.window, club = teamById(t.club);
    if (!W.open) return { msg: 'The transfer window is closed.' };
    if (fee > M.money.bank + 1e-6) return { msg: `You only have ${fmtM(M.money.bank)} to spend.` };
    if (M.squad.length >= MAX_SQUAD) return { msg: `Your squad is full (${MAX_SQUAD}). Sell or release someone first.` };
    let b = M.bids[t.key]; if (!b || b.w !== W.key) b = M.bids[t.key] = { w: W.key, n: 0, agreed: 0 };
    if (b.agreed) return { ok: true, msg: `${club.name} already said yes (${fmtM(b.agreed)}). Talk to him in your office.` };
    if (b.n >= 3) return { msg: `${club.name} won't talk to you again this window.` };
    const gap = (D.strengths[t.club] ?? club.strength) - (D.strengths[D.club] ?? 70);
    if (gap > 4 && hashS(t.key + W.key) % 100 < Math.min(85, (gap - 4) * 12)) return { msg: `${sur(t.name)} doesn't want to join a smaller club.`, no: true };
    b.n++;
    const ask = this.askingFee(t);
    if (fee >= ask - 1e-6) { b.agreed = r2(fee); this.save(); return { ok: true, msg: `${club.name} accept ${fmtM(fee)}! Now agree his contract in your office.` }; }
    this.save();
    if (fee >= ask * 0.85) return { msg: `${club.name} want ${fmtM(ask)}. (${3 - b.n} tr${3 - b.n === 1 ? 'y' : 'ies'} left)`, counter: ask };
    return { msg: `${club.name} say no — not enough. (${3 - b.n} tr${3 - b.n === 1 ? 'y' : 'ies'} left)` };
  }
  agreedFee(key) { const b = this.M.bids[key], W = this.window; return b && W.open && b.w === W.key ? b.agreed || 0 : 0; }
  // ---- CONTRACT TALKS (in the office): what he asks for, and what he says to your offer ----
  talkInfo(kind, who) {
    const r = kind === 'sign' ? who.rating : this.rating(who), age = who.age, exp = this.expectRole(r, kind === 'renew' ? who.id : null, who.line);
    const value = valueOf(r, age), greed = 0.96 + (hashS(who.name + ':' + this.data.season + kind) % 12) / 100;
    return { rating: r, age, exp, value, greed, want: wantYears(age), happy: kind === 'renew' ? who.happy : 75 };
  }
  // his asking wage for this offer (role, years, release clause) — null = he won't even think about that role
  asking(kind, info, offer) {
    let w = wageOf(info.rating, info.age) * (kind === 'sign' ? 1.15 : 1.05);
    const diff = ROLES.indexOf(offer.role) - ROLES.indexOf(info.exp);
    if (diff >= 2) return null;
    w *= diff === 1 ? 1.2 : diff < 0 ? 0.92 : 1;
    const c = offer.clauseX || 0; w *= c === 0 ? 1.12 : c >= 3 ? 1.06 : c >= 2 ? 1 : 0.94;
    w *= 1 + 0.05 * Math.abs(offer.years - info.want);
    if (info.happy < 35) w *= 1.25;
    return Math.max(1, Math.round(w * 2) / 2);
  }
  // your offer → { ok, msg, close } (he says yes if the wage is enough; 4 tries, then he walks out)
  offerContract(T) {
    const M = this.M, D = this.data, ask = this.asking(T.kind, T.info, T.offer);
    if (ask === null) return { msg: `"${ROLE_NAME[T.offer.role]}? No way. I'm better than that."` };
    const oldWage = T.kind === 'renew' ? T.who.con.wage : 0;
    if (this.wageBill - oldWage + T.offer.wage > M.money.cap + 1e-6) return { msg: `That's over your wage budget (${fmtW(M.money.cap)} for the whole squad).`, budget: true };
    if (T.kind === 'sign' && M.squad.length >= MAX_SQUAD) return { msg: `Your squad is full (${MAX_SQUAD}). Sell or release someone first.`, end: true };
    if (T.kind === 'sign') { const fee = this.agreedFee(T.who.key); if (!fee) return { msg: 'The fee isn\'t agreed any more (the window closed?).', end: true }; if (fee > M.money.bank + 1e-6) return { msg: 'You can\'t afford the fee any more.', end: true }; }
    T.tries = (T.tries || 0) + 1;
    const need = ask * T.info.greed;
    if (T.offer.wage + 1e-6 >= need) { this.applyContract(T); return { ok: true, msg: T.kind === 'sign' ? '"Deal! I can\'t wait to play for you, boss."' : '"Deal! I\'m staying."' }; }
    if (T.tries >= 4) {
      if (T.kind === 'renew') M.noTalk[T.who.id] = D.season * 100 + D.week + 5;
      else { const b = M.bids[T.who.key]; if (b) { b.agreed = 0; b.n = 3; } }
      this.save();
      return { msg: '"I\'ve heard enough. I\'m off." He walks out.', end: true };
    }
    return T.offer.wage >= need * 0.9 ? { msg: '"Nearly there, boss. A little bit more."', close: true } : { msg: '"That\'s not enough. Not even close."' };
  }
  canTalk(id) { const D = this.data, n = this.M.noTalk[id]; return !n || n <= D.season * 100 + D.week; }
  applyContract(T) {
    const M = this.M, D = this.data, o = T.offer, yrs = o.years + (this.seasonOver ? 1 : 0);   // (in the summer the new deal starts next season)
    const con = { years: yrs, wage: o.wage, role: o.role, clause: o.clauseX ? r2(T.info.value * o.clauseX) : 0 };
    if (T.kind === 'renew') { T.who.con = con; T.who.happy = Math.max(T.who.happy, 78); this.log(`${T.who.name} signed a new ${o.years}-year contract`); }
    else {
      const t = T.who, fee = this.agreedFee(t.key), used = new Set(M.squad.map((q) => q.name.split(' ').pop()));
      void used;
      M.money.bank = r2(M.money.bank - fee);
      const p = { id: 'b' + M.nextId++, name: t.name, line: t.line, pos: t.pos, num: this.freeNum(), base: t.rating, age: t.age, fit: 100, happy: 82,
        apps: 0, starts: 0, noStart: 0, listed: false, joined: D.season, from: t.club, con };
      if (t.abroad) M.abroad = M.abroad.filter((a) => a.key !== t.abroad); else M.bought.push(t.key.split('#')[0]);
      delete M.bids[t.key];
      M.squad.push(p); this.tidy();
      // he goes straight on the bench (instead of the weakest outfield player there)
      if (!M.lineup.includes(p.id) && !M.bench.includes(p.id)) {
        const out = M.bench.filter((id) => this.player(id).line !== 'GK').sort((a, b) => this.rating(this.player(a)) - this.rating(this.player(b)))[0];
        if (M.bench.length < BENCH) M.bench.push(p.id); else if (out && this.rating(this.player(out)) < this.rating(p)) M.bench[M.bench.indexOf(out)] = p.id;
      }
      this.log(`SIGNED ${t.name} from ${teamById(t.club).name} for ${fmtM(fee)}`);
      T.newId = p.id;
    }
    this.save();
  }
  // ---- SELLING ----
  canSell(p) {
    const M = this.M;
    if (M.squad.length <= MIN_SQUAD) return `You need at least ${MIN_SQUAD} players.`;
    if (p.line === 'GK' && M.squad.filter((q) => q.line === 'GK').length <= 2) return 'You need at least 2 goalkeepers.';
    return null;
  }
  sell(p, club, fee, why = 'sold') {
    const M = this.M;
    M.money.bank = r2(M.money.bank + fee);
    M.abroad.push({ key: 'a' + M.nextId++, club, name: p.name, line: p.line, pos: p.pos, rating: this.rating(p), age: p.age });
    this.removePlayer(p.id);
    this.log(why === 'clause' ? `${p.name} LEFT: ${teamById(club).name} paid his release clause (${fmtM(fee)})` : `SOLD ${p.name} to ${teamById(club).name} for ${fmtM(fee)}`);
  }
  acceptOffer(oid) {
    const M = this.M, o = M.offers.find((x) => x.id === oid); if (!o) return { msg: 'That offer has gone.' };
    const p = this.player(o.pid); if (!p) return { msg: 'He has already gone.' };
    const no = this.canSell(p); if (no) return { msg: no };
    this.sell(p, o.club, o.fee); this.save();
    return { ok: true, msg: `${p.name} has joined ${teamById(o.club).name}. +${fmtM(o.fee)}` };
  }
  rejectOffer(oid) {
    const M = this.M, o = M.offers.find((x) => x.id === oid); if (!o) return;
    const p = this.player(o.pid), D = this.data;
    if (p && !p.listed && (D.strengths[o.club] ?? 70) > (D.strengths[D.club] ?? 70) + 3) p.happy = Math.max(0, p.happy - 6);   // (he wanted that move)
    M.offers = M.offers.filter((x) => x.id !== oid); this.save();
  }
  toggleList(id) { const p = this.player(id); if (p) { p.listed = !p.listed; this.save(); } }
  // RELEASE him (free transfer): you pay half of what's left on his contract
  releaseCost(p) { return r2(p.con.wage * 40 * Math.max(1, p.con.years - (this.seasonOver ? 1 : 0)) / 1000 * 0.5); }
  release(id) {
    const M = this.M, p = this.player(id); if (!p) return { msg: '' };
    const no = this.canSell(p); if (no) return { msg: no };
    const c = this.releaseCost(p); if (c > M.money.bank + 1e-6) return { msg: `Releasing him costs ${fmtM(c)} — you don't have that.` };
    M.money.bank = r2(M.money.bank - c); this.removePlayer(id); this.log(`RELEASED ${p.name} (cost ${fmtM(c)})`); this.save();
    return { ok: true, msg: `${p.name} has been released.` };
  }
  // ---- while a window is open: other clubs make offers for your players (more if you've listed him or he's
  // unhappy). A club that can afford his RELEASE CLAUSE just pays it, and he's gone. Once a game week.
  windowTick() {
    const M = this.M, D = this.data, W = this.window;
    if (!W.open) { M.offers = []; return; }
    M.offers = M.offers.filter((o) => o.w === W.key && this.player(o.pid));
    const tick = W.key + ':' + D.week; if (M.tickW === tick) return; M.tickW = tick;
    const ours = D.strengths[D.club] ?? 70;
    for (const p of M.squad.slice()) {
      if (M.offers.some((o) => o.pid === p.id) || M.offers.length >= 4) continue;
      const r = this.rating(p), v = valueOf(r, p.age);
      let ch = 0.05 + Math.max(0, r - ours) * 0.01; if (p.listed) ch *= 4; if (p.happy < 35) ch *= 2.5;
      if (Math.random() > ch) continue;
      const clubs = TEAMS.filter((t) => t.id !== D.club && Math.abs((D.strengths[t.id] ?? t.strength) - r) <= 6);
      if (!clubs.length) continue;
      const t = clubs[Math.floor(Math.random() * clubs.length)], fee = r2(v * (p.listed ? rnd(0.7, 1.05) : rnd(0.85, 1.3)));
      if (p.con.clause > 0 && fee * 1.4 >= p.con.clause && (D.strengths[t.id] ?? t.strength) >= ours - 2 && !this.canSell(p) && M.clauseW !== W.key) {
        M.clauseW = W.key; this.sell(p, t.id, p.con.clause, 'clause'); M.lastClause = { name: p.name, club: t.name, fee: p.con.clause }; continue;
      }
      M.offers.push({ id: 'o' + M.nextId++, pid: p.id, club: t.id, fee, w: W.key });
    }
  }
}
