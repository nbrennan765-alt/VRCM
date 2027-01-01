// ============================================================
// teams.js — the 20 clubs of VRCM Division 1.
// Fictional names; badges are ORIGINAL simple designs drawn
// here (shield/round shapes, colours, stripes, stars, initials).
// strength: 0–99 team rating (affects AI speed, passing, shooting
// and simulated results).
// ============================================================
import * as THREE from 'three';
import { sponsorFor } from './kitart.js';   // (2.0)
import { EUROPE_CLUBS } from './europe.js';

const PREM = [
  { id: 'mred', name: 'Manchester Red FC', short: 'MRD', c1: '#d01c2a', c2: '#ffffff', alt: '#111827', strength: 89, shape: 'shield', mark: 'star3', venue: 'elite', ground: 'Red Park' },
  { id: 'mblue', name: 'Manchester Blue FC', short: 'MBL', c1: '#6cabdd', c2: '#ffffff', alt: '#1f2937', strength: 90, shape: 'round', mark: 'ring', venue: 'elite', ground: 'Blue City Arena' },
  { id: 'mersa', name: 'Mersey Athletic', short: 'MER', c1: '#c8102e', c2: '#ffffff', alt: '#e5e7eb', strength: 87, shape: 'shield', mark: 'flame', venue: 'elite' },
  { id: 'nlon', name: 'North London FC', short: 'NLN', c1: '#ef0107', c2: '#ffffff', alt: '#0f3d7a', strength: 87, shape: 'shield', mark: 'chevron' },
  { id: 'wlon', name: 'West London FC', short: 'WLN', c1: '#034694', c2: '#ffffff', alt: '#f8fafc', strength: 82, shape: 'round', mark: 'crown' },
  { id: 'lhot', name: 'London Hotspur FC', short: 'LHS', c1: '#ffffff', c2: '#132257', alt: '#132257', strength: 81, shape: 'shield', mark: 'ball' },
  { id: 'newc', name: 'Tyneside Town', short: 'TYN', c1: '#111111', c2: '#ffffff', alt: '#7dd3fc', strength: 82, shape: 'shield', mark: 'stripes', stripes: true },
  { id: 'bvil', name: 'Birmingham Villa', short: 'BVL', c1: '#670e36', c2: '#95bfe5', alt: '#f8fafc', strength: 81, shape: 'shield', mark: 'diamond' },
  { id: 'meru', name: 'Mersey United', short: 'MEU', c1: '#003399', c2: '#ffffff', alt: '#f97316', strength: 73, shape: 'shield', mark: 'tower' },
  { id: 'elon', name: 'East London FC', short: 'ELN', c1: '#7a263a', c2: '#1bb1e7', alt: '#f8fafc', strength: 76, shape: 'shield', mark: 'cross' },
  { id: 'brig', name: 'Brighton Seagulls', short: 'BRI', c1: '#0057b8', c2: '#ffffff', alt: '#fde047', strength: 78, shape: 'round', mark: 'waves', stripes: true },
  { id: 'slon', name: 'South London FC', short: 'SLN', c1: '#1b458f', c2: '#c4122e', alt: '#f8fafc', strength: 75, shape: 'shield', mark: 'split' },
  { id: 'nott', name: 'Nottingham Athletic', short: 'NOT', c1: '#dd0000', c2: '#ffffff', alt: '#0f172a', strength: 77, shape: 'shield', mark: 'tree' },
  { id: 'leic', name: 'Leicester Town', short: 'LEI', c1: '#003090', c2: '#fdbe11', alt: '#f8fafc', strength: 71, shape: 'shield', mark: 'star' },
  { id: 'wolv', name: 'Wolverhampton FC', short: 'WOL', c1: '#fdb913', c2: '#231f20', alt: '#f8fafc', strength: 74, shape: 'shield', mark: 'hex' },
  { id: 'bour', name: 'Bournemouth Coast', short: 'BOU', c1: '#da291c', c2: '#111111', alt: '#f8fafc', strength: 75, shape: 'round', mark: 'sun', stripes: true },
  { id: 'fulh', name: 'Fulham Athletic', short: 'FUL', c1: '#ffffff', c2: '#111111', alt: '#cc0000', strength: 75, shape: 'shield', mark: 'letters' },
  { id: 'bren', name: 'Brentford Bees', short: 'BRE', c1: '#e30613', c2: '#ffffff', alt: '#fde047', strength: 74, shape: 'round', mark: 'hexes', stripes: true },
  { id: 'sund', name: 'Sunderland Athletic', short: 'SUN', c1: '#eb172b', c2: '#ffffff', alt: '#111111', strength: 70, shape: 'shield', mark: 'star', stripes: true },
  { id: 'burn', name: 'Burnley Town', short: 'BUR', c1: '#6c1d45', c2: '#99d6ea', alt: '#f8fafc', strength: 69, shape: 'shield', mark: 'chevron' },
];

