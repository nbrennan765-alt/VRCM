// ============================================================
// career.js — VRCM career mode: the Premier Division and the Championship.
// Your player, your club, 38-gameweek seasons (every team plays
// every other team home and away) in BOTH leagues at once,
// simulated results for the other games, league tables, stats,
// upgrade points, and promotion / relegation (top 3 of the
// Championship go up, bottom 3 of the Prem go down).
// Everything is saved on the headset (localStorage).
// ============================================================
import { TEAMS, teamById, DIVISIONS, DIV_IDS, COUNTRIES, isTopDiv, countryOfDiv, divById, venueTier } from './teams.js';
import { FORMATIONS, formationOf, shapeFor, slotFor, shapeVs } from './formations.js';
import { managerOf } from './managers.js';
import { rollInjury, DAY_OF, restDay, MIN_FIT, SESSIONS, daysText, aInjury } from './injuries.js';

// ---------- made-up squads for the other clubs (for the news: same names all season) ----------
const FIRST = ['Alfie', 'Ben', 'Callum', 'Danny', 'Eli', 'Finn', 'George', 'Harvey', 'Isaac', 'Jake', 'Kai', 'Leon', 'Mason', 'Owen', 'Piers', 'Reece',
  'Sam', 'Theo', 'Tyler', 'Vinnie', 'Will', 'Zak', 'Ashton', 'Billy', 'Ellis', 'Frankie', 'Gabe', 'Joel', 'Kieran', 'Luca', 'Noah', 'Oscar', 'Sonny',
  'Toby', 'Ryan', 'Jordan', 'Liam', 'Mateo', 'Rafael', 'Kofi', 'Tomas', 'Yusuf', 'Andre', 'Felix', 'Hugo', 'Niko', 'Sami', 'Dario'];
const LAST = ['Ashdown', 'Barlow', 'Cartwright', 'Fairley', 'Hollis', 'Ingram', 'Jessop', 'Kettle', 'Lowther', 'Marsden', 'Norcross', 'Oakes', 'Pennock',
  'Quigley', 'Radcliffe', 'Sefton', 'Thorne', 'Underwood', 'Vickers', 'Whitlock', 'Yardley', 'Brindle', 'Calder', 'Dunford', 'Elwood', 'Foxley', 'Gresham',
  'Hadley', 'Kinsella', 'Mabbott', 'Nuttall', 'Okafor', 'Pires', 'Ruskin', 'Sowerby', 'Tolland', 'Varga', 'Wexford', 'Adeyemi', 'Bastos', 'Castell',
  'Danjuma', 'Eriksen-Moss', 'Ferro', 'Haldane', 'Iwobi-Lane', 'Janssen', 'Kowal', 'Lindqvist', 'Moreau', 'Novak', 'Ortega', 'Petrov', 'Rinaldi', 'Silva-Hart', 'Tanaka', 'Uddin', 'Vela'];
const SQUADS = new Map();
export { FIRST, LAST };   // (4.0: the manager career names its reserves the same way)
export function hashS(str) { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
export function squadOf(id) {
  if (SQUADS.has(id)) return SQUADS.get(id);
  const used = new Set(), sq = [];
  for (let slot = 0; slot < 11; slot++) {
    let k = 0, nm;
    do { const h = hashS(id + ':' + slot + ':' + k++); nm = `${FIRST[h % FIRST.length]} ${LAST[(h >>> 8) % LAST.length]}`; } while (used.has(nm) && k < 20);
    used.add(nm);
    sq.push({ name: nm, line: slot === 0 ? 'GK' : slot <= 4 ? 'DEF' : slot <= 7 ? 'MID' : 'FWD', w: slot === 0 ? 0 : slot <= 4 ? 0.5 : slot <= 7 ? 1.4 : slot === 9 ? 3.4 : 2.2 });
  }
  // PLAYER RATINGS (0.5): each player is a bit better or worse than his club (−5…+5), every squad
  // has one STAR (+7…+9) — and the squad's average stays the club's strength
  const star = [9, 8, 10, 7, 5][hashS(id + ':star') % 5];
  for (let slot = 0; slot < 11; slot++) {
    const h = hashS(id + ':r' + slot);
    sq[slot].off = slot === star ? 7 + (h % 3) : slot === 0 ? (h % 7) - 3 : (h % 11) - 5;
  }
  const mean = sq.reduce((a, p) => a + p.off, 0) / 11;
  for (const p of sq) p.off = Math.round(p.off - mean);
  sq.star = star;
  SQUADS.set(id, sq); return sq;
}
// shirt numbers + positions of the 11 slots (4-3-3)
export const SHIRT = [1, 2, 5, 4, 3, 6, 8, 10, 7, 9, 11];
export const SLOT_POS = ['GK', 'LB', 'CB', 'CB', 'RB', 'CM', 'CDM', 'CM', 'LW', 'ST', 'RW'];

// ---------- YOUR STADIUM (0.5) ----------
// Grounds come in 6 sizes. Good seasons earn stadium points, bad ones lose them:
// at +3 your club's ground grows one size, at −3 it shrinks one size. One step at a time.
export const GROUND_TIERS = ['tiny', 'compact', 'small', 'mid', 'big', 'elite'];
export const TIER_STARS = { tiny: 1, compact: 1.5, small: 2, mid: 3, big: 4, elite: 5 };
export const TIER_INFO = {
  tiny: 'A little local ground: one small stand',
  compact: 'A covered stand and a terrace',
  small: 'A small all-seater ground',
  mid: 'A one-tier bowl with a roof all round',
  big: 'A big two-tier stadium',
  elite: 'A huge three-tier super-stadium',
};
// stadium points for a season: where you finished (+ a cup win)
export function groundPoints(pos, wonCup = false) {
  const p = pos === 1 ? 3 : pos <= 4 ? 2 : pos <= 8 ? 1 : pos <= 14 ? 0 : pos <= 17 ? -1 : -2;
  return p + (wonCup ? 1 : 0);
}
// (0.8) the reserve who plays when a team-mate is injured
function reserveName(id, slot, season, sq) {
  const used = new Set(sq.map((p) => p.name));
  for (let k = 0; k < 20; k++) { const h = hashS(id + ':res:' + slot + ':' + season + ':' + k); const nm = `${FIRST[h % FIRST.length]} ${LAST[(h >>> 8) % LAST.length]}`; if (!used.has(nm)) return nm; }
  return 'Reserve';
}
function pickScorer(id) {
  const sq = squadOf(id), tot = sq.reduce((a, p) => a + p.w, 0);
  let r = Math.random() * tot;
  for (const p of sq) { r -= p.w; if (r <= 0) return p; }
  return sq[9];
}

// (0.8) who set up a goal: mostly midfielders and wingers, never the scorer (or the keeper, nearly)
function pickAssister(id, scorer) {
  const sq = squadOf(id), w = (p, slot) => (p.name === scorer ? 0 : slot === 0 ? 0.05 : slot <= 4 ? 0.7 : slot <= 7 ? 1.8 : slot === 9 ? 1.1 : 2.1);
  const tot = sq.reduce((a, p, i) => a + w(p, i), 0);
  let r = Math.random() * tot;
  for (let i = 0; i < sq.length; i++) { r -= w(sq[i], i); if (r <= 0) return sq[i]; }
  return sq[7];
}

// ---------- AWARDS NIGHT (0.8) ----------
// Switches on by itself at 1 pm (Irish / UK time) on Wednesday 23 December 2026.
export const AWARDS_AT = Date.UTC(2026, 11, 23, 13, 0, 0);
export const awardsOn = () => Date.now() >= AWARDS_AT;
// (our own award names and trophies — the Golden Ball is VRCM's best-player-in-the-world award)
export const AWARD_INFO = {
  boot: { name: 'Golden Boot', what: 'Top goalscorer', unit: ['goal', 'goals'], coins: 500 },
  assist: { name: 'Top Assists', what: 'Most assists', unit: ['assist', 'assists'], coins: 400 },
  glove: { name: 'Golden Glove', what: 'Most clean sheets', unit: ['clean sheet', 'clean sheets'], coins: 400 },
  poty: { name: 'Player of the Year', what: 'Best player in the league', unit: null, coins: 750 },
  ball: { name: 'Golden Ball', what: 'Best player in the world', unit: null, coins: 2000 },
};

export const UP_DOWN = 3; // clubs promoted / relegated each season

const KEY = 'vrcm.career.v1';

export const POSITIONS = [
  { id: 'GK', name: 'Goalkeeper', slot: 0, line: 'GK' },
  { id: 'LB', name: 'Left back', slot: 1, line: 'DEF' },
  { id: 'CB', name: 'Centre back', slot: 2, line: 'DEF' },
  { id: 'RB', name: 'Right back', slot: 4, line: 'DEF' },
  { id: 'CDM', name: 'Defensive mid', slot: 6, line: 'MID' },
  { id: 'CM', name: 'Centre mid', slot: 5, line: 'MID' },
  { id: 'CAM', name: 'Attacking mid', slot: 6, line: 'MID' },   // 0.5 (your team plays a shape with a No. 10 in it)
  { id: 'LW', name: 'Left wing', slot: 8, line: 'FWD' },
  { id: 'ST', name: 'Striker', slot: 9, line: 'FWD' },
  { id: 'RW', name: 'Right wing', slot: 10, line: 'FWD' },
];
export const ATTRS = [
  { id: 'pace', name: 'Pace', what: 'How long your sprint lasts' },   // (2.0) everyone sprints at 28 km/h
  { id: 'shooting', name: 'Shooting', what: 'Power + accuracy of power kicks' },
  { id: 'passing', name: 'Passing', what: 'Crisper, stronger normal touches' },
  { id: 'dribbling', name: 'Dribbling', what: 'Softer first touch, ball stays close' },
  { id: 'stamina', name: 'Stamina', what: 'Sprint meter refills faster' },
  { id: 'defending', name: 'Defending', what: 'Bigger tackle reach; keepers: diving' },
];
const WEIGHTS = {
  GK: { defending: 0.6, pace: 0.15, passing: 0.15, stamina: 0.1 },
  DEF: { defending: 0.4, pace: 0.2, stamina: 0.2, passing: 0.2 },
  MID: { passing: 0.3, dribbling: 0.2, stamina: 0.2, shooting: 0.15, defending: 0.15 },
  FWD: { shooting: 0.3, pace: 0.25, dribbling: 0.25, passing: 0.1, stamina: 0.1 },
};

export function positionById(id) { return POSITIONS.find((p) => p.id === id); }

// (1.0) UPGRADE POINTS from a match (made much harder — before, players hit 99 overall by gameweek 19):
//   +1 a goal · +1 an assist · a clean sheet: +3 for a defender, +5 for a goalkeeper · nothing else
// (keeping press-conference promises and lifting a cup still give their bonus)
export function matchPoints(perf, line, clean) {
  if (perf.skipped) return 0;
  return perf.goals + perf.assists + (clean ? (line === 'GK' ? 5 : line === 'DEF' ? 3 : 0) : 0);
}
export const upgradeCost = () => 1;   // every +1 costs 1 point

export function overall(player) {
  const w = WEIGHTS[positionById(player.pos).line];
  let s = 0; for (const k in w) s += player.attrs[k] * w[k];
  return Math.round(s);
}

// ---------- fixtures: round robin, then the same again with home/away swapped ----------
function makeFixtures(ids) {
  const arr = [...ids].sort(() => Math.random() - 0.5);
  const n = arr.length, rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const games = [];
    for (let i = 0; i < n / 2; i++) {
      let h = arr[i], a = arr[n - 1 - i];
      if ((r + i) % 2) [h, a] = [a, h];
      games.push([h, a]);
    }
    rounds.push(games);
    arr.splice(1, 0, arr.pop()); // rotate everyone except the first team
  }
  const second = rounds.map((g) => g.map(([h, a]) => [a, h]));
  return [...rounds, ...second]; // 38 gameweeks
}

