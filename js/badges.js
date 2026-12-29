// ============================================================
// badges.js — in-game badges (0.7, new set in 1.0)
//   OWNER    (red, gold crown): the owner, player ID A-0 (proved with the owner code).
//   CO-OWNER (purple, silver crown): player IDs in COOWNERS (B-3 = Doxyy).
//   (2.0) The owner can wear ANY badge (co-owner too); a co-owner can wear co-owner or any badge below it.
//   CONTENT CREATOR levels, lowest to highest:
//     SILVER CC → GOLD CC → DIAMOND CC → RUBY CC → VERIFIED (a round seal with a tick)
//   Player IDs the owner picks, each with its level — add them to CREATORS.
//   Anyone with a badge can turn it off and on (Settings); when it's off nobody else sees it.
// The badge comes from the player ID, so everyone sees the same badge on that player:
// over their head online, in the room and voice-chat lists, and on their own menu.
// ============================================================
import { OWNER_ID } from './ids.js';

// (1.0) CO-OWNERS: player IDs with the CO-OWNER badge
export const COOWNERS = { 'B-3': true };   // Doxyy

// player IDs with a CONTENT CREATOR badge and its level, e.g. { 'B-4': 'gold', 'C-2': 'silver' }.
// Levels: 'silver', 'gold', 'diamond', 'ruby', 'verified'. The owner decides who is on this list.
export const CREATORS = { 'D-9': 'silver' };   // (3.0) D-9: Silver CC
export const CREATOR_COLOURS = ['silver', 'gold', 'diamond', 'ruby', 'verified'];   // lowest → highest
// (the old 0.7 names still work: grey = silver, blue = diamond, red = ruby)
const OLD = { grey: 'silver', blue: 'diamond', red: 'ruby', creator_grey: 'cc_silver', creator_gold: 'cc_gold', creator_blue: 'cc_diamond', creator_red: 'cc_ruby' };

export const BADGES = {
  owner: { rank: 10, label: 'OWNER', top: '#f43f5e', bottom: '#9f1239', edge: '#fecdd3', glow: 'rgba(225,29,72,0.8)', icon: 'crown', crown: '#fde047' },
  coowner: { rank: 9, label: 'CO-OWNER', top: '#a78bfa', bottom: '#5b21b6', edge: '#ede9fe', glow: 'rgba(139,92,246,0.85)', icon: 'crown', crown: '#f1f5f9' },
  verified: { rank: 5, label: '', round: true, top: '#38bdf8', bottom: '#1d4ed8', edge: '#e0f2fe', glow: 'rgba(56,189,248,0.9)', icon: 'tick' },
  cc_ruby: { rank: 4, label: 'RUBY CC', top: '#fb7185', bottom: '#9f1239', edge: '#ffe4e6', glow: 'rgba(244,63,94,0.85)', icon: 'gem', gem: ['#fecdd3', '#e11d48', '#881337'] },
  cc_diamond: { rank: 3, label: 'DIAMOND CC', top: '#bae6fd', bottom: '#0284c7', edge: '#f0f9ff', glow: 'rgba(125,211,252,0.9)', icon: 'gem', gem: ['#ffffff', '#7dd3fc', '#0369a1'], sparkle: true, ink: '#082f49', shadow: 'rgba(255,255,255,0.45)' },
  cc_gold: { rank: 2, label: 'GOLD CC', top: '#fde68a', bottom: '#d97706', edge: '#fffbeb', glow: 'rgba(250,204,21,0.9)', icon: 'play', ink: '#3b2203', shadow: 'rgba(255,255,255,0.35)' },
  cc_silver: { rank: 1, label: 'SILVER CC', top: '#f1f5f9', bottom: '#94a3b8', edge: '#ffffff', glow: 'rgba(203,213,225,0.8)', icon: 'play', ink: '#1e293b', shadow: 'rgba(255,255,255,0.4)' },
};
const norm = (kind) => (OLD[kind] || kind);

// how high a badge is (0 = no badge): owner, co-owner, verified, ruby, diamond, gold, silver
export const badgeRank = (kind) => (BADGES[norm(kind)] ? BADGES[norm(kind)].rank : 0);