// The Championship (Division 2). Original badges again — simple shapes in club colours.
// Stadiums: the biggest Championship grounds are about the size of the smallest Prem ones.
const CHAMP = [
  { id: 'leed', name: 'Leeds Rovers', short: 'LEE', c1: '#f8fafc', c2: '#1d4ed8', alt: '#facc15', strength: 76, shape: 'shield', mark: 'rose' },
  { id: 'shef', name: 'Sheffield Athletic', short: 'SHE', c1: '#dc2626', c2: '#ffffff', alt: '#111827', strength: 73, shape: 'round', mark: 'swords', stripes: true },
  { id: 'midd', name: 'Middlesbrough United', short: 'MID', c1: '#dc2626', c2: '#ffffff', alt: '#111827', strength: 72, shape: 'shield', mark: 'crown' },
  { id: 'norw', name: 'Norwich Athletic', short: 'NOR', c1: '#facc15', c2: '#15803d', alt: '#15803d', strength: 72, shape: 'shield', mark: 'bird' },
  { id: 'cove', name: 'Coventry Rovers', short: 'COV', c1: '#60a5fa', c2: '#ffffff', alt: '#111827', strength: 71, shape: 'shield', mark: 'ball' },
  { id: 'wbro', name: 'West Brom United', short: 'WBU', c1: '#1e3a8a', c2: '#ffffff', alt: '#facc15', strength: 71, shape: 'shield', mark: 'bird', stripes: true },
  { id: 'blac', name: 'Blackburn Athletic', short: 'BLA', c1: '#1d4ed8', c2: '#ffffff', alt: '#111827', strength: 70, shape: 'round', mark: 'rose' },
  { id: 'watf', name: 'Watford City', short: 'WAT', c1: '#facc15', c2: '#111111', alt: '#dc2626', strength: 70, shape: 'shield', mark: 'antlers' },
  { id: 'mill', name: 'Millwall United', short: 'MIL', c1: '#1e3a8a', c2: '#ffffff', alt: '#facc15', strength: 69, shape: 'round', mark: 'star' },
  { id: 'derb', name: 'Derby Athletic', short: 'DER', c1: '#ffffff', c2: '#111111', alt: '#1e3a8a', strength: 69, shape: 'shield', mark: 'horns' },
  { id: 'swan', name: 'Swansea Athletic', short: 'SWA', c1: '#ffffff', c2: '#111111', alt: '#f97316', strength: 68, shape: 'round', mark: 'waves' },
  { id: 'stok', name: 'Stoke United', short: 'STO', c1: '#dc2626', c2: '#ffffff', alt: '#1e3a8a', strength: 68, shape: 'shield', mark: 'diamond', stripes: true },
  { id: 'port', name: 'Portsmouth United', short: 'POR', c1: '#1e40af', c2: '#ffffff', alt: '#dc2626', strength: 67, shape: 'round', mark: 'crescent' },
  { id: 'hull', name: 'Hull Rovers', short: 'HUL', c1: '#f59e0b', c2: '#111111', alt: '#ffffff', strength: 67, shape: 'shield', mark: 'chevron', stripes: true },
  { id: 'qpar', name: 'Queens Park Royals', short: 'QPK', c1: '#1d4ed8', c2: '#ffffff', alt: '#dc2626', strength: 67, shape: 'round', mark: 'letters', letters: 'QP' },
  { id: 'pres', name: 'Preston City', short: 'PRE', c1: '#ffffff', c2: '#1e3a8a', alt: '#facc15', strength: 66, shape: 'shield', mark: 'cross' },
  { id: 'bris', name: 'Bristol Albion', short: 'BRI', c1: '#dc2626', c2: '#ffffff', alt: '#1e3a8a', strength: 66, shape: 'shield', mark: 'bird' },
  { id: 'oxfo', name: 'Oxford Athletic', short: 'OXF', c1: '#facc15', c2: '#1e3a8a', alt: '#ffffff', strength: 64, shape: 'shield', mark: 'horns' },
  { id: 'wrex', name: 'Wrexham Rovers', short: 'WRX', c1: '#dc2626', c2: '#ffffff', alt: '#15803d', strength: 70, shape: 'shield', mark: 'flame' },
  { id: 'char', name: 'Charlton United', short: 'CHA', c1: '#991b1b', c2: '#ffffff', alt: '#111827', strength: 69, shape: 'shield', mark: 'sword' },
];

