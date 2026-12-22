// ============================================================
// formations.js — FORMATIONS (0.5): every club plays its own shape.
// 11 slots in every shape (slot 0 = keeper, slot 9 = the main striker — he takes kick-offs and
// is the target for long balls). Each slot: where he stands, his line (DEF/MID/FWD), the label
// shown in menus, and which of YOUR positions it is (pos) — plus positions that can fill it (alt).
// Positions are [forward, across] in half-pitch units (forward = toward the goal you attack,
// across: − = left, + = right).
// ============================================================

const s = (fx, fz, line, label, pos, alt = []) => ({ p: [fx, fz], line, label, pos, alt });
const GK = s(-0.95, 0, 'GK', 'GK', 'GK');
const BACK4 = [s(-0.62, -0.66, 'DEF', 'LB', 'LB'), s(-0.66, -0.24, 'DEF', 'CB', 'CB'), s(-0.66, 0.24, 'DEF', 'CB', 'CB'), s(-0.62, 0.66, 'DEF', 'RB', 'RB')];

export const FORMATIONS = {
  '433': { name: '4-3-3', slots: [GK, ...BACK4,
    s(-0.28, -0.34, 'MID', 'CM', 'CM', ['CAM']), s(-0.42, 0, 'MID', 'CDM', 'CDM', ['CM']), s(-0.28, 0.34, 'MID', 'CM', 'CM', ['CAM']),
    s(0.02, -0.64, 'FWD', 'LW', 'LW'), s(0.1, 0, 'FWD', 'ST', 'ST'), s(0.02, 0.64, 'FWD', 'RW', 'RW')] },
  '442': { name: '4-4-2', slots: [GK, ...BACK4,
    s(-0.32, -0.2, 'MID', 'CM', 'CM', ['CDM', 'CAM']), s(0.06, 0.18, 'FWD', 'ST', 'ST'), s(-0.32, 0.2, 'MID', 'CM', 'CM', ['CDM', 'CAM']),
    s(-0.2, -0.66, 'MID', 'LM', 'LW'), s(0.08, -0.16, 'FWD', 'ST', 'ST'), s(-0.2, 0.66, 'MID', 'RM', 'RW')] },
  '4231': { name: '4-2-3-1', slots: [GK, ...BACK4,
    s(-0.4, -0.17, 'MID', 'CDM', 'CDM', ['CM']), s(-0.1, 0, 'MID', 'CAM', 'CAM', ['CM']), s(-0.4, 0.17, 'MID', 'CDM', 'CDM', ['CM']),
    s(-0.02, -0.6, 'FWD', 'LW', 'LW'), s(0.12, 0, 'FWD', 'ST', 'ST'), s(-0.02, 0.6, 'FWD', 'RW', 'RW')] },
  '352': { name: '3-5-2', slots: [GK,
    s(-0.36, -0.72, 'MID', 'LWB', 'LB'), s(-0.66, -0.3, 'DEF', 'CB', 'CB'), s(-0.66, 0.3, 'DEF', 'CB', 'CB'), s(-0.36, 0.72, 'MID', 'RWB', 'RB'),
    s(-0.3, -0.26, 'MID', 'CM', 'CM', ['CDM']), s(-0.7, 0, 'DEF', 'CB', 'CB'), s(-0.3, 0.26, 'MID', 'CM', 'CM', ['CDM']),
    s(0.08, -0.16, 'FWD', 'ST', 'ST'), s(0.08, 0.16, 'FWD', 'ST', 'ST'), s(-0.1, 0, 'MID', 'CAM', 'CAM', ['CM'])] },
  '532': { name: '5-3-2', slots: [GK,
    s(-0.5, -0.72, 'DEF', 'LWB', 'LB'), s(-0.68, -0.3, 'DEF', 'CB', 'CB'), s(-0.68, 0.3, 'DEF', 'CB', 'CB'), s(-0.5, 0.72, 'DEF', 'RWB', 'RB'),
    s(-0.3, -0.32, 'MID', 'CM', 'CM', ['CAM']), s(-0.72, 0, 'DEF', 'CB', 'CB'), s(-0.3, 0.32, 'MID', 'CM', 'CM', ['CAM']),
    s(0.06, -0.18, 'FWD', 'ST', 'ST'), s(0.08, 0.18, 'FWD', 'ST', 'ST'), s(-0.4, 0, 'MID', 'CDM', 'CDM', ['CM'])] },
  '41212': { name: '4-1-2-1-2', slots: [GK, ...BACK4,
    s(-0.28, -0.3, 'MID', 'CM', 'CM'), s(-0.44, 0, 'MID', 'CDM', 'CDM', ['CM']), s(-0.28, 0.3, 'MID', 'CM', 'CM'),
    s(0.08, -0.16, 'FWD', 'ST', 'ST'), s(0.08, 0.16, 'FWD', 'ST', 'ST'), s(-0.1, 0, 'MID', 'CAM', 'CAM', ['CM'])] },
};

