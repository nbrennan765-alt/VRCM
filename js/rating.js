// ============================================================
// rating.js — (1.0) YOUR PLAYER RATING.
// Every player has five skills that go up as you play (in any mode):
//   Dribbling   — soft touches close to you, keepy-ups, beating a man with a skill
//   Shooting    — hard strikes, shots on target, goals
//   Passing     — passes that reach a team-mate (career matches), assists
//   Defending   — winning the ball back from the other team
//   Goalkeeping — saves and catches with the gloves
// Each skill starts at 40 and climbs quickly at first, then slower near 99.
// Overall = your best skills count most (so a striker isn't dragged down by goalkeeping).
// It's saved on the headset and other players see your overall online.
// ============================================================
export const SKILLS = [
  { id: 'dribbling', name: 'Dribbling', short: 'DRI' },
  { id: 'shooting', name: 'Shooting', short: 'SHO' },
  { id: 'passing', name: 'Passing', short: 'PAS' },
  { id: 'defending', name: 'Defending', short: 'DEF' },
  { id: 'goalkeeping', name: 'Goalkeeping', short: 'GK' },
];
const START = 40, TOP = 99, K = 500;
export const skillValue = (xp) => Math.min(TOP, Math.round(START + (TOP - START) * (1 - Math.exp(-Math.max(0, xp || 0) / K))));
const xpFor = (v) => (v <= START ? 0 : -K * Math.log(1 - (v - 0.5 - START) / (TOP - START)));   // xp where the rating rounds up to v
export function overallOf(vals) {
  const s = [...vals].sort((a, b) => b - a), w = [0.3, 0.25, 0.2, 0.15, 0.1];
  return Math.round(s.reduce((t, v, i) => t + v * (w[i] || 0), 0));
}

export class Ratings {
  constructor(prefs, save) {
    this.p = prefs; this.save = save;
    if (!prefs.rating || typeof prefs.rating !== 'object' || typeof prefs.rating.xp !== 'object') prefs.rating = { xp: {} };
    for (const s of SKILLS) { const v = +prefs.rating.xp[s.id]; prefs.rating.xp[s.id] = Number.isFinite(v) && v > 0 ? Math.min(v, 1e6) : 0; }
    this.last = {}; this.dirty = false; this.saveT = 0;
    this.onUp = null;   // (skill, newValue) — set by main.js to show "SHOOTING 47 ▲"
  }
  value(id) { return skillValue(this.p.rating.xp[id]); }
  overall() { return overallOf(SKILLS.map((s) => this.value(s.id))); }
  // add experience to a skill. key + gap (seconds): the same thing can't count again too quickly
  add(id, amount, key = null, gap = 0) {
    if (!(id in this.p.rating.xp) || !(amount > 0)) return;
    const now = performance.now();
    if (key && gap && now - (this.last[key] || -1e9) < gap * 1000) return;
    if (key) this.last[key] = now;
    const before = this.value(id);
    this.p.rating.xp[id] += amount; this.dirty = true;
    const after = this.value(id);
    if (after > before && this.onUp) this.onUp(SKILLS.find((s) => s.id === id), after);
  }
  view() {
    return { overall: this.overall(), skills: SKILLS.map((s) => {
      const xp = this.p.rating.xp[s.id], v = skillValue(xp), a = xpFor(v), b = xpFor(v + 1);
      return { ...s, value: v, progress: v >= TOP ? 1 : Math.max(0, Math.min(1, (xp - a) / Math.max(1e-6, b - a))) };
    }) };
  }
  // saved every few seconds (not on every touch)
  tick(dt) {
    this.saveT += dt;
    if (this.dirty && this.saveT > 6) { this.saveT = 0; this.dirty = false; this.save(); }
  }
}