export const DIVISIONS = [
  { id: 1, name: 'Premier Division', short: 'Prem' },
  { id: 2, name: 'Championship', short: 'Championship' },
  // 0.5: four more countries (fictional league names, clubs in europe.js)
  { id: 3, name: 'Primera Liga', short: 'Primera' },
  { id: 4, name: 'Segunda Liga', short: 'Segunda' },
  { id: 5, name: 'Erste Liga', short: 'Erste' },
  { id: 6, name: 'Zweite Liga', short: 'Zweite' },
  { id: 7, name: 'Prima Serie', short: 'Prima' },
  { id: 8, name: 'Seconda Serie', short: 'Seconda' },
  { id: 9, name: 'Première Ligue', short: 'Première' },
  { id: 10, name: 'Seconde Ligue', short: 'Seconde' },
];
// each country: its top league, its second league (3 go up / 3 go down between them), its own cup
// and the ground where the cup final is played
export const COUNTRIES = [
  { id: 'eng', name: 'England', divs: [1, 2], cup: 'FC Cup', final: 'mblue' },
  { id: 'esp', name: 'Spain', divs: [3, 4], cup: 'Copa Sol', final: 'mwhi' },
  { id: 'ger', name: 'Germany', divs: [5, 6], cup: 'Stern Pokal', final: 'dory' },
  { id: 'ita', name: 'Italy', divs: [7, 8], cup: 'Coppa Aurora', final: 'milb' },
  { id: 'fra', name: 'France', divs: [9, 10], cup: 'Coupe Étoile', final: 'mars' },
];
export const DIV_IDS = DIVISIONS.map((d) => d.id);
export const isTopDiv = (div) => div % 2 === 1;
export const countryOfDiv = (div) => COUNTRIES.find((c) => c.divs.includes(div)) || COUNTRIES[0];
export const divById = (div) => DIVISIONS.find((d) => d.id === div) || DIVISIONS[0];
// PLAY STYLE (0.3) — how each club's AI plays (details in match.js TEAM_STYLES):
//   possession = lots of short passes · direct = long balls up to the striker
//   shooter = shoots on sight · counter = sits deep then breaks fast · wings = down the wings and cross
const STYLE_OF = {
  mred: 'counter', mblue: 'possession', mersa: 'wings', nlon: 'possession', wlon: 'wings', lhot: 'shooter',
  newc: 'direct', bvil: 'wings', meru: 'direct', elon: 'direct', brig: 'possession', slon: 'counter',
  nott: 'counter', leic: 'counter', wolv: 'shooter', bour: 'wings', fulh: 'possession', bren: 'direct',
  sund: 'shooter', burn: 'direct',
  leed: 'possession', shef: 'direct', midd: 'counter', norw: 'possession', cove: 'wings', wbro: 'direct',
  blac: 'counter', watf: 'shooter', mill: 'direct', derb: 'wings', swan: 'possession', stok: 'wings',
  port: 'shooter', hull: 'counter', qpar: 'wings', pres: 'shooter', bris: 'shooter', oxfo: 'possession',
  wrex: 'shooter', char: 'counter',
};
// …plus ONE EXTRA TRAIT each (match.js TEAM_TRAITS). Every club has a different style + trait pair,
// so no two teams play the same way:
//   highPress = hunts the ball in pairs · quick = fast, one-touch · patient = waits for the right moment
//   physical = big tackles, good in the air · deep = defends deep · flair = loves to dribble
//   aerial = wins headers · clinical = very accurate
const TRAIT_OF = {
  // lots of passing
  mblue: 'highPress', nlon: 'quick', brig: 'flair', fulh: 'patient', leed: 'physical', norw: 'deep', swan: 'clinical', oxfo: 'aerial',
  // long balls to the striker
  newc: 'physical', meru: 'highPress', elon: 'aerial', bren: 'clinical', burn: 'deep', shef: 'quick', wbro: 'patient', mill: 'flair',
  // shoots on sight
  lhot: 'flair', wolv: 'quick', sund: 'clinical', watf: 'highPress', port: 'physical', bris: 'aerial', wrex: 'patient', pres: 'deep',
  // counter-attack
  mred: 'quick', slon: 'flair', nott: 'deep', leic: 'clinical', midd: 'physical', blac: 'aerial', hull: 'patient', char: 'highPress',
  // down the wings
  mersa: 'highPress', wlon: 'flair', bvil: 'quick', bour: 'patient', cove: 'aerial', derb: 'clinical', qpar: 'deep', stok: 'physical',
};
// every club, with the division it STARTS in (careers can move clubs up and down)
// (the new countries' clubs get a style + trait picked from their name, so they all play differently too)
const STYLES = ['possession', 'direct', 'shooter', 'counter', 'wings'];
const TRAITS = ['highPress', 'quick', 'patient', 'physical', 'deep', 'flair', 'aerial', 'clinical'];
export const TEAMS = [...PREM.map((t) => ({ ...t, div: 1 })), ...CHAMP.map((t) => ({ ...t, div: 2 })), ...EUROPE_CLUBS]
  .map((t) => ({ ...t, style: STYLE_OF[t.id] || (t.sym ? STYLES[kh(t.id) % 5] : 'balanced'), trait: TRAIT_OF[t.id] || (t.sym ? TRAITS[(kh(t.id) >>> 5) % 8] : '') }));
export const PREM_TEAMS = TEAMS.filter((t) => t.div === 1);
export const CHAMP_TEAMS = TEAMS.filter((t) => t.div === 2);


// Home ground size from how big the club is (Manchester Red, Manchester Blue + Mersey Athletic have the best three)
export function venueTier(t) {
  if (t.venue) return t.venue;
  // Championship: best grounds = smallest Prem ones, then in-between ones, then little ones
  if (!isTopDiv(t.div)) return t.strength >= 71 ? 'small' : t.strength >= 68 ? 'compact' : 'tiny';
  // Prem: the big clubs get two tiers (4 stars), everyone else a good one-tier bowl with a roof (3 stars)
  return t.strength >= 80 ? 'big' : 'mid';
}

// Stadium rating out of 5 stars. Prem: 5 = Man Red, Man Blue, Mersey Athletic · 4 = the other big
// clubs · 3 = the rest of the Prem. Championship grounds are 1–2 stars.
const STARS = { 1: { elite: 5, big: 4, mid: 3, small: 3 }, 2: { small: 2, compact: 1.5, tiny: 1 } };
export function stadiumStars(t) { const top = isTopDiv(t.div); return STARS[top ? 1 : 2][venueTier(t)] || (top ? 3 : 1); }

export const teamById = (id) => TEAMS.find((t) => t.id === id);

// ---------- (5.0) DERBIES: every club has a rival ----------
// Clubs from the same city are rivals (Manchester Red v Manchester Blue, the two Mersey clubs, the
// London clubs, Madrid, Seville…). A club with no neighbour gets the club nearest to it in strength in
// its league. A DERBY = either club is the other's rival.
const RIVAL_FIX = { nlon: 'lhot', lhot: 'nlon', wlon: 'slon', slon: 'wlon', mred: 'mblue', mblue: 'mred', mersa: 'meru', meru: 'mersa' };
const cityOf = (t) => (t.city || t.name.replace(/^(North|South|East|West|Queens)\s+/i, '').split(' ')[0]).toLowerCase();
const RIVALS = {};
for (const t of TEAMS) {
  if (RIVAL_FIX[t.id]) { RIVALS[t.id] = RIVAL_FIX[t.id]; continue; }
  const ctry = COUNTRIES.find((c) => c.divs.includes(t.div));
  const same = TEAMS.filter((o) => o.id !== t.id && cityOf(o) === cityOf(t) && ctry && ctry.divs.includes(o.div));
  const pool = same.length ? same : TEAMS.filter((o) => o.id !== t.id && o.div === t.div);
  RIVALS[t.id] = pool.sort((a, b) => Math.abs(a.strength - t.strength) - Math.abs(b.strength - t.strength) || a.id.localeCompare(b.id))[0].id;
}
export const rivalOf = (id) => RIVALS[id] || null;
export const isDerby = (a, b) => !!a && !!b && (RIVALS[a] === b || RIVALS[b] === a);