// (2.0) the OWNER (A-0) can wear any badge — owner, CO-OWNER, verified or any CC level ('pick');
// a CO-OWNER (Doxyy) can wear co-owner, verified or any CC level (every badge below co-owner)
export const OWNER_PICKS = ['owner', 'coowner', 'verified', 'cc_ruby', 'cc_diamond', 'cc_gold', 'cc_silver'];
export const COOWNER_PICKS = ['coowner', 'verified', 'cc_ruby', 'cc_diamond', 'cc_gold', 'cc_silver'];
export const picksFor = (base) => (base === 'owner' ? OWNER_PICKS : base === 'coowner' ? COOWNER_PICKS : null);
export function badgeFor(pid, pick) {
  const base = badgeOf(pid), P = picksFor(base);
  pick = norm(pick);
  return P && P.includes(pick) ? pick : base;
}

export function badgeOf(pid) {
  const id = String(pid || '').toUpperCase().trim();
  if (!id) return null;
  if (id === OWNER_ID) return 'owner';
  if (COOWNERS[id]) return 'coowner';
  const col = OLD[CREATORS[id]] || CREATORS[id];
  if (col === 'verified') return 'verified';
  if (col) return 'cc_' + (CREATOR_COLOURS.includes(col) ? col : 'silver');
  return null;
}

function pill(g, x, y, w, h) {
  const r = h / 2;
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
  g.lineTo(x + r, y + h); g.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5); g.closePath();
}
// a round seal with wavy edges (the VERIFIED badge)
function seal(g, cx, cy, R) {
  g.beginPath();
  for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2, r = R * (0.9 + 0.1 * Math.cos(a * 12)); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  g.closePath();
}

// how wide a badge of height h is
export function badgeWidth(g, kind, h) {
  const B = BADGES[norm(kind)]; if (!B) return 0;
  if (B.round) return h;
  g.save(); g.font = `900 ${Math.round(h * 0.52)}px sans-serif`;
  const w = h * 0.36 + h * 0.62 + h * 0.2 + g.measureText(B.label).width + h * 0.42 + (B.sparkle ? h * 0.3 : 0);
  g.restore(); return w;
}

function drawIcon(g, B, cx, cy, s, h) {
  if (B.icon === 'crown') {
    g.fillStyle = B.crown; g.strokeStyle = 'rgba(30,20,60,0.55)'; g.lineWidth = Math.max(1, h * 0.04);
    g.beginPath();
    g.moveTo(cx - s, cy + s * 0.62); g.lineTo(cx - s, cy - s * 0.5); g.lineTo(cx - s * 0.5, cy + s * 0.02);
    g.lineTo(cx, cy - s * 0.78); g.lineTo(cx + s * 0.5, cy + s * 0.02); g.lineTo(cx + s, cy - s * 0.5); g.lineTo(cx + s, cy + s * 0.62);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(cx - s * 0.9, cy + s * 0.32, s * 1.8, s * 0.14);   // a shine on the band
  } else if (B.icon === 'gem') {
    // a cut gem: light top facets, deep bottom point
    const [hi, mid, lo] = B.gem;
    const top = cy - s * 0.62, mid0 = cy - s * 0.12, bot = cy + s * 0.88;
    g.fillStyle = mid; g.beginPath(); g.moveTo(cx - s, mid0); g.lineTo(cx - s * 0.55, top); g.lineTo(cx + s * 0.55, top); g.lineTo(cx + s, mid0); g.lineTo(cx, bot); g.closePath(); g.fill();
    g.fillStyle = hi; g.beginPath(); g.moveTo(cx - s * 0.55, top); g.lineTo(cx + s * 0.55, top); g.lineTo(cx + s * 0.3, mid0); g.lineTo(cx - s * 0.3, mid0); g.closePath(); g.fill();
    g.fillStyle = lo; g.beginPath(); g.moveTo(cx + s * 0.3, mid0); g.lineTo(cx + s, mid0); g.lineTo(cx, bot); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = Math.max(1, h * 0.03);
    g.beginPath(); g.moveTo(cx - s, mid0); g.lineTo(cx - s * 0.55, top); g.lineTo(cx + s * 0.55, top); g.lineTo(cx + s, mid0); g.lineTo(cx, bot); g.closePath(); g.stroke();
  } else {
    // play button in a white circle (silver / gold CC)
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx, cy, s, 0, Math.PI * 2); g.fill();
    g.fillStyle = B.bottom; g.beginPath();
    g.moveTo(cx - s * 0.32, cy - s * 0.48); g.lineTo(cx + s * 0.52, cy); g.lineTo(cx - s * 0.32, cy + s * 0.48); g.closePath(); g.fill();
  }
}
// little 4-point sparkles (diamond)
function sparkle(g, x, y, r) {
  g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r); g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r); g.fill();
}

