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
    if (R.v !== 2) {
      // (1.0) new system: what you had before becomes your starting point
      const xp = R.xp && typeof R.xp === 'object' ? R.xp : {};
      R.base = {}; R.ticks = {};
      for (const s of SKILLS) { R.base[s.id] = oldValue(+xp[s.id] || 0); R.ticks[s.id] = 0; }
      R.v = 2; delete R.xp;
      this.dirtyNow = true;
    }
    for (const s of SKILLS) {
      const b = Math.round(+R.base[s.id]), t = Math.floor(+R.ticks[s.id]);
      R.base[s.id] = Number.isFinite(b) ? Math.max(0, Math.min(99, b)) : START;
      R.ticks[s.id] = Number.isFinite(t) ? Math.max(0, Math.min(TOP * s.per, t)) : 0;
    }
    this.last = {}; this.dirty = !!this.dirtyNow; this.saveT = 0;
    this.onUp = null;   // (skill, newValue) — set by main.js to show "SHOOTING 47 ▲"
  }
  value(id) {
    const s = SKILLS.find((k) => k.id === id), R = this.p.rating;
    return s ? Math.min(TOP, R.base[id] + Math.floor(R.ticks[id] / s.per)) : 0;
  }
  overall() { return overallOf(SKILLS.map((s) => this.value(s.id))); }
  // count one thing for a skill (n ticks). key + gap (seconds): the same thing can't count again too quickly
  add(id, n = 1, key = null, gap = 0) {
    const R = this.p.rating;
    if (!(id in R.ticks) || !(n > 0)) return;
    const now = performance.now();
    if (key && gap && now - (this.last[key] || -1e9) < gap * 1000) return;
    if (key) this.last[key] = now;
    const before = this.value(id);
    if (before >= TOP) return;
    R.ticks[id] += Math.round(n); this.dirty = true;
    const after = this.value(id);
    if (after > before && this.onUp) this.onUp(SKILLS.find((s) => s.id === id), after);
  }
  view() {
    const R = this.p.rating;
    return { overall: this.overall(), top: TOP, skills: SKILLS.map((s) => {
      const v = this.value(s.id);
      return { ...s, value: v, progress: v >= TOP ? 1 : (R.ticks[s.id] % s.per) / s.per };
    }) };
  }
  // saved every few seconds (not on every touch)
  tick(dt) {
    this.saveT += dt;
    if (this.dirty && this.saveT > 6) { this.saveT = 0; this.dirty = false; this.save(); }
  }
}