// ---------- (5.0) MAKE YOUR OWN CLUB ----------
// Your club takes the place of a club you pick (in any league): your name, short name, colours,
// badge shape + symbol and kit pattern, in every mode. All designs are drawn by the game — no real logos.
export const MY_SYMBOLS = ['star', 'comet', 'bolt', 'compass', 'key', 'gem', 'arrows', 'chevrons', 'sunburst', 'anchor', 'horseshoe', 'laurel', 'gear', 'ball',
  'flame', 'mountain', 'bridge', 'torch', 'wing', 'leaf', 'crown', 'tower', 'castle', 'wave', 'ship', 'tree', 'grapes'];
export const MY_SHAPES = ['classic', 'heater', 'arch', 'round'];
export const MY_KITS = ['plain', 'stripes', 'hoops', 'halves', 'sash', 'band', 'sleeves', 'pin', 'yoke'];
export const MY_COLOURS = ['#d01c2a', '#7f1d1d', '#f97316', '#facc15', '#16a34a', '#14532d', '#38bdf8', '#1d4ed8', '#1e1b4b', '#7e22ce', '#111111', '#ffffff'];
const ORIGINAL = new Map();
let myBase = null;
export const myClubId = () => myBase;
export const originalTeam = (id) => ORIGINAL.get(id) || teamById(id);   // (the club before it became yours)
export function applyMyClub(cfg) {
  // put the old club back first
  if (myBase && ORIGINAL.has(myBase)) { const t = teamById(myBase); for (const k of Object.keys(t)) if (!(k in ORIGINAL.get(myBase))) delete t[k]; Object.assign(t, ORIGINAL.get(myBase)); forgetBadge(myBase); }
  myBase = null;
  if (!cfg || !cfg.base) return null;
  const t = teamById(cfg.base); if (!t) return null;
  if (!ORIGINAL.has(t.id)) ORIGINAL.set(t.id, { ...t });
  const away = [cfg.c1, cfg.c2].includes('#ffffff') ? '#111111' : '#ffffff';
  Object.assign(t, { name: cfg.name, short: cfg.short, c1: cfg.c1, c2: cfg.c2, alt: cfg.alt || away, shape: cfg.shape === 'round' ? 'round' : 'shield',
    variant: cfg.shape === 'round' ? null : cfg.shape, mySym: cfg.sym, kit: cfg.kit, stripes: cfg.kit === 'stripes', mine: true, ground: `${cfg.name.split(' ')[0]} Park` });
  myBase = t.id; forgetBadge(t.id);
  return t;
}