// which shapes suit each way of playing (each club gets one of its style's three)
const BY_STYLE = {
  possession: ['433', '4231', '41212'], direct: ['442', '352', '433'], shooter: ['4231', '41212', '442'],
  counter: ['442', '532', '4231'], wings: ['433', '442', '352'], balanced: ['433', '442', '4231'],
};
const hash = (str) => { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
export function formationOf(team) {
  const list = BY_STYLE[team.style] || BY_STYLE.balanced;
  return list[hash(team.id + ':shape') % list.length];
}
// your slot in a shape: your exact position first, then a position you can cover, else none (-1)
export function slotFor(formId, pos) {
  const S = FORMATIONS[formId].slots;
  if (S[9].pos === pos) return 9;                    // a striker plays as THE striker (slot 9)
  let i = S.findIndex((x) => x.pos === pos);
  if (i < 0) i = S.findIndex((x) => x.alt.includes(pos));
  return i;
}
// the shape YOUR team plays: the club's own, unless it has no place for you — then the manager
// switches to a shape with your exact position in it
const FALLBACK = { CAM: '4231', LW: '433', RW: '433', CDM: '433', CM: '433', LB: '433', RB: '433', CB: '433', ST: '433', GK: '433' };
export function shapeFor(team, pos) {
  const own = formationOf(team);
  if (FORMATIONS[own].slots.some((x) => x.pos === pos)) return own;
  return FALLBACK[pos] || '433';
}
export const formationName = (id) => (FORMATIONS[id] || FORMATIONS['433']).name;

// (0.8) TACTICS FOR EACH MATCH: managers change shape depending on who they play.
//   • against a MUCH stronger team (6+ rating points better): a careful shape (5-3-2, 4-2-3-1, 4-4-2)
//   • against a MUCH weaker team: an attacking shape (4-3-3, 4-1-2-1-2, 4-2-3-1)
//   • otherwise: a shape that beats THEIR shape (e.g. 3 centre-backs against two strikers,
//     wingers against a narrow diamond or wing-backs)
// The choice is the same every time for the same match-up in a season (so screens agree), but
// changes between opponents and seasons. Your team only picks shapes that have YOUR position in them.
const COUNTER = {
  '433': ['4231', '433', '442'],     // their 3 up front: an extra holding midfielder
  '442': ['433', '352', '4231'],     // their 2 strikers: 3 in midfield, or 3 centre-backs
  '4231': ['433', '442', '4231'],
  '352': ['433', '4231', '442'],     // their wing-backs: wingers to get in behind them
  '532': ['433', '4231', '41212'],   // a deep 5: more attackers
  '41212': ['433', '442', '4231'],   // a narrow diamond: width
};
const CAREFUL = ['532', '4231', '442'], BOLD = ['433', '41212', '4231'];
export function shapeVs(team, opp, gap, pos = null, season = 1) {
  const list = gap <= -6 ? CAREFUL : gap >= 6 ? BOLD : COUNTER[formationOf(opp)] || COUNTER['433'];
  const own = formationOf(team), start = hash(team.id + ':' + opp.id + ':' + season) % list.length;
  const order = list.map((_, i) => list[(start + i) % list.length]);
  if (list.includes(own) && hash(team.id + ':keep:' + opp.id + season) % 3 === 0) order.unshift(own);   // sometimes they just stick with their usual shape
  if (!pos) return order[0];
  return order.find((f) => FORMATIONS[f].slots.some((x) => x.pos === pos)) || shapeFor(team, pos);
}