function emptyTable(ids) {
  const t = {};
  for (const id of ids) t[id] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
  return t;
}
function newLeague(ids) { return { fixtures: makeFixtures(ids), results: [], table: emptyTable(ids) }; }

// Poisson goals from the two teams' strengths (home side gets a small boost)
function poisson(l) { let k = 0, p = 1; const L = Math.exp(-l); do { k++; p *= Math.random(); } while (p > L); return k - 1; }
export function simulate(home, away, strengths) {
  const r = (strengths[home] - strengths[away]) / 10;
  return [poisson(1.45 * Math.exp(0.38 * r) + 0.1), poisson(1.15 * Math.exp(-0.38 * r))];
}

// THE CUP: the top 8 of your country's top league AND the top 8 of its second league (after
// gameweek 2) — a 16-club knockout. England: the FC Cup · Spain: Copa Sol · Germany: Stern Pokal ·
// Italy: Coppa Aurora · France: Coupe Étoile. Cup games are more random, so upsets happen.
export const CUP_ROUNDS = [
  { name: 'Round of 16', week: 3 }, { name: 'Quarter-final', week: 12 },
  { name: 'Semi-final', week: 22 }, { name: 'Final', week: 32 },
];
export function simulateCup(home, away, strengths) {
  const r = (strengths[home] - strengths[away]) / 10 * 0.55;      // strength matters less in the cup
  let hg = poisson(1.35 * Math.exp(0.38 * r) + 0.1), ag = poisson(1.2 * Math.exp(-0.38 * r) + 0.1);
  let pens = null;
  if (hg === ag) {                                                  // draw → penalties (nearly a coin flip)
    const homeWins = Math.random() < 0.5 + r * 0.05;
    pens = homeWins ? [5, 4] : [4, 5];
    if (Math.random() < 0.4) pens = homeWins ? [4, 3] : [3, 4];
  }
  return { hg, ag, pens };
}

// ---------- THE ELITE CUP (0.5) — the best clubs of all 5 countries ----------
// The top 5 of every top league (season 1: the 5 strongest clubs in each) = 25 clubs.
// GROUP STAGE: 5 groups of 5 — one club from each country in every group — everyone plays the
// other 4 once (5 matchdays, each club rests once). The 5 group winners + the 3 best runners-up
// go into the QUARTER-FINALS, then SEMI-FINALS and the FINAL (one game; a draw = penalties).
// The final is at one of the big grounds (a different country each season).
export const ELITE = { name: 'Elite Cup', md: [5, 8, 11, 14, 17], ko: [{ name: 'Quarter-final', week: 24 }, { name: 'Semi-final', week: 28 }, { name: 'Final', week: 35 }],
  finals: ['mblue', 'mwhi', 'dory', 'milb', 'mars'] };
// a 5-team group: 5 matchdays of 2 games (one team rests each time)
function groupFixtures(ids) {
  const a = [...ids, null], rounds = [];
  for (let r = 0; r < 5; r++) {
    const games = [];
    for (let i = 0; i < 3; i++) if (a[i] && a[5 - i]) games.push([a[i], a[5 - i]]);
    rounds.push(games);
    a.splice(1, 0, a.pop());
  }
  // home or away: every club gets 2 home games and 2 away games
  const all = rounds.flat(), n = all.length, fair = [];
  for (let m = 0; m < 1 << n; m++) {
    const home = {}; all.forEach(([x, y], k) => { const h = m >> k & 1 ? y : x; home[h] = (home[h] || 0) + 1; });
    if (ids.every((id) => home[id] === 2)) fair.push(m);
  }
  const pick = fair.length ? fair[Math.floor(Math.random() * fair.length)] : 0;
  all.forEach((g, k) => { if (pick >> k & 1) g.reverse(); });
  return rounds;
}

export class Career {
  // (4.0) key: where it's saved — the player career and the MANAGER CAREER (manager.js) have their own saves
  constructor(key = KEY) { this.key = key; this.data = null; this.load(); }