// Colour distance, used to pick an away kit when two kits clash
function rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function dist(a, b) { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); }
// Kit for the away team: main colours, or the alternate kit if it looks too like the home kit
// ---------- KITS ----------
// Every club has its own design: a pattern (stripes, hoops, halves, a sash, a chest band…),
// a trim colour for the collar, cuffs and shorts stripe, matching socks and the club badge on the chest.
const HOME_PATTERNS = ['plain', 'sleeves', 'band', 'pin', 'stripes', 'yoke', 'hoops', 'sash', 'plain', 'halves', 'pin', 'yoke', 'band', 'stripes', 'plain', 'sash'];
const AWAY_PATTERNS = ['plain', 'sash', 'band', 'pin', 'yoke', 'plain', 'band', 'hoops'];
function kh(str) { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
// a second colour that actually shows up against the shirt
function contrast(shirt, ...tries) { for (const c of tries) if (c && dist(shirt, c) > 110) return c; return dist(shirt, '#ffffff') > 160 ? '#ffffff' : '#111111'; }
export function awayKit(home, away) {
  if (dist(home.c1, away.c1) < 140) {
    // change strip: the away colour, trimmed in the club colour
    const shirt = away.alt, h = kh(away.id + 'away');
    const second = contrast(shirt, away.c1, away.c2);
    return { shirt, shorts: away.c1 === '#ffffff' ? '#111111' : away.c1, socks: shirt, trim: second, second,
      pattern: AWAY_PATTERNS[h % AWAY_PATTERNS.length], badge: badgeCanvas(away, 128), sponsor: sponsorFor(away.id), collar: (h >> 3) & 1 ? 'v' : 'crew' };
  }
  return homeKit(away);
}
export function homeKit(home) {
  const h = kh(home.id), shirt = home.c1;
  const shorts = home.c2 === '#ffffff' && home.c1 !== '#ffffff' ? '#ffffff' : home.c2;
  const second = contrast(shirt, home.c2, home.alt);
  return { shirt, shorts, socks: (h >> 5) & 1 ? shorts : shirt, trim: second, second,
    pattern: home.kit || HOME_PATTERNS[(h >> 9) % HOME_PATTERNS.length], badge: badgeCanvas(home, 128), sponsor: sponsorFor(home.id), collar: (h >> 2) & 1 ? 'v' : 'crew' };   // (2.0) + a made-up sponsor and a collar style
}

// ---------- original badge drawing ----------
const cache = new Map();
function forgetBadge(id) { for (const k of [...cache.keys()]) if (k.startsWith(id) && /^\d+$/.test(k.slice(id.length))) cache.delete(k); }
export function badgeCanvas(team, size = 128) {
  const key = team.id + size;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size;
  drawBadge(c.getContext('2d'), team, 0, 0, size);
  cache.set(key, c);
  return c;
}

// ---------- BADGES (all original designs) ----------
// Each club: its name across the top (or round the ring), a bold glowing outline, a big symbol of
// our own (never the real club's crest picture), founding years either side, and a gold crown for the
// 5-star clubs / two stars for the 4-star clubs.
const SYMBOL = {
  mred: 'comet', mblue: 'bolt', mersa: 'compass', nlon: 'key', wlon: 'gem', lhot: 'arrows', newc: 'chevrons', bvil: 'sunburst',
  meru: 'anchor', elon: 'horseshoe', brig: 'laurel', slon: 'gear', nott: 'ball', leic: 'crown', wolv: 'mountain', bour: 'flame',
  fulh: 'bridge', bren: 'torch', sund: 'wing', burn: 'leaf',
  leed: 'bolt', shef: 'comet', midd: 'gear', norw: 'leaf', cove: 'wing', wbro: 'key', blac: 'compass', watf: 'flame',
  mill: 'sunburst', derb: 'arrows', swan: 'mountain', stok: 'torch', port: 'chevrons', hull: 'gem', qpar: 'crown', pres: 'laurel',
  bris: 'anchor', oxfo: 'horseshoe', wrex: 'ball', char: 'bridge',
};
function lum(hex) { const [r, g, b] = rgb(hex); return (r * 0.3 + g * 0.59 + b * 0.11) / 255; }
function shade(hex, f) { const [r, g, b] = rgb(hex), t = f < 0 ? 0 : 255, k = Math.abs(f); return `rgb(${Math.round(r + (t - r) * k)},${Math.round(g + (t - g) * k)},${Math.round(b + (t - b) * k)})`; }
function starPath(g, x, y, r, inner = 0.45, n = 5) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * inner : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); }
// text squeezed to fit a width
function fitText(g, text, x, y, maxW, size, weight = 900) {
  g.font = `${weight} ${size}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  const w = g.measureText(text).width;
  if (w <= maxW) { g.fillText(text, x, y); return; }
  g.save(); g.translate(x, y); g.scale(maxW / w, 1); g.fillText(text, 0, 0); g.restore();
}
// text round an arc (top: reads left→right over the top; bottom: upright along the bottom)
function arcText(g, text, cx, cy, r, size, top, maxAng) {
  g.font = `900 ${size}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  const sp = size * 0.06, ws = [...text].map((ch) => g.measureText(ch).width + sp);
  let total = ws.reduce((a, b) => a + b, 0) / r, k = 1;
  if (total > maxAng) { k = maxAng / total; total = maxAng; }
  let a = top ? -Math.PI / 2 - total / 2 : Math.PI / 2 + total / 2;
  [...text].forEach((ch, i) => {
    const step = (ws[i] * k) / r, mid = top ? a + step / 2 : a - step / 2;
    g.save(); g.translate(cx + Math.cos(mid) * r, cy + Math.sin(mid) * r); g.rotate(top ? mid + Math.PI / 2 : mid - Math.PI / 2);
    g.scale(k, 1); g.fillText(ch, 0, 0); g.restore();
    a = top ? a + step : a - step;
  });
}
// the big symbol in the middle, about 56 units tall, centred on (0,0); fg = symbol colour, bg = badge colour
function drawSymbol(g, kind, fg, bg) {
  g.fillStyle = fg; g.strokeStyle = fg; g.lineCap = 'round'; g.lineJoin = 'round';
  const poly = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  switch (kind) {
    case 'comet':
      for (const [o, w] of [[-9, 5], [0, 7], [9, 5]]) { g.beginPath(); g.moveTo(6 + o * 0.7, -8 + o * 0.7); g.quadraticCurveTo(-10 + o, 6 + o * 0.3, -26 + o * 0.4, 22 - o * 0.2); g.lineWidth = w; g.globalAlpha = 0.85; g.stroke(); }
      g.globalAlpha = 1; starPath(g, 9, -11, 17); g.fill(); break;
    case 'bolt': poly([[-2, -30], [16, -30], [4, -6], [16, -6], [-10, 30], [-3, 4], [-15, 4]]); break;
    case 'compass':
      g.lineWidth = 3.5; g.beginPath(); g.arc(0, 0, 21, 0, Math.PI * 2); g.stroke();
      starPath(g, 0, 0, 30, 0.22, 4); g.fill();
      g.save(); g.rotate(Math.PI / 4); starPath(g, 0, 0, 17, 0.3, 4); g.fill(); g.restore();
      g.fillStyle = bg; g.beginPath(); g.arc(0, 0, 4, 0, Math.PI * 2); g.fill(); break;
    case 'key':
      g.beginPath(); g.arc(0, -15, 12, 0, Math.PI * 2); g.arc(0, -15, 5.5, 0, Math.PI * 2, true); g.fill('evenodd');
      g.fillRect(-3.5, -4, 7, 32); g.fillRect(3, 14, 10, 5); g.fillRect(3, 22, 7, 5); g.fillRect(-9, -6, 18, 4); break;
    case 'gem':
      poly([[-24, -8], [-13, -22], [13, -22], [24, -8], [0, 26]]);
      g.strokeStyle = bg; g.lineWidth = 2; g.globalAlpha = 0.55;
      g.beginPath(); g.moveTo(-24, -8); g.lineTo(24, -8); g.moveTo(-13, -22); g.lineTo(-7, -8); g.lineTo(0, 26); g.lineTo(7, -8); g.lineTo(13, -22); g.moveTo(-7, -8); g.lineTo(0, -22); g.lineTo(7, -8); g.stroke(); g.globalAlpha = 1; break;
    case 'arrows':
      for (const d of [-1, 1]) {
        g.save(); g.rotate(d * Math.PI / 4.5);
        g.fillRect(-2.2, -22, 4.4, 50); poly([[0, -34], [8, -20], [-8, -20]]);
        poly([[-2, 20], [-9, 26], [-9, 32], [-2, 26]]); poly([[2, 20], [9, 26], [9, 32], [2, 26]]);
        g.restore();
      } break;
    case 'chevrons': for (const y of [-14, 6]) poly([[-28, y + 12], [0, y - 6], [28, y + 12], [28, y + 22], [0, y + 4], [-28, y + 22]]); break;
    case 'sunburst':
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.save(); g.rotate(a); poly([[-3.5, -14], [0, -30], [3.5, -14]]); g.restore(); }
      g.beginPath(); g.arc(0, 0, 11, 0, Math.PI * 2); g.fill(); break;
    case 'anchor':
      g.lineWidth = 4.5; g.beginPath(); g.arc(0, -24, 5.5, 0, Math.PI * 2); g.stroke();
      g.fillRect(-2.8, -19, 5.6, 44); g.fillRect(-13, -12, 26, 5);
      g.lineWidth = 5; g.beginPath(); g.arc(0, 4, 22, Math.PI * 0.12, Math.PI * 0.88); g.stroke();
      poly([[21, 6], [27, 18], [16, 14]]); poly([[-21, 6], [-27, 18], [-16, 14]]); break;
    case 'horseshoe':
      g.lineWidth = 10; g.lineCap = 'butt'; g.beginPath(); g.arc(0, 0, 20, Math.PI * 0.68, Math.PI * 2.32); g.stroke();
      g.fillStyle = bg; for (let i = 0; i < 6; i++) { const a = Math.PI * (0.8 + i * 0.28); g.beginPath(); g.arc(Math.cos(a) * 20, Math.sin(a) * 20, 1.8, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = fg; starPath(g, 0, 2, 9); g.fill(); break;
    case 'laurel':
      for (const d of [-1, 1]) for (let i = 0; i < 6; i++) {
        const a = Math.PI / 2 + d * (0.3 + i * 0.36), x = Math.cos(a) * 24, y = Math.sin(a) * 24;
        g.save(); g.translate(x, y); g.rotate(a + d * 1.35); g.beginPath(); g.ellipse(0, 0, 2.8, 7.5, 0, 0, Math.PI * 2); g.fill(); g.restore();
      }
      starPath(g, 0, -1, 14); g.fill(); break;
    case 'gear':
      g.beginPath(); for (let i = 0; i < 10; i++) { const a0 = i * Math.PI / 5; for (const [da, r] of [[-0.2, 20], [-0.12, 28], [0.12, 28], [0.2, 20]]) g.lineTo(Math.cos(a0 + da) * r, Math.sin(a0 + da) * r); }
      g.closePath(); g.arc(0, 0, 9, 0, Math.PI * 2, true); g.fill('evenodd');
      starPath(g, 0, 0, 6); g.fill(); break;
    case 'ball': {
      const pent = (x, y, r, rot) => { g.beginPath(); for (let i = 0; i < 5; i++) { const t = rot - Math.PI / 2 + i * Math.PI * 2 / 5; g.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r); } g.closePath(); g.fill(); };
      g.beginPath(); g.arc(0, 0, 25, 0, Math.PI * 2); g.fill();
      g.save(); g.beginPath(); g.arc(0, 0, 25, 0, Math.PI * 2); g.clip();
      g.fillStyle = bg; g.strokeStyle = bg; g.lineWidth = 2.2;
      pent(0, 0, 8.5, 0);
      for (let i = 0; i < 5; i++) {
        const t = -Math.PI / 2 + i * Math.PI * 2 / 5;
        pent(Math.cos(t) * 25, Math.sin(t) * 25, 9, Math.PI + i * Math.PI * 2 / 5);
        g.beginPath(); g.moveTo(Math.cos(t) * 8.5, Math.sin(t) * 8.5); g.lineTo(Math.cos(t) * 17, Math.sin(t) * 17); g.stroke();
        const m = t + Math.PI / 5; g.beginPath(); g.moveTo(Math.cos(t) * 17, Math.sin(t) * 17); g.lineTo(Math.cos(m) * 21, Math.sin(m) * 21); g.lineTo(Math.cos(t + Math.PI * 2 / 5) * 17, Math.sin(t + Math.PI * 2 / 5) * 17); g.stroke();
      }
      g.restore(); g.strokeStyle = bg; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, 25, 0, Math.PI * 2); g.stroke(); break; }
    case 'flame':
      g.beginPath(); g.moveTo(0, 30); g.bezierCurveTo(-26, 26, -24, -2, -8, -16); g.bezierCurveTo(-8, -6, -2, -2, 0, 0);
      g.bezierCurveTo(-2, -14, 4, -24, 12, -32); g.bezierCurveTo(10, -18, 26, -8, 22, 10); g.bezierCurveTo(20, 24, 10, 30, 0, 30); g.fill();
      g.fillStyle = bg; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(0, 26); g.bezierCurveTo(-12, 22, -10, 8, -2, 2); g.bezierCurveTo(0, 10, 10, 10, 8, 18); g.bezierCurveTo(6, 24, 3, 26, 0, 26); g.fill(); g.globalAlpha = 1; break;
    case 'mountain':
      g.beginPath(); g.arc(12, -14, 8, 0, Math.PI * 2); g.fill();
      poly([[-30, 22], [-8, -14], [6, 6], [14, -4], [30, 22]]);
      g.fillStyle = bg; poly([[-8, -14], [-14, -4], [-9, -6], [-5, -2], [-2, -6]]); break;
    case 'bridge':
      g.lineWidth = 5; g.beginPath(); g.arc(0, 12, 26, Math.PI, 0); g.stroke();
      g.fillRect(-30, 4, 60, 5);
      g.lineWidth = 2.2; for (let x = -18; x <= 18; x += 9) { const y = 12 - Math.sqrt(Math.max(0, 26 * 26 - x * x)); g.beginPath(); g.moveTo(x, y); g.lineTo(x, 4); g.stroke(); }
      g.lineWidth = 2.6; for (const y of [17, 24]) { g.beginPath(); for (let x = -26; x <= 26; x += 2) g.lineTo(x, y + Math.sin(x / 3.5) * 2); g.stroke(); } break;
    case 'torch':
      poly([[-5, 4], [5, 4], [3, 30], [-3, 30]]); poly([[-11, -4], [11, -4], [6, 6], [-6, 6]]);
      g.beginPath(); g.moveTo(0, -6); g.bezierCurveTo(-14, -10, -8, -24, 0, -32); g.bezierCurveTo(2, -24, 12, -20, 8, -10); g.bezierCurveTo(6, -6, 3, -6, 0, -6); g.fill(); break;
    case 'wing': {
      // a heraldic wing: curved top edge, scalloped feather tips down the side
      const T = [[26, -26], [24, -12], [18, 1], [9, 13], [-3, 25]], P = [-16, -4];
      g.beginPath(); g.moveTo(-24, 8); g.quadraticCurveTo(-26, -26, 26, -26);
      for (let k = 1; k < T.length; k++) {
        const mx = (T[k - 1][0] + T[k][0]) / 2, my = (T[k - 1][1] + T[k][1]) / 2;
        g.lineTo(mx + (P[0] - mx) * 0.32, my + (P[1] - my) * 0.32); g.lineTo(T[k][0], T[k][1]);
      }
      g.lineTo(-12, 22); g.quadraticCurveTo(-22, 20, -24, 8); g.closePath(); g.fill();
      g.strokeStyle = bg; g.lineWidth = 1.8;
      for (let k = 1; k < T.length; k++) {
        const mx = (T[k - 1][0] + T[k][0]) / 2, my = (T[k - 1][1] + T[k][1]) / 2;
        g.beginPath(); g.moveTo(mx + (P[0] - mx) * 0.32, my + (P[1] - my) * 0.32); g.lineTo(P[0] + (mx - P[0]) * 0.25, P[1] + (my - P[1]) * 0.25); g.stroke();
      }
      g.beginPath(); g.moveTo(-18, -14); g.quadraticCurveTo(0, -20, 18, -20); g.stroke(); break; }
    case 'leaf':
      g.beginPath(); g.moveTo(0, -30); g.bezierCurveTo(24, -16, 22, 14, 0, 24); g.bezierCurveTo(-22, 14, -24, -16, 0, -30); g.fill();
      g.fillRect(-1.6, 22, 3.2, 9);
      g.strokeStyle = bg; g.lineWidth = 2.2; g.beginPath(); g.moveTo(0, -24); g.lineTo(0, 22);
      for (let y = -14; y <= 12; y += 8) { g.moveTo(0, y + 6); g.lineTo(-11, y - 2); g.moveTo(0, y + 6); g.lineTo(11, y - 2); } g.stroke(); break;
    case 'crown':
      poly([[-26, 18], [-28, -12], [-14, 2], [0, -22], [14, 2], [28, -12], [26, 18]]); g.fillRect(-26, 21, 52, 7);
      g.fillStyle = bg; for (const x of [-13, 0, 13]) { g.beginPath(); g.arc(x, 11, 3, 0, Math.PI * 2); g.fill(); } break;
    // ---- 0.5: more symbols for the new countries ----
    case 'tower':
      g.fillRect(-10, -16, 20, 40); g.fillRect(-15, 22, 30, 7);
      for (const x of [-14, -4, 6]) g.fillRect(x, -26, 8, 11);
      g.fillRect(-14, -17, 28, 4);
      g.fillStyle = bg; g.beginPath(); g.arc(0, -2, 4, Math.PI, 0); g.lineTo(4, 6); g.lineTo(-4, 6); g.closePath(); g.fill();
      g.fillRect(-3, 12, 6, 6); break;
    case 'castle':
      g.fillRect(-24, -2, 48, 28);
      for (const x of [-28, 14]) { g.fillRect(x, -18, 14, 44); for (const k of [0, 5, 10]) g.fillRect(x + k, -25, 4, 8); }
      for (const x of [-10, -2, 6]) g.fillRect(x, -9, 5, 8);
      g.fillStyle = bg; g.beginPath(); g.arc(0, 14, 7, Math.PI, 0); g.lineTo(7, 26); g.lineTo(-7, 26); g.closePath(); g.fill(); break;
    case 'wave':
      g.lineWidth = 7;
      for (const y of [-14, 0, 14]) { g.beginPath(); g.moveTo(-28, y); g.bezierCurveTo(-18, y - 10, -10, y - 10, 0, y); g.bezierCurveTo(10, y + 10, 18, y + 10, 28, y); g.stroke(); }
      break;
    case 'ship':
      poly([[-28, 8], [28, 8], [18, 24], [-18, 24]]);
      g.fillRect(-2, -30, 4, 38);
      poly([[3, -28], [24, 2], [3, 2]]); poly([[-3, -22], [-20, 2], [-3, 2]]); break;
    case 'tree':
      g.fillRect(-4, 6, 8, 24);
      for (const [x, y, r] of [[0, -14, 15], [-13, -2, 12], [13, -2, 12], [0, 2, 12]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
      break;
    case 'grapes':
      for (const [x, y] of [[-12, -6], [0, -6], [12, -6], [-6, 4], [6, 4], [-12, 14] , [0, 14], [12, 14], [-6, 24], [6, 24]].filter((p, i) => i !== 5 && i !== 7)) { g.beginPath(); g.arc(x, y, 6.5, 0, Math.PI * 2); g.fill(); }
      g.lineWidth = 3; g.beginPath(); g.moveTo(0, -12); g.quadraticCurveTo(2, -22, 8, -28); g.stroke();
      g.beginPath(); g.moveTo(2, -18); g.bezierCurveTo(-8, -30, -24, -24, -22, -16); g.bezierCurveTo(-14, -14, -6, -14, 2, -18); g.fill(); break;
    default: starPath(g, 0, 0, 24); g.fill();
  }
}
export function drawBadge(g, team, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s / 128, s / 128);
  const h = kh(team.id), round = team.shape === 'round';
  const white = lum(team.c1) > 0.85;
  // symbol colour: the second colour if it stands out (by brightness, not just hue), else white/black
  const body = team.c1, ink = white ? team.c2 : (Math.abs(lum(team.c1) - lum(team.c2)) > 0.25 ? team.c2 : (lum(team.c1) > 0.55 ? '#111111' : '#ffffff'));
  const rim = white ? team.c2 : '#ffffff', panel = white ? team.c2 : shade(team.c1, -0.42), panelInk = '#ffffff';
  const year = String(1868 + (h % 47)), yl = year.slice(0, 2), yr = year.slice(2);
  const tier = isTopDiv(team.div) ? venueTier(team) : '';
  // ---- crown / stars on top
  if (tier === 'elite') {
    g.fillStyle = '#facc15'; g.strokeStyle = '#a16207'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(48, 17); g.lineTo(46, 4); g.lineTo(55, 10); g.lineTo(64, 1); g.lineTo(73, 10); g.lineTo(82, 4); g.lineTo(80, 17); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fde68a'; for (const cx of [46, 64, 82]) { g.beginPath(); g.arc(cx, cx === 64 ? 2 : 4.5, 2, 0, Math.PI * 2); g.fill(); }
  } else if (tier === 'big') {
    g.fillStyle = '#facc15'; for (const cx of [54, 74]) { starPath(g, cx, 10, 7); g.fill(); }
  }
  // ---- outline shape
  const variant = round ? 'round' : team.variant || ['classic', 'heater', 'arch'][h % 3];   // (5.0: your own club picks its shape)
  const path = () => {
    g.beginPath();
    if (variant === 'round') { g.arc(64, 72, 52, 0, Math.PI * 2); return; }
    if (variant === 'heater') { g.moveTo(17, 21); g.lineTo(111, 21); g.quadraticCurveTo(113, 90, 64, 125); g.quadraticCurveTo(15, 90, 17, 21); g.closePath(); return; }
    if (variant === 'arch') { g.moveTo(18, 30); g.quadraticCurveTo(64, 12, 110, 30); g.lineTo(110, 72); g.quadraticCurveTo(108, 108, 64, 125); g.quadraticCurveTo(20, 108, 18, 72); g.closePath(); return; }
    g.moveTo(18, 21); g.lineTo(110, 21); g.lineTo(110, 70); g.quadraticCurveTo(108, 108, 64, 125); g.quadraticCurveTo(20, 108, 18, 70); g.closePath();
  };
  // glow + rim
  g.save(); g.shadowColor = white ? team.c2 : team.c1; g.shadowBlur = 7 * (s / 128);
  path(); g.fillStyle = rim; g.fill(); g.restore();
  // inside
  g.save(); path(); g.clip();
  const grd = g.createLinearGradient(0, 20, 0, 126); grd.addColorStop(0, shade(body, 0.12)); grd.addColorStop(1, shade(body, -0.18));
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const words = team.name.toUpperCase().split(' ');
  if (round) {
    // ring with the name round it
    g.fillStyle = panel; g.beginPath(); g.arc(64, 72, 52, 0, Math.PI * 2); g.fill();
    g.fillStyle = grd; g.beginPath(); g.arc(64, 72, 35, 0, Math.PI * 2); g.fill();
    g.strokeStyle = rim; g.lineWidth = 2; g.beginPath(); g.arc(64, 72, 35.5, 0, Math.PI * 2); g.stroke();
    const topWord = words.length > 1 ? words.slice(0, Math.ceil(words.length / 2)).join(' ') : words[0];
    const botWord = words.length > 1 ? words.slice(Math.ceil(words.length / 2)).join(' ') : 'F.C.';
    g.fillStyle = panelInk;
    arcText(g, topWord, 64, 72, 43.5, 13, true, Math.PI * 0.86);
    arcText(g, botWord, 64, 72, 43.5, 12, false, Math.PI * 0.7);
    g.font = '900 9px Arial, sans-serif'; g.fillText(yl, 23, 73); g.fillText(yr, 105, 73);
    g.save(); g.translate(64, 72); g.scale(0.82, 0.82); drawSymbol(g, team.mySym || SYMBOL[team.id] || team.sym, ink, body); g.restore();
  } else {
    // name panel at the top
    g.fillStyle = panel; g.fillRect(0, 0, 128, 56);
    g.fillStyle = rim; g.fillRect(0, 56, 128, 2.5);
    g.fillStyle = panelInk;
    let l1 = words.join(' '), l2 = '';
    if (l1.length > 10 && words.length > 1) {
      let best = 1, diff = 1e9;
      for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(' ').length, b = words.slice(i).join(' ').length; if (Math.abs(a - b) < diff) { diff = Math.abs(a - b); best = i; } }
      l1 = words.slice(0, best).join(' '); l2 = words.slice(best).join(' ');
    }
    const top = variant === 'arch' ? 35 : 31;
    if (l2) { fitText(g, l1, 64, top, 82, 12.5); fitText(g, l2, 64, top + 13.5, 78, 12.5); }
    else fitText(g, l1, 64, top + 7, 82, 16);
    // years either side of the symbol (higher up on the narrow shields), a star at the bottom
    g.fillStyle = ink; g.font = '900 10px Arial, sans-serif';
    if (variant === 'heater') { g.fillText(yl, 33, 67); g.fillText(yr, 95, 67); } else { g.fillText(yl, 31, 84); g.fillText(yr, 97, 84); }
    starPath(g, 64, 114, 4.5); g.fill();
    g.save(); g.translate(64, 86); g.scale(0.74, 0.74); drawSymbol(g, team.mySym || SYMBOL[team.id] || team.sym, ink, body); g.restore();
  }
  // a little shine
  const sh = g.createLinearGradient(20, 20, 90, 100); sh.addColorStop(0, 'rgba(255,255,255,0.16)'); sh.addColorStop(0.45, 'rgba(255,255,255,0)');
  g.fillStyle = sh; g.fillRect(0, 0, 128, 128);
  g.restore();
  // outline: thick rim edge + a dark line outside
  g.lineWidth = 5; g.strokeStyle = rim; path(); g.stroke();
  g.lineWidth = 1.6; g.strokeStyle = 'rgba(0,0,0,0.55)'; path(); g.stroke();
  g.restore();
}

export function badgeTexture(team) {
  const t = new THREE.CanvasTexture(badgeCanvas(team, 256));
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
