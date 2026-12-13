// ============================================================
// teams.js — the 20 clubs of VRCM Division 1.
// Fictional names; badges are ORIGINAL simple designs drawn
// here (shield/round shapes, colours, stripes, stars, initials).
// strength: 0–99 team rating (affects AI speed, passing, shooting
// and simulated results).
// ============================================================
import * as THREE from 'three';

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
];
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
export const TEAMS = [...PREM.map((t) => ({ ...t, div: 1 })), ...CHAMP.map((t) => ({ ...t, div: 2 }))]
  .map((t) => ({ ...t, style: STYLE_OF[t.id] || 'balanced', trait: TRAIT_OF[t.id] || '' }));
export const PREM_TEAMS = TEAMS.filter((t) => t.div === 1);
export const CHAMP_TEAMS = TEAMS.filter((t) => t.div === 2);


// Home ground size from how big the club is (Manchester Red, Manchester Blue + Mersey Athletic have the best three)
export function venueTier(t) {
  if (t.venue) return t.venue;
  // Championship: best grounds = smallest Prem ones, then in-between ones, then little ones
  if (t.div === 2) return t.strength >= 71 ? 'small' : t.strength >= 68 ? 'compact' : 'tiny';
  // Prem: the big clubs get two tiers (4 stars), everyone else a good one-tier bowl with a roof (3 stars)
  return t.strength >= 80 ? 'big' : 'mid';
}

// Stadium rating out of 5 stars. Prem: 5 = Man Red, Man Blue, Mersey Athletic · 4 = the other big
// clubs · 3 = the rest of the Prem. Championship grounds are 1–2 stars.
const STARS = { 1: { elite: 5, big: 4, mid: 3, small: 3 }, 2: { small: 2, compact: 1.5, tiny: 1 } };
export function stadiumStars(t) { return (STARS[t.div] || STARS[1])[venueTier(t)] || (t.div === 2 ? 1 : 3); }

export const teamById = (id) => TEAMS.find((t) => t.id === id);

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
      pattern: AWAY_PATTERNS[h % AWAY_PATTERNS.length], badge: badgeCanvas(away, 128) };
  }
  return homeKit(away);
}
export function homeKit(home) {
  const h = kh(home.id), shirt = home.c1;
  const shorts = home.c2 === '#ffffff' && home.c1 !== '#ffffff' ? '#ffffff' : home.c2;
  const second = contrast(shirt, home.c2, home.alt);
  return { shirt, shorts, socks: (h >> 5) & 1 ? shorts : shirt, trim: second, second,
    pattern: home.kit || HOME_PATTERNS[(h >> 9) % HOME_PATTERNS.length], badge: badgeCanvas(home, 128) };
}

// ---------- original badge drawing ----------
const cache = new Map();
export function badgeCanvas(team, size = 128) {
  const key = team.id + size;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size;
  drawBadge(c.getContext('2d'), team, 0, 0, size);
  cache.set(key, c);
  return c;
}

