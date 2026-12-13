// ============================================================
// career.js — VRCM career mode: the Premier Division and the Championship.
// Your player, your club, 38-gameweek seasons (every team plays
// every other team home and away) in BOTH leagues at once,
// simulated results for the other games, league tables, stats,
// upgrade points, and promotion / relegation (top 3 of the
// Championship go up, bottom 3 of the Prem go down).
// Everything is saved on the headset (localStorage).
// ============================================================
import { TEAMS, teamById, DIVISIONS } from './teams.js';

export const UP_DOWN = 3; // clubs promoted / relegated each season

const KEY = 'vrcm.career.v1';

export const POSITIONS = [
  { id: 'GK', name: 'Goalkeeper', slot: 0, line: 'GK' },
  { id: 'LB', name: 'Left back', slot: 1, line: 'DEF' },
  { id: 'CB', name: 'Centre back', slot: 2, line: 'DEF' },
  { id: 'RB', name: 'Right back', slot: 4, line: 'DEF' },
  { id: 'CDM', name: 'Defensive mid', slot: 6, line: 'MID' },
  { id: 'CM', name: 'Centre mid', slot: 5, line: 'MID' },
  { id: 'LW', name: 'Left wing', slot: 8, line: 'FWD' },
  { id: 'ST', name: 'Striker', slot: 9, line: 'FWD' },
  { id: 'RW', name: 'Right wing', slot: 10, line: 'FWD' },
];
export const ATTRS = [
  { id: 'pace', name: 'Pace', what: 'Top sprint speed' },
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

// FC CUP: the top 8 of the Prem AND the top 8 of the Championship (after gameweek 2) — a
// 16-club knockout. Cup games are more random than league games, so upsets happen.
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

export class Career {
  constructor() { this.data = null; this.load(); }

  load() {
    try { this.data = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { this.data = null; }
    if (this.data) this.upgradeSave();
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* storage unavailable */ } }
  get exists() { return !!this.data; }
  reset() { this.data = null; try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } }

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
    if (!D.cup && D.week >= 2 && D.week < 38) this.drawCup();   // join this season's FC Cup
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
      leagues: { 1: newLeague(ids(1)), 2: newLeague(ids(2)) }, history: [],
    };
    this.save();
  }

  get club() { return teamById(this.data.club); }
  get div() { return this.data.divs[this.data.club]; }
  get divName() { return DIVISIONS.find((d) => d.id === this.div).name; }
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
    if (this.cupRoundDue && !this.cupTie()) this.playCupRound();   // cup games you're not in
    const D = this.data, fx = this.nextFixture(), myDiv = this.div;
    let results = [];
    for (const div of [1, 2]) {
      const r = this.playRound(div, D.week, div === myDiv ? { home: fx.home, away: fx.away, hg, ag } : null);
      if (div === myDiv) results = r;
    }
    const mine = fx.isHome ? hg : ag, theirs = fx.isHome ? ag : hg;
    const outcome = mine > theirs ? 'W' : mine < theirs ? 'L' : 'D';
    const line = positionById(D.player.pos).line;
    const clean = theirs === 0 && (line === 'GK' || line === 'DEF');
    // upgrade points: playing, goals, assists, result, clean sheet
    const earned = 2 + perf.goals * 3 + perf.assists * 2 + (outcome === 'W' ? 2 : outcome === 'D' ? 1 : 0) + (clean ? 2 : 0);
    D.player.points += earned;
    const S = D.seasonStats;
    S.apps++; S.goals += perf.goals; S.assists += perf.assists; S.ratingSum += perf.rating; if (clean) S.cleanSheets++;
    D.careerStats.apps++; D.careerStats.goals += perf.goals; D.careerStats.assists += perf.assists;
    D.week++;
    if (D.week === 2 && !D.cup) this.drawCup();
    this.save();
    return { outcome, earned, mine, theirs, clean, results };
  }

  // ---------- FC Cup ----------
  drawCup() {
    const D = this.data;
    const entrants = [...this.sortedTable(1).slice(0, 8), ...this.sortedTable(2).slice(0, 8)].map((r) => r.team.id);
    // normally rounds are GW 3, 12, 22, 32; a career joining later gets them pushed back
    const shift = Math.max(0, D.week + 1 - CUP_ROUNDS[0].week);
    if (CUP_ROUNDS[CUP_ROUNDS.length - 1].week + shift > 38) return; // too late for a cup this season
    D.cup = { entrants, round: 0, rounds: CUP_ROUNDS.map((r) => ({ ...r, week: r.week + shift, ties: [], done: false })), winner: null };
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
    const tie = this.cupTie();
    const you = this.playCupRound({ hg, ag, pens });
    const mine = tie.isHome ? hg : ag, theirs = tie.isHome ? ag : hg;
    const D = this.data, line = positionById(D.player.pos).line;
    const clean = theirs === 0 && (line === 'GK' || line === 'DEF');
    const earned = 2 + perf.goals * 3 + perf.assists * 2 + (you.won ? 3 : 0) + (you.won && tie.final ? 10 : 0) + (clean ? 2 : 0);
    D.player.points += earned;
    D.careerStats.goals += perf.goals; D.careerStats.assists += perf.assists; D.careerStats.apps++;
    this.save();
    return { outcome: you.won ? 'W' : 'L', earned, mine, theirs, clean, pens: you.pens, won: you.won, round: tie.round, final: tie.final, cup: true };
  }

  setDifficulty(level) { this.data.difficulty = level; this.save(); }

  upgrade(attr) {
    const P = this.data.player;
    if (P.points <= 0 || P.attrs[attr] >= 99) return false;
    P.attrs[attr]++; P.points--; this.save(); return true;
  }

  // who goes up / down this season (while the season is on, it's who WOULD)
  movers() {
    const prem = this.sortedTable(1), champ = this.sortedTable(2);
    return { up: champ.slice(0, UP_DOWN).map((r) => r.team.id), down: prem.slice(-UP_DOWN).map((r) => r.team.id) };
  }

  // end of season: promotion + relegation, record it, start the next one
  newSeason() {
    const D = this.data, pos = this.position(), div = this.div;
    const champions = pos === 1;
    const { up, down } = this.movers();
    const promoted = up.includes(D.club), relegated = down.includes(D.club);
    const cupWinner = D.cup && D.cup.winner;
    D.history.push({ season: D.season, club: D.club, div, pos, ...D.seasonStats, champions, promoted, relegated, cupWinner, wonCup: cupWinner === D.club });
    D.cup = null;
    if (champions && div === 1) D.careerStats.trophies++;
    if (promoted) D.careerStats.promotions = (D.careerStats.promotions || 0) + 1;
    for (const id of up) D.divs[id] = 1;
    for (const id of down) D.divs[id] = 2;
    // promoted clubs grow a bit stronger, relegated ones weaker; everyone changes a little
    for (const t of TEAMS) {
      let s = D.strengths[t.id] + Math.round((Math.random() - 0.5) * 4);
      if (up.includes(t.id)) s += 2;
      if (down.includes(t.id)) s -= 2;
      D.strengths[t.id] = Math.max(58, Math.min(92, s));
    }
    const ids = (d) => TEAMS.filter((t) => D.divs[t.id] === d).map((t) => t.id);
    D.season++; D.week = 0;
    D.leagues = { 1: newLeague(ids(1)), 2: newLeague(ids(2)) };
    D.seasonStats = { apps: 0, goals: 0, assists: 0, ratingSum: 0, cleanSheets: 0 };
    this.save();
    return { pos, champions, promoted, relegated, up, down };
  }
}