// draws a badge centred on y; returns its width
export function drawBadge(g, kind, x, y, h, align = 'left') {
  const B = BADGES[norm(kind)]; if (!B) return 0;
  const w = badgeWidth(g, kind, h);
  const x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x, y0 = y - h / 2;
  g.save();
  if (B.round) {
    // VERIFIED: a glowing blue seal with a white tick
    const cx = x0 + h / 2, cy = y, R = h * 0.5;
    const gr = g.createLinearGradient(0, cy - R, 0, cy + R); gr.addColorStop(0, B.top); gr.addColorStop(1, B.bottom);
    g.shadowColor = B.glow; g.shadowBlur = h * 0.45;
    seal(g, cx, cy, R); g.fillStyle = gr; g.fill(); g.shadowBlur = 0;
    g.save(); seal(g, cx, cy, R); g.clip(); g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(cx - R, cy - R, R * 2, R * 0.95); g.restore();
    g.lineWidth = Math.max(1.5, h * 0.06); g.strokeStyle = B.edge; seal(g, cx, cy, R); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(2, h * 0.13); g.lineCap = 'round'; g.lineJoin = 'round';
    g.shadowColor = 'rgba(0,0,0,0.3)'; g.shadowBlur = h * 0.06;
    g.beginPath(); g.moveTo(cx - R * 0.42, cy + R * 0.02); g.lineTo(cx - R * 0.1, cy + R * 0.34); g.lineTo(cx + R * 0.46, cy - R * 0.32); g.stroke();
    g.restore();
    return w;
  }
  // the pill: a glow, a top-to-bottom shade, a light edge and a shine on the top half
  const gr = g.createLinearGradient(0, y0, 0, y0 + h); gr.addColorStop(0, B.top); gr.addColorStop(1, B.bottom);
  g.shadowColor = B.glow; g.shadowBlur = h * (0.25 + 0.05 * B.rank);   // (higher levels glow more)
  pill(g, x0, y0, w, h); g.fillStyle = gr; g.fill();
  g.shadowBlur = 0;
  g.save(); pill(g, x0, y0, w, h); g.clip(); g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(x0, y0, w, h * 0.46); g.restore();
  g.lineWidth = Math.max(1.5, h * 0.07); g.strokeStyle = B.edge; pill(g, x0, y0, w, h); g.stroke();
  const s = h * 0.31, cx = x0 + h * 0.36 + s, cy = y;
  drawIcon(g, B, cx, cy, s, h);
  // the words
  g.font = `900 ${Math.round(h * 0.52)}px sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.shadowColor = B.shadow || 'rgba(0,0,0,0.35)'; g.shadowBlur = h * 0.08; g.fillStyle = B.ink || '#ffffff';
  g.fillText(B.label, cx + s + h * 0.2, y + h * 0.03);
  if (B.sparkle) {
    const sx = cx + s + h * 0.2 + g.measureText(B.label).width + h * 0.22;
    g.shadowBlur = 0; g.fillStyle = '#ffffff';
    sparkle(g, sx, y - h * 0.14, h * 0.16); sparkle(g, sx + h * 0.1, y + h * 0.18, h * 0.09);
  }
  g.restore();
  return w;
}