export function drawBadge(g, team, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s / 128, s / 128);
  const path = () => {
    g.beginPath();
    if (team.shape === 'round') { g.arc(64, 64, 58, 0, Math.PI * 2); return; }
    g.moveTo(14, 12); g.lineTo(114, 12); g.lineTo(114, 62);
    g.quadraticCurveTo(112, 102, 64, 122); g.quadraticCurveTo(16, 102, 14, 62); g.closePath();
  };
  // outer rim + fill
  path(); g.fillStyle = team.c2; g.fill();
  g.save(); path(); g.clip();
  g.fillStyle = team.c1; g.fillRect(0, 34, 128, 100);
  if (team.stripes) { g.fillStyle = team.c2; for (let i = 0; i < 6; i++) if (i % 2) g.fillRect(14 + i * 17, 34, 17, 100); }
  if (team.mark === 'split') { g.fillStyle = team.c2; g.fillRect(64, 34, 64, 100); }
  // name band at the top
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 34);
  g.fillStyle = team.c1 === '#ffffff' ? team.c2 : team.c1;
  g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(team.short, 64, 23);
  g.restore();
  g.lineWidth = 6; g.strokeStyle = '#ffffff'; path(); g.stroke();
  g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,0.5)'; path(); g.stroke();
  // emblem (simple original shapes)
  const fg = team.c1 === '#ffffff' || team.mark === 'split' ? '#ffffff' : team.c2;
  const ink = team.c1 === '#ffffff' ? team.c2 : fg;
  g.fillStyle = ink; g.strokeStyle = ink; g.lineWidth = 5;
  const cx = 64, cy = 76;
  const star = (sx, sy, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr); } g.closePath(); g.fill(); };
  switch (team.mark) {
    case 'star3': star(cx - 22, cy, 10); star(cx, cy - 6, 13); star(cx + 22, cy, 10); break;
    case 'star': star(cx, cy, 20); break;
    case 'ring': g.beginPath(); g.arc(cx, cy, 20, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(cx, cy, 8, 0, Math.PI * 2); g.fill(); break;
    case 'flame': g.beginPath(); g.moveTo(cx, cy - 26); g.quadraticCurveTo(cx + 22, cy, cx + 8, cy + 22); g.quadraticCurveTo(cx, cy + 10, cx - 8, cy + 22); g.quadraticCurveTo(cx - 22, cy, cx, cy - 26); g.fill(); break;
    case 'chevron': g.beginPath(); g.moveTo(cx - 28, cy - 4); g.lineTo(cx, cy - 22); g.lineTo(cx + 28, cy - 4); g.lineTo(cx + 28, cy + 10); g.lineTo(cx, cy - 8); g.lineTo(cx - 28, cy + 10); g.closePath(); g.fill(); break;
    case 'crown': g.beginPath(); g.moveTo(cx - 24, cy + 12); g.lineTo(cx - 24, cy - 12); g.lineTo(cx - 12, cy); g.lineTo(cx, cy - 18); g.lineTo(cx + 12, cy); g.lineTo(cx + 24, cy - 12); g.lineTo(cx + 24, cy + 12); g.closePath(); g.fill(); break;
    case 'ball': g.beginPath(); g.arc(cx, cy, 18, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(cx, cy, 6, 0, Math.PI * 2); g.fill(); break;
    case 'stripes': g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx, cy, 18, 0, Math.PI * 2); g.fill(); g.fillStyle = '#111'; star(cx, cy, 12); break;
    case 'diamond': g.beginPath(); g.moveTo(cx, cy - 24); g.lineTo(cx + 18, cy); g.lineTo(cx, cy + 24); g.lineTo(cx - 18, cy); g.closePath(); g.fill(); break;
    case 'tower': g.fillRect(cx - 10, cy - 14, 20, 34); g.fillRect(cx - 16, cy - 20, 32, 8); g.beginPath(); g.arc(cx, cy - 20, 10, Math.PI, 0); g.fill(); break;
    case 'cross': g.save(); g.translate(cx, cy); g.rotate(Math.PI / 4); g.fillRect(-4, -24, 8, 48); g.fillRect(-24, -4, 48, 8); g.restore(); break;
    case 'waves': for (let i = 0; i < 3; i++) { g.beginPath(); for (let t = -28; t <= 28; t += 2) g.lineTo(cx + t, cy - 10 + i * 12 + Math.sin(t / 5) * 4); g.stroke(); } break;
    case 'tree': g.beginPath(); g.arc(cx, cy - 8, 18, 0, Math.PI * 2); g.fill(); g.fillRect(cx - 4, cy + 6, 8, 18); break;
    case 'hex': g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.lineTo(cx + Math.cos(a) * 22, cy + Math.sin(a) * 22); } g.closePath(); g.stroke(); star(cx, cy, 10); break;
    case 'sun': g.beginPath(); g.arc(cx, cy, 12, 0, Math.PI * 2); g.fill(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16); g.lineTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26); g.stroke(); } break;
    case 'letters': g.font = 'bold 36px serif'; g.fillText(team.letters || 'FA', cx, cy); break;
    case 'rose': for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 5; g.beginPath(); g.arc(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11, 10, 0, Math.PI * 2); g.fill(); } g.fillStyle = team.c1 === '#ffffff' ? '#facc15' : team.c1; g.beginPath(); g.arc(cx, cy, 7, 0, Math.PI * 2); g.fill(); break;
    case 'sword': g.fillRect(cx - 4, cy - 28, 8, 40); g.beginPath(); g.moveTo(cx - 4, cy - 28); g.lineTo(cx, cy - 36); g.lineTo(cx + 4, cy - 28); g.fill(); g.fillRect(cx - 14, cy + 10, 28, 6); g.fillRect(cx - 3, cy + 16, 6, 12); break;
    case 'swords': for (const d of [-1, 1]) { g.save(); g.translate(cx, cy); g.rotate(d * Math.PI / 4); g.fillRect(-3, -26, 6, 44); g.fillRect(-10, 12, 20, 5); g.restore(); } break;
    case 'bird': g.beginPath(); g.ellipse(cx, cy + 4, 18, 11, -0.2, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(cx + 15, cy - 8, 8, 0, Math.PI * 2); g.fill(); g.beginPath(); g.moveTo(cx + 22, cy - 9); g.lineTo(cx + 31, cy - 6); g.lineTo(cx + 22, cy - 4); g.fill(); g.beginPath(); g.moveTo(cx - 16, cy + 2); g.lineTo(cx - 30, cy - 10); g.lineTo(cx - 12, cy - 4); g.fill(); break;
    case 'crescent': g.beginPath(); g.arc(cx - 4, cy + 4, 20, 0.5, Math.PI * 2 - 0.5); g.arc(cx + 6, cy + 2, 15, Math.PI * 2 - 0.6, 0.6, true); g.fill(); star(cx + 14, cy - 14, 8); break;
    case 'horns': g.lineWidth = 7; g.beginPath(); g.arc(cx - 14, cy - 6, 14, Math.PI * 0.2, Math.PI * 1.25); g.stroke(); g.beginPath(); g.arc(cx + 14, cy - 6, 14, -Math.PI * 0.25, Math.PI * 0.8); g.stroke(); g.beginPath(); g.arc(cx, cy + 8, 12, 0, Math.PI * 2); g.fill(); break;
    case 'antlers': g.lineWidth = 5; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(cx + d * 4, cy + 18); g.lineTo(cx + d * 14, cy - 4); g.lineTo(cx + d * 22, cy - 22); g.moveTo(cx + d * 14, cy - 4); g.lineTo(cx + d * 28, cy - 8); g.moveTo(cx + d * 18, cy - 13); g.lineTo(cx + d * 10, cy - 24); g.stroke(); } g.beginPath(); g.arc(cx, cy + 16, 9, 0, Math.PI * 2); g.fill(); break;
    case 'hexes': for (const [dx, dy] of [[-12, -8], [12, -8], [0, 12]]) { g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; g.lineTo(cx + dx + Math.cos(a) * 11, cy + dy + Math.sin(a) * 11); } g.closePath(); g.fill(); } break;
    default: star(cx, cy, 18);
  }
  g.restore();
}

export function badgeTexture(team) {
  const t = new THREE.CanvasTexture(badgeCanvas(team, 256));
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
