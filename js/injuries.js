// ============================================================
// injuries.js — INJURIES + FITNESS (career mode, 0.8)
//
// FITNESS (0–100%): every match you play costs fitness (the more you run, the more it costs).
// Rest brings it back day by day, and the MEDICAL ROOM at your club's training centre gives
// you a boost (ice bath, exercise bike, physio). Low fitness = slower, a shorter sprint and a
// bigger chance of getting hurt.
//
// INJURIES: a bad tackle can hurt you (a dead leg, a twisted ankle…), and tired legs can pull a
// muscle (calf, groin, hamstring…). Hurt in a match: come off (the rest is played for you) or
// play on (slower, and it gets worse). While you're injured you MISS matches — the team plays
// without you. The physio gets you back sooner. Team-mates get injured too.
//
// The calendar: every gameweek is 7 days. Elite Cup games are on day 2 of the week, cup ties
// on day 3, league games on day 6. An injury lasts a number of days.
// ============================================================

export const INJURIES = {
  contact: [   // from a bad tackle
    { name: 'Dead leg', min: 2, max: 5, w: 30 },
    { name: 'Bruised ankle', min: 3, max: 7, w: 22 },
    { name: 'Bruised ribs', min: 4, max: 9, w: 10 },
    { name: 'Twisted ankle', min: 9, max: 20, w: 18 },
    { name: 'Knee injury', min: 14, max: 27, w: 10 },
    { name: 'Knee ligament injury', min: 35, max: 56, w: 3 },
    { name: 'Broken foot', min: 49, max: 70, w: 1.5 },
  ],
  muscle: [    // tired legs
    { name: 'Tight hamstring', min: 2, max: 5, w: 26 },
    { name: 'Calf strain', min: 7, max: 14, w: 22 },
    { name: 'Groin strain', min: 8, max: 16, w: 18 },
    { name: 'Thigh strain', min: 9, max: 18, w: 16 },
    { name: 'Hamstring strain', min: 12, max: 25, w: 18 },
  ],
};

// pick an injury and how many days it lasts
export function rollInjury(kind = 'contact', rnd = Math.random) {
  const list = INJURIES[kind] || INJURIES.contact;
  let r = rnd() * list.reduce((a, x) => a + x.w, 0), it = list[0];
  for (const x of list) { r -= x.w; if (r <= 0) { it = x; break; } }
  return { name: it.name, kind, days: Math.round(it.min + rnd() * (it.max - it.min)) };
}

export const DAY_OF = { elite: 2, cup: 3, league: 6 };   // day of the week each kind of match is on
// fitness back per day of rest: quicker when you're very tired (90% → +1.9 a day, 60% → +3.1)
export const restDay = (fit) => 1.5 + 0.04 * (100 - fit);
export const MIN_FIT = 25;

// the medical room: one go at each, between every two of your matches
export const SESSIONS = {
  physio: { name: 'Physio', fit: 5, days: 3, what: 'Heals injuries 3 days faster' },
  ice: { name: 'Ice bath', fit: 12, what: '+12% fitness' },
  bike: { name: 'Exercise bike', fit: 8, what: '+8% fitness' },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const fit01 = (fit) => clamp((fit - 40) / 60, 0, 1);
// what playing costs: 8% just for playing, up to +14% more if you ran ~1 km
export const matchCost = (dist) => Math.round(8 + 14 * clamp(dist / 1000, 0, 1));
// in a match: your top speed and how long you can sprint
export const speedScale = (fit) => 0.88 + 0.12 * fit01(fit);
export const sprintScale = (fit) => 0.6 + 0.4 * fit01(fit);
// harder levels = harder tackles
const LEVEL = { beginner: 0.6, intermediate: 0.8, expert: 1 };
// chance a foul on YOU hurts you
export const contactChance = (fit, level) => 0.05 * (LEVEL[level] || 1) * (fit < 60 ? 1.8 : fit < 80 ? 1.3 : 1);
// chance your legs give in some time in this match (tired legs)
export const muscleChance = (fit, level) => (LEVEL[level] || 1) * (fit >= 85 ? 0.01 : fit >= 70 ? 0.03 : fit >= 55 ? 0.07 : 0.12);
// chance an AI player who gets fouled is hurt
export const AI_HURT = 0.05;

export const fitColour = (f) => (f >= 80 ? '#22c55e' : f >= 60 ? '#facc15' : '#ef4444');
export const daysText = (d) => (d <= 1 ? '1 day' : `${d} days`);
// "a dead leg", "bruised ribs"
export const aInjury = (name) => { const n = name.toLowerCase(); return /s$/.test(n) ? n : `a ${n}`; };