  load() {
    try { this.data = JSON.parse(localStorage.getItem(this.key)) || null; } catch (e) { this.data = null; }
    if (this.data) this.upgradeSave();
  }
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch (e) { /* storage unavailable */ } }
  get exists() { return !!this.data; }
  reset() { this.data = null; try { localStorage.removeItem(this.key); } catch (e) { /* ignore */ } }

  // older saves (Prem only) → two leagues; new clubs get added
  upgradeSave() {
    const D = this.data;
    for (const t of TEAMS) if (D.strengths[t.id] === undefined) D.strengths[t.id] = t.strength;
    if (!D.difficulty) D.difficulty = 'expert';              // older careers keep today's AI
    if (D.cup === undefined) D.cup = null;
    if (!D.divs) {
      D.divs = {};
      for (const t of TEAMS) D.divs[t.id] = t.div;
      D.leagues = { 1: { fixtures: D.fixtures, results: D.results || [], table: D.table } };
      D.leagues[2] = newLeague(TEAMS.filter((t) => t.div === 2).map((t) => t.id));
      // the Championship has played the same number of gameweeks
      for (let w = 0; w < D.week; w++) this.playRound(2, w, null);
      delete D.fixtures; delete D.results; delete D.table;
      D.v = 2;
    }
    // 0.5: the 4 new countries — their leagues start now and catch up to this gameweek
    for (const t of TEAMS) if (D.divs[t.id] === undefined) D.divs[t.id] = t.div;
    for (const div of DIV_IDS) if (!D.leagues[div]) {
      D.leagues[div] = newLeague(TEAMS.filter((t) => D.divs[t.id] === div).map((t) => t.id));
      for (let w = 0; w < Math.min(D.week, 38); w++) this.playRound(div, w, null);
    }
    if (D.cup && !D.cup.country) D.cup.country = 'eng';
    if (D.elite === undefined) { D.elite = null; if (D.week < ELITE.md[0] - 1) this.drawElite(this.eliteEntrants(true)); }   // too late this season? it starts next season
    if (!D.cup && D.week >= 2 && D.week < 38) this.drawCup();   // join this season's cup
    this.save();
  }

  start(pos, clubId, difficulty = 'intermediate') {
    const strengths = {}, divs = {};
    for (const t of TEAMS) { strengths[t.id] = t.strength; divs[t.id] = t.div; }
    const ids = (d) => TEAMS.filter((t) => divs[t.id] === d).map((t) => t.id);
    this.data = {
      v: 2, season: 1, week: 0, club: clubId, strengths, divs, difficulty, cup: null,
      player: { pos, attrs: { pace: 60, shooting: 60, passing: 60, dribbling: 60, stamina: 60, defending: 60 }, points: 0 },
      seasonStats: { apps: 0, goals: 0, assists: 0, ratingSum: 0, cleanSheets: 0 },
      careerStats: { apps: 0, goals: 0, assists: 0, trophies: 0, promotions: 0 },
      leagues: Object.fromEntries(DIV_IDS.map((d) => [d, newLeague(ids(d))])), history: [],
    };
    this.drawElite(this.eliteEntrants(true));   // season 1: the strongest clubs
    this.save();
  }

  get club() { return teamById(this.data.club); }
  get div() { return this.data.divs[this.data.club]; }
  get divName() { return divById(this.div).name; }
  // your country: { id, name, divs: [top, second], cup, final }
  get country() { return countryOfDiv(this.div); }
  // your country's cup (if you moved abroad mid-season you join it next season)
  get cupCountry() { return this.country; }
  get cupName() { return this.country.cup; }
  // ---------- THE ELITE CUP (0.5) ----------
  // who gets in: the top 5 of each country's top league (season 1 / byStrength: the 5 strongest)
  eliteEntrants(byStrength = false) {
    const D = this.data;
    return COUNTRIES.map((C) => {
      const top = C.divs[0];
      if (byStrength) return TEAMS.filter((t) => D.divs[t.id] === top).sort((a, b) => D.strengths[b.id] - D.strengths[a.id]).slice(0, 5).map((t) => t.id);
      return this.sortedTable(top).slice(0, 5).map((r) => r.team.id);
    });
  }
  // the draw: one club from each country in every group, every group gets one of each country's 1st…5th
  drawElite(byCountry) {
    const D = this.data, order = COUNTRIES.map((c, i) => i).sort(() => Math.random() - 0.5), shift = Math.floor(Math.random() * 5);
    const groups = 'ABCDE'.split('').map((name, g) => {
      const ids = order.map((c, k) => byCountry[c][(g + k + shift) % 5]).filter(Boolean);
      const table = {}; for (const id of ids) table[id] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
      return { name, ids, fixtures: groupFixtures(ids.sort(() => Math.random() - 0.5)), results: [], table };
    });
    D.elite = { season: D.season, md: 0, groups, ko: ELITE.ko.map((r) => ({ ...r, ties: [], done: false })), koRound: -1, winner: null,
      final: ELITE.finals[(D.season - 1) % ELITE.finals.length] };
  }
  eliteTable(G) {
    return G.ids.map((id) => ({ team: teamById(id), ...G.table[id], gd: G.table[id].gf - G.table[id].ga }))
      .sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.team.name.localeCompare(b.team.name));
  }
  // the Elite Cup round due this gameweek: { kind: 'md', md } or { kind: 'ko', R }
  get eliteDue() {
    const E = this.data.elite, wk = this.data.week + 1;
    if (!E || E.winner) return null;
    if (E.md < 5) return ELITE.md[E.md] === wk ? { kind: 'md', md: E.md } : null;
    const R = E.ko[E.koRound];
    return R && !R.done && R.week === wk ? { kind: 'ko', R } : null;
  }
  // your Elite Cup game this gameweek (or null)
  eliteTie() {
    const due = this.eliteDue, E = this.data.elite, me = this.data.club;
    if (!due) return null;
    let g = null, label = '', knockout = false, final = false;
    if (due.kind === 'md') {
      const G = E.groups.find((x) => x.ids.includes(me)); if (!G) return null;
      g = G.fixtures[due.md].find(([h, a]) => h === me || a === me); if (!g) return null;   // (resting this matchday)
      label = `Group ${G.name} · Matchday ${due.md + 1}`;
    } else {
      const t = due.R.ties.find((x) => (x.h === me || x.a === me) && !x.winner); if (!t) return null;
      g = [t.h, t.a]; label = due.R.name; knockout = true; final = due.R.name === 'Final';
    }
    const isHome = g[0] === me;
    return { comp: 'elite', compName: ELITE.name, round: label, isHome, home: g[0], away: g[1], opponent: teamById(isHome ? g[1] : g[0]), knockout, final, venue: final ? E.final : null };
  }
  get inElite() {
    const E = this.data.elite, me = this.data.club;
    if (!E) return false;
    if (E.winner) return E.winner === me;
    if (E.md < 5) return E.groups.some((G) => G.ids.includes(me));
    const R = E.ko[E.koRound]; return !!R && R.ties.some((t) => t.h === me || t.a === me);
  }
  // play this gameweek's Elite Cup round. mine = your score { hg, ag, pens } if you played
  playEliteRound(mine = null) {
    const D = this.data, E = D.elite, due = this.eliteDue, me = D.club;
    if (!due) return null;
    let you = null;
    if (due.kind === 'md') {
      for (const G of E.groups) {
        const res = [];
        for (const [h, a] of G.fixtures[due.md]) {
          const yours = mine && (h === me || a === me);
          const sc = yours ? [mine.hg, mine.ag] : simulate(h, a, D.strengths);
          const H = G.table[h], A = G.table[a];
          H.p++; A.p++; H.gf += sc[0]; H.ga += sc[1]; A.gf += sc[1]; A.ga += sc[0];
          if (sc[0] > sc[1]) { H.w++; A.l++; H.pts += 3; } else if (sc[0] < sc[1]) { A.w++; H.l++; A.pts += 3; } else { H.d++; A.d++; H.pts++; A.pts++; }
          res.push({ h, a, hg: sc[0], ag: sc[1] });
          if (yours) { const mg = h === me ? sc[0] : sc[1], tg = h === me ? sc[1] : sc[0]; you = { won: mg > tg, drew: mg === tg }; }
        }
        G.results[due.md] = res;
      }
      E.md++;
      if (E.md === 5) {   // groups done: 5 winners + the 3 best runners-up → quarter-finals
        const tabs = E.groups.map((G) => this.eliteTable(G));
        const winners = tabs.map((T) => T[0].team.id);
        const second = tabs.map((T, gi) => ({ ...T[1], gi })).sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf).slice(0, 3);
        const groupOf = (id) => E.groups.findIndex((G) => G.ids.includes(id));
        let pool = [...winners, ...second.map((r) => r.team.id)], pairs = null;
        for (let tries = 0; tries < 60 && !pairs; tries++) {   // no team meets one from its own group
          const sh = [...pool].sort(() => Math.random() - 0.5), ok = [];
          for (let i = 0; i < 8; i += 2) ok.push([sh[i], sh[i + 1]]);
          if (ok.every(([x, y]) => groupOf(x) !== groupOf(y))) pairs = ok;
        }
        if (!pairs) { const sh = [...pool].sort(() => Math.random() - 0.5); pairs = [0, 2, 4, 6].map((i) => [sh[i], sh[i + 1]]); }
        E.koRound = 0; E.ko[0].ties = pairs.map(([h, a]) => ({ h, a, hg: null, ag: null, pens: null, winner: null }));
      }
    } else {
      const R = due.R;
      for (const t of R.ties) {
        if (t.winner) continue;
        const yours = mine && (t.h === me || t.a === me);
        let res;
        if (yours) {
          res = { hg: mine.hg, ag: mine.ag, pens: null };
          if (mine.hg === mine.ag) res.pens = mine.pens || ((Math.random() < 0.5 + (D.player.attrs.shooting - 60) / 200) === (t.h === me) ? [5, 4] : [4, 5]);
        } else res = simulateCup(t.h, t.a, D.strengths);
        Object.assign(t, res);
        t.winner = res.hg > res.ag ? t.h : res.hg < res.ag ? t.a : res.pens[0] > res.pens[1] ? t.h : t.a;
        if (yours) you = { won: t.winner === me, ...t };
      }
      R.done = true;
      const winners = R.ties.map((t) => t.winner);
      if (winners.length === 1) {
        E.winner = winners[0]; E.winnerWeek = D.week + 1;
        if (E.winner === me) D.careerStats.trophies++;
        D.eliteWinners = [...(D.eliteWinners || []), { season: D.season, id: E.winner }];
      } else {
        E.koRound++;
        E.ko[E.koRound].ties = [];
        for (let i = 0; i < winners.length; i += 2) E.ko[E.koRound].ties.push({ h: winners[i], a: winners[i + 1], hg: null, ag: null, pens: null, winner: null });
      }
    }
    this.save();
    return you;
  }
  // after your Elite Cup match: points like a league game, +3 for a win / going through, +12 for lifting the cup
  finishEliteMatch(hg, ag, perf, pens = null) {
    const tie = this.eliteTie();
    const you = this.playEliteRound({ hg, ag, pens }) || { won: false };
    const mine = tie.isHome ? hg : ag, theirs = tie.isHome ? ag : hg;
    const D = this.data, line = positionById(D.player.pos).line;
    const clean = theirs === 0 && (line === 'GK' || line === 'DEF');
    const outcome = tie.knockout ? (you.won ? 'W' : 'L') : mine > theirs ? 'W' : mine < theirs ? 'L' : 'D';
    const earned = perf.skipped ? 0 : matchPoints(perf, line, clean) + (you.won && tie.final ? 12 : 0);
    D.player.points += earned;
    if (!perf.skipped) { D.careerStats.goals += perf.goals; D.careerStats.assists += perf.assists; D.careerStats.apps++; }
    this.bodyAfter('elite', perf, tie.opponent); this.tidyBody();   // (0.8)
    this.save();
    return { outcome, earned, mine, theirs, clean, pens: you.pens || null, won: !!you.won, round: tie.round, final: tie.final, cup: tie.knockout, elite: true, knockout: tie.knockout, venue: tie.venue };
  }
  // your next special game this gameweek: an Elite Cup game first, then the domestic cup
  specialTie() {
    const e = this.eliteTie(); if (e) return e;
    const c = this.cupTie();
    return c ? { ...c, comp: 'cup', compName: this.cupName, knockout: true, venue: c.final ? this.country.final : null } : null;
  }

  // ---------- PLAYER RATINGS (0.5) ----------
  // a club's 11 players: { slot, num, pos, name, rating } — the better the club, the better the players.
  // Ratings follow the club's strength and move a point or so every season.
  squad(id, shape = formationOf(teamById(id))) {
    const D = this.data, base = D.strengths[id] ?? teamById(id).strength, sq = squadOf(id), F = FORMATIONS[shape].slots;
    const out = this.matesOut(id);   // (0.8) injured team-mates: a reserve plays instead
    return sq.map((p, slot) => {
      const drift = (hashS(id + ':' + slot + ':s' + D.season) % 3) - 1;
      const rating = Math.max(45, Math.min(97, Math.round(base + p.off + drift)));
      const o = out[slot];
      if (o) return { slot, num: SHIRT[slot], pos: F[slot].label, name: reserveName(id, slot, D.season, sq), rating: Math.max(45, rating - 6 - (hashS(id + ':res' + slot) % 3)), star: false, reserve: true, out: { name: p.name, inj: o.name, days: Math.max(1, o.until - this.body.day) } };
      return { slot, num: SHIRT[slot], pos: F[slot].label, name: p.name, rating, star: slot === sq.star };
    });
  }
  // ---------- FORMATIONS (0.5) ----------
  // the shape your team plays (the club's own, or one with your position in it) and your slot in it
  // (0.8) …and it changes with the opponent (formations.js shapeVs)
  get nextOpponent() { if (!this.data || this.seasonOver) return null; const fx = this.specialTie() || this.nextFixture(); return fx ? fx.opponent : null; }
  strengthGap(a, b) { const S = this.data.strengths; return (S[a.id] ?? a.strength) - (S[b.id] ?? b.strength); }
  get myShape() {
    const o = this.nextOpponent;
    return o ? shapeVs(this.club, o, this.strengthGap(this.club, o), this.data.player.pos, this.data.season) : shapeFor(this.club, this.data.player.pos);
  }
  // the shape an opponent plays against YOU
  oppShape(opp) { return shapeVs(opp, this.club, this.strengthGap(opp, this.club), null, this.data.season); }
  get mySlot() { const i = slotFor(this.myShape, this.data.player.pos); return i >= 0 ? i : positionById(this.data.player.pos).slot; }
  // ---------- YOUR STADIUM (0.5) ----------
  groundTier(id) { return (this.data.grounds && this.data.grounds[id]) || venueTier(teamById(id)); }
  groundStars(id) { return TIER_STARS[this.groundTier(id)] || 1; }
  get groundMeter() { return (this.data.groundMeter && this.data.groundMeter[this.data.club]) || 0; }
  get myCup() { const C = this.data.cup; return C && (C.country || 'eng') === this.country.id ? C : null; }
  league(div = this.div) { return this.data.leagues[div]; }
  get seasonOver() { return this.data.week >= 38; }
  // your game this gameweek: { home, away, isHome, opponent }
  nextFixture() {
    if (this.seasonOver) return null;
    const g = this.league().fixtures[this.data.week].find(([h, a]) => h === this.data.club || a === this.data.club);
    const isHome = g[0] === this.data.club;
    return { home: g[0], away: g[1], isHome, opponent: teamById(isHome ? g[1] : g[0]), week: this.data.week + 1 };
  }

  sortedTable(div = this.div) {
    const T = this.league(div).table;
    return Object.keys(T).map((id) => ({ team: teamById(id), ...T[id], gd: T[id].gf - T[id].ga }))
      .sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.team.name.localeCompare(b.team.name));
  }
  position() { return this.sortedTable().findIndex((r) => r.team.id === this.data.club) + 1; }

  addResult(div, h, a, hg, ag) {
    const T = this.league(div).table, H = T[h], A = T[a];
    H.p++; A.p++; H.gf += hg; H.ga += ag; A.gf += ag; A.ga += hg;
    if (hg > ag) { H.w++; A.l++; H.pts += 3; } else if (hg < ag) { A.w++; H.l++; A.pts += 3; } else { H.d++; A.d++; H.pts++; A.pts++; }
  }
  // play one gameweek of a league (your own game's score passed in as mine = {home, away, hg, ag})
  playRound(div, week, mine) {
    const L = this.league(div), results = [];
    for (const [h, a] of L.fixtures[week]) {
      const s = mine && h === mine.home && a === mine.away ? [mine.hg, mine.ag] : simulate(h, a, this.data.strengths);
      this.addResult(div, h, a, s[0], s[1]);
      results.push({ h, a, hg: s[0], ag: s[1] });
    }
    L.results[week] = results;
    return results;
  }

  // Called after you finish your match. perf = { goals, assists, rating }
  finishMatch(hg, ag, perf) {
    if (this.eliteDue) this.playEliteRound();   // Elite Cup games you're not in (or one you skipped: it's played for you)
    if (this.cupRoundDue && !this.cupTie()) this.playCupRound();   // cup games you're not in
    const D = this.data, fx = this.nextFixture(), myDiv = this.div;
    let results = [];
    for (const div of DIV_IDS) {   // every league in every country plays this gameweek
      const r = this.playRound(div, D.week, div === myDiv ? { home: fx.home, away: fx.away, hg, ag } : null);
      if (div === myDiv) results = r;
    }
    const mine = fx.isHome ? hg : ag, theirs = fx.isHome ? ag : hg;
    const outcome = mine > theirs ? 'W' : mine < theirs ? 'L' : 'D';
    const line = positionById(D.player.pos).line;
    const clean = theirs === 0 && (line === 'GK' || line === 'DEF') && !perf.skipped;
    // upgrade points (1.0): +1 a goal, +1 an assist, clean sheet +3 defender / +5 keeper (none if you missed it: injured)
    const earned = matchPoints(perf, line, clean);
    D.player.points += earned;
    const S = D.seasonStats;
    if (!perf.skipped) {
      S.apps++; S.goals += perf.goals; S.assists += perf.assists; S.ratingSum += perf.rating; if (clean) S.cleanSheets++;
      D.recentGoals = [...(D.recentGoals || []), perf.goals].slice(-5);   // (0.8) for the press: "you haven't scored in a while"
      D.careerStats.apps++; D.careerStats.goals += perf.goals; D.careerStats.assists += perf.assists;
    }
    this.bodyAfter('league', perf, fx.opponent);   // (0.8) fitness + injuries
    D.week++;
    if (D.week === 2 && !D.cup) this.drawCup();
    this.tidyBody();                  // (healed? needs next week's fixtures)
    D.week--;
    try { this.makeNews(fx, hg, ag, perf); } catch (e) { console.warn('news', e); }   // FC News for this gameweek
    D.week++;
    this.save();
    return { outcome, earned, mine, theirs, clean, results };
  }

  // ---------- FC NEWS: star players, upsets, the title race ----------
  makeNews(fx, hg, ag, perf) {
    const D = this.data, gw = D.week + 1, myDiv = this.div, S = D.strengths, [TOP, SEC] = this.country.divs;
    D.scorers = D.scorers || {};
    this.ensureAssists();
    const name = (id) => teamById(id).name;
    const big = (id, div) => S[id] >= 80 || this.sortedTable(div).slice(0, 4).some((r) => r.team.id === id);
    const stories = [];
    // who scored in every other league game this week (made-up squads, the same names all season)
    const scored = [], lates = [];
    for (const div of [TOP, SEC]) for (const r of (this.league(div).results[D.week] || [])) {
      for (const side of ['h', 'a']) {
        const id = r[side], n = side === 'h' ? r.hg : r.ag;
        if (id === D.club || !n) continue;
        const goals = new Map();
        for (let i = 0; i < n; i++) {
          const p = pickScorer(id); goals.set(p.name, (goals.get(p.name) || 0) + 1);
          if (div === myDiv && Math.random() < 0.75) { const a = pickAssister(id, p.name); D.assisters[id + '|' + a.name] = (D.assisters[id + '|' + a.name] || 0) + 1; }   // (0.8) assists too
        }
        for (const [who, g] of goals) {
          scored.push({ who, id, g, r, div });
          if (div === myDiv) D.scorers[id + '|' + who] = (D.scorers[id + '|' + who] || 0) + g;
        }
        const won = side === 'h' ? r.hg - r.ag === 1 : r.ag - r.hg === 1;
        if (won && Math.random() < 0.3) lates.push({ who: [...goals.keys()].pop(), id, r, div, min: 86 + Math.floor(Math.random() * 8) });
      }
    }
    const score = (r) => `${name(r.h)} ${r.hg}–${r.ag} ${name(r.a)}`;
    // 1) TITLE RACE — pinned to the top when it's close
    const left = 38 - gw;
    for (const div of myDiv === TOP ? [TOP] : [SEC, TOP]) {
      const T = this.sortedTable(div);
      if (T.length < 2 || gw < 5) continue;
      const gap = T[0].pts - T[1].pts;
      if (!(gap <= 3 || (gap <= 6 && left >= 8))) continue;
      const res = (id) => { const r = (this.league(div).results[D.week] || []).find((x) => x.h === id || x.a === id); if (!r) return ''; const me = r.h === id, f = me ? r.hg : r.ag, a = me ? r.ag : r.hg; return `${f > a ? 'won' : f < a ? 'lost' : 'drew'} ${f}–${a}`; };
      const lead = gap === 0 ? `${T[0].team.name} and ${T[1].team.name} are level on ${T[0].pts} points` : `${T[0].team.name} (${T[0].pts}) lead ${T[1].team.name} (${T[1].pts}) by ${gap} point${gap === 1 ? '' : 's'}`;
      stories.push({ kind: 'title', head: div === TOP ? 'TITLE RACE' : `${divById(div).short.toUpperCase()} RACE`, teams: [T[0].team.id, T[1].team.id],
        text: `${lead}${left > 0 ? ` with ${left} game${left === 1 ? '' : 's'} left` : ' — it goes down to the final day'}. This week: ${T[0].team.short} ${res(T[0].team.id)}, ${T[1].team.short} ${res(T[1].team.id)}.` });
    }
    // 2) YOUR MATCH
    const mine = fx.isHome ? hg : ag, theirs = fx.isHome ? ag : hg, opp = fx.isHome ? fx.away : fx.home;
    const youBit = perf.skipped ? 'You missed it (injured).' : perf.goals >= 3 ? `You scored a HAT-TRICK!` : perf.goals === 2 ? 'You scored twice.' : perf.goals === 1 ? 'You scored.' : perf.assists ? `You set up ${perf.assists === 1 ? 'a goal' : perf.assists + ' goals'}.` : `Your rating: ${perf.rating.toFixed(1)}.`;
    stories.push({ kind: perf.goals >= 2 ? 'star' : 'you', head: perf.goals >= 3 ? 'HAT-TRICK HERO: YOU' : perf.goals === 2 ? 'STAR MAN: YOU' : 'YOUR MATCH', teams: [D.club, opp],
      text: `${name(fx.home)} ${hg}–${ag} ${name(fx.away)} · ${mine > theirs ? 'a win' : mine < theirs ? 'a defeat' : 'a draw'}. ${youBit}` });
    // 2b) PRESS CONFERENCE (0.8): what you said before the game, and if you kept your promise
    {
      const P = D.press;
      if (P && P.league && P.season === D.season && P.week === D.week && P.picks && P.picks.length && !P.skipped) {
        const said = P.qs.map((q, i) => (P.picks[i] !== undefined ? q.answers[P.picks[i]] : null)).filter(Boolean);
        const best = said.find((a) => a.p) || said.find((a) => a.tone === 'cheeky') || said[0];
        const R = P.result, tail = R ? (R.kept.length && !R.broken.length ? ' And you kept your promise!' : R.broken.length && !R.kept.length ? " But you didn't keep your promise." : '') : '';
        stories.push({ kind: 'you', head: 'PRESS CONFERENCE', teams: [D.club, opp], text: `Before the game you said: "${best.t}"${tail}` });
      }
    }
    // 3) STAR PLAYERS of the gameweek (braces and hat-tricks; your division first)
    scored.sort((a, b) => b.g - a.g || (a.div === myDiv ? -1 : 1) || S[b.id] - S[a.id]);
    const stars = scored.filter((x) => x.g >= 2).slice(0, 2);
    if (!stars.length && lates.length) {
      const l = lates.sort((a, b) => (a.div === myDiv ? -1 : 1))[0];
      stories.push({ kind: 'star', head: 'LATE WINNER', teams: [l.id], text: `${l.who} won it for ${name(l.id)} in the ${l.min}th minute! ${score(l.r)}.` });
    }
    for (const x of stars) stories.push({ kind: 'star', head: x.g >= 3 ? `HAT-TRICK: ${x.who.toUpperCase()}` : `STAR MAN: ${x.who.toUpperCase()}`, teams: [x.id],
      text: `${x.who} scored ${x.g >= 3 ? x.g === 3 ? 'a hat-trick' : x.g + ' goals' : 'twice'} for ${name(x.id)}. ${score(x.r)}.` });
    // 4) UPSETS in big matches (league and cup): a much weaker side beats a big club
    const ups = [];
    for (const div of [TOP, SEC]) for (const r of (this.league(div).results[D.week] || [])) {
      if (r.hg === r.ag || r.h === D.club || r.a === D.club) continue;   // (your own game is already the 'your match' story)
      const w = r.hg > r.ag ? r.h : r.a, l = r.hg > r.ag ? r.a : r.h;
      if (S[l] - S[w] >= 6 && big(l, div)) ups.push({ w, l, r, gap: S[l] - S[w] + (r.h === l ? 2 : 0), cup: false });
    }
    const CR = D.cup && D.cup.rounds.find((R) => R.done && R.week === gw);
    if (CR) for (const t of CR.ties) {
      const w = t.winner, l = w === t.h ? t.a : t.h;
      if (S[l] - S[w] >= 5) ups.push({ w, l, r: t, gap: S[l] - S[w] + 3, cup: CR.name });
    }
    ups.sort((a, b) => b.gap - a.gap);
    const cupN = D.cup ? (COUNTRIES.find((c) => c.id === (D.cup.country || 'eng')) || this.country).cup : this.cupName;
    for (const u of ups.slice(0, 2)) stories.push({ kind: 'upset', head: u.cup ? `${cupN.toUpperCase()} SHOCK!` : 'SHOCK RESULT!', teams: [u.w, u.l],
      text: `${name(u.w)} beat ${name(u.l)}${u.cup ? ` in the ${u.cup}` : ''}: ${score(u.r)}${u.r.pens ? ` (${u.r.pens[0]}–${u.r.pens[1]} on pens)` : ''}.` });
    // ELITE CUP: the final was played this week
    if (D.elite && D.elite.winner && D.elite.winnerWeek === gw) stories.push({ kind: 'title', head: 'ELITE CUP WINNERS!', teams: [D.elite.winner],
      text: `${name(D.elite.winner)} are the best club in all of the 5 countries: they won the Elite Cup final at ${teamById(D.elite.final).ground || teamById(D.elite.final).name}.` });
    // 5) GOLDEN BOOT (your division) — you're in it too
    const boot = Object.entries(D.scorers).map(([k, g]) => { const [id, who] = k.split('|'); return { id, who, g }; })
      .filter((x) => D.divs[x.id] === myDiv);
    boot.push({ id: D.club, who: 'You', g: D.seasonStats.goals });
    boot.sort((a, b) => b.g - a.g);
    if (boot[0] && boot[0].g >= 3) stories.push({ kind: 'boot', head: 'GOLDEN BOOT', teams: [boot[0].id],
      text: `${boot[0].who === 'You' ? 'YOU lead' : `${boot[0].who} (${name(boot[0].id)}) leads`} the scoring charts with ${boot[0].g} goals${boot[1] ? `, ahead of ${boot[1].who === 'You' ? 'you' : boot[1].who} on ${boot[1].g}` : ''}.` });
    // 6) TRANSFER RUMOURS (0.6): always kept (the other stories make room for them)
    let rumours = [];
    try { rumours = this.makeRumours(perf); } catch (e) { console.warn('rumours', e); }
    // INJURY NEWS (0.8): you hurt, you back, team-mates hurt — at the top
    const B = this.body, inj = (B.newsQ || []).slice(0, 2); B.newsQ = [];
    const deal = D.contractStory ? [D.contractStory] : []; D.contractStory = null;   // (0.9) a contract offer leads the news
    D.news = { season: D.season, gw, stories: [...deal, ...inj, ...stories.slice(0, Math.max(1, 6 - rumours.length - inj.length - deal.length)), ...rumours].slice(0, 6), seen: false };
  }

  // ---------- TRANSFER RUMOURS (0.6) ----------
  // Clubs talk about YOU when you play well (goals, assists, a high rating; more near a window).
  // The clubs in the rumours are the ones most likely to make you an offer when the window opens.
  // Also: big clubs after other teams' top scorers, and clubs after your own team-mates.
  makeRumours(perf) {
    const D = this.data, S = D.strengths, out = [], gw = D.week + 1, SS = D.seasonStats;
    const R = D.rumours && D.rumours.season === D.season ? D.rumours : (D.rumours = { season: D.season, you: [] });
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const name = (id) => teamById(id).name, sur = (n) => n.split(' ').slice(1).join(' ') || n;
    const win = gw < 19 ? 'January window' : gw < 22 ? 'transfer window' : 'summer window';
    // about YOU
    let chance = perf.skipped ? 0.04 : 0.12 + perf.goals * 0.18 + perf.assists * 0.08 + (perf.rating >= 7.5 ? 0.2 : 0) + ((gw >= 14 && gw <= 21) || gw >= 32 ? 0.15 : 0);
    if (this.joining) chance = 0;   // (already signed for a new club)
    if (Math.random() < Math.min(0.8, chance)) {
      const level = overall(D.player) + 4 + Math.min(8, Math.floor((SS.goals + SS.assists) / 3)) + (perf.goals >= 2 ? 3 : 0);
      const cands = TEAMS.filter((t) => t.id !== D.club && S[t.id] != null)
        .map((t) => ({ id: t.id, fit: Math.abs(S[t.id] - level) + Math.random() * 6 })).sort((a, b) => a.fit - b.fit).slice(0, 6);
      const c = cands.length ? pick(cands) : null;
      if (c) {
        const t = teamById(c.id), again = R.you.some((r) => r.id === c.id), cn = countryOfDiv(D.divs[c.id]);
        R.you.push({ id: c.id, gw });
        const why = perf.goals >= 3 ? 'after your hat-trick' : perf.goals === 2 ? 'after your two goals' : perf.goals ? 'after your goal this week' : perf.rating >= 7.5 ? 'after another big game' : SS.goals ? `(${SS.goals} goals this season)` : 'this week';
        const texts = again ? [`${t.name} are still keen on YOU. They could bid in the ${win}.`, `${t.name} scouts came back to watch YOU again.`]
          : [`${t.name} scouts watched YOU ${why}.`, `${t.name} boss ${managerOf(t).name} is a big fan of YOU.`, `${t.name} could make an offer for YOU in the ${win}.`,
            cn.id !== this.country.id ? `${t.name} want to take YOU to ${cn.name}!` : `${t.name} are keeping an eye on YOU ${why}.`];
        out.push({ kind: 'rumour', you: true, head: `RUMOUR: ${t.name.toUpperCase()} WANT YOU`, teams: [c.id, D.club],
          text: pick(texts) + (gw >= 19 && gw < 22 ? ' The window is open: check Transfers!' : '') });
      }
    }
    // other players
    if (Math.random() < 0.6) {
      if (Math.random() < 0.3) {
        // one of your team-mates
        const sq = this.squad(D.club).filter((p) => p.slot !== this.mySlot).sort((a, b) => b.rating - a.rating).slice(0, 4);
        const big = TEAMS.filter((t) => t.id !== D.club && S[t.id] > S[D.club] + 2);
        if (sq.length && big.length) {
          const p = pick(sq), b = pick(big);
          out.push({ kind: 'rumour', head: 'HANDS OFF!', teams: [b.id, D.club], text: pick([`${b.name} want your team-mate ${p.name} (${p.rating}). Your club say he is NOT for sale.`, `${b.name} are watching your team-mate ${p.name}. Will he leave?`]) });
        }
      } else {
        // a top scorer from another club
        const sc = Object.entries(D.scorers || {}).map(([k, g]) => { const [id, who] = k.split('|'); return { id, who, g }; })
          .filter((x) => x.g >= 2 && x.id !== D.club && teamById(x.id)).sort((a, b) => b.g - a.g).slice(0, 5);
        const x = sc.length ? pick(sc) : null, big = x ? TEAMS.filter((t) => t.id !== D.club && t.id !== x.id && S[t.id] >= S[x.id] + 4) : [];
        if (x && big.length) {
          const b = pick(big);
          out.push({ kind: 'rumour', head: `RUMOUR: ${b.name.toUpperCase()} WANT ${sur(x.who).toUpperCase()}`, teams: [b.id, x.id],
            text: pick([`${b.name} want ${x.who} from ${name(x.id)}. He has ${x.g} goals this season.`, `${x.who} (${name(x.id)}, ${x.g} goals) could join ${b.name} in the ${win}.`, `${name(x.id)} say ${x.who} is NOT for sale. ${b.name} want him.`]) });
        }
      }
    }
    return out.slice(0, 2);
  }

  // ---------- THE CUP (your country's) ----------
  drawCup() {
    const D = this.data, C = this.country, [TOP, SEC] = C.divs;
    const entrants = [...this.sortedTable(TOP).slice(0, 8), ...this.sortedTable(SEC).slice(0, 8)].map((r) => r.team.id);
    // normally rounds are GW 3, 12, 22, 32; a career joining later gets them pushed back
    const shift = Math.max(0, D.week + 1 - CUP_ROUNDS[0].week);
    if (CUP_ROUNDS[CUP_ROUNDS.length - 1].week + shift > 38) return; // too late for a cup this season
    D.cup = { country: C.id, entrants, round: 0, rounds: CUP_ROUNDS.map((r) => ({ ...r, week: r.week + shift, ties: [], done: false })), winner: null };
    this.makeTies(entrants.sort(() => Math.random() - 0.5));
  }
  makeTies(ids) {
    const R = this.data.cup.rounds[this.data.cup.round];
    R.ties = [];
    for (let i = 0; i < ids.length; i += 2) R.ties.push({ h: ids[i], a: ids[i + 1], hg: null, ag: null, pens: null, winner: null });
  }
  // the cup round due this gameweek (if any, and not played yet)
  get cupRoundDue() {
    const C = this.data.cup;
    if (!C || C.winner) return null;
    const R = C.rounds[C.round];
    return R && !R.done && R.week === this.data.week + 1 ? R : null;
  }
  // your cup tie this gameweek (null if you're not in it / already out)
  cupTie() {
    const R = this.cupRoundDue;
    if (!R) return null;
    const t = R.ties.find((x) => x.h === this.data.club || x.a === this.data.club);
    if (!t || t.winner) return null;
    const isHome = t.h === this.data.club;
    return { round: R.name, isHome, home: t.h, away: t.a, opponent: teamById(isHome ? t.a : t.h), final: R.name === 'Final' };
  }
  get inCup() {
    const C = this.data.cup;
    if (!C) return false;
    if (C.winner) return C.winner === this.data.club;
    const R = C.rounds[C.round];
    return !!R && R.ties.some((t) => (t.h === this.data.club || t.a === this.data.club));
  }
  // play out this gameweek's cup round. mine = your score { hg, ag } (home/away) if you played
  playCupRound(mine = null) {
    const C = this.data.cup, R = this.cupRoundDue;
    if (!R) return null;
    let you = null;
    for (const t of R.ties) {
      if (t.winner) continue;
      const isYours = mine && (t.h === this.data.club || t.a === this.data.club);
      let res;
      if (isYours) {
        res = { hg: mine.hg, ag: mine.ag, pens: null };
        if (mine.hg === mine.ag && mine.pens) res.pens = mine.pens;   // the shootout you actually took part in
        else if (mine.hg === mine.ag) {        // (no shootout played: simulated, a bit better with more shooting)
          const youHome = t.h === this.data.club;
          const youWin = Math.random() < 0.5 + (this.data.player.attrs.shooting - 60) / 200;
          res.pens = (youWin === youHome) ? [5, 4] : [4, 5];
        }
      } else res = simulateCup(t.h, t.a, this.data.strengths);
      Object.assign(t, res);
      t.winner = res.hg > res.ag ? t.h : res.hg < res.ag ? t.a : res.pens[0] > res.pens[1] ? t.h : t.a;
      if (isYours) you = { won: t.winner === this.data.club, ...t };
    }
    R.done = true;
    const winners = R.ties.map((t) => t.winner);
    if (winners.length === 1) {
      C.winner = winners[0];
      if (C.winner === this.data.club) this.data.careerStats.trophies++;
    } else { C.round++; this.makeTies(winners); }
    this.save();
    return you;
  }
  // after your cup match: points like a league game (+3 bonus for going through, +10 for lifting the cup)
  finishCupMatch(hg, ag, perf, pens = null) {
    if (this.eliteDue) this.playEliteRound();
    const tie = this.cupTie();
    const you = this.playCupRound({ hg, ag, pens });
    const mine = tie.isHome ? hg : ag, theirs = tie.isHome ? ag : hg;
    const D = this.data, line = positionById(D.player.pos).line;
    const clean = theirs === 0 && (line === 'GK' || line === 'DEF');
    const earned = perf.skipped ? 0 : matchPoints(perf, line, clean) + (you.won && tie.final ? 10 : 0);
    D.player.points += earned;
    if (!perf.skipped) { D.careerStats.goals += perf.goals; D.careerStats.assists += perf.assists; D.careerStats.apps++; }
    this.bodyAfter('cup', perf, tie.opponent); this.tidyBody();   // (0.8)
    this.save();
    return { outcome: you.won ? 'W' : 'L', earned, mine, theirs, clean, pens: you.pens, won: you.won, round: tie.round, final: tie.final, cup: true };
  }

  setDifficulty(level) { this.data.difficulty = level; this.save(); }

  // ---------- INJURIES + FITNESS (0.8) — see injuries.js ----------
  // body = { fit (% at day), day (of your last match), inj: {name, kind, until, total, vs} | null,
  //          mates: {club, list: {slot: {name, until}}}, med: {day, done: []}, newsQ: [] }
  get body() {
    const D = this.data;
    if (!D.body) D.body = { fit: 100, day: 0, inj: null, mates: { club: D.club, list: {} }, med: { day: 0, done: [] }, newsQ: [] };
    return D.body;
  }
  // the day your next match is on (Elite Cup: day 2, cup: day 3, league: day 6 of the gameweek)
  matchDay(kind) { return this.data.week * 7 + (DAY_OF[kind] || 6); }
  get nextKind() { if (this.seasonOver) return null; const t = this.specialTie(); return t ? t.comp : 'league'; }
  get nextDay() { const k = this.nextKind; return k ? this.matchDay(k) : 38 * 7 + 6; }
  // your fitness on a day (rest brings it back)
  fitAt(day) {
    const B = this.body; let f = B.fit;
    for (let d = 0, n = Math.min(60, Math.max(0, day - B.day)); d < n && f < 100; d++) f = Math.min(100, f + restDay(f));
    return Math.round(f);
  }
  get fitness() { return Math.min(100, this.fitAt(this.nextDay) + (this.body.boost || 0)); }   // fitness for your next match (rest + the medical room)
  // injured for your next match?
  get injured() { const B = this.body; return !!(B.inj && B.inj.until > this.nextDay); }
  // injured team-mates of a club: { slot: {name, until} }
  matesOut(id) { const M = this.data.body && this.data.body.mates; return M && M.club === id ? M.list : {}; }
  hurtMate(slot, inj, day) {
    const B = this.body, D = this.data;
    if (B.mates.club !== D.club) B.mates = { club: D.club, list: {} };
    if (slot === this.mySlot || B.mates.list[slot] || Object.keys(B.mates.list).length >= 3) return;
    const p = squadOf(D.club)[slot]; if (!p) return;
    B.mates.list[slot] = { name: inj.name, until: day + inj.days };
    B.newsQ.push({ kind: 'injury', head: `INJURY: ${p.name.toUpperCase()}`, teams: [D.club], text: `Your team-mate ${p.name} has ${aInjury(inj.name)}. He is out for ${daysText(inj.days)}. A reserve plays instead.` });
  }
  // after each of your matches (played or missed). perf: { cost, injury: {name, kind, days}, mates: [slots], skipped }
  bodyAfter(kind, perf = {}, opp = null) {
    if (!perf.skipped && perf.rating) { const D = this.data; D.recentRatings = [...(D.recentRatings || []), +perf.rating].slice(-5); this.checkContract(); }   // (0.9) form → contract offers
    const B = this.body, D = this.data, day = this.matchDay(kind);
    if (!perf.skipped) B.back = false;   // (the manager's "welcome back" is only for your first game back)
    else if (B.inj) B.inj.missed = (B.inj.missed || 0) + 1;
    B.fit = Math.max(MIN_FIT, Math.min(100, this.fitAt(day) + (B.boost || 0)) - (perf.skipped ? 0 : perf.cost || 0));
    B.day = day; B.boost = 0;
    if (perf.injury && !perf.skipped) {
      const I = perf.injury;
      B.inj = { name: I.name, kind: I.kind, until: day + I.days, total: I.days, vs: opp ? opp.name : '', from: day, missed: 0 };
      B.newsQ.push({ kind: 'injury', you: true, head: 'INJURY NEWS: YOU', teams: [D.club], text: `You picked up ${aInjury(I.name)}${opp ? ` against ${opp.name}` : ''}. You are out for about ${daysText(I.days)}. The physio in the medical room can get you back sooner.` });
    }
    for (const slot of perf.mates || []) this.hurtMate(slot, rollInjury('contact'), day);
    // the odd knock in training (team-mates)
    if (kind === 'league' && Math.random() < 0.07) {
      const slots = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((s) => s !== this.mySlot);
      this.hurtMate(slots[Math.floor(Math.random() * slots.length)], rollInjury(Math.random() < 0.5 ? 'muscle' : 'contact'), day);
    }
    B.med = { day, done: [] };   // the medical room is open again
  }
  // after the fixtures move on: who is fit again?
  tidyBody() {
    const B = this.body, D = this.data, nd = this.nextDay;
    if (B.inj && B.inj.until <= nd) {
      const I = B.inj, st = B.newsQ.find((x) => x.kind === 'injury' && x.you);
      if (!I.missed && st) {   // just a knock: fit again before your next match
        st.head = 'JUST A KNOCK'; st.kind = 'back';
        st.text = `You picked up ${aInjury(I.name)}${I.vs ? ` against ${I.vs}` : ''}, but you will be fit for the next match.`;
      } else B.newsQ.push({ kind: 'back', you: true, head: 'BACK FROM INJURY: YOU', teams: [D.club], text: `Good news: your ${I.name.toLowerCase()} has healed${I.missed ? ` after missing ${I.missed} match${I.missed === 1 ? '' : 'es'}` : ''}. You are fit to play again!` });
      B.inj = null; B.back = !!I.missed;
    }
    if (B.mates.club !== D.club) B.mates = { club: D.club, list: {} };
    for (const [slot, m] of Object.entries(B.mates.list)) if (m.until <= nd) delete B.mates.list[slot];
  }
  // the medical room: physio / ice bath / bike, one go each between two matches
  medDone(id) { const B = this.body; return B.med && B.med.day === B.day && B.med.done.includes(id); }
  medSession(id) {
    const B = this.body, S = SESSIONS[id];
    if (!S || this.medDone(id)) return null;
    if (!B.med || B.med.day !== B.day) B.med = { day: B.day, done: [] };
    const fitBefore = this.fitness, daysBefore = B.inj ? B.inj.until - B.day : 0, wasOut = this.injured;
    if (id === 'physio' && B.inj) B.inj.until -= S.days;
    else B.boost = (B.boost || 0) + S.fit;   // (on top of the rest you get before your next match)
    B.med.done.push(id);
    const healed = wasOut && !this.injured;
    if (healed) {   // the physio got you fit for your next match!
      B.newsQ = B.newsQ.filter((x) => !(x.kind === 'injury' && x.you));
      B.newsQ.push({ kind: 'back', you: true, head: 'BACK FROM INJURY: YOU', teams: [this.data.club], text: `The physio has sorted out your ${B.inj.name.toLowerCase()}. You are fit to play again!` });
      B.back = !!B.inj.missed; B.inj = null;
    }
    this.save();
    return { id, fitBefore, fitAfter: this.fitness, daysBefore, daysAfter: B.inj ? Math.max(0, B.inj.until - B.day) : 0, healed };
  }
  // injured: your next match is played without you (simulated, a little weaker)
  skipMatch() {
    const tie = this.specialTie(), fx = tie || this.nextFixture(); if (!fx) return null;
    const D = this.data, S = { ...D.strengths, [D.club]: (D.strengths[D.club] || 70) - 2 };
    let hg, ag, pens = null;
    if (tie && tie.knockout) ({ hg, ag, pens } = simulateCup(fx.home, fx.away, S));
    else [hg, ag] = simulate(fx.home, fx.away, S);
    const perf = { goals: 0, assists: 0, rating: 0, skipped: true };
    const res = tie ? (tie.comp === 'elite' ? this.finishEliteMatch(hg, ag, perf, pens) : this.finishCupMatch(hg, ag, perf, pens)) : this.finishMatch(hg, ag, perf);
    return { ...res, hg, ag, fx, tie };
  }
  // the summer: everyone is fit again (a very long injury can carry on into the new season)
  summerRest() {
    const B = this.body, shift = 38 * 7 + 42;
    B.fit = 100; B.boost = 0; B.med = { day: 0, done: [] };
    if (B.inj) { B.inj.until -= shift; if (B.inj.until <= 6) B.inj = null; }
    B.day = 0;
    B.mates = { club: this.data.club, list: {} };
  }

  upgrade(attr) {
    const P = this.data.player;
    if (P.points <= 0 || P.attrs[attr] >= 99) return false;
    P.attrs[attr]++; P.points--; this.save(); return true;
  }

  // who goes up / down this season (while the season is on, it's who WOULD)
  movers(country = this.country) {
    const [TOP, SEC] = country.divs, top = this.sortedTable(TOP), sec = this.sortedTable(SEC);
    return { up: sec.slice(0, UP_DOWN).map((r) => r.team.id), down: top.slice(-UP_DOWN).map((r) => r.team.id) };
  }

  // ---------- TRANSFER MARKET (0.5) ----------
  // Two windows a season: JANUARY (after Gameweek 19, open for 3 gameweeks) and the SUMMER
  // (when the season is over). Each window, 3 clubs come in for you: one from the other league in
  // your country (Prem ↔ Championship), one from a top league abroad and one from another
  // country again. The better you are (overall + goals), the bigger the clubs.
  // January: you play for your new club from the next match. Summer: you join them for the new season.
  get transferWindow() {
    const D = this.data;
    if (this.seasonOver) return { kind: 'summer', key: `${D.season}-summer`, name: 'Summer window', left: 0 };
    if (D.week >= 19 && D.week < 22) return { kind: 'january', key: `${D.season}-jan`, name: 'January window', left: 22 - D.week };
    return null;
  }
  // the transfer state for the open window (made the first time you look)
  get market() {
    const W = this.transferWindow, D = this.data;
    if (!W) return null;
    if (!D.transfer || D.transfer.key !== W.key) { D.transfer = { key: W.key, kind: W.kind, offers: this.makeOffers(W), signed: null, closed: false }; this.save(); }
    return D.transfer;
  }
  // a club signed in the summer window, waiting for the new season
  get joining() {
    const T = this.data.transfer;
    return T && T.kind === 'summer' && T.key === `${this.data.season}-summer` && T.signed ? teamById(T.signed) : null;
  }
  // which division a club will play in (in the summer: after promotion + relegation)
  divNext(id, W = this.transferWindow) {
    const div = this.data.divs[id];
    if (!W || W.kind !== 'summer') return div;
    const C = countryOfDiv(div), { up, down } = this.movers(C);
    return up.includes(id) ? C.divs[0] : down.includes(id) ? C.divs[1] : div;
  }
  makeOffers(W) {
    const D = this.data, ovr = overall(D.player);
    const level = ovr + 4 + Math.min(8, Math.floor((D.seasonStats.goals + D.seasonStats.assists) / 3));   // goals + assists get you noticed
    const linked = D.rumours && D.rumours.season === D.season ? D.rumours.you.map((r) => r.id) : [];   // (0.6: the rumours often come true)
    const pool = TEAMS.filter((t) => t.id !== D.club).map((t) => ({ id: t.id, div: this.divNext(t.id, W), fit: Math.abs(D.strengths[t.id] - level) + Math.random() * 7 - (linked.includes(t.id) ? 7 : 0) }));
    const best = (list) => list.sort((a, b) => a.fit - b.fit)[0];
    const cOf = (p) => countryOfDiv(p.div).id;
    const here = this.country.id, myDiv = this.divNext(D.club, W), other = this.country.divs.find((d) => d !== myDiv);
    const picks = [];
    const add = (list) => { const b = best(list.filter((p) => !picks.includes(p))); if (b) picks.push(b); };
    add(pool.filter((p) => p.div === other));                                  // 1) your country's other league (Prem ↔ Championship)
    add(pool.filter((p) => cOf(p) !== here && isTopDiv(p.div)));               // 2) a top-league club abroad
    add(pool.filter((p) => cOf(p) !== here && !picks.some((q) => cOf(q) === cOf(p))));   // 3) one more, from another country
    if (picks.length < 3) add(pool);
    return picks.sort((a, b) => (isTopDiv(b.div) - isTopDiv(a.div)) || D.strengths[b.id] - D.strengths[a.id]).map((p) => {
      const s = D.strengths[p.id], cn = countryOfDiv(p.div).name;
      const why = s >= ovr + 8 ? (isTopDiv(p.div) ? `A big club in ${cn}. They think you can be a star.` : 'They think you can become a star here.')
        : s <= ovr - 4 ? 'You would be their best player.' : 'They want you in their starting XI.';
      return { id: p.id, div: p.div, why: linked.includes(p.id) ? `The rumours were true! ${why}` : why, ...this.transferTerms(p.id) };   // (0.9) + contract
    });
  }
  // sign for one of the clubs that made an offer
  signFor(id) {
    const T = this.market, D = this.data;
    if (!T || T.signed || T.closed || !T.offers.some((o) => o.id === id)) return false;
    T.signed = id;
    if (T.kind === 'january') {
      const from = D.club;
      D.club = id;
      this.body.mates = { club: id, list: {} };   // (0.8) new team-mates
      this.joinContract(id, T.offers.find((o) => o.id === id));   // (0.9)
      (D.transfers = D.transfers || []).push({ season: D.season, week: D.week, from, to: id });
      this.transferNews(from, id);
    }
    this.save();
    return true;
  }
  // no thanks: stay where you are (the window shuts for you)
  stayPut() { const T = this.market; if (T && !T.signed) { T.closed = true; this.save(); } }
  transferNews(from, to) {
    const D = this.data, f = teamById(from), t = teamById(to), div = D.divs[to], fc = countryOfDiv(D.divs[from]), tc = countryOfDiv(div);
    const story = { kind: 'transfer', head: fc.id !== tc.id ? `DONE DEAL: OFF TO ${tc.name.toUpperCase()}` : 'DONE DEAL', teams: [to, from],
      text: `YOU have signed for ${t.name} from ${f.name}${fc.id !== tc.id ? ` — now playing in the ${divById(div).name} in ${tc.name}!` : D.divs[from] !== div ? (isTopDiv(div) ? ` and moved up to the ${divById(div).name}!` : ` and dropped into the ${divById(div).name}.`) : '.'}` };
    if (D.news && D.news.season === D.season) { D.news.stories = [story, ...D.news.stories].slice(0, 6); D.news.seen = false; }
    else D.news = { season: D.season, gw: D.week, stories: [story], seen: false };
  }

  // ---------- CONTRACTS (0.9) ----------
  // You're on a contract with your club: how many seasons are left, and your wage (a weekly wage,
  // just for fun — VRCM's own money). PLAY WELL and the club offers you a better deal (a pay rise, more
  // seasons and a coins signing bonus). You can sign it, ASK FOR MORE (good form = a better chance — but
  // they might say no, or walk away) or say no thanks. Contracts run down each season. Bigger clubs still
  // come in for you in the transfer windows — their offers come with contract terms too.
  wageFor(clubId, ovr = overall(this.data.player)) {
    const s = this.data.strengths[clubId] || 75;
    const w = 2000 * Math.exp((ovr - 60) * 0.128) * Math.pow(s / 80, 1.5);
    return w < 10000 ? Math.round(w / 100) * 100 : Math.round(w / 1000) * 1000;
  }
  get form() { const r = this.data.recentRatings || []; return r.length ? Math.round((r.reduce((a, b) => a + b, 0) / r.length) * 10) / 10 : null; }
  get contract() {
    const D = this.data;
    if (!D.contract || D.contract.club !== D.club) { D.contract = { club: D.club, years: 2, wage: this.wageFor(D.club), season: D.season, apps: D.careerStats.apps, ovr: overall(D.player) }; this.save(); }
    return D.contract;
  }
  get contractOffer() { const O = this.data.contractOffer; return O && O.club === this.data.club ? O : null; }
  // after each match: is it time for a better offer?
  checkContract() {
    const D = this.data, C = this.contract, form = this.form ?? 6.5, ovr = overall(D.player);
    if (this.contractOffer) return;
    if (D.contractCool > 0) { D.contractCool--; return; }
    const since = D.careerStats.apps - (C.apps || 0);
    const hot = since >= 8 && form >= 7.3 && (D.recentRatings || []).length >= 4;
    const ending = since >= 5 && C.years <= 1 && D.week >= 20 && D.week < 38;
    const grown = since >= 6 && ovr >= (C.ovr || ovr) + 6;
    if (!hot && !ending && !grown) return;
    const base = this.wageFor(D.club, ovr), boost = 1 + Math.max(0, form - 7) * 0.15;
    const wage = Math.max(Math.round(C.wage * 1.2), Math.round(base * boost)), round = (w) => (w < 10000 ? Math.round(w / 100) * 100 : Math.round(w / 1000) * 1000);
    const bonus = Math.round(Math.max(80, Math.min(300, (form - 6) * 70 + (ovr - 50) * 2)) / 10) * 10;
    D.contractOffer = { club: D.club, years: ending ? 2 : 3, wage: round(wage), bonus, asked: false, why: hot ? 'You\'ve been brilliant lately.' : ending ? 'Your contract is nearly up.' : 'You\'ve got so much better.' };
    D.contractStory = { kind: 'contract', head: 'NEW CONTRACT OFFER', teams: [D.club], text: `${this.club.name} want to give YOU a new ${D.contractOffer.years}-season contract. ${D.contractOffer.why} Check Contract!` };
  }
  // sign the offer: new contract now (returns the coins signing bonus)
  acceptContract() {
    const D = this.data, O = this.contractOffer; if (!O) return 0;
    D.contract = { club: D.club, years: O.years, wage: O.wage, season: D.season, apps: D.careerStats.apps, ovr: overall(D.player) };
    D.contractOffer = null; D.contractCool = 10; this.save();
    return O.bonus;
  }
  // ask for more: good form + happy fans = a better chance. 'better' | 'firm' (take it or leave it) | 'walked'
  askMore() {
    const D = this.data, O = this.contractOffer; if (!O || O.asked) return null;
    O.asked = true;
    const p = Math.max(0.12, Math.min(0.85, 0.3 + ((this.form ?? 6.5) - 6.8) * 0.35 + (this.fans - 50) / 250));
    let res;
    if (Math.random() < p) { O.wage = O.wage < 10000 ? Math.round(O.wage * 1.2 / 100) * 100 : Math.round(O.wage * 1.2 / 1000) * 1000; O.bonus = Math.round(O.bonus * 1.5 / 10) * 10; res = 'better'; }
    else if (Math.random() < 0.3) { D.contractOffer = null; D.contractCool = 6; res = 'walked'; }
    else res = 'firm';
    this.save();
    return res;
  }
  declineContract() { const D = this.data; if (!this.contractOffer) return; D.contractOffer = null; D.contractCool = 6; this.save(); }
  // a club that wants to sign you: what they'd pay
  transferTerms(id) {
    const ovr = overall(this.data.player), now = this.data.contract ? this.data.contract.wage : 0;
    const wage = Math.round(Math.max(this.wageFor(id, ovr) * 1.15, now * 1.1));   // (they want you: never less than you earn now)
    return { years: 3, wage: wage < 10000 ? Math.round(wage / 100) * 100 : Math.round(wage / 1000) * 1000, bonus: 150 };
  }
  // you moved: a new contract with your new club (the signing bonus is paid by the game: pendingBonus)
  joinContract(id, offer, season = this.data.season) {
    const D = this.data, T = offer && offer.wage ? offer : this.transferTerms(id);
    D.contract = { club: id, years: T.years, wage: T.wage, season, apps: D.careerStats.apps, ovr: overall(D.player) };
    D.contractOffer = null; D.contractCool = 6; D.pendingBonus = (D.pendingBonus || 0) + (T.bonus || 0);
  }
  // a new season: one season less (ran out? the club keeps you on a 1-season deal, same wage)
  contractYear() {
    const D = this.data, C = this.contract;
    C.years--;
    if (C.years <= 0) {
      C.years = 1; C.apps = D.careerStats.apps;
      D.contractNote = `Your contract ran out, so ${this.club.name} kept you on a 1-season deal. Play well for a better one!`;
    }
  }

  // ---------- PRESS CONFERENCES (0.8, see press.js) ----------
  get fans() { return this.data ? (this.data.fans ?? 50) : 50; }
  // which match this is (so a press conference only happens once per match)
  pressKey() {
    const D = this.data, tie = this.specialTie();
    return `${D.season}:${tie ? tie.comp + ':' + tie.round : 'w' + D.week}`;
  }
  // the press conference for this match (if there was one)
  pressNow() { const P = this.data && this.data.press; return P && P.key === this.pressKey() ? P : null; }
  startPress(questions, vs = '') {
    const D = this.data;
    D.press = { key: this.pressKey(), vs, qs: questions, i: 0, picks: [], morale: 0, opp: 0, promises: [], fans0: this.fans, league: !this.specialTie(), season: D.season, week: D.week };
    this.save(); return D.press;
  }
  // you picked answer k for the current question
  pressAnswer(k) {
    const D = this.data, P = this.pressNow(); if (!P || P.i >= P.qs.length) return null;
    const a = P.qs[P.i].answers[k]; if (!a) return null;
    P.picks.push(k); P.i++;
    P.morale = Math.max(-1, Math.min(3, P.morale + a.m)); P.opp = Math.max(0, Math.min(2, P.opp + a.o));
    D.fans = Math.max(0, Math.min(100, this.fans + a.f));
    if (a.p && !P.promises.includes(a.p)) P.promises.push(a.p);
    this.save(); return a;
  }
  skipPress() { const P = this.pressNow(); if (P) { P.skipped = true; P.i = P.qs.length; this.save(); } }
  // after the match: were your promises kept? kept = fans +6 and +2 upgrade points each; broken = fans -5
  pressResult(r) {   // r = { mine, theirs, goals, assists }
    const D = this.data, P = this.pressNow(); if (!P || !P.promises.length || P.result) return null;
    const ok = { score: r.goals > 0, win: r.mine > r.theirs, clean: r.theirs === 0, assist: r.assists > 0, unbeaten: r.mine >= r.theirs };
    const kept = P.promises.filter((p) => ok[p]), broken = P.promises.filter((p) => !ok[p]);
    const fans = kept.length * 6 - broken.length * 5, points = kept.length * 2;
    D.fans = Math.max(0, Math.min(100, this.fans + fans)); D.player.points += points;
    P.result = { kept, broken, fans, points };
    this.save(); return P.result;
  }

  // ---------- AWARDS NIGHT (0.8) ----------
  // saves from before 0.8 never counted assists: share out this season's goals so far (about 3 in 4 have one)
  ensureAssists() {
    const D = this.data;
    if (D.assisters) return;
    D.assisters = {};
    if (!D.week) return;
    for (const r of this.sortedTable(this.div)) {
      const id = r.team.id; if (id === D.club) continue;
      for (let i = Math.round(r.gf * 0.75); i > 0; i--) { const a = pickAssister(id, null); D.assisters[id + '|' + a.name] = (D.assisters[id + '|' + a.name] || 0) + 1; }
    }
  }
  // Worked out once when the season is over (and kept): your league's Golden Boot, Top Assists, Golden Glove and
  // Player of the Year, and the Golden Ball for the best player in all 5 countries. A tie with you goes to you.
  seasonAwards() {
    const D = this.data;
    if (!D || !this.seasonOver || !awardsOn()) return null;
    if (D.awards && D.awards.season === D.season) return D.awards;
    this.ensureAssists();
    const div = this.div, S = D.seasonStats, line = positionById(D.player.pos).line, ovr = overall(D.player), ST = D.strengths;
    const T = this.sortedTable(div), N = T.length, place = (id) => T.findIndex((r) => r.team.id === id) + 1;
    const apps = S.apps || 0, avg = apps ? S.ratingSum / apps : 0;
    // AI players in your league (your own team-mates aren't counted, like the Golden Boot in FC News)
    const P = new Map(), key = (id, who) => id + '|' + who;
    const get = (id, who) => { const k = key(id, who); if (!P.has(k)) P.set(k, { id, who, g: 0, a: 0, cs: 0 }); return P.get(k); };
    for (const [k, n] of Object.entries(D.scorers || {})) { const [id, who] = k.split('|'); if (D.divs[id] === div && id !== D.club) get(id, who).g += n; }
    for (const [k, n] of Object.entries(D.assisters || {})) { const [id, who] = k.split('|'); if (D.divs[id] === div && id !== D.club) get(id, who).a += n; }
    // clean sheets: each club's keeper (yours too, unless YOU are the keeper)
    const cs = {}; for (const r of T) cs[r.team.id] = 0;
    for (const wk of this.league(div).results || []) for (const r of wk || []) { if (r.ag === 0) cs[r.h] = (cs[r.h] || 0) + 1; if (r.hg === 0) cs[r.a] = (cs[r.a] || 0) + 1; }
    for (const r of T) { const id = r.team.id; if (id === D.club && line === 'GK') continue; get(id, squadOf(id)[0].name).cs = cs[id] || 0; }
    const you = { id: D.club, who: 'You', g: S.goals, a: S.assists, cs: line === 'GK' ? S.cleanSheets : 0, you: true };
    const all = [...P.values(), you];
    const sortBy = (f) => all.slice().sort((x, y) => f(y) - f(x) || (x.you ? -1 : y.you ? 1 : 0) || place(x.id) - place(y.id));
    const pack = (p, n) => ({ who: p.who, id: p.id, n, you: !!p.you });
    const award = (k, f) => {
      const list = sortBy(f);
      const top = list.slice(0, 3).map((p) => pack(p, f(p))), yi = list.findIndex((p) => p.you);
      return { k, top, winner: top[0], you: yi >= 0 ? { place: yi + 1, n: f(you) } : null, won: !!(top[0] && top[0].you && f(you) > 0) };
    };
    const out = { season: D.season, div, divName: divById(div).name, list: [], won: [], coins: 0, paid: false, seen: false };
    out.list.push(award('boot', (p) => p.g));
    out.list.push(award('assist', (p) => p.a));
    // Golden Glove: keepers only (if you're not a keeper you're not in it)
    {
      const ks = all.filter((p) => (p.you ? line === 'GK' : squadOf(p.id)[0].name === p.who));
      const list = ks.sort((x, y) => y.cs - x.cs || (x.you ? -1 : y.you ? 1 : 0) || place(x.id) - place(y.id));
      const top = list.slice(0, 3).map((p) => pack(p, p.cs)), yi = list.findIndex((p) => p.you);
      out.list.push({ k: 'glove', top, winner: top[0], you: yi >= 0 ? { place: yi + 1, n: you.cs } : null, won: !!(top[0] && top[0].you && you.cs > 0), notYou: line !== 'GK' ? 'Only for goalkeepers' : '' });
    }
    // Player of the Year: goals, assists, clean sheets (keepers + defenders) and how high the club finished
    const bonus = (id) => { const q = place(id); return q === 1 ? 9 : N > 1 ? 6 * (N - q) / (N - 1) : 0; };
    const potyScore = (p) => p.you
      ? (apps >= 10 ? p.g + p.a * 0.75 + (line === 'GK' || line === 'DEF' ? S.cleanSheets * 0.6 : 0) + bonus(p.id) + Math.max(-3, (avg - 6.5) * 3) + (this.fans - 50) * 0.08 : -99)
      : p.g + p.a * 0.75 + p.cs * 0.6 + bonus(p.id);
    {
      const list = all.slice().sort((x, y) => potyScore(y) - potyScore(x) || (x.you ? -1 : y.you ? 1 : 0));
      const top = list.slice(0, 3).map((p) => ({ who: p.who, id: p.id, you: !!p.you, line: p.cs && !p.g ? `${p.cs} clean sheets` : `${p.g} goals · ${p.a} assists` }));
      if (top.some((t) => t.you)) for (const t of top) if (t.you) t.line = `${you.g} goals · ${you.a} assists${line === 'GK' || line === 'DEF' ? ` · ${S.cleanSheets} clean sheets` : ''}`;
      const yi = list.findIndex((p) => p.you);
      out.list.push({ k: 'poty', top, winner: top[0], you: apps >= 10 ? { place: yi + 1 } : null, won: !!(top[0] && top[0].you), notYou: apps < 10 ? 'Play 10 league games to be in it' : '' });
    }
    // GOLDEN BALL: the best player in all 5 countries. One star from every top league (the real top scorers in yours),
    // the Elite Cup winners' star, and you (if you play in a top league).
    {
      const champs = COUNTRIES.map((c) => this.sortedTable(c.divs[0])[0]?.team.id).filter(Boolean);
      const eliteW = D.elite && D.elite.winner, cupW = D.cup && D.cup.winner;
      const rating = (id, who) => { const sq = squadOf(id), i = sq.findIndex((p) => p.name === who); return Math.min(97, (ST[id] ?? 75) + (i >= 0 ? sq[i].off : 4)); };
      const trophies = (id) => (champs.includes(id) ? 10 : 0) + (id === eliteW ? 14 : 0);
      const cands = [], seen = new Set();
      const addAI = (id, who, g, a, country) => { const k = key(id, who); if (seen.has(k)) return; seen.add(k);
        cands.push({ id, who, g, a, country, score: g + a * 0.6 + trophies(id) + (rating(id, who) - 80) * 0.8 }); };
      const h = (str) => hashS(str + ':ball:' + D.season);
      for (const c of COUNTRIES) {
        const top = c.divs[0];
        if (top === div) {   // your league: the real stats
          for (const p of sortBy((q) => potyScore(q)).filter((q) => !q.you).slice(0, 2)) addAI(p.id, p.who, p.g, p.a, c.name);
        } else {             // the other leagues: their champions' star man + the best side's top striker
          const tbl = this.sortedTable(top);
          for (const [i, r] of tbl.slice(0, 2).entries()) {
            const id = r.team.id, sq = squadOf(id), star = sq[i === 0 ? sq.star : 9];
            addAI(id, star.name, 12 + Math.round(Math.max(0, (ST[id] ?? 75) - 70) * 0.7) + (h(id + star.name) % 9), 3 + (h(star.name + id) % 8), c.name);
          }
        }
      }
      if (eliteW) { const sq = squadOf(eliteW), star = sq[sq.star], c = countryOfDiv(D.divs[eliteW]); addAI(eliteW, star.name, 14 + (h('e' + eliteW) % 10), 4 + (h('ea' + eliteW) % 6), c ? c.name : ''); }
      const topLeague = isTopDiv(div), ok = topLeague && apps >= 10;
      if (ok) cands.push({ id: D.club, who: 'You', g: S.goals, a: S.assists, country: this.country.name, you: true,
        score: S.goals + S.assists * 0.6 + (place(D.club) === 1 ? 10 : 0) + (eliteW === D.club ? 14 : 0) + (cupW === D.club ? 4 : 0) + (ovr - 80) * 0.8 + Math.max(-3, (avg - 6.5) * 3) + (line === 'GK' || line === 'DEF' ? S.cleanSheets * 0.5 : 0) + (this.fans - 50) * 0.06 });
      cands.sort((x, y) => y.score - x.score || (x.you ? -1 : y.you ? 1 : 0));
      const top = cands.slice(0, 3).map((p) => ({ who: p.who, id: p.id, you: !!p.you, country: p.country, line: `${p.g} goals · ${p.a} assists`,
        tag: [champs.includes(p.id) ? 'Champions' : '', p.id === eliteW ? 'Elite Cup' : ''].filter(Boolean).join(' · ') }));
      const yi = cands.findIndex((p) => p.you);
      out.list.push({ k: 'ball', top, winner: top[0], you: ok ? { place: yi + 1 } : null, won: !!(top[0] && top[0].you),
        notYou: !topLeague ? 'Only players in a top league can win it' : !ok ? 'Play 10 league games to be in it' : '' });
    }
    for (const A of out.list) if (A.won) { out.won.push(A.k); out.coins += AWARD_INFO[A.k].coins; }
    D.awards = out; this.save();
    return out;
  }

  // end of season: promotion + relegation, record it, start the next one
  newSeason() {
    const D = this.data, pos = this.position(), div = this.div;
    const champions = pos === 1;
    const eliteNext = this.eliteEntrants(false);   // this season's top 5s → next season's Elite Cup
    const wonElite = !!(D.elite && D.elite.winner === D.club);
    const { up, down } = this.movers();      // (your country — returned for the menus)
    const promoted = up.includes(D.club), relegated = down.includes(D.club);
    const allUp = [], allDown = [];
    for (const C of COUNTRIES) { const m = this.movers(C); for (const id of m.up) { allUp.push(id); D.divs[id] = C.divs[0]; } for (const id of m.down) { allDown.push(id); D.divs[id] = C.divs[1]; } }
    const cupWinner = D.cup && D.cup.winner;
    const aw = D.awards && D.awards.season === D.season ? D.awards : null;   // (0.8) awards night
    D.history.push({ season: D.season, club: D.club, div, pos, ...D.seasonStats, champions, promoted, relegated, cupWinner, wonCup: cupWinner === D.club, wonElite, awards: aw ? aw.won.slice() : [] });
    if (aw && aw.won.length) D.careerStats.awards = [...(D.careerStats.awards || []), ...aw.won.map((k) => ({ k, season: D.season, club: D.club }))];
    // YOUR STADIUM: this season's stadium points; at +3 it grows a size, at −3 it shrinks one
    const gid = D.club, pts = groundPoints(pos, cupWinner === D.club);
    D.grounds = D.grounds || {}; D.groundMeter = D.groundMeter || {};
    let meter = (D.groundMeter[gid] || 0) + pts, gi = GROUND_TIERS.indexOf(this.groundTier(gid)), change = 0;
    if (meter >= 3 && gi < GROUND_TIERS.length - 1) { gi++; meter -= 3; change = 1; }
    else if (meter <= -3 && gi > 0) { gi--; meter += 3; change = -1; }
    meter = Math.max(-3, Math.min(3, meter));
    D.grounds[gid] = GROUND_TIERS[gi]; D.groundMeter[gid] = meter;
    const ground = { club: gid, change, pts, tier: GROUND_TIERS[gi], stars: TIER_STARS[GROUND_TIERS[gi]], meter };
    D.cup = null;
    if (champions && isTopDiv(div)) D.careerStats.trophies++;
    if (promoted) D.careerStats.promotions = (D.careerStats.promotions || 0) + 1;
    // promoted clubs grow a bit stronger, relegated ones weaker; everyone changes a little
    for (const t of TEAMS) {
      let s = D.strengths[t.id] + Math.round((Math.random() - 0.5) * 4);
      if (allUp.includes(t.id)) s += 2;
      if (allDown.includes(t.id)) s -= 2;
      D.strengths[t.id] = Math.max(58, Math.min(92, s));
    }
    // signed for a new club in the summer window: you join them now
    const join = this.joining;
    if (join) { const offer = D.transfer && D.transfer.offers.find((o) => o.id === join.id); (D.transfers = D.transfers || []).push({ season: D.season + 1, week: 0, from: D.club, to: join.id }); D.club = join.id; this.joinContract(join.id, offer, D.season + 1); }
    else this.contractYear();   // (0.9) one season less on your contract (runs out: the club keeps you on a 1-season deal)
    D.transfer = null;
    const ids = (d) => TEAMS.filter((t) => D.divs[t.id] === d).map((t) => t.id);
    D.season++; D.week = 0;
    this.summerRest();   // (0.8) fit again after the summer (long injuries can carry on)
    D.leagues = Object.fromEntries(DIV_IDS.map((d) => [d, newLeague(ids(d))]));
    D.seasonStats = { apps: 0, goals: 0, assists: 0, ratingSum: 0, cleanSheets: 0 };
    D.scorers = {}; D.assisters = {}; D.awards = null; D.news = null;   // new season: fresh Golden Boot race, assists, awards and news
    this.drawElite(eliteNext);
    if (ground.change) {             // …which opens with the stadium story
      const t = teamById(gid), st = '★'.repeat(Math.floor(ground.stars)) + (ground.stars % 1 ? '½' : '');
      D.news = { season: D.season, gw: 0, seen: false, stories: [{ kind: ground.change > 0 ? 'star' : 'upset', head: ground.change > 0 ? 'STADIUM UPGRADE!' : 'STADIUM CUT BACK', teams: [gid],
        text: ground.change > 0 ? `After a great season ${t.name} have made their ground bigger: ${TIER_INFO[ground.tier].toLowerCase()} (${st}).` : `After a bad season ${t.name} have had to make their ground smaller: ${TIER_INFO[ground.tier].toLowerCase()} (${st}).` }] };
    }
    this.save();
    return { pos, champions, promoted, relegated, up, down, joined: join ? join.id : null, ground };
  }
}
