// ============================================================
// badges.js — in-game badges (0.7)
//   OWNER (red, gold crown): the owner, player ID A-0 (proved with the owner code).
//   CONTENT CREATOR (blue, play button): player IDs the owner picks — add them to CREATORS.
// The badge comes from the player ID, so everyone sees the same badge on that player:
// over their head online, in the room and voice-chat lists, and on their own menu.
// ============================================================
import { OWNER_ID } from './ids.js';

// player IDs with the CONTENT CREATOR badge (e.g. 'B-4'). The owner decides who is on this list.
export const CREATORS = [];

export const BADGES = {
  owner: { label: 'OWNER', top: '#f43f5e', bottom: '#9f1239', edge: '#fecdd3', glow: 'rgba(225,29,72,0.8)', icon: 'crown' },
  creator: { label: 'CONTENT CREATOR', top: '#60a5fa', bottom: '#1d4ed8', edge: '#bfdbfe', glow: 'rgba(59,130,246,0.8)', icon: 'play' },
};

export function badgeOf(pid) {
  const id = String(pid || '').toUpperCase().trim();
  if (!id) return null;
  if (id === OWNER_ID) return 'owner';
  if (CREATORS.includes(id)) return 'creator';
  return null;
}

function pill(g, x, y, w, h) {
  const r = h / 2;
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
  g.lineTo(x + r, y + h); g.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5); g.closePath();
}

// how wide a badge of height h is
export function badgeWidth(g, kind, h) {
  const B = BADGES[kind]; if (!B) return 0;
  g.save(); g.font = `900 ${Math.round(h * 0.52)}px sans-serif`;
  const w = h * 0.36 + h * 0.62 + h * 0.2 + g.measureText(B.label).width + h * 0.42;
  g.restore(); return w;
}

// draws a badge (a shiny pill with an icon and the label) centred on y; returns its width
export function drawBadge(g, kind, x, y, h, align = 'left') {
  const B = BADGES[kind]; if (!B) return 0;
  const w = badgeWidth(g, kind, h);
  const x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x, y0 = y - h / 2;
  g.save();
  // the pill: a glow, a top-to-bottom shade, a light edge and a shine on the top half
  const gr = g.createLinearGradient(0, y0, 0, y0 + h); gr.addColorStop(0, B.top); gr.addColorStop(1, B.bottom);
  g.shadowColor = B.glow; g.shadowBlur = h * 0.45;
  pill(g, x0, y0, w, h); g.fillStyle = gr; g.fill();
  g.shadowBlur = 0;
  g.save(); pill(g, x0, y0, w, h); g.clip(); g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(x0, y0, w, h * 0.46); g.restore();
  g.lineWidth = Math.max(1.5, h * 0.07); g.strokeStyle = B.edge; pill(g, x0, y0, w, h); g.stroke();
  // the icon
  const s = h * 0.31, cx = x0 + h * 0.36 + s, cy = y;
  if (B.icon === 'crown') {
    g.fillStyle = '#fde047'; g.strokeStyle = 'rgba(120,53,15,0.6)'; g.lineWidth = Math.max(1, h * 0.04);
    g.beginPath();
    g.moveTo(cx - s, cy + s * 0.62); g.lineTo(cx - s, cy - s * 0.5); g.lineTo(cx - s * 0.5, cy + s * 0.02);
    g.lineTo(cx, cy - s * 0.78); g.lineTo(cx + s * 0.5, cy + s * 0.02); g.lineTo(cx + s, cy - s * 0.5); g.lineTo(cx + s, cy + s * 0.62);
    g.closePath(); g.fill(); g.stroke();
  } else {
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx, cy, s, 0, Math.PI * 2); g.fill();
    g.fillStyle = B.bottom; g.beginPath();
    g.moveTo(cx - s * 0.32, cy - s * 0.48); g.lineTo(cx + s * 0.52, cy); g.lineTo(cx - s * 0.32, cy + s * 0.48); g.closePath(); g.fill();
  }
  // the words
  g.font = `900 ${Math.round(h * 0.52)}px sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = h * 0.08; g.fillStyle = '#ffffff';
  g.fillText(B.label, cx + s + h * 0.2, y + h * 0.03);
  g.restore();
  return w;
}
