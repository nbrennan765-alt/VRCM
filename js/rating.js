// ============================================================
// rating.js — (1.0) YOUR PLAYER RATING.
// Five skills, each can go all the way up to 100,000. They go up SLOWLY, only for real things:
//   Dribbling   — beat 2 players while you have the ball (matches)          = +1
//   Shooting    — score 2 goals past a keeper (matches, training, online)  = +1
//   Passing     — 5 passes that reach a team-mate (an assist counts as 2.5) = +1
//   Defending   — stop 2 attacks (block a shot or win the ball back)        = +1
//   Goalkeeping — save 1 shot with the gloves (goalkeeping is hard!)        = +1
// Goals into an empty net, keepy-ups and catching your own ball don't count.
// Everyone keeps the rating they already had; new players start at 40.
// Overall = your best skills count most (so a striker isn't dragged down by goalkeeping).
// It's saved on the headset and other players see your overall online.
// (3.0) Past 99 each point costs a little more (+0.4% per point over 99): at 150 a point takes about
// 1.2× as much, at 200 about 1.4×. Nobody loses what they already have.
// ============================================================
export const SKILLS = [
  { id: 'dribbling', name: 'Dribbling', short: 'DRI', per: 2 },
  { id: 'shooting', name: 'Shooting', short: 'SHO', per: 2 },
  { id: 'passing', name: 'Passing', short: 'PAS', per: 10 },     // a pass = 2, an assist = 5
  { id: 'defending', name: 'Defending', short: 'DEF', per: 2 },
  { id: 'goalkeeping', name: 'Goalkeeping', short: 'GK', per: 1 },
];
export const TOP = 100000;
const START = 40;
const HARDER = 0.004;   // (3.0) see above
// how many ticks the next point costs at value v
export function costAt(s, v) { return s.per * (1 + Math.max(0, v - 99) * HARDER); }
// the old (0.9 / early 1.0) curve — only used once, to keep the rating people already had
const oldValue = (xp) => Math.min(99, Math.round(START + 59 * (1 - Math.exp(-Math.max(0, xp || 0) / 500))));
export function overallOf(vals) {
  const s = [...vals].sort((a, b) => b - a), w = [0.3, 0.25, 0.2, 0.15, 0.1];
  return Math.round(s.reduce((t, v, i) => t + v * (w[i] || 0), 0));
}

export class Ratings {
  constructor(prefs, save) {
    this.p = prefs; this.save = save;
    let R = prefs.rating;
    if (!R || typeof R !== 'object') R = prefs.rating = {};
    if (!(R.v >= 2)) {   // (only very old saves: v2 and v3 are kept)
      // (1.0) new system: what you had before becomes your starting point
      const xp = R.xp && typeof R.xp === 'object' ? R.xp : {};
      R.base = {}; R.ticks = {};
      for (const s of SKILLS) { R.base[s.id] = oldValue(+xp[s.id] || 0); R.ticks[s.id] = 0; }
      R.v = 2; delete R.xp;
      this.dirtyNow = true;
    }
    if (R.v === 2) {
      // (3.0) the value you have now is kept exactly; from here on, points past 99 cost a little more
      R.val = {}; R.part = {};
      for (const s of SKILLS) {
        const b = Math.round(+R.base[s.id]), t = Math.floor(+R.ticks[s.id]);
        const base = Number.isFinite(b) ? Math.max(0, Math.min(99, b)) : START, ticks = Number.isFinite(t) ? Math.max(0, Math.min(TOP * s.per, t)) : 0;
        R.val[s.id] = Math.min(TOP, base + Math.floor(ticks / s.per)); R.part[s.id] = ticks % s.per;
      }
      R.v = 3; delete R.base; delete R.ticks;
      this.dirtyNow = true;
    }
    if (!R.val || typeof R.val !== 'object') R.val = {};
    if (!R.part || typeof R.part !== 'object') R.part = {};
    for (const s of SKILLS) {
      const v = Math.floor(+R.val[s.id]), pt = +R.part[s.id];
      R.val[s.id] = Number.isFinite(v) ? Math.max(0, Math.min(TOP, v)) : START;
      R.part[s.id] = Number.isFinite(pt) ? Math.max(0, Math.min(costAt(s, R.val[s.id]), pt)) : 0;
    }
    this.last = {}; this.dirty = !!this.dirtyNow; this.saveT = 0;
    this.onUp = null;   // (skill, newValue) — set by main.js to show "SHOOTING 47 ▲"
  }
  value(id) {
    const s = SKILLS.find((k) => k.id === id), R = this.p.rating;
    return s ? Math.min(TOP, R.val[id]) : 0;
  }
  overall() { return overallOf(SKILLS.map((s) => this.value(s.id))); }
  // count one thing for a skill (n ticks). key + gap (seconds): the same thing can't count again too quickly
  add(id, n = 1, key = null, gap = 0) {
    const R = this.p.rating;
    const sk = SKILLS.find((k) => k.id === id);
    if (!sk || !(id in R.val) || !(n > 0)) return;
    const now = performance.now();
    if (key && gap && now - (this.last[key] || -1e9) < gap * 1000) return;
    if (key) this.last[key] = now;
    const before = this.value(id);
    if (before >= TOP) return;
    R.part[id] += Math.round(n); this.dirty = true;
    while (R.val[id] < TOP && R.part[id] >= costAt(sk, R.val[id]) - 1e-9) { R.part[id] -= costAt(sk, R.val[id]); R.val[id]++; }   // (3.0)
    R.part[id] = Math.max(0, Math.round(R.part[id] * 1000) / 1000);
    const after = this.value(id);
    if (after > before && this.onUp) this.onUp(SKILLS.find((s) => s.id === id), after);
  }
  view() {
    const R = this.p.rating;
    return { overall: this.overall(), top: TOP, skills: SKILLS.map((s) => {
      const v = this.value(s.id);
      return { ...s, value: v, progress: v >= TOP ? 1 : Math.min(1, R.part[s.id] / costAt(s, v)) };
    }) };
  }
  // saved every few seconds (not on every touch)
  tick(dt) {
    this.saveT += dt;
    if (this.dirty && this.saveT > 6) { this.saveT = 0; this.dirty = false; this.save(); }
  }
}
