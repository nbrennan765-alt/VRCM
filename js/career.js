// ============================================================
// career.js — VRCM career mode (Division 1).
// Your player, your club, 38-gameweek seasons (every team plays
// every other team home and away), simulated results for the
// other games, the league table, stats and upgrade points.
// Everything is saved on the headset (localStorage).
// ============================================================
import { TEAMS, teamById } from './teams.js';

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

function emptyTable() {
  const t = {};
  for (const tm of TEAMS) t[tm.id] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
  return t;
}

// Poisson goals from the two teams' strengths (home side gets a small boost)
function poisson(l) { let k = 0, p = 1; const L = Math.exp(-l); do { k++; p *= Math.random(); } while (p > L); return k - 1; }
export function simulate(home, away, strengths) {
  const r = (strengths[home] - strengths[away]) / 10;
  return [poisson(1.45 * Math.exp(0.38 * r) + 0.1), poisson(1.15 * Math.exp(-0.38 * r))];
}

export class Career {
  constructor() { this.data = null; this.load(); }

  load() { try { this.data = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { this.data = null; } }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* storage unavailable */ } }
  get exists() { return !!this.data; }
  reset() { this.data = null; try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } }

  start(pos, clubId) {
    const strengths = {}; for (const t of TEAMS) strengths[t.id] = t.strength;
    this.data = {
      v: 1, season: 1, week: 0, club: clubId, strengths,
      player: { pos, attrs: { pace: 60, shooting: 60, passing: 60, dribbling: 60, stamina: 60, defending: 60 }, points: 0 },
      seasonStats: { apps: 0, goals: 0, assists: 0, ratingSum: 0, cleanSheets: 0 },
      careerStats: { apps: 0, goals: 0, assists: 0, trophies: 0 },
      fixtures: makeFixtures(TEAMS.map((t) => t.id)), results: [], table: emptyTable(), history: [],
    };
    this.save();
  }

  get club() { return teamById(this.data.club); }
  get seasonOver() { return this.data.week >= 38; }
  // your game this gameweek: { home, away, isHome, opponent }
  nextFixture() {
    if (this.seasonOver) return null;
    const g = this.data.fixtures[this.data.week].find(([h, a]) => h === this.data.club || a === this.data.club);
    const isHome = g[0] === this.data.club;
    return { home: g[0], away: g[1], isHome, opponent: teamById(isHome ? g[1] : g[0]), week: this.data.week + 1 };
  }

  sortedTable() {
    const T = this.data.table;
    return TEAMS.map((t) => ({ team: t, ...T[t.id], gd: T[t.id].gf - T[t.id].ga }))
      .sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.team.name.localeCompare(b.team.name));
  }
  position() { return this.sortedTable().findIndex((r) => r.team.id === this.data.club) + 1; }

  addResult(h, a, hg, ag) {
    const T = this.data.table, H = T[h], A = T[a];
    H.p++; A.p++; H.gf += hg; H.ga += ag; A.gf += ag; A.ga += hg;
    if (hg > ag) { H.w++; A.l++; H.pts += 3; } else if (hg < ag) { A.w++; H.l++; A.pts += 3; } else { H.d++; A.d++; H.pts++; A.pts++; }
  }

  // Called after you finish your match. perf = { goals, assists, rating }
  finishMatch(hg, ag, perf) {
    const D = this.data, fx = this.nextFixture();
    const results = [];
    for (const [h, a] of D.fixtures[D.week]) {
      let s;
      if (h === fx.home && a === fx.away) s = [hg, ag];
      else s = simulate(h, a, D.strengths);
      this.addResult(h, a, s[0], s[1]);
      results.push({ h, a, hg: s[0], ag: s[1] });
    }
    D.results[D.week] = results;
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
    this.save();
    return { outcome, earned, mine, theirs, clean, results };
  }

  upgrade(attr) {
    const P = this.data.player;
    if (P.points <= 0 || P.attrs[attr] >= 99) return false;
    P.attrs[attr]++; P.points--; this.save(); return true;
  }

  // end of season: record it and start the next one
  newSeason() {
    const D = this.data, pos = this.position();
    const champions = pos === 1;
    D.history.push({ season: D.season, club: D.club, pos, ...D.seasonStats, champions });
    if (champions) D.careerStats.trophies++;
    for (const t of TEAMS) D.strengths[t.id] = Math.max(60, Math.min(92, D.strengths[t.id] + Math.round((Math.random() - 0.5) * 4)));
    D.season++; D.week = 0; D.table = emptyTable(); D.results = [];
    D.fixtures = makeFixtures(TEAMS.map((t) => t.id));
    D.seasonStats = { apps: 0, goals: 0, assists: 0, ratingSum: 0, cleanSheets: 0 };
    this.save();
    return { pos, champions };
  }
}
