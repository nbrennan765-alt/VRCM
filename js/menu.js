// ============================================================
// menu.js — the VR menu.
// A deep-blue panel floats in front of you. Point at a button
// with either controller (a laser comes out of it) and press the
// TRIGGER. In Test mode, tap/click the panel instead.
//
// Screens: Main · Career mode · Maps · Customise player · Settings
// The menu doesn't change the game itself — it calls the
// `actions` that main.js gives it.
// ============================================================
import * as THREE from 'three';
import { TEAMS, badgeCanvas, teamById, stadiumStars, COUNTRIES, countryOfDiv, isTopDiv, divById, drawBadge as drawClubBadge } from './teams.js';
import { drawHatIcon, drawCrownPatch } from './hats.js';
import { VERSION, NEWS } from './news.js';
const teamObj = (id) => teamById(id);
const teamName = (id) => (teamById(id) || { name: id }).name;
import { POSITIONS, ATTRS } from './career.js';
import { formationOf, formationName } from './formations.js';
import { TEAM_STYLES, TEAM_TRAITS } from './match.js';
import { drawBadge, badgeWidth } from './badges.js';

const CW = 1024, CH = 704;              // canvas pixels
const PW = 1.5, PH = PW * CH / CW;      // panel size in metres
const BLUE = '#0a1f5c', BLUE2 = '#06143d', ACCENT = '#fde047';

export const BOOT_COLOURS = [['Turquoise', 0x19c6d0], ['Red', 0xe11d48], ['Black', 0x16181d], ['White', 0xf1f5f9], ['Gold', 0xf2b705], ['Green', 0x22c55e], ['Pink', 0xf472b6]];
export const SOCK_COLOURS = [['Black', 0x17181c], ['Purple', 0x5b2bb5], ['Grey', 0x2d2f34], ['White', 0xf1f5f9], ['Red', 0xb91c1c], ['Blue', 0x1d4ed8], ['Yellow', 0xfacc15]];

// OG camo blobs (red / black / grey / white) inside the current path
function camoFill(g, x, y, w, h, seed = 5) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.save(); g.clip();
  g.fillStyle = '#141414'; g.fillRect(x, y, w, h);
  for (const col of ['#4b4b4b', '#e9e9e9', '#c8101b']) {
    g.fillStyle = col;
    for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(x + rnd() * w, y + rnd() * h, 4 + rnd() * 9, 3 + rnd() * 6, rnd() * 3, 0, Math.PI * 2); g.fill(); }
  }
  g.restore();
}

// simple line icons for the menu tiles
function drawIcon(g, name, cx, cy, s, col = '#fff') {
  g.save(); g.translate(cx, cy); g.scale(s / 40, s / 40);
  g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 3.2; g.lineCap = 'round'; g.lineJoin = 'round';
  const circ = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); };
  if (name === 'globe') { circ(0, 0, 17); g.stroke(); g.beginPath(); g.ellipse(0, 0, 7, 17, 0, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(-17, 0); g.lineTo(17, 0); g.moveTo(-14, -9); g.lineTo(14, -9); g.moveTo(-14, 9); g.lineTo(14, 9); g.stroke(); }
  else if (name === 'board') {   // (4.0) a tactics board: X, O and an arrow
    g.beginPath(); g.rect(-17, -13, 34, 26); g.stroke();
    g.beginPath(); g.moveTo(-12, -7); g.lineTo(-6, -1); g.moveTo(-6, -7); g.lineTo(-12, -1); g.stroke();
    circ(9, 5, 4); g.stroke();
    g.beginPath(); g.moveTo(-6, 7); g.quadraticCurveTo(0, -7, 8, -6); g.stroke();
    g.beginPath(); g.moveTo(8, -6); g.lineTo(3, -9); g.moveTo(8, -6); g.lineTo(4, -2); g.stroke();
  }
  else if (name === 'trophy') { g.beginPath(); g.moveTo(-11, -16); g.lineTo(11, -16); g.lineTo(9, 2); g.quadraticCurveTo(0, 10, -9, 2); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(-11, -12); g.quadraticCurveTo(-20, -11, -15, -2); g.moveTo(11, -12); g.quadraticCurveTo(20, -11, 15, -2); g.moveTo(0, 7); g.lineTo(0, 13); g.moveTo(-8, 16); g.lineTo(8, 16); g.stroke(); }
  else if (name === 'ball') { circ(0, 0, 16); g.stroke(); g.beginPath(); for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * Math.PI * 2 / 5; g.lineTo(Math.cos(a) * 6, Math.sin(a) * 6); } g.closePath(); g.fill(); for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * Math.PI * 2 / 5; g.beginPath(); g.moveTo(Math.cos(a) * 6, Math.sin(a) * 6); g.lineTo(Math.cos(a) * 15, Math.sin(a) * 15); g.stroke(); } }
  else if (name === 'locker') { g.strokeRect(-13, -17, 26, 34); g.beginPath(); g.moveTo(0, -17); g.lineTo(0, 17); g.moveTo(-8, -9); g.lineTo(-4, -9); g.moveTo(4, -9); g.lineTo(8, -9); g.stroke(); circ(-4, 3, 1.6); g.fill(); circ(4, 3, 1.6); g.fill(); }
  else if (name === 'bag') { g.beginPath(); g.moveTo(-14, -6); g.lineTo(14, -6); g.lineTo(12, 17); g.lineTo(-12, 17); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(-7, -6); g.quadraticCurveTo(-7, -17, 0, -17); g.quadraticCurveTo(7, -17, 7, -6); g.stroke(); }
  else if (name === 'map') { g.beginPath(); g.moveTo(0, 17); g.quadraticCurveTo(-14, 0, -12, -6); g.arc(0, -6, 12, Math.PI, 0); g.quadraticCurveTo(14, 0, 0, 17); g.stroke(); circ(0, -6, 4.5); g.stroke(); }
  else if (name === 'shirt') { g.beginPath(); g.moveTo(-6, -16); g.lineTo(-17, -10); g.lineTo(-12, -1); g.lineTo(-9, -3); g.lineTo(-9, 16); g.lineTo(9, 16); g.lineTo(9, -3); g.lineTo(12, -1); g.lineTo(17, -10); g.lineTo(6, -16); g.quadraticCurveTo(0, -10, -6, -16); g.stroke(); }
  else if (name === 'gear') { circ(0, 0, 6); g.stroke(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(a) * 11, Math.sin(a) * 11); g.lineTo(Math.cos(a) * 16, Math.sin(a) * 16); g.stroke(); } circ(0, 0, 11); g.stroke(); }
  else if (name === 'star') { g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 7 : 17, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.stroke(); }
  else if (name === 'exit') { g.strokeRect(-14, -16, 18, 32); g.beginPath(); g.moveTo(-2, 0); g.lineTo(17, 0); g.moveTo(11, -6); g.lineTo(17, 0); g.lineTo(11, 6); g.stroke(); }
  else if (name === 'people') { circ(-7, -7, 6); g.stroke(); circ(9, -5, 5); g.stroke(); g.beginPath(); g.moveTo(-17, 16); g.quadraticCurveTo(-7, -2, 3, 16); g.moveTo(1, 9); g.quadraticCurveTo(9, 0, 18, 15); g.stroke(); }
  else if (name === 'key') { circ(-8, 0, 7); g.stroke(); g.beginPath(); g.moveTo(-1, 0); g.lineTo(17, 0); g.moveTo(12, 0); g.lineTo(12, 6); g.moveTo(16, 0); g.lineTo(16, 5); g.stroke(); }
  else if (name === 'home') { g.beginPath(); g.moveTo(-16, -1); g.lineTo(0, -15); g.lineTo(16, -1); g.moveTo(-11, -5); g.lineTo(-11, 15); g.lineTo(11, 15); g.lineTo(11, -5); g.stroke(); g.strokeRect(-4, 4, 8, 11); }
  else if (name === 'x') { g.beginPath(); g.moveTo(-10, -10); g.lineTo(10, 10); g.moveTo(10, -10); g.lineTo(-10, 10); g.stroke(); }
  else if (name === 'chat') { g.beginPath(); g.moveTo(-15, -12); g.lineTo(15, -12); g.lineTo(15, 7); g.lineTo(-2, 7); g.lineTo(-9, 14); g.lineTo(-9, 7); g.lineTo(-15, 7); g.closePath(); g.stroke(); circ(-6, -2, 1.8); g.fill(); circ(0, -2, 1.8); g.fill(); circ(6, -2, 1.8); g.fill(); }
  else if (name === 'boot') { g.beginPath(); g.moveTo(-16, 10); g.quadraticCurveTo(-17, 0, -9, -2); g.lineTo(3, -5); g.quadraticCurveTo(7, -16, 13, -12); g.lineTo(15, 10); g.closePath(); g.stroke(); }
  g.restore();
}

// little side-on picture of a boot in a design (Store cards)
function drawBootIcon(g, d, cx, cy, s) {
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');
  g.save(); g.translate(cx, cy); g.scale(s / 100, s / 100);
  g.fillStyle = hex(d.upper);
  g.beginPath(); g.moveTo(-48, 14); g.quadraticCurveTo(-52, -6, -30, -10); g.lineTo(10, -18);
  g.quadraticCurveTo(26, -44, 42, -34); g.lineTo(46, 14); g.closePath(); g.fill();
  if (d.pattern === 'ogcamo') camoFill(g, -52, -46, 100, 62);
  if (d.pattern === 'crownstorm') {   // purple + white slashes and a little crown
    g.save(); g.beginPath(); g.moveTo(-48, 14); g.quadraticCurveTo(-52, -6, -30, -10); g.lineTo(10, -18); g.quadraticCurveTo(26, -44, 42, -34); g.lineTo(46, 14); g.closePath(); g.clip();
    for (const [x, c, w] of [[-40, '#7c3aed', 9], [-24, '#9333ea', 11], [-10, '#f5f5fa', 6], [6, '#a855f7', 8], [20, '#4f46e5', 7], [-30, '#f5f5fa', 4]]) {
      g.fillStyle = c; g.beginPath(); g.moveTo(x - 10, 16); g.lineTo(x + 28, -40); g.lineTo(x + 28 + w, -40); g.closePath(); g.fill();
    }
    g.restore();
    g.fillStyle = '#f5f5fa'; g.beginPath(); g.moveTo(24, -12); g.lineTo(23, -20); g.lineTo(27, -16); g.lineTo(30, -22); g.lineTo(33, -16); g.lineTo(37, -20); g.lineTo(36, -12); g.closePath(); g.fill();
  }
  if (d.pattern === 'edge') {   // (2.0) Crimson Edge: red bands round the front, a red-piped top, a red collar + tab
    const red = hex(d.accent);
    g.save(); g.beginPath(); g.moveTo(-48, 14); g.quadraticCurveTo(-52, -6, -30, -10); g.lineTo(10, -18); g.quadraticCurveTo(26, -44, 42, -34); g.lineTo(46, 14); g.closePath(); g.clip();
    g.strokeStyle = red; g.lineWidth = 4.2;
    for (let i = 0; i < 6; i++) { const x = -44 + i * 10; g.beginPath(); g.moveTo(x - 6, 16); g.quadraticCurveTo(x - 1, 2, x + 6, -14 + i * -1.2); g.stroke(); }
    g.fillStyle = red; g.beginPath(); g.moveTo(16, -24); g.quadraticCurveTo(26, -46, 44, -36); g.lineTo(46, -22); g.quadraticCurveTo(30, -20, 16, -24); g.closePath(); g.fill();   // the collar
    g.restore();
    g.strokeStyle = red; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-40, -6); g.quadraticCurveTo(-12, -16, 14, -22); g.stroke();   // the piped top
    g.fillStyle = red; g.beginPath(); g.arc(44, -30, 3.4, 0, Math.PI * 2); g.fill();   // heel tab
  } else if (d.pattern === 'viper') {   // (2.0) Viper: black, neon green blade flashes along the side, a deep green heel, a hex crest
    const lime = hex(d.accent), deep = hex(d.second || 0x0c6b4e);
    g.save(); g.beginPath(); g.moveTo(-48, 14); g.quadraticCurveTo(-52, -6, -30, -10); g.lineTo(10, -18); g.quadraticCurveTo(26, -44, 42, -34); g.lineTo(46, 14); g.closePath(); g.clip();
    g.fillStyle = deep; g.beginPath(); g.moveTo(10, 14); g.quadraticCurveTo(30, 6, 46, -6); g.lineTo(48, 14); g.closePath(); g.fill();
    g.fillStyle = lime;
    g.beginPath(); g.moveTo(-40, 10); g.quadraticCurveTo(0, 4, 38, -12); g.lineTo(40, -6); g.quadraticCurveTo(4, 8, -40, 12); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-18, 2); g.quadraticCurveTo(8, -4, 30, -18); g.lineTo(32, -14); g.quadraticCurveTo(10, 0, -18, 4); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-4, -6); g.quadraticCurveTo(10, -10, 22, -20); g.lineTo(23, -17); g.quadraticCurveTo(12, -7, -4, -4); g.closePath(); g.fill();
    g.restore();
    g.strokeStyle = '#2a2c31'; g.lineWidth = 2.2; for (let i = 0; i < 4; i++) { const x = -22 + i * 8; g.beginPath(); g.moveTo(x, -10 - i * 1.6); g.lineTo(x + 4, -12 - i * 1.6); g.stroke(); }   // black laces
    g.save(); g.translate(34, -24); g.scale(0.7, 1);   // the crest on the collar
    g.lineJoin = 'round'; g.strokeStyle = lime; g.lineWidth = 1.6; g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; g.lineTo(Math.cos(a) * 5, Math.sin(a) * 5.6); } g.closePath(); g.stroke();
    g.fillStyle = lime; g.beginPath(); g.moveTo(0, -3); g.lineTo(2.4, 0); g.lineTo(0, 3); g.lineTo(-2.4, 0); g.closePath(); g.fill(); g.restore();
  } else {
  g.fillStyle = hex(d.panel); g.beginPath(); g.moveTo(-6, -15); g.lineTo(14, -20); g.lineTo(18, -10); g.lineTo(-4, -6); g.closePath(); g.fill();
  g.strokeStyle = hex(d.accent); g.lineWidth = 4; g.beginPath(); g.moveTo(-34, 4); g.quadraticCurveTo(0, -4, 40, -8); g.stroke();
  g.lineWidth = 2.5; g.beginPath(); g.moveTo(-30, 9); g.quadraticCurveTo(0, 2, 41, -1); g.stroke();
  }
  g.fillStyle = hex(d.plate); g.fillRect(-50, 14, 98, 7);
  g.fillStyle = d.studs ? '#' + d.studs.toString(16).padStart(6, '0') : d.pattern === 'edge' || d.pattern === 'viper' ? hex(d.accent) : '#facc15'; for (let i = 0; i < 5; i++) g.fillRect(-42 + i * 20, 21, 7, 5);
  g.restore();
}

// (0.8) little picture of a goalkeeper glove (the back of the hand) in a design
function drawGloveIcon(g, d, cx, cy, s) {
  g.save(); g.translate(cx, cy); g.scale(s / 100, s / 100);
  const cap = (x, y, w, h, col) => { g.fillStyle = col; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, w / 2); g.fill(); };
  // fingers (with accent tips) + thumb
  const vip = d.pattern === 'viper';   // (2.0) Viper: black fingers with thin green edges, a hexagon on the back
  [[-15, -26, 44], [-5, -30, 50], [5, -29, 47], [15, -24, 40]].forEach(([x, y, h]) => { if (vip) cap(x, y, 12.5, h + 1.5, d.accent); cap(x, y, 11, h, d.back); if (vip) return; g.save(); g.beginPath(); g.rect(x - 7, y - h / 2 - 1, 14, 12); g.clip(); cap(x, y, 11, h, d.accent); g.restore(); });
  g.save(); g.translate(-22, 4); g.rotate(-0.7); if (vip) cap(0, -8, 13.5, 33.5, d.accent); cap(0, -8, 12, 32, d.back); if (!vip) { g.beginPath(); g.rect(-7, -25, 14, 10); g.clip(); cap(0, -8, 12, 32, d.accent); } g.restore();
  // back of the hand + chevron stripes
  g.fillStyle = d.back; g.beginPath(); g.roundRect(-21, -12, 42, 38, 10); g.fill();
  g.strokeStyle = d.accent; g.lineWidth = 4; g.lineCap = 'round';
  if (vip) {
    g.lineJoin = 'round'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; g.lineTo(Math.cos(a) * 11, 7 + Math.sin(a) * 12); } g.closePath(); g.stroke();
    g.fillStyle = d.accent; g.beginPath(); g.moveTo(0, 0); g.lineTo(6, 7); g.lineTo(0, 14); g.lineTo(-6, 7); g.closePath(); g.fill();
    g.fillStyle = d.back; g.beginPath(); g.moveTo(0, 4); g.lineTo(2.8, 7); g.lineTo(0, 10); g.lineTo(-2.8, 7); g.closePath(); g.fill();
  } else for (const y of [2, 13]) { g.beginPath(); g.moveTo(-13, y + 6); g.lineTo(0, y); g.lineTo(13, y + 6); g.stroke(); }
  // cuff + strap with the VRCM tab
  g.fillStyle = d.cuff; g.beginPath(); g.roundRect(-19, 24, 38, 26, 6); g.fill();
  g.fillStyle = d.strap; g.fillRect(-20, 28, 40, 13);
  if (d.tabBg) { g.fillStyle = d.tabBg; g.fillRect(-15, 30.5, 30, 8); }
  g.fillStyle = d.ink; g.font = 'italic 900 9px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('VRCM', 0, 35);
  g.fillStyle = d.accent; g.fillRect(-19, 47, 38, 3);
  if (d.pattern === 'crownstorm') drawCrownPatch(g, 0, 6, 9);   // (0.8) crown patch on the back
  g.restore();
}

// little picture of a ball for the Locker: shaded sphere with its panel colours
function drawBallIcon(g, b, cx, cy, r) {
  g.save();
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
  g.fillStyle = b.base; g.fillRect(cx - r, cy - r, r * 2, r * 2);
  if (b.pattern === 'ogcamo') { g.beginPath(); g.rect(cx - r, cy - r, r * 2, r * 2); camoFill(g, cx - r, cy - r, r * 2, r * 2, 9); }
  if (b.pattern === 'viper') {   // (3.0) black ball, fans of wide neon green spikes + splatter
    const [nc, dc] = b.blades.cols;
    const spike = (bx, by, tx, ty, w, col) => { const dx = tx - bx, dy = ty - by, l = Math.hypot(dx, dy), nx = -dy / l * w, ny = dx / l * w;
      g.fillStyle = col; g.beginPath(); g.moveTo(cx + (bx + nx) * r, cy + (by + ny) * r); g.lineTo(cx + tx * r, cy + ty * r); g.lineTo(cx + (bx - nx) * r, cy + (by - ny) * r); g.closePath(); g.fill(); };
    [[-1.0, -0.5, 0.55, -0.85, 0.2], [-1.0, -0.15, 0.7, -0.35, 0.19], [-0.95, 0.2, 0.45, 0.15, 0.17], [-0.9, -0.85, 0.1, -1.1, 0.14]].forEach(([a, b2, c, d, w]) => spike(a, b2, c, d, w, nc));
    [[1.0, 0.95, -0.4, 0.4, 0.2], [1.0, 0.55, -0.2, 0.05, 0.17], [1.05, 0.2, 0.15, -0.1, 0.13]].forEach(([a, b2, c, d, w]) => spike(a, b2, c, d, w, dc));
    g.fillStyle = nc; for (let k = 0; k < 46; k++) { const a = k * 2.399, rr = r * (0.2 + ((k * 37) % 11) / 12); g.beginPath(); g.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, r * (0.02 + (k % 3) * 0.01), 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#0c0d0f'; g.strokeStyle = '#2a2c30'; g.lineWidth = Math.max(1, r * 0.04); g.beginPath();   // a black panel in the middle, like a real ball
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 5; g.lineTo(cx + Math.cos(a) * r * 0.3, cy + Math.sin(a) * r * 0.3); } g.closePath(); g.fill(); g.stroke();
  }
  if (b.pattern === 'blades') {   // white ball, three swirling blades (dark, mid, light)
    const bc = Array.isArray(b.blades) ? b.blades : b.blades.cols;
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI * 2 / 3 - 0.3, A = (u, w) => [cx + (Math.cos(a) * u - Math.sin(a) * w) * r, cy + (Math.sin(a) * u + Math.cos(a) * w) * r];
      [[0, [0.12, 0, 1.0, -0.04, 0.84, 0.26]], [1, [0.4, 0.27, 1.02, 0.16, 0.96, 0.4]], [2, [0.56, 0.42, 1.0, 0.42, 0.94, 0.52]]].forEach(([ci, t]) => {
        g.fillStyle = bc[ci]; g.beginPath(); g.moveTo(...A(t[0], t[1])); g.lineTo(...A(t[2], t[3])); g.lineTo(...A(t[4], t[5])); g.closePath(); g.fill();
      });
    }
    g.strokeStyle = b.seam; g.lineWidth = Math.max(1, r * 0.04); g.beginPath();
    for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * Math.PI * 2 / 5; g.lineTo(cx + Math.cos(a) * r * 0.42, cy + Math.sin(a) * r * 0.42); }
    g.closePath(); g.stroke();
    if (b.blades.crowns) {   // a little white crown in the middle
      const q = r * 0.2; g.fillStyle = '#f2f2f5'; g.beginPath();
      [[-1, 0.45], [-1.1, -0.55], [-0.5, 0], [0, -0.95], [0.5, 0], [1.1, -0.55], [1, 0.45]].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](cx + x * q, cy + y * q));
      g.closePath(); g.fill(); g.fillRect(cx - 1.05 * q, cy + 0.6 * q, 2.1 * q, 0.32 * q);
    }
  }
  const spot = (x, y, rr, col) => {
    g.fillStyle = col; g.beginPath();
    for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * Math.PI * 2 / 5; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.closePath(); g.fill();
  };
  if (b.pattern !== 'blades') {
    spot(cx, cy, r * 0.3, b.panel);
    for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * Math.PI * 2 / 5; spot(cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.85, r * 0.26, b.panel); }
  }
  if (b.accent) for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k + 0.5) * Math.PI * 2 / 5; spot(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, r * 0.13, b.accent); }
  const sh = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  sh.addColorStop(0, 'rgba(255,255,255,0.35)'); sh.addColorStop(0.6, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.45)');
  g.fillStyle = sh; g.fillRect(cx - r, cy - r, r * 2, r * 2);
  g.restore();
}

// row of 5 stars, filled to the rating (half stars allowed), centred on (x0 + 2 slots, y)
function drawStars(g, rating, x0, y, r) {
  const star = (cx) => { g.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(cx + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); };
  for (let k = 0; k < 5; k++) {
    const cx = x0 + k * r * 2.3, fill = Math.max(0, Math.min(1, rating - k));
    g.fillStyle = 'rgba(255,255,255,0.18)'; star(cx); g.fill();
    if (fill > 0) { g.save(); g.beginPath(); g.rect(cx - r, y - r, r * 2 * fill, r * 2); g.clip(); g.fillStyle = '#facc15'; star(cx); g.fill(); g.restore(); }
  }
}

// (0.8) AWARDS NIGHT trophies (our own designs) on a little black plinth
function drawAwardIcon(g, k, cx, cy, s) {
  const u = s / 100;
  const gold = (y0, y1) => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, '#fef9c3'); gr.addColorStop(0.35, '#facc15'); gr.addColorStop(1, '#92400e'); return gr; };
  g.save(); g.translate(cx, cy); g.scale(u, u);
  g.fillStyle = '#1e293b'; g.beginPath(); g.roundRect(-30, 30, 60, 15, 3); g.fill();
  g.fillStyle = '#0b1220'; g.beginPath(); g.roundRect(-37, 43, 74, 8, 2); g.fill();
  g.fillStyle = '#facc15'; g.fillRect(-13, 35, 26, 3);
  if (k === 'poty' || k === 'assist') {
    if (k === 'poty') {   // a big cup with a star
      g.strokeStyle = gold(-40, 0); g.lineWidth = 6;
      for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * 25, -22, 11, sx > 0 ? -Math.PI / 2 : Math.PI / 2, sx > 0 ? Math.PI / 2 : Math.PI * 1.5); g.stroke(); }
      g.fillStyle = gold(-44, 10); g.beginPath(); g.moveTo(-26, -42); g.lineTo(26, -42); g.quadraticCurveTo(26, -2, 4, 4); g.lineTo(4, 16); g.lineTo(14, 22); g.lineTo(14, 30); g.lineTo(-14, 30); g.lineTo(-14, 22); g.lineTo(-4, 16); g.lineTo(-4, 4); g.quadraticCurveTo(-26, -2, -26, -42); g.fill();
      g.fillStyle = '#fef9c3'; star(g, 0, -22, 10, 4.5); g.fill();
    } else {              // a medal on a ribbon, with an A
      g.fillStyle = '#2563eb'; g.beginPath(); g.moveTo(-20, -48); g.lineTo(-6, -48); g.lineTo(6, -14); g.lineTo(-8, -14); g.fill();
      g.fillStyle = '#dc2626'; g.beginPath(); g.moveTo(20, -48); g.lineTo(6, -48); g.lineTo(-6, -14); g.lineTo(8, -14); g.fill();
      g.fillStyle = '#a16207'; g.fillRect(-4, 14, 8, 17);
      g.fillStyle = gold(-26, 22); g.beginPath(); g.arc(0, -2, 24, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#a16207'; g.lineWidth = 2.5; g.beginPath(); g.arc(0, -2, 18, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#854d0e'; g.font = '900 24px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('A', 0, -1);
    }
  } else if (k === 'ball') {   // a gold ball held up by a crown
    g.fillStyle = gold(-4, 30); g.beginPath(); g.moveTo(-22, 30); g.lineTo(-26, 2); g.lineTo(-13, 12); g.lineTo(0, -2); g.lineTo(13, 12); g.lineTo(26, 2); g.lineTo(22, 30); g.fill();
    g.fillStyle = '#7c3aed'; for (const x of [-12, 0, 12]) { g.beginPath(); g.arc(x, 22, 2.6, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = gold(-52, 4); g.beginPath(); g.arc(0, -24, 25, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#a16207'; g.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 5; g.lineTo(Math.cos(a) * 8, -24 + Math.sin(a) * 8); } g.closePath(); g.fill();
    g.strokeStyle = '#a16207'; g.lineWidth = 2;
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 5; g.beginPath(); g.moveTo(Math.cos(a) * 8, -24 + Math.sin(a) * 8); g.lineTo(Math.cos(a) * 21, -24 + Math.sin(a) * 21); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(-9, -35, 7, 4, -0.6, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  if (k === 'boot') drawBootIcon(g, { upper: 0xfacc15, panel: 0xfde047, accent: 0xa16207, plate: 0x854d0e, studs: 0xfef08a }, cx, cy + 4 * u, s * 0.74);
  if (k === 'glove') drawGloveIcon(g, { back: '#facc15', accent: '#a16207', cuff: '#eab308', strap: '#854d0e', ink: '#fef9c3' }, cx, cy - 10 * u, s * 0.6);
}
function star(g, x, y, R, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }

// (0.8) a little stack of gold VRCM coins for the coin packs (more coins = taller stacks)
function drawCoinStack(g, cx, cy, n) {
  const stacks = Math.min(3, Math.ceil(n / 2)), per = Math.min(6, 2 + n);
  for (let s = 0; s < stacks; s++) {
    const sx = cx + (s - (stacks - 1) / 2) * 62, sy = cy + 40 - (s === 1 ? 10 : 0);
    for (let k = 0; k < per - (s === 1 ? 0 : 1); k++) {
      const y = sy - k * 11;
      g.fillStyle = '#a16207'; g.beginPath(); g.ellipse(sx, y + 5, 30, 11, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#facc15'; g.beginPath(); g.ellipse(sx, y, 30, 11, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#ca8a04'; g.lineWidth = 2; g.beginPath(); g.ellipse(sx, y, 22, 7.5, 0, 0, Math.PI * 2); g.stroke();
    }
    const ty = sy - (per - (s === 1 ? 1 : 2)) * 11;
    g.fillStyle = '#854d0e'; g.font = '900 13px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('V', sx, ty);
  }
}

export class Menu {
  constructor(scene, actions) {
    this.actions = actions;
    this.screen = 'main';
    this.isOpen = false;
    this.hover = -1;
    this.items = [];
    this.scroll = {}; this.scrollMax = {}; this.areas = []; this.drag = null;

    this.cv = document.createElement('canvas'); this.cv.width = CW * 2; this.cv.height = CH * 2; // drawn at 2K
    this.g = this.cv.getContext('2d'); this.g.scale(2, 2);
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace;
    // the VRCM logo picture for the loading screen
    this.logoImg = new Image();
    this.logoImg.onload = () => { if (this.isOpen && this.screen === 'loading') this.draw(); };
    this.logoImg.src = 'images/loading.jpg';
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, fog: false }));
    this.root = new THREE.Group();
    this.root.add(this.panel);
    // (1.0) NEW MENU: side panels round the main one — your player rating card on the left and a
    // scoreboard bar of tabs on top (the mirror on the right is built in main.js / menumirror.js)
    this.side = { left: this.makeSide('left', 420, 704), dock: this.makeSide('dock', 1040, 64) };   // (dock = the scoreboard bar on top)
    this.mapImgs = {};
    // a dark see-through backdrop all around you while the menu is open (you can still see the pitch)
    this.backdrop = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 12),
      new THREE.MeshBasicMaterial({ color: 0x050a18, side: THREE.BackSide, transparent: true, opacity: 0.62, fog: false, depthWrite: false }));
    this.root.add(this.backdrop);
    this.root.visible = false;
    scene.add(this.root);

    // laser pointers (attached to controllers when available)
    const lgeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
    this.lasers = { left: makeLaser(lgeo), right: makeLaser(lgeo) };
    this.dot = new THREE.Mesh(new THREE.CircleGeometry(0.012, 16), new THREE.MeshBasicMaterial({ color: ACCENT, fog: false, depthTest: false }));
    this.dot.renderOrder = 1000; this.dot.visible = false;
    this.root.add(this.dot);

    this.ray = new THREE.Raycaster();
    this._m = new THREE.Matrix4(); this._o = new THREE.Vector3(); this._d = new THREE.Vector3();
  }

  // ---------- open / close ----------
  open(screen = 'main', headWorld, yaw) {
    if (screen === 'main' && this.actions.firstHowto && this.actions.firstHowto()) screen = 'howto';   // (2.0) shown once, the first time
    this.screen = screen; this.isOpen = true; this.hover = -1;
    if (headWorld) {
      // float 1.3 m in front of your eyes, facing you
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      this.root.position.set(headWorld.x, 0, headWorld.z);
      this.panel.position.set(fx * 1.3, headWorld.y - 0.05, fz * 1.3);
      this.panel.rotation.set(0, yaw, 0);
      this.backdrop.position.set(0, headWorld.y, 0);
      // (1.0) the side panels curve round you: player card on the left, the dock underneath
      const place = (mesh, ang, dist, y, tilt = 0) => { const a = yaw + ang; mesh.position.set(-Math.sin(a) * dist, y, -Math.cos(a) * dist); mesh.rotation.set(tilt, a, 0, 'YXZ'); };
      place(this.side.left.mesh, 0.8, 1.27, headWorld.y - 0.05);
      place(this.side.dock.mesh, 0, 1.285, headWorld.y - 0.05 + PH / 2 + 0.07, 0.16);   // (1.0) the scoreboard bar sits on top of the menu
      // the mirror card goes on the right, matching the player card on the left (main.js / menumirror.js)
      const ma = yaw - 0.8;
      this.mirrorSpot = { x: headWorld.x - Math.sin(ma) * 1.27, z: headWorld.z - Math.cos(ma) * 1.27, yaw: ma, headY: headWorld.y };
    }
    this.root.visible = true;
    this.draw();
    this.onOpen?.();
  }
  close() {
    this.isOpen = false; this.root.visible = false;
    for (const l of Object.values(this.lasers)) l.visible = false;
    this.onClose?.();
  }

  // ---------- (1.0) side panels: their own canvas, buttons and hover ----------
  makeSide(key, w, h) {
    const cv = document.createElement('canvas'); cv.width = w * 2; cv.height = h * 2;
    const g = cv.getContext('2d'); g.scale(2, 2);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w * PW / CW, h * PW / CW), new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false }));
    mesh.userData.side = key; mesh.visible = false;
    this.root.add(mesh);
    return { key, cv, g, tex, mesh, W: w, H: h, items: [], hover: -1 };
  }
  hitList() { return [this.panel, this.side.left.mesh, this.side.dock.mesh].filter((m) => m.visible); }
  sideItemAt(S, uv) {
    const x = uv.x * S.W, y = (1 - uv.y) * S.H;
    return S.items.findIndex((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  }
  setSideHover(key, i) {
    for (const S of Object.values(this.side)) {
      const want = S.key === key ? i : -1;
      if (S.hover !== want) { S.hover = want; this.drawSide(S.key); }
    }
  }
  pressSide(key, uv) {
    const S = this.side[key], i = this.sideItemAt(S, uv);
    if (i < 0) return;
    this.actions.click?.();
    S.items[i].do();
    if (this.isOpen) this.draw();
  }
  // the map pictures (images/maps): the hero picture and the Jump-in cards
  mapImg(id) {
    const key = String(id || '').startsWith('home') ? 'home' : ['starter', 'stadium', 'club', 'training', 'christmas', 'practice'].includes(id) ? id : 'practice';
    if (!this.mapImgs[key]) {
      const im = new Image();
      im.onload = () => { if (this.isOpen) this.draw(); };
      im.src = `images/maps/${key}.jpg`;
      this.mapImgs[key] = im;
    }
    return this.mapImgs[key];
  }
  go(screen) {
    if (screen === 'main' || screen === 'online') this.pickFor = '';
    if (screen !== this.screen) this.mgrPick = null;   // (4.0) a half-made line-up change is forgotten
    this.actions.onScreen?.(screen);
    if (screen === 'name' && this.screen !== 'name') { this.kbCur = null; this.kbShift = (this.nameDraft || '') ? 0 : 1; this.kbTapT = 0; }   // (1.0) keyboard: cursor at the end, Shift on for the first letter
    this.screen = screen; this.hover = -1; this.draw();
  }

  // ---------- VR: lasers + trigger ----------
  update(input) {
    if (!this.isOpen) return;
    let best = null;
    for (const side of ['left', 'right']) {
      const h = input[side], laser = this.lasers[side];
      if (!h.ray || !h.connected) { laser.visible = false; continue; }
      if (laser.parent !== h.ray) h.ray.add(laser);
      laser.visible = true;
      this._m.identity().extractRotation(h.ray.matrixWorld);
      this._o.setFromMatrixPosition(h.ray.matrixWorld);
      this._d.set(0, 0, -1).applyMatrix4(this._m);
      this.ray.set(this._o, this._d);
      const hit = this.ray.intersectObjects(this.hitList(), false)[0];
      const onMain = hit && hit.object === this.panel;
      laser.scale.z = hit ? hit.distance : 3;
      if (hit && (!best || side === input.lastPointer)) best = { hit, side, onMain };
      if (hit && h.pressed(0)) { input.lastPointer = side; if (onMain) this.press(hit.uv, side); else this.pressSide(hit.object.userData.side, hit.uv); }
      if (this.drag && this.drag.side === side) {
        if (h.down(0)) { if (onMain) this.dragTo(hit.uv); } else this.release();
      }
    }
    // thumbstick left/right scrolls the row you're pointing at (Locker, Store)
    const now = performance.now(), dt = Math.min(0.05, (now - (this.lastT || now)) / 1000); this.lastT = now;
    if (best && best.onMain && this.areas.length) {
      const sx = (input[best.side].stick && input[best.side].stick.x) || 0;
      const x = best.hit.uv.x * CW, y = (1 - best.hit.uv.y) * CH;
      const ar = this.areas.find((a) => x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h);
      if (ar && Math.abs(sx) > 0.25) this.scrollBy(ar.key, sx * 900 * dt);
    }
    this.dot.visible = !!best;
    if (best) {
      this.dot.position.copy(best.hit.point).sub(this.root.position);
      this.dot.quaternion.copy(this.panel.quaternion);
      this.dot.quaternion.copy(best.hit.object.quaternion);
      this.dot.position.addScaledVector(this._d.set(0, 0, 1).applyQuaternion(best.hit.object.quaternion), 0.002);
      if (best.onMain) { this.setHover(this.itemAt(best.hit.uv)); this.setSideHover(null, -1); }
      else { this.setHover(-1); this.setSideHover(best.hit.object.userData.side, this.sideItemAt(this.side[best.hit.object.userData.side], best.hit.uv)); }
    } else { this.setHover(-1); this.setSideHover(null, -1); }
    // the clock in the dock
    const mm = new Date().getMinutes();
    if (mm !== this.clockMin) { this.clockMin = mm; this.drawSide('dock'); }
  }

  // ---------- Test mode: click with a mouse / tap ----------
  clickFromCamera(ndcX, ndcY, camera) {
    if (!this.isOpen) return false;
    this.ray.setFromCamera({ x: ndcX, y: ndcY }, camera);
    const hit = this.ray.intersectObjects(this.hitList(), false)[0];
    if (hit) { if (hit.object === this.panel) this.clickUV(hit.uv); else this.pressSide(hit.object.userData.side, hit.uv); }
    return !!hit;
  }

  itemAt(uv) {
    const x = uv.x * CW, y = (1 - uv.y) * CH;
    return this.items.findIndex((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  }
  setHover(i) { if (i !== this.hover) { this.hover = i; this.draw(); } }
  scrollBy(key, dx) {
    const v = Math.max(0, Math.min(this.scrollMax[key] || 0, (this.scroll[key] || 0) + dx));
    if (v !== this.scroll[key]) { this.scroll[key] = v; this.draw(); }
  }
  // trigger down: buttons press at once; cards in a sideways row wait to see if you drag (swipe) instead
  press(uv, side) {
    const i = this.itemAt(uv);
    if (i < 0) return;
    const b = this.items[i];
    if (b.scroll) { this.drag = { side, key: b.scroll, x0: uv.x * CW, s0: this.scroll[b.scroll] || 0, item: i, moved: false }; return; }
    this.clickUV(uv);
  }
  dragTo(uv) {
    const d = this.drag, dx = d.x0 - uv.x * CW;
    if (Math.abs(dx) > 14) d.moved = true;
    if (d.moved) { this.scroll[d.key] = Math.max(0, Math.min(this.scrollMax[d.key] || 0, d.s0 + dx)); this.draw(); }
  }
  release() {
    const d = this.drag; this.drag = null;
    if (d && !d.moved && this.items[d.item]) { this.actions.click?.(); this.items[d.item].do(); if (this.isOpen) this.draw(); }
  }
  clickUV(uv) {
    const i = this.itemAt(uv);
    if (i < 0) return;
    const b = this.items[i];
    this.actions.click?.();
    b.do();
    if (this.isOpen) this.draw();
  }

  // ---------- drawing ----------
  draw() {
    const g = this.g, A = this.actions, st = A.state();
    this.items = [];
    // background: deep blue card
    g.clearRect(0, 0, CW, CH);
    this.areas = [];
    // (1.0) new look: dark navy glass with a warm gold glow in the corner
    const grd = g.createLinearGradient(0, 0, CW * 0.4, CH);
    grd.addColorStop(0, '#17223f'); grd.addColorStop(0.5, '#0d1428'); grd.addColorStop(1, '#070b17');
    g.fillStyle = grd; round(g, 0, 0, CW, CH, 36); g.fill();
    { const rg = g.createRadialGradient(90, 20, 10, 90, 20, 560); rg.addColorStop(0, 'rgba(250,204,21,0.13)'); rg.addColorStop(1, 'rgba(250,204,21,0)'); g.save(); round(g, 0, 0, CW, CH, 36); g.clip(); g.fillStyle = rg; g.fillRect(0, 0, CW, CH); g.restore(); }
    g.strokeStyle = 'rgba(255,255,255,0.09)'; g.lineWidth = 2; round(g, 1, 1, CW - 2, CH - 2, 35); g.stroke();
    // faint diagonal pitch stripes
    g.save(); round(g, 0, 0, CW, CH, 36); g.clip(); g.globalAlpha = 0.025; g.fillStyle = '#fff';
    for (let x = -CH; x < CW; x += 90) { g.beginPath(); g.moveTo(x, CH); g.lineTo(x + CH, 0); g.lineTo(x + CH + 45, 0); g.lineTo(x + 45, CH); g.closePath(); g.fill(); }
    g.restore();
    const bar = g.createLinearGradient(36, 0, CW - 36, 0); bar.addColorStop(0, ACCENT); bar.addColorStop(0.6, '#facc15'); bar.addColorStop(1, '#22d3ee');
    g.fillStyle = bar; g.fillRect(36, 0, CW - 72, 8);

    const title = (t, sub) => {
      g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.font = 'italic 900 64px sans-serif'; g.fillText(t, 56, 104);
      if (sub) { g.fillStyle = '#93c5fd'; g.font = '600 28px sans-serif'; g.fillText(sub, 58, 146); }
    };
    const btn = (label, x, y, w, h, onClick, opts = {}) => {
      const i = this.items.length, hov = i === this.hover && !(this.drag && this.drag.moved);
      // hit area (cards in a sideways row are clipped to the row)
      const hx = opts.clip ? Math.max(x, opts.clip[0]) : x, hw = opts.clip ? Math.min(x + w, opts.clip[1]) - hx : w;
      if (hw > 4) this.items.push({ x: hx, y, w: hw, h, do: onClick, scroll: opts.scroll });
      else this.items.push({ x: -999, y: -999, w: 0, h: 0, do: () => {} });
      const fill = g.createLinearGradient(0, y, 0, y + h);
      if (opts.primary) { fill.addColorStop(0, hov ? '#fff8b0' : '#fde047'); fill.addColorStop(1, hov ? '#fde047' : '#eab308'); }
      else { fill.addColorStop(0, hov ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.11)'); fill.addColorStop(1, hov ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.05)'); }
      if (hov) { g.shadowColor = opts.primary ? 'rgba(253,224,71,0.7)' : 'rgba(253,224,71,0.35)'; g.shadowBlur = 20; }
      const rr = opts.pill ? h / 2 : 18;   // (1.0) round "pill" buttons
      const shape = (sx, sy, sw, sh, sr) => opts.slant ? slant(g, sx, sy, sw, sh, opts.slant) : round(g, sx, sy, sw, sh, sr);   // (1.0) slanted "broadcast" buttons
      g.fillStyle = fill; shape(x, y, w, h, rr); g.fill(); g.shadowBlur = 0;
      g.strokeStyle = opts.primary ? 'rgba(255,255,255,0.45)' : hov ? 'rgba(253,224,71,0.55)' : 'rgba(255,255,255,0.13)'; g.lineWidth = 1.5; shape(x + 0.75, y + 0.75, w - 1.5, h - 1.5, rr - 0.5); g.stroke();
      if (opts.selected) { g.strokeStyle = ACCENT; g.lineWidth = 6; shape(x + 3, y + 3, w - 6, h - 6, Math.max(4, rr - 2)); g.stroke(); }
      if (opts.icon && !opts.tile) {
        // icon on the left, words next to it
        const ink = opts.primary ? '#0a1f5c' : '#fff';
        drawIcon(g, opts.icon, x + 44, y + h / 2, opts.iconSize || 34, ink);
        g.fillStyle = ink; g.textAlign = 'left'; g.textBaseline = 'middle';
        g.font = `${opts.italic ? 'italic 900' : 'bold'} ${opts.size || 32}px sans-serif`;
        g.fillText(label, x + 84, y + h / 2 - (opts.sub ? 13 : 0), w - 96);
        if (opts.sub) { g.font = '21px sans-serif'; g.fillStyle = opts.primary ? '#1e3a8a' : '#bfdbfe'; g.fillText(opts.sub, x + 85, y + h / 2 + 21, w - 96); }
        return;
      }
      if (opts.icon && opts.tile) {
        // small square tile: icon on top, word underneath
        const ink = opts.primary ? '#0a1f5c' : '#fff';
        drawIcon(g, opts.icon, x + w / 2, y + h / 2 - 14, opts.iconSize || 34, ink);
        g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${opts.size || 24}px sans-serif`;
        g.fillText(label, x + w / 2, y + h - 22);
        return;
      }
      if (opts.swatch !== undefined) {
        g.fillStyle = '#' + opts.swatch.toString(16).padStart(6, '0');
        round(g, x + 10, y + 10, w - 20, h - 20, 12); g.fill();
        return;
      }
      g.fillStyle = opts.primary ? '#0a1f5c' : '#fff';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `bold ${opts.size || 34}px sans-serif`;
      g.fillText(label, x + w / 2, y + h / 2 - (opts.sub ? 12 : 0), w - 14);
      if (opts.sub) { g.font = '22px sans-serif'; g.fillStyle = opts.primary ? '#0a1f5c' : '#bfdbfe'; g.fillText(opts.sub, x + w / 2, y + h / 2 + 22, w - 14); }
    };
    const back = () => btn('‹ Back', 56, CH - 104, 200, 72, () => this.go('main'), { size: 30 });
    // 0.5: pick a country (top row) and one of its two leagues (second row) — top right of the screen
    const leaguePicker = (cur, set) => {
      const c = countryOfDiv(cur), tier = c.divs.indexOf(cur);
      COUNTRIES.forEach((k, i) => btn(k.name, CW - 56 - (COUNTRIES.length - i) * 104 + 4, 10, 100, 44, () => set(k.divs[tier]), { selected: k.id === c.id, size: 20 }));
      c.divs.forEach((d, i) => btn(divById(d).name, CW - 56 - (2 - i) * 215 + 5, 62, 210, 48, () => set(d), { selected: d === cur, size: 21 }));
    };
    const label = (t, x, y) => { g.fillStyle = '#bfdbfe'; g.font = '600 28px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(t, x, y); };

    const ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
    const badge = (team, x, y, s) => g.drawImage(badgeCanvas(team, 256), x, y, s, s);
    const text = (t, x, y, size = 28, col = '#e0e7ff', align = 'left', weight = '600') => {
      g.fillStyle = col; g.font = `${weight} ${size}px sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, x, y);
    };
    const textFit = (t, x, y, maxW, size, col, align = 'left', weight = '700') => {
      g.font = `${weight} ${size}px sans-serif`;
      while (size > 11 && g.measureText(t).width > maxW) { size--; g.font = `${weight} ${size}px sans-serif`; }
      text(t, x, y, size, col, align, weight);
    };
    const backTo = (scr) => btn('‹ Back', 56, CH - 104, 200, 72, () => this.go(scr), { size: 30 });
    const C = st.career;
    // (0.9 / 1.0) a green "12 online" pill: how many people are playing VRCM right now
    const onlinePill = (x, y) => {
      if (!st.onlineCount || navigator.onLine === false) return;
      const label2 = `${st.onlineCount} online`; g.font = '800 24px sans-serif'; const pw = g.measureText(label2).width + 52;
      g.fillStyle = 'rgba(22,163,74,0.9)'; round(g, x, y, pw, 44, 22); g.fill();
      g.fillStyle = '#bbf7d0'; g.beginPath(); g.arc(x + 22, y + 22, 7, 0, Math.PI * 2); g.fill();
      text(label2, x + 38, y + 22, 24, '#fff', 'left', '800');
    };
    // your name, ID and coins (top right)
    const chip = () => {
      const w = 330, x = CW - 56 - w, y = 40;
      g.fillStyle = 'rgba(0,0,0,0.28)'; round(g, x, y, w, 78, 18); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1.5; round(g, x, y, w, 78, 18); g.stroke();
      textFit(st.name || 'Player', x + 20, y + 27, st.badge === 'owner' ? 150 : 180, 26, '#fff', 'left', '800');
      const idTxt = `ID ${st.owner ? 'A-0' : st.playerId || 'pending'}`;
      text(idTxt, x + 20, y + 56, 18, '#93c5fd', 'left', '700');
      g.save(); if (!st.badgeOn) g.globalAlpha = 0.35;   // (your badge is turned off: faded)
      if (st.badge === 'owner') drawBadge(g, 'owner', x + w - 18, y + 27, 30, 'right');   // (0.7) the red OWNER badge (2.0: a little higher, clear of the coins)
      else if (st.badge) { g.font = '700 18px sans-serif'; drawBadge(g, st.badge, x + 20 + g.measureText(idTxt).width + 10, y + 56, 22); }
      g.restore();
      if (st.badge === 'owner') text(`🪙 ${st.coins}`, x + w - 20, y + 62, 18, '#facc15', 'right', '900');   // (1.0) the owner sees his coins too
      else text(`🪙 ${st.coins}`, x + w - 20, y + 40, 28, '#facc15', 'right', '900');
    };
    // a sideways row of cards: swipe it (hold the trigger and drag) or push the thumbstick left/right
    const carousel = (key, x, y, w, h, n, cardW, gap, card) => {
      const total = n * (cardW + gap) - gap;
      this.scrollMax[key] = Math.max(0, total - w);
      const sc = Math.min(this.scroll[key] || 0, this.scrollMax[key]); this.scroll[key] = sc;
      this.areas.push({ key, x, y, w, h });
      g.save(); g.beginPath(); g.rect(x - 6, y - 10, w + 12, h + 20); g.clip();
      for (let i = 0; i < n; i++) {
        const cx = x + i * (cardW + gap) - sc;
        if (cx + cardW < x - 4 || cx > x + w + 4) continue;
        card(i, cx, y, cardW, h, { clip: [x, x + w], scroll: key });
      }
      g.restore();
      if (this.scrollMax[key] > 0) {
        const step = (cardW + gap) * 2;
        if (sc > 1) btn('‹', x - 50, y + h / 2 - 32, 40, 64, () => this.scrollBy(key, -step), { size: 36 });
        if (sc < this.scrollMax[key] - 1) btn('›', x + w + 10, y + h / 2 - 32, 40, 64, () => this.scrollBy(key, step), { size: 36 });
        // little position bar
        const bw = Math.max(40, w * w / total), bx = x + (w - bw) * (sc / this.scrollMax[key]);
        g.fillStyle = 'rgba(255,255,255,0.12)'; round(g, x, y + h + 6, w, 5, 2.5); g.fill();
        g.fillStyle = 'rgba(253,224,71,0.8)'; round(g, bx, y + h + 6, bw, 5, 2.5); g.fill();
      }
    };

    // (4.0) MANAGER CAREER: the career screens' Back buttons go to the manager's hub; in a manager match the
    // menu is your touchline tablet (at half-time: the dressing room)
    const MG = st.mgr;
    if (MG && this.screen === 'hub') this.screen = MG.exists ? 'mgr' : 'mgrLevel';
    if (MG && MG.live && this.screen === 'main') this.screen = MG.ht ? 'mgrHT' : 'mgrTablet';
    if (MG && MG.sacked && !MG.live && ['mgr', 'mgrSquad', 'mgrTactics', 'mgrMarket', 'mgrSquadList', 'mgrOffers', 'mgrAcademy'].includes(this.screen)) this.screen = 'mgrSacked';   // (5.0)
    // GIFT (0.7): a present from the owner shows before the main menu
    if (st.gift && this.screen === 'main' && !st.inMatch) this.screen = 'gift';
    if (this.screen === 'gift') {
      const gf = st.gift;
      if (!gf) this.screen = 'main';
      else {
        const tt = performance.now() / 1000;
        title('You got a gift!', 'Just for you');
        // the card: a glowing gold edge
        g.save(); g.shadowColor = 'rgba(250,204,21,0.6)'; g.shadowBlur = 30; g.fillStyle = 'rgba(0,0,0,0.3)'; round(g, 56, 168, CW - 112, 384, 28); g.fill(); g.restore();
        g.lineWidth = 4; g.strokeStyle = '#facc15'; round(g, 56, 168, CW - 112, 384, 28); g.stroke();
        // who it's from
        text('FROM', 96, 210, 20, '#93c5fd', 'left', '800');
        g.font = '900 40px sans-serif'; const nw = g.measureText(gf.from).width;
        text(gf.from, 96, 252, 40, '#fff', 'left', '900');
        if (gf.fromBadge) drawBadge(g, gf.fromBadge, 96 + nw + 16, 252, 34);
        // the presents
        const its = gf.items || {};
        const list = [...(its.hats || []).map((id) => ['hats', id]), ...(its.boots || []).map((id) => ['boots', id]), ...(its.balls || []).map((id) => ['balls', id]), ...(its.gloves || []).map((id) => ['gloves', id])];
        if (!list.length && gf.coins > 0) list.push(['coins', gf.coins]);   // (0.8) a gift of just coins
        // the message, in big letters — (0.8) it never runs under the presents: smaller letters if it's long
        const nShow = Math.min(3, list.length), msgW = (nShow ? CW - 160 - (nShow - 1) * 190 - 88 - 28 : CW - 112) - 96;
        g.fillStyle = '#fde68a'; g.textAlign = 'left'; g.textBaseline = 'middle';
        let lines = [], fs = 36;
        for (fs of [36, 32, 28, 24]) {
          g.font = `italic 800 ${fs}px sans-serif`; lines = [''];
          for (const w of `“${gf.message}”`.split(' ')) { const t = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w; if (g.measureText(t).width < msgW || !lines[lines.length - 1]) lines[lines.length - 1] = t; else lines.push(w); }
          if (lines.length * fs * 1.25 <= 196) break;
        }
        lines.slice(0, Math.floor(196 / (fs * 1.25))).forEach((ln, i) => g.fillText(ln, 96, 300 + fs * 0.6 + i * fs * 1.25));
        list.slice(0, 3).forEach(([k, id], i) => {
          const cx = CW - 160 - (list.length - 1 - i) * 190, cy = 334 + Math.sin(tt * 2 + i) * 6;
          g.save(); g.fillStyle = 'rgba(255,255,255,0.08)'; round(g, cx - 88, 214, 176, 230, 20); g.fill(); g.restore();
          if (k === 'coins') {   // a big gold coin
            g.save(); g.fillStyle = '#facc15'; g.strokeStyle = '#a16207'; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy - 10, 54, 0, Math.PI * 2); g.fill(); g.stroke();
            g.fillStyle = '#a16207'; g.font = '900 44px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('C', cx, cy - 8); g.restore();
            textFit(`${id} coins`, cx, 424, 160, 20, '#fff', 'center', '800'); return;
          }
          const it = k === 'boots' ? st.shopBoots.find((b) => b.id === id) : k === 'hats' ? st.shopHats.find((h) => h.id === id) : k === 'gloves' ? st.shopGloves.find((x) => x.id === id) : st.shopBalls.find((b) => b.id === id);
          if (k === 'boots') drawBootIcon(g, it, cx, cy - 10, 170); else if (k === 'hats') drawHatIcon(g, id, cx, cy - 10, 150); else if (k === 'gloves') drawGloveIcon(g, it, cx, cy - 10, 150); else drawBallIcon(g, it, cx, cy - 10, 50);
          textFit(it ? it.name : id, cx, 424, 160, 20, '#fff', 'center', '800');
        });
        text(gf.coins > 0 && list[0][0] !== 'coins' ? `Added to your Locker  ·  +${gf.coins} coins` : gf.coins > 0 ? 'Added to your coins' : 'Added to your Locker (boots, balls, hats and gloves)', 96, 518, 20, gf.coins > 0 ? '#fde68a' : '#93c5fd', 'left', '700');
        btn('Wear them now', CW - 56 - 320, CH - 104, 320, 72, () => { A.closeGift(true); this.go('main'); }, { primary: true, size: 28 });
        btn('Thanks!', CW - 56 - 320 - 236, CH - 104, 220, 72, () => { A.closeGift(false); this.go('main'); }, { size: 28 });
      }
    }
    if (this.screen === 'main' && st.inMatch) {
      title('Match paused', `${st.inMatch}`);
      btn('Resume match', 56, 200, 440, 112, () => A.resume(), { primary: true });
      btn('Settings', CW - 56 - 440, 200, 440, 112, () => this.go('settings'));
      btn('Quit match', 56, 340, 440, 112, () => this.go('quitconfirm'), { sub: 'The result won\'t count' });
      if (st.replayOK) btn('Watch replay', CW - 56 - 440, 340, 440, 112, () => A.watchReplay(), { sub: 'Fly round the whole game so far' });   // (2.0)
      if (st.watching) btn('Quick sim the rest', 56, 474, 440, 96, () => A.watchSim(), { sub: 'You came off injured · skip to the final score' });   // (2.0)
      text('A = call for the ball · Grip = sprint · Hold Y = this menu', CW / 2, CH - 60, 24, '#93c5fd', 'center', '400');
    } else if (this.screen === 'main') {
      // (1.0) NEW HOME, VRCM style: a TV-graphics banner (your pitch on the right, slanted), the ways to play,
      // and a row of pitches. Slanted shapes + gold stripes = our own look.
      const O = st.online || {}, inOnline = O.phase && O.phase !== 'off';
      const hx = 22, hy = 22, hw = CW - 44, hh = 300, cut = 380;
      g.save(); round(g, hx, hy, hw, hh, 22); g.clip();
      // the left half: dark with gold stripes
      const lg = g.createLinearGradient(hx, hy, hx + 520, hy + hh); lg.addColorStop(0, '#1a2440'); lg.addColorStop(1, '#0a0f1e');
      g.fillStyle = lg; g.fillRect(hx, hy, hw, hh);
      g.globalAlpha = 0.07; g.fillStyle = '#facc15';
      for (let x = hx - hh; x < hx + 560; x += 34) { g.beginPath(); g.moveTo(x, hy + hh); g.lineTo(x + hh, hy); g.lineTo(x + hh + 12, hy); g.lineTo(x + 12, hy + hh); g.closePath(); g.fill(); }
      g.globalAlpha = 1;
      // the right half: your pitch, cut with a slanted edge
      const px0 = hx + cut, img = this.mapImg(st.mapId);
      g.save(); g.beginPath(); g.moveTo(px0 + 90, hy); g.lineTo(hx + hw, hy); g.lineTo(hx + hw, hy + hh); g.lineTo(px0, hy + hh); g.closePath(); g.clip();
      if (img.complete && img.naturalWidth) {
        const aw = hx + hw - px0, k = Math.max(aw / img.naturalWidth, hh / img.naturalHeight), dw = img.naturalWidth * k, dh = img.naturalHeight * k;
        g.drawImage(img, px0 + (aw - dw) * 0.5, hy + (hh - dh) / 2, dw, dh);
      } else { g.fillStyle = '#14532d'; g.fillRect(px0, hy, hw, hh); }
      const fade = g.createLinearGradient(px0, 0, px0 + 200, 0); fade.addColorStop(0, 'rgba(10,15,30,0.85)'); fade.addColorStop(1, 'rgba(10,15,30,0)');
      g.fillStyle = fade; g.fillRect(px0, hy, 220, hh);
      g.restore();
      // a gold slash between the two halves
      g.fillStyle = '#facc15'; g.beginPath(); g.moveTo(px0 + 90, hy); g.lineTo(px0 + 100, hy); g.lineTo(px0 + 10, hy + hh); g.lineTo(px0, hy + hh); g.closePath(); g.fill();
      g.restore();
      g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 2; round(g, hx + 1, hy + 1, hw - 2, hh - 2, 21); g.stroke();
      // "NOW ON" label, the pitch's name with a gold underline, and what you're playing
      g.fillStyle = '#facc15'; slant(g, hx + 28, hy + 30, 118, 30, 10); g.fill();
      text('NOW ON', hx + 85, hy + 46, 16, '#0b1120', 'center', '900');
      // (2.0) a dark pill behind the version so it's easy to read over the floodlights
      g.font = '800 16px sans-serif'; const vw = g.measureText(`VRCM ${VERSION}`).width + 24;
      g.fillStyle = 'rgba(8,12,24,0.72)'; round(g, hx + hw - 12 - vw, hy + 28, vw, 30, 15); g.fill();
      text(`VRCM ${VERSION}`, hx + hw - 24, hy + 44, 16, '#fff', 'right', '800');
      g.save(); g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 12;
      textFit(String(st.mapName || 'Pitch').toUpperCase(), hx + 30, hy + 108, cut + 40, 54, '#fff', 'left', 'italic 900');
      g.restore();
      g.fillStyle = '#facc15'; g.fillRect(hx + 32, hy + 140, 70, 5);
      textFit(`Free play · ${st.roleName} · ${C ? C.clubName : 'No club yet'}`, hx + 32, hy + 170, cut, 20, '#cbd5e1', 'left', '600');
      btn('▶  PLAY', hx + 28, hy + 206, 170, 62, () => A.freePlay(), { primary: true, slant: 16, size: 26, italic: true });
      btn('Map', hx + 206, hy + 206, 150, 62, () => this.go('maps'), { slant: 16, icon: 'map', iconSize: 26, size: 22 });
      btn('Player', hx + 364, hy + 206, 160, 62, () => this.go('custom'), { slant: 16, icon: 'shirt', iconSize: 26, size: 22 });
      // the ways to play
      const my = 340, mh = 112, mw = (CW - 44 - 3 * 14) / 4;   // (4.0: + Manager)
      btn('ONLINE', 22, my, mw, mh, () => this.go('online'), { primary: true, icon: 'globe', iconSize: 40, size: 28, italic: true,
        sub: O.phase === 'searching' ? 'Searching…' : inOnline ? 'You\'re online' : st.onlineCount ? `● ${st.onlineCount} online` : '1v1 · 2v2 · 3v3' });
      btn('Career', 22 + mw + 14, my, mw, mh, () => A.openCareer(), { icon: 'trophy', iconSize: 38, size: 28, sub: C ? `${C.clubName}` : 'Start at 60' });
      btn('Manager', 22 + 2 * (mw + 14), my, mw, mh, () => A.openManager(), { icon: 'board', iconSize: 38, size: 28, sub: st.hasMgr ? st.hasMgr.club.name : 'NEW · be the boss' });
      btn('Practice', 22 + 3 * (mw + 14), my, mw, mh, () => { A.browsePractice(); this.go('practice'); }, { icon: 'ball', iconSize: 38, size: 28, sub: 'Public · own ball' });
      for (let i = 0; i < 4; i++) { const cx = 22 + i * (mw + 14) + mw - 46; g.fillStyle = i === 0 ? 'rgba(11,17,32,0.18)' : 'rgba(250,204,21,0.22)'; slant(g, cx, my, 14, mh, 10); g.fill(); slant(g, cx + 18, my, 6, mh, 10); g.fill(); }
      // pitches
      g.fillStyle = '#facc15'; slant(g, 24, 470, 112, 26, 8); g.fill();
      text('PITCHES', 80, 484, 15, '#0b1120', 'center', '900');
      text('Tap one to play there', 148, 484, 16, '#94a3b8', 'left', '600');
      const cards = [...st.maps.map((m) => ({ id: m.id, name: m.name, sub: m.seasonal ? 'Until 5 Jan' : m.id === 'starter' ? 'Hub · Store' : 'Free play' })),
        { id: 'home', name: 'Club stadiums', sub: '200 grounds', go: 'stadiums' }];
      carousel('jump', 62, 506, CW - 124, 170, cards.length, 214, 14, (i, x, y, w, h, o) => {
        const c = cards[i], sel = c.go ? String(st.mapId).startsWith('home:') : st.mapId === c.id;
        btn('', x, y, w, h, () => { if (c.go) this.go(c.go); else { A.setMap(c.id); A.freePlay(); } }, { ...o, size: 1, slant: 18, selected: sel });
        const im = this.mapImg(c.id);
        g.save(); slant(g, x + 6, y + 6, w - 12, h - 12, 16); g.clip();
        if (im.complete && im.naturalWidth) { const k = Math.max(w / im.naturalWidth, h / im.naturalHeight); g.drawImage(im, x + (w - im.naturalWidth * k) * 0.6, y + (h - im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k); }
        else { g.fillStyle = '#14532d'; g.fillRect(x, y, w, h); }
        const bg = g.createLinearGradient(0, y + h * 0.4, 0, y + h); bg.addColorStop(0, 'rgba(6,9,20,0)'); bg.addColorStop(1, 'rgba(6,9,20,0.92)');
        g.fillStyle = bg; g.fillRect(x, y, w, h);
        g.restore();
        textFit(c.name.toUpperCase(), x + 20, y + h - 42, w - 44, 19, '#fff', 'left', 'italic 900');
        textFit(c.sub, x + 18, y + h - 20, w - 44, 14, sel ? '#fde047' : '#cbd5e1', 'left', '700');
      });
    }

    // ---------- Discord ----------
    if (this.screen === 'discord') {
      title('Join our Discord', 'The VRCM community server');
      text('Chat with other VRCM players, find people to play online with,', 58, 210, 26, '#e0e7ff');
      text('report bugs and see what is coming next.', 58, 244, 26, '#e0e7ff');
      g.fillStyle = 'rgba(88,101,242,0.25)'; round(g, 56, 286, CW - 112, 120, 18); g.fill();
      text('discord.gg/cMqgFvrmb', CW / 2, 348, 52, '#fff', 'center', '900');
      btn('Open the link', 56, 426, 440, 100, () => A.openDiscord?.(), { primary: true, sub: st.inVR ? 'This leaves VR and opens the browser' : 'Opens in a new tab' });
      text('Or type the link into', 528, 464, 22, '#93c5fd', 'left', '600');
      text('the Discord app on your phone.', 528, 494, 22, '#93c5fd', 'left', '600');
      backTo('main');
    }

    // ---------- online (0.2) ----------
    if (this.screen === 'online') {
      const O = st.online || { phase: 'off' };
      title('Play online', O.phase === 'off' ? `Real players in ${O.regionName || 'your region'} · connect straight to each other` : O.msg || '');
      chip();
      // (0.9) how many people are online right now
      onlinePill(440, 58);
      // no internet: say so (Meta VRC.Quest.Functional.7)
      if (navigator.onLine === false) { g.fillStyle = '#dc2626'; round(g, 50, 98, CW - 100, 56, 12); g.fill(); text('No internet connection · online play needs Wi-Fi', CW / 2, 127, 26, '#fff', 'center', '800'); }
      if (O.phase === 'off') {
        label('Region', 58, 204);
        Object.entries(st.regions).forEach(([id, nm], i) => btn(nm, 190 + i * 252, 172, 238, 64, () => A.setRegion(id), { selected: O.region === id, size: 25 }));
        btn('Leaderboard', CW - 56 - 252, 172, 252, 64, () => A.openBoard(), { icon: 'trophy', iconSize: 30, size: 24 });   // (2.0)
        const mw = (CW - 112 - 24) / 3, need = { '1v1': 2, '2v2': 4, '3v3': 6 };
        st.modes.forEach((m, i) => {
          const x = 56 + i * (mw + 12);
          btn(m.toUpperCase(), x, 254, mw, 150, () => A.findMatch(m), { icon: 'people', tile: true, iconSize: 44, size: 40 });
          text(`${need[m]} players · 2 × 3 min`, x + mw / 2, 254 + 168, 18, '#93c5fd', 'center', '600');
        });
        btn('Public practice', 56, 452, 440, 96, () => { A.browsePractice(); this.go('practice'); }, { icon: 'ball', size: 28, sub: 'Join one, or make your own on any map' });
        btn('Create private room', 528, 452, 440, 96, () => A.createPrivate(), { icon: 'key', size: 28, sub: 'Get a code for your friends' });
        btn('Join with a code', 528, 560, 440, 76, () => { this.kbMode = 'code'; this.nameDraft = ''; this.nameMsg = ''; this.go('name'); }, { icon: 'key', size: 26 });
        // (0.9) friends: add players, see who's online, join their private room
        const fOn = (st.friends || []).filter((f) => f.live).length;
        btn('Friends', 272, 560, 240, 112, () => this.go('friends'), { icon: 'people', size: 28, sub: fOn ? `${fOn} online` : 'Add · join' });
        if (O.msg) text(O.msg, 748, 662, 20, '#fca5a5', 'center', '700');
      } else if (O.phase === 'searching') {
        g.fillStyle = 'rgba(0,0,0,0.25)'; round(g, 56, 190, CW - 112, 300, 24); g.fill();
        const tt = performance.now() / 1000;
        for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + tt * 2; g.fillStyle = `rgba(253,224,71,${0.25 + 0.75 * ((k + Math.floor(tt * 4)) % 8) / 8})`; g.beginPath(); g.arc(CW / 2 + Math.cos(a) * 46, 290 + Math.sin(a) * 46, 9, 0, Math.PI * 2); g.fill(); }
        text(O.msg || 'Searching…', CW / 2, 390, 30, '#fff', 'center', '800');
        text(`Region: ${O.regionName} · the match starts by itself when enough players are found`, CW / 2, 436, 20, '#93c5fd', 'center', '500');
        btn('Cancel', CW / 2 - 150, 520, 300, 76, () => A.leaveOnline(), { size: 30 });
      } else {
        // in a room: who's here
        const R = O.roster || [];
        if (O.phase === 'private' && O.code) {
          g.fillStyle = 'rgba(0,0,0,0.28)'; round(g, 56, 168, 300, 120, 20); g.fill();
          text('ROOM CODE', 206, 196, 18, '#93c5fd', 'center', '800');
          text(O.code.split('').join(' '), 206, 248, 54, '#fde047', 'center', '900');
        }
        const teamsOn = R.some((p) => p.team >= 0);
        // (1.0) each player: name (badge or ID) and an "Add" button to send them a friend request
        const row = (p, x, y, w) => {
          g.fillStyle = p.me ? 'rgba(253,224,71,0.16)' : 'rgba(255,255,255,0.08)'; round(g, x - 10, y, w, 42, 12); g.fill();
          const bw = p.me ? 0 : 74;
          // (1.0) their overall player rating in a little gold box
          let nx = x + 4;
          if (p.ovr > 0) { const ot = String(p.ovr); g.font = 'italic 900 16px sans-serif'; const ow = Math.max(38, Math.ceil(g.measureText(ot).width) + 14);
            g.fillStyle = '#facc15'; slant(g, x, y + 8, ow, 26, 6); g.fill(); text(ot, x + ow / 2, y + 22, 16, '#0b1120', 'center', 'italic 900'); nx = x + ow + 6; }
          const nameW = w - 30 - bw - (nx - x - 4);
          if (p.badge) {   // (0.7) their badge instead of the ID
            const bdw = badgeWidth(g, p.badge, 20);
            textFit(`${p.name}${p.me ? ' (you)' : ''}`, nx, y + 14, nameW - bdw - 8, 19, '#fff', 'left', '800');
            text(`${p.pid || ''}${p.host ? ' · host' : ''}`, nx, y + 32, 13, '#93c5fd', 'left', '700');   // (1.0) the ID shows with a badge too
            drawBadge(g, p.badge, nx + nameW - 6, y + 21, 20, 'right');
          } else {
            textFit(`${p.name}${p.me ? ' (you)' : ''}`, nx, y + 21, nameW - 70, 21, '#fff', 'left', '800');
            text(`${p.pid || ''}${p.host ? ' · host' : ''}`, nx + nameW - 6, y + 21, 15, '#93c5fd', 'right', '700');
          }
          if (!p.me) {
            const f = p.friend, lab = f === 'friends' ? '✓ Friends' : f === 'sent' ? 'Sent' : f === 'asked' ? 'Accept' : f === 'no' ? 'Ask again' : '+ Add';
            btn(lab, x + w - 10 - bw - 4, y + 4, bw, 34, () => { if (f === 'asked') A.friendAnswer(p.id, true); else if (f !== 'friends') A.friendAdd(p.id); }, { size: 15, primary: f === 'asked' || f === '', selected: f === 'friends' });
          }
        };
        const col = (list, x, head, css, w = 300) => {
          text(head, x, 196, 22, css, 'left', '900');
          list.forEach((p, i) => row(p, x, 214 + i * 48, w));
        };
        if (teamsOn) { col(R.filter((p) => p.team === 0), 400, 'BLUE', '#60a5fa'); col(R.filter((p) => p.team === 1), 712, 'RED', '#f87171'); }
        else if (O.phase === 'private') col(R.slice(0, 6), 400, `PLAYERS (${R.length})`, '#e0e7ff', 300);
        else {   // a lobby: up to 12 players in two columns
          col(R.slice(0, 6), 56, `PLAYERS (${R.length})`, '#e0e7ff', 300);
          R.slice(6, 12).forEach((p, i) => row(p, 372, 214 + i * 48, 300));
        }
        // (1.0) somebody wants to be your friend
        const req = (O.requests || [])[0];
        if (req && !teamsOn) {
          const rx = CW - 56 - 300, ry = 168;
          g.save(); g.shadowColor = 'rgba(250,204,21,0.45)'; g.shadowBlur = 18; g.fillStyle = 'rgba(250,204,21,0.14)'; round(g, rx, ry, 300, 122, 18); g.fill(); g.restore();
          g.strokeStyle = 'rgba(250,204,21,0.7)'; g.lineWidth = 2; round(g, rx + 1, ry + 1, 298, 120, 17); g.stroke();
          text('FRIEND REQUEST', rx + 18, ry + 22, 15, '#fde047', 'left', '900');
          textFit(`${req.name} wants to add you`, rx + 18, ry + 50, 264, 21, '#fff', 'left', '800');
          btn('Accept', rx + 14, ry + 70, 140, 42, () => A.friendAnswer(req.id, true), { primary: true, size: 20 });
          btn('No thanks', rx + 162, ry + 70, 124, 42, () => A.friendAnswer(req.id, false), { size: 18 });
        }
        // (1.0) change lobby without leaving to free play first
        if (O.phase === 'practice') btn('Change lobby', CW - 56 - 300, 300, 300, 72, () => { A.browsePractice(); this.go('practice'); }, { icon: 'globe', size: 26, sub: O.mapNow ? `Now: ${O.mapNow}` : 'Other public practices' });
        if (O.line) text(O.line, 56, 560, 22, '#e0e7ff', 'left', '700');
        const VC = O.voice || {};
        btn('Voice chat', CW - 56 - 300, 384, 300, 72, () => this.go('voice'), { icon: 'people', size: 26,
          sub: !VC.enabled ? 'Off (Settings)' : VC.error ? 'Mic blocked' : !VC.micOn ? 'Your mic is off' : VC.muteAll ? 'Everyone muted' : 'Mic on · mute people' });
        // (2.0) AJayy + Doxyy: invite every player to this lobby
        const IVs = st.invite || {};
        if (O.phase === 'practice' && IVs.can) {
          if (IVs.approved) {
            btn('📣 Invite everyone', CW - 56 - 300, 470, 220, 76, () => A.inviteSend(), { primary: true, size: 22, sub: IVs.text });
            btn('Text', CW - 56 - 72, 470, 72, 76, () => A.inviteText(), { size: 18, sub: 'change' });
          } else btn(IVs.asked ? 'Waiting for approval…' : '📣 Set up invites', CW - 56 - 300, 470, 300, 76, () => A.inviteAsk(), { size: 22, sub: IVs.code ? `Approve code ${IVs.code} on the Helper Dashboard` : 'Asks for permission (once)' });
          if (IVs.msg) text(IVs.msg, 56, 520, 20, '#fde047', 'left', '700');
        }
        if (O.phase === 'private' && O.host && !O.gsPhase) btn(R.length >= 2 ? 'Start match' : 'Waiting for friends…', CW - 56 - 300, 470, 300, 76, () => { if (R.length >= 2) { A.startPrivate(); this.close(); } }, { primary: R.length >= 2, size: 28 });
        btn('Back to game', CW - 56 - 300, CH - 104, 300, 72, () => this.close(), { primary: true, size: 28 });
        btn('Leave', CW - 56 - 300 - 236, CH - 104, 220, 72, () => { A.leaveOnline(); this.go('online'); }, { size: 28 });
        if (st.replayOK) btn('Replay', 268, CH - 104, 152, 72, () => A.watchReplay(), { size: 26 });   // (2.0) watch this game back
      }
      back();
    }
    // ---------- (0.9) FRIENDS: your friend code, add friends, see who's online, join them ----------
    if (this.screen === 'friends') {
      title('Friends', 'See when friends are online · join their private room');
      // your code
      g.fillStyle = 'rgba(0,0,0,0.28)'; round(g, 56, 172, 440, 92, 18); g.fill();
      text('YOUR FRIEND CODE', 80, 198, 17, '#93c5fd', 'left', '800');
      text((st.friendCode || '').split('').join(' '), 80, 240, 40, '#fde047', 'left', '900');
      btn('Add friend', 528, 172, 250, 92, () => { this.kbMode = 'friend'; this.nameDraft = ''; this.nameMsg = ''; this.go('name'); }, { primary: true, icon: 'people', size: 28, sub: 'Type their code' });
      btn(this.newArm ? 'Sure? Tap' : 'New code', 794, 172, 174, 92, () => {
        if (!this.newArm) { this.newArm = true; setTimeout(() => { this.newArm = false; this.draw(); }, 3000); this.draw(); return; }
        this.newArm = false; A.newFriendCode(); this.draw();
      }, { size: 24, sub: this.newArm ? 'old code stops' : 'stop old one' });
      const rows = st.friends || [];
      if (!rows.length) {
        text('No friends added yet.', CW / 2, 360, 30, '#fff', 'center', '800');
        text('Give your friend code to friends, and type theirs with "Add friend".', CW / 2, 404, 22, '#cbd5e1', 'center', '600');
        text('When they\'re in a private room, you can join without the room code!', CW / 2, 440, 22, '#93c5fd', 'center', '600');
      }
      rows.slice(0, st.maxFriends || 8).forEach((f, i) => {
        const x = 56 + (i % 2) * 464, y = 286 + Math.floor(i / 2) * 76, w = 448, L = f.live;
        g.fillStyle = L ? 'rgba(22,163,74,0.22)' : 'rgba(255,255,255,0.07)'; round(g, x, y, w, 68, 14); g.fill();
        g.fillStyle = L ? '#4ade80' : '#64748b'; g.beginPath(); g.arc(x + 22, y + 34, 8, 0, Math.PI * 2); g.fill();
        textFit(f.name ? `${f.name}${f.pid ? ' · ' + f.pid : ''}` : `Friend ${f.code}`, x + 40, y + 23, w - 210, 22, '#fff', 'left', '800');
        const where = !L ? (st.friendsLoading ? 'Checking…' : 'Not online')
          : L.where === 'private' ? 'Online · in a private room'
          : L.where === 'practice' ? `Online · practice · ${f.mapName || 'Practice Cage'}`
          : L.where === 'match' ? `Online · in a ${L.mode || ''} match`
          : L.where === 'searching' ? 'Online · looking for a match' : 'Online · playing on their own';
        textFit(where, x + 40, y + 49, w - 210, 17, L ? '#bbf7d0' : '#94a3b8', 'left', '700');
        const canJoin = L && ((L.where === 'private' && L.code) || (L.where === 'practice' && L.room));
        if (canJoin) btn('Join', x + w - 160, y + 10, 104, 48, () => { if (A.joinFriend(f.code)) this.go('online'); }, { primary: true, size: 24 });
        const armed = this.rmArm === f.code;
        btn(armed ? 'Sure?' : '✕', x + w - 50, y + 10, armed ? 46 : 42, 48, () => {
          if (!armed) { this.rmArm = f.code; setTimeout(() => { if (this.rmArm === f.code) { this.rmArm = null; this.draw(); } }, 3000); this.draw(); return; }
          this.rmArm = null; A.removeFriend(f.code);
        }, { size: armed ? 14 : 22 });
      });
      text('Only give your friend code to people you know.', CW / 2 + 120, CH - 68, 19, '#93c5fd', 'center', '600');
      btn('‹ Back', 56, CH - 104, 200, 72, () => this.go('online'), { size: 30 });
    }

    // ---------- public practice: join one, or make your own ----------
    if (this.screen === 'practice') {
      const O = st.online || {};
      const inLobby = O.phase === 'practice';
      title('Public practice', inLobby ? `You're in: ${O.mapNow || 'a practice'} · pick another to switch` : `Kick about with anyone in ${O.regionName || 'your region'}`);
      onlinePill(CW - 56 - 200, 58);   // (1.0)
      const inCage = inLobby && O.room === O.cageRoom;
      btn('Practice Cage', 56, 172, 440, 92, () => { if (!inCage) A.joinPractice(); }, { icon: 'ball', size: 28, sub: inCage ? 'You\'re here' : 'Always open · anyone can join', selected: inCage });
      btn('Make a practice', 528, 172, 440, 92, () => { this.pickFor = 'practice'; this.pmap = this.pmap || 'stadium'; this.go('maps'); },
        { primary: true, icon: 'map', size: 28, sub: 'Pick any map, even club stadiums' });
      label('Open practices', 58, 312);
      const rows = O.practices || [];
      if (!rows.length) text(O.listening ? 'None open right now · make one and others can join!' : 'Looking for practices…', 58, 360, 22, '#93c5fd', 'left', '600');
      rows.forEach((r, i) => {
        const x = 56 + (i % 2) * 472, y = 330 + Math.floor(i / 2) * 104, here = inLobby && r.room === O.room;
        btn(`${r.name}'s practice`, x, y, 440, 92, () => { if (!here) A.joinPracticeRoom(r.room, r.map); }, { icon: 'people', size: 26, selected: here, sub: `${here ? 'You\'re here · ' : ''}${r.mapName} · ${r.n} player${r.n === 1 ? '' : 's'}` });
      });
      btn('‹ Back', 56, CH - 104, 200, 72, () => { A.stopBrowse(); this.go('online'); }, { size: 30 });
      if (inLobby) btn('Back to game', CW - 56 - 300, CH - 104, 300, 72, () => { A.stopBrowse(); this.close(); }, { primary: true, size: 28 });
    }

    // ---------- voice chat (online rooms) ----------
    if (this.screen === 'voice') {
      const O = st.online || {}, VC = O.voice || {};
      const status = !VC.enabled ? 'Voice chat is off · turn it on in Settings'
        : VC.error ? VC.error : VC.asking ? 'Asking for the microphone…' : !VC.micOn ? 'Your mic is OFF · nobody can hear you'
        : VC.hasMic ? 'Your mic is ON · everyone in this room can hear you' : 'Not in a room';
      title('Voice chat', status);
      btn(VC.micOn ? 'Mic: ON' : 'Mic: OFF', 56, 172, 290, 72, () => A.toggleMic(), { selected: VC.micOn && VC.enabled, size: 28 });
      btn(VC.muteAll ? 'Unmute everyone' : 'Mute everyone', 362, 172, 300, 72, () => A.toggleMuteAll(), { selected: VC.muteAll, size: 26 });
      btn(VC.enabled ? 'Voice chat: On' : 'Voice chat: Off', 678, 172, 290, 72, () => A.adjust('voice', 0), { selected: VC.enabled, size: 26 });
      const others = (O.roster || []).filter((p) => !p.me);
      if (!others.length) text('Nobody else here yet', 58, 300, 22, '#93c5fd', 'left', '600');
      others.slice(0, 12).forEach((p, i) => {
        const x = 56 + (i >= 6 ? 472 : 0), y = 264 + (i % 6) * 54;
        g.fillStyle = p.talking ? 'rgba(74,222,128,0.28)' : 'rgba(255,255,255,0.08)'; round(g, x, y, 440, 48, 12); g.fill();
        if (p.talking) { g.fillStyle = '#4ade80'; g.beginPath(); g.arc(x + 20, y + 24, 8, 0, Math.PI * 2); g.fill(); }
        if (p.badge) { const bw = badgeWidth(g, p.badge, 20); textFit(p.name, x + 38, y + 17, 196 - bw, 19, '#fff', 'left', '800'); text(p.pid || '', x + 38, y + 36, 13, '#93c5fd', 'left', '700'); drawBadge(g, p.badge, x + 240, y + 25, 20, 'right'); }
        else { textFit(p.name, x + 38, y + 25, 140, 22, '#fff', 'left', '800'); text(p.pid || '', x + 238, y + 25, 15, '#93c5fd', 'right', '700'); }
        btn(p.muted ? 'Muted' : 'Mute', x + 246, y + 5, 90, 38, () => A.toggleMute(p.key), { selected: p.muted, size: 18 });
        btn('Report', x + 342, y + 5, 92, 38, () => { this.reportFor = { key: p.key, name: p.name, pid: p.pid }; this.reportDone = null; this.go('report'); }, { size: 18 });   // (0.8)
      });
      text('Mutes are remembered (by player ID) for next time. Someone being mean? Tap Report.', 58, 606, 17, '#93c5fd', 'left', '500');
      btn('‹ Back', 56, CH - 80, 200, 62, () => this.go('online'), { size: 28 });
    }

    // ---------- (0.9) "DO YOU WANT TO ALLOW YOUR MICROPHONE?" (5 s after you start) ----------
    if (this.screen === 'mic') {
      title('Microphone', 'For voice chat in online games');
      // a microphone picture
      const mx = CW / 2, my = 250;
      g.fillStyle = 'rgba(96,165,250,0.18)'; g.beginPath(); g.arc(mx, my, 84, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; round(g, mx - 24, my - 58, 48, 82, 24); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 8; g.lineCap = 'round';
      g.beginPath(); g.arc(mx, my - 6, 40, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
      g.beginPath(); g.moveTo(mx, my + 34); g.lineTo(mx, my + 56); g.moveTo(mx - 22, my + 58); g.lineTo(mx + 22, my + 58); g.stroke();
      text('Do you want to allow your microphone?', mx, 396, 40, '#fff', 'center', '900');
      text('Then you can talk to other players when you play online.', mx, 446, 24, '#cbd5e1', 'center', '600');
      text('You can turn voice chat off any time in Settings.', mx, 482, 21, '#93c5fd', 'center', '600');
      btn('No thanks', 56, CH - 150, 420, 100, () => A.micAnswer(false), { size: 32 });
      btn('Yes, allow', CW - 56 - 420, CH - 150, 420, 100, () => A.micAnswer(true), { primary: true, size: 34 });
    }

    // ---------- REPORT A PLAYER (0.8) ----------
    if (this.screen === 'report' && this.reportFor) {
      const P = this.reportFor;
      title('Report a player', `${P.name || 'Player'}${P.pid ? ' · ' + P.pid : ''}`);
      text('What did they do?', 58, 206, 28, '#fff', 'left', '800');
      [['Bad language', 'Swearing or rude words'], ['Bullying', 'Being mean or picking on people'], ['Cheating', 'Breaking the game'], ['Something else', 'Anything that made you feel bad']].forEach(([r, sub], i) => {
        btn(r, 56 + (i % 2) * 464, 244 + Math.floor(i / 2) * 124, 448, 108, () => { this.reportDone = A.reportPlayer(P, r); this.go('reported'); }, { sub, size: 30 });
      });
      text('They will be muted straight away.', 58, 516, 22, '#93c5fd', 'left', '600');
      btn('‹ Back', 56, CH - 104, 220, 72, () => this.go('voice'), { size: 30 });
    }
    if (this.screen === 'reported' && this.reportDone) {
      const R = this.reportDone;
      title('Player reported', 'They are muted now. You will not hear them again.');
      // the report card: take a picture of it for the VRCM Discord
      g.fillStyle = 'rgba(0,0,0,0.32)'; round(g, 56, 168, 520, 300, 20); g.fill();
      g.strokeStyle = '#f87171'; g.lineWidth = 3; round(g, 56, 168, 520, 300, 20); g.stroke();
      text('VRCM REPORT', 84, 206, 26, '#f87171', 'left', '900');
      [['Player', `${R.name}${R.pid ? ' (' + R.pid + ')' : ''}`], ['Reason', R.reason], ['When', R.when], ['Where', R.room], ['Reported by', `${R.by}${R.byId ? ' (' + R.byId + ')' : ''}`]].forEach(([k, v], i) => {
        text(k, 84, 252 + i * 44, 20, '#93c5fd', 'left', '700');
        textFit(v, 230, 252 + i * 44, 330, 22, '#fff', 'left', '800');
      });
      // (1.0) the report is sent to the VRCM helpers (locked: only they can read it)
      const st = R.status === 'sent' ? ['✓ Sent to the VRCM team', '#4ade80'] : R.status === 'later' ? ['No internet — it will send later', '#fde68a'] : ['Sending to the VRCM team…', '#93c5fd'];
      text(st[0], 604, 196, 22, st[1], 'left', '900');
      text('Only VRCM helpers can read it.', 604, 230, 19, '#cbd5e1', 'left', '600');
      text('Want to tell us more?', 604, 280, 21, '#fff', 'left', '700');
      text('Take a picture of this screen', 604, 312, 19, '#cbd5e1', 'left', '600');
      text('(hold the Meta button + trigger)', 604, 338, 19, '#cbd5e1', 'left', '600');
      text('and post it in the VRCM Discord:', 604, 364, 19, '#cbd5e1', 'left', '600');
      text('discord.gg/cMqgFvrmb', 604, 396, 19, '#93c5fd', 'left', '700');
      text('If someone makes you feel unsafe, leave the room', 58, 512, 21, '#fca5a5', 'left', '700');
      text('and tell an adult you trust.', 58, 542, 21, '#fca5a5', 'left', '700');
      btn('Leave room', 56, CH - 104, 260, 72, () => { A.leaveOnline(); this.go('online'); }, { size: 28 });
      btn('Done', CW - 56 - 260, CH - 104, 260, 72, () => this.go('voice'), { primary: true, size: 30 });
    }

    if (this.screen === 'onlineEnd') {
      const O = st.online || {}, R = O.result;
      const head = !R ? 'Match over' : R.reason === 'left' ? 'The other team left' : R.reason === 'nobody' ? 'Not enough players' : R.draw ? 'It\'s a draw' : R.won ? 'YOU WON!' : 'You lost';
      title(head, R ? `${R.mode || ''} · full time` : '');
      if (R) {
        g.fillStyle = 'rgba(0,0,0,0.28)'; round(g, 162, 200, 700, 200, 28); g.fill();
        text('BLUE', 300, 250, 30, '#60a5fa', 'center', '900'); text('RED', 724, 250, 30, '#f87171', 'center', '900');
        text(`${R.score[0]}  -  ${R.score[1]}`, CW / 2, 320, 96, '#fff', 'center', '900');
        if (R.mine >= 0) text(`You played for ${R.mine === 0 ? 'BLUE' : 'RED'}`, CW / 2, 430, 22, '#93c5fd', 'center', '600');
      }
      if (R && R.mode) btn('Play again', CW - 56 - 300, CH - 104, 300, 72, () => { A.findMatch(R.mode); this.go('online'); }, { primary: true, size: 30 });
      btn('Menu', 56, CH - 104, 220, 72, () => this.go('main'), { size: 30 });
    }

    // ---------- (2.0) AN INVITE from AJayy / Doxyy: join their lobby ----------
    if (this.screen === 'invite') {
      const P = st.invite && st.invite.pending;
      if (!P) { title('Invite', 'That invite has run out'); back(); }
      else {
        title('📣 You\'re invited!', `From ${P.name} (${P.pid}) · for ${P.mins} more minute${P.mins === 1 ? '' : 's'}`);
        text(`“${P.text}”`, CW / 2, 250, 44, '#fff', 'center', '900');
        text(`${P.name}'s public lobby · ${P.mapName}`, CW / 2, 306, 26, '#93c5fd', 'center', '700');
        btn('Join', 56, 360, 440, 128, () => A.inviteJoin(), { primary: true, sub: 'Go to their lobby now' });
        btn('Not now', CW - 56 - 440, 360, 440, 128, () => A.inviteLater(), { sub: 'Maybe next time' });
      }
    }

    // ---------- (2.0) YOU'RE INJURED: play on? / watch or quick sim ----------
    if (this.screen === 'hurt') {
      const H = st.hurt;
      if (!H) { title('Injury', 'All sorted'); btn('Back to the match', CW / 2 - 220, 260, 440, 112, () => A.resume(), { primary: true }); }
      else if (H.step === 'ask') {
        title('You are injured', `${H.name} · out for about ${H.days}`);
        text('Do you want to continue?', CW / 2, 238, 44, '#fff', 'center', '900');
        text('You are injured. Playing on might make the injury worse.', CW / 2, 292, 26, '#fca5a5', 'center', '700');
        btn('Yes, play on', 56, 350, 440, 128, () => A.hurtPick('on'), { sub: `Slower · could be ${H.playOnDays} out` });
        btn('No, come off', CW - 56 - 440, 350, 440, 128, () => A.hurtPick('off'), { primary: true, sub: 'A sub comes on for you' });
      } else {
        title(H.serious ? 'You can\'t play on' : 'You are coming off', `${H.name} · out for about ${H.days}`);
        text(H.serious ? 'This injury is too bad to play through.' : 'A sub comes on for you.', CW / 2, 238, 34, '#fff', 'center', '800');
        text('Watch the rest of the match, or quick sim it?', CW / 2, 292, 26, '#93c5fd', 'center', '700');
        btn('Watch the match', 56, 350, 440, 128, () => A.hurtPick('watch'), { primary: true, sub: 'From the touchline · skip any time' });
        btn('Quick sim', CW - 56 - 440, 350, 440, 128, () => A.hurtPick('sim'), { sub: 'Straight to the final score' });
      }
    }
    // (3.0) RED CARD: you were sent off for fighting — watch the rest (your team has 10) or quick sim it
    if (this.screen === 'redcard') {
      title('RED CARD!', 'You were sent off for fighting');
      g.fillStyle = '#dc2626'; round(g, CW / 2 - 38, 186, 76, 104, 10); g.fill();   // the card
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 3; round(g, CW / 2 - 38, 186, 76, 104, 10); g.stroke();
      text('Your team plays the rest of the match with 10.', CW / 2, 318, 26, '#fca5a5', 'center', '700');
      btn('Watch the match', 56, 350, 440, 128, () => A.redPick('watch'), { primary: true, sub: 'From the touchline · skip any time' });
      btn('Quick sim', CW - 56 - 440, 350, 440, 128, () => A.redPick('sim'), { sub: 'Straight to the final score' });
    }

    if (this.screen === 'quitconfirm') {
      title('Quit this match?', 'It won\'t count — you can play it again');
      btn('Yes, quit', 56, 220, 440, 112, () => A.quitMatch());
      btn('No, keep playing', CW - 56 - 440, 220, 440, 112, () => A.resume(), { primary: true });
    }


    // ================= (4.0) MANAGER CAREER =================
    // You're the manager: pick the 11 and the bench, the formation and tactics, give the team talks,
    // and make the subs from the touchline. Its own save — your player career isn't touched.
    const surn = (n) => (n ? n.split(' ').slice(1).join(' ') || n : '');
    const fitCol = (f) => (f >= 85 ? '#22c55e' : f >= 70 ? '#facc15' : '#ef4444');
    const head = (t, sub) => { text(t, 56, 52, 44, '#fff', 'left', 'italic 900'); if (sub) textFit(sub, 58, 94, CW - 120, 22, '#93c5fd', 'left', '600'); };
    if (this.screen === 'mgrLevel') {
      title('Manager career', 'Step 1 of 2 · Choose your difficulty');
      const LV = st.levels;
      ['beginner', 'intermediate', 'expert'].forEach((id, i) => {
        btn(LV[id].name, 56, 176 + i * 116, CW - 112, 100, () => { A.pickLevel(id); this.go('mgrClub'); }, { sub: LV[id].desc, size: 36, primary: id === 'intermediate' });
      });
      text('You\'re the boss: you pick the team, the tactics and the subs, and watch from the touchline.', 58, 548, 22, '#93c5fd', 'left', '400');
      text('This is a new save. Your player career stays as it is.', 58, 580, 22, '#93c5fd', 'left', '400');
      backTo('main');
    }
    if (this.screen === 'mgrClub') {
      title('Manager career', 'Step 2 of 2 · Choose your club');
      const cdiv = this.clubDiv || 1;
      leaguePicker(cdiv, (d) => { this.clubDiv = d; this.draw(); });
      TEAMS.filter((t) => t.div === cdiv).forEach((t, i) => {
        const x = 40 + (i % 5) * 190, y = 160 + Math.floor(i / 5) * 108;
        const hovered = this.items.length === this.hover;
        btn('', x, y, 176, 104, () => A.mgrStart(t.id), { size: 1 });
        badge(t, x + 4, y + 4, 76);
        const words = t.name.split(' ');
        textFit(words.slice(0, Math.ceil(words.length / 2)).join(' '), x + 82, y + 28, 90, 17, hovered ? '#fff' : '#e0e7ff');
        textFit(words.slice(Math.ceil(words.length / 2)).join(' '), x + 82, y + 50, 90, 17, hovered ? '#fff' : '#e0e7ff');
        text('★ ' + t.strength, x + 82, y + 78, 16, '#facc15', 'left', '700');
        if (t.mine) text('MY CLUB', x + 170, y + 12, 13, '#f97316', 'right', '900');   // (5.0)
      });
      backTo('mgrLevel');
      btn(st.myClub ? 'Edit my club' : 'Make my own club', CW - 56 - 300, CH - 104, 300, 72, () => { this.myBack = 'mgrClub'; this.myDraft = null; this.go('myclub'); }, { size: 24, sub: '' });
    }
    if (this.screen === 'mgrResetC') {
      title('New manager career?', 'Your manager save will be deleted');
      text('Your player career is safe — it\'s a different save.', 58, 190, 24, '#93c5fd', 'left', '500');
      btn('Yes, delete it', 56, 240, 440, 112, () => A.mgrReset());
      btn('No, keep it', CW - 56 - 440, 240, 440, 112, () => this.go('mgr'), { primary: true });
    }
    // ---------- the manager's hub ----------
    if (this.screen === 'mgr' && MG && MG.exists && C) {
      badge(C.club, 40, 18, 124);
      textFit(C.clubName, 176, 50, 520, 40, '#fff', 'left', '900');
      textFit(`MANAGER · ${C.divName} · Season ${C.season} · GW ${Math.min(38, C.week + 1)}/38 · ${ord(C.position)}`, 178, 90, 520, 21, C.goingUp ? '#86efac' : C.goingDown ? '#fca5a5' : '#93c5fd', 'left', '600');
      if (MG.board) { const cf = MG.board.conf; textFit(`Board: ${MG.board.text.toLowerCase()} · trust ${cf}%${cf < 30 ? ' — they are worried!' : ''}`, 178, 118, 520, 20, cf >= 60 ? '#86efac' : cf >= 35 ? '#fde047' : '#fca5a5', 'left', '700'); }   // (5.0)
      else textFit(`${MG.record} · goals ${MG.goals}`, 178, 118, 520, 20, '#e0e7ff', 'left', '500');
      textFit(`Budget ${MG.fmtM(MG.bank)} · wages ${MG.fmtW(MG.bill)} of ${MG.fmtW(MG.cap)}`, 178, 146, 520, 20, '#facc15', 'left', '700');
      btn('Line-up', CW - 56 - 214, 18, 214, 62, () => { this.mgrBack = 'mgr'; this.go('mgrSquad'); }, { size: 26 });
      btn('Tactics', CW - 56 - 214, 90, 214, 62, () => { this.mgrBack = 'mgr'; this.go('mgrTactics'); }, { size: 26 });
      if (C.next || C.cupTie) {
        const nx = 56, ny = 166, N = C.cupTie || C.next, EL = C.cupTie && C.cupTie.comp === 'elite';
        g.fillStyle = EL ? 'rgba(168,85,247,0.22)' : C.cupTie ? 'rgba(250,204,21,0.16)' : 'rgba(255,255,255,0.08)'; round(g, nx, ny, CW - 112, 128, 18); g.fill();
        text(C.cupTie ? `${C.cupTie.compName.toUpperCase()} · ${C.cupTie.round}${C.cupTie.final ? ' · FINAL' : ` · ${N.isHome ? 'Home' : 'Away'}`}` : `Gameweek ${C.next.week} · ${C.next.isHome ? 'Home' : 'Away'}`, nx + 24, ny + 24, 21, EL ? '#d8b4fe' : C.cupTie ? '#facc15' : '#93c5fd', 'left', C.cupTie ? '900' : '600');
        if (C.nextDerby) text('DERBY DAY!', CW - nx - 24, ny + 24, 22, '#f97316', 'right', '900');   // (5.0)
        const home = N.isHome ? C.club : N.opponent, away = N.isHome ? N.opponent : C.club;
        badge(home, nx + 30, ny + 36, 84); textFit(home.name, nx + 126, ny + 74, 300, 25, '#fff', 'left', '800');
        text('v', CW / 2, ny + 78, 32, '#facc15', 'center', '900');
        badge(away, CW - nx - 114, ny + 36, 84); textFit(away.name, CW - nx - 126, ny + 74, 300, 25, '#fff', 'right', '800');
        textFit(`★ ${home.id === C.club.id ? MG.strength : home.strength}`, nx + 126, ny + 104, 200, 18, '#facc15', 'left', '700');
        textFit(`★ ${away.id === C.club.id ? MG.strength : away.strength}`, CW - nx - 126, ny + 104, 200, 18, '#facc15', 'right', '700');
        btn('Play match', 56, 306, 330, 92, () => A.mgrPlay(), { primary: true, sub: 'Team talk · then the touchline' });
        btn('Quick sim', 402, 306, 220, 92, () => A.mgrSimAll(), { sub: 'Just the result', size: 30 });
      } else {
        g.fillStyle = 'rgba(255,255,255,0.08)'; round(g, 56, 166, CW - 112, 128, 18); g.fill();
        const hd = C.position === 1 ? (isTopDiv(C.div) ? 'CHAMPIONS!' : 'CHAMPIONS — PROMOTED!') : C.goingUp ? `PROMOTED! You finished ${ord(C.position)}` : C.goingDown ? `Relegated — you finished ${ord(C.position)}` : `Season over — you finished ${ord(C.position)}`;
        text(hd, CW / 2, 214, 36, C.position === 1 || C.goingUp ? '#facc15' : C.goingDown ? '#fca5a5' : '#fff', 'center', '900');
        const R = MG.board && MG.board.review;
        if (R) text(R.verdict === 'great' ? `Board: brilliant season! +${MG.fmtM(R.bonus)} bonus` : R.verdict === 'met' ? `Board: target met (${R.text.toLowerCase()}) · +${MG.fmtM(R.bonus)}` : `Board: target missed (${R.text.toLowerCase()})`, CW / 2, 262, 22, R.verdict === 'missed' ? '#fca5a5' : '#86efac', 'center', '700');
        else text(`${MG.record} · goals ${MG.goals} · the summer window is open`, CW / 2, 262, 22, '#93c5fd', 'center');
        btn(`Start season ${C.season + 1}`, 56, 306, 330, 92, () => A.mgrNewSeason(), { primary: true, sub: C.goingUp ? `in the ${divById(C.country.divs[0]).name}` : C.goingDown ? `in the ${divById(C.country.divs[1]).name}` : 'Prize money · players age' });
      }
      btn('League table', CW - 56 - 330, 306, 330, 92, () => { this.tableDiv = C.div; this.go('table'); }, { sub: `${ord(C.position)} · ${C.row.pts} pts` });
      // (4.0) squad, contracts, transfers
      const expiring = MG.squad.filter((p) => p.years <= 0 || (p.years === 1 && C.week >= 19)).length, unhappy = MG.squad.filter((p) => p.happy === 'unhappy').length;
      btn('Squad', 56, 412, 220, 86, () => { this.page = 0; this.go('mgrSquadList'); }, { size: 26, sub: `${MG.size}/${MG.maxSquad}${expiring ? ` · ${expiring} contract${expiring > 1 ? 's' : ''} ending` : unhappy ? ` · ${unhappy} unhappy` : ' · contracts'}`, selected: !!expiring });
      btn('Transfers', 292, 412, 220, 86, () => { this.mktPage = 0; this.go('mgrMarket'); }, { size: 26, sub: MG.window.open ? `OPEN · ${MG.window.name}` : 'Window closed', selected: MG.window.open });
      btn(MG.offers.length ? `Offers (${MG.offers.length})` : 'Offers', 528, 412, 210, 86, () => this.go('mgrOffers'), { size: 26, sub: MG.offers.length ? 'For your players' : 'Latest moves', selected: MG.offers.length > 0 });
      btn(C.news && !C.news.seen ? 'FC News ●' : 'FC News', 754, 412, 214, 86, () => { A.readNews?.(); this.go('cnews'); }, { sub: C.news ? `${C.news.stories.length} stories` : 'After a match', selected: !!(C.news && !C.news.seen), size: 26 });
      btn('Fixtures', 56, 510, 220, 76, () => { this.page = Math.floor(Math.min(37, C.week) / 10); this.go('fixtures'); }, { size: 24 });
      btn(C.inCup ? `${C.cupName} ★` : C.cupName, 292, 510, 220, 76, () => { this.cupRound = C.cup ? C.cup.round : 0; this.go('cup'); }, { size: 22, selected: !!C.cupTie && C.cupTie.comp === 'cup' });
      btn(C.inElite ? 'Elite Cup ★' : 'Elite Cup', 528, 510, 210, 76, () => { this.eliteTab = C.elite && C.elite.koRound >= 0 ? 'ko' : 'groups'; this.go('elite'); }, { size: 22, selected: !!C.cupTie && C.cupTie.comp === 'elite' });
      // (5.0) the academy (and job offers after a great season)
      if (MG.jobOffers && MG.jobOffers.length) btn(`Job offers (${MG.jobOffers.length})`, 754, 510, 214, 76, () => this.go('mgrJobs'), { size: 22, selected: true, sub: 'Bigger clubs!' });
      else btn('Academy', 754, 510, 214, 76, () => this.go('mgrAcademy'), { size: 24, sub: MG.academy.report.length ? `${MG.academy.report.length} new kids` : `${MG.academy.kids.length}/8 kids`, selected: MG.academy.report.length > 0 && !MG.academy.full });
      backTo('main');
      btn(`Level: ${C.levels[C.difficulty].name}`, 292, CH - 104, 250, 72, () => {
        const order = ['beginner', 'intermediate', 'expert'];
        A.setDifficulty(order[(order.indexOf(C.difficulty) + 1) % 3]); this.draw();
      }, { size: 20 });
      btn('New manager career', CW - 56 - 300, CH - 104, 300, 72, () => this.go('mgrResetC'), { size: 21 });
    }

    // ---------- (5.0) SACKED! (pick a new job) ----------
    if (this.screen === 'mgrSacked' && MG && MG.exists) {
      const S = MG.sacked;
      if (!S) { this.screen = 'mgr'; }
      else {
        text('YOU\'RE SACKED!', CW / 2, 74, 64, '#f87171', 'center', 'italic 900');
        textFit(S.reason, CW / 2, 132, CW - 140, 24, '#fde68a', 'center', '700');
        text('These clubs want you as their new manager:', CW / 2, 178, 22, '#93c5fd', 'center', '600');
        S.offers.forEach((o, i) => {
          const y = 206 + i * 116;
          g.fillStyle = 'rgba(255,255,255,0.08)'; round(g, 56, y, CW - 112, 104, 18); g.fill();
          badge(o.t, 74, y + 10, 84);
          textFit(o.t.name, 176, y + 40, 470, 28, '#fff', 'left', '800');
          textFit(`${o.div} · ★ ${o.s}`, 176, y + 76, 470, 20, '#93c5fd', 'left', '600');
          btn('Take the job', CW - 56 - 280, y + 18, 260, 68, () => { A.mgrTakeJob(o.t.id); this.go('mgr'); }, { primary: i === 0, size: 26 });
        });
        if (!S.offers.length) text('No offers yet…', CW / 2, 300, 26, '#fca5a5', 'center', '700');
        backTo('main');
        btn('New manager career', CW - 56 - 300, CH - 104, 300, 72, () => this.go('mgrResetC'), { size: 21 });
      }
    }
    // ---------- (5.0) JOB OFFERS after a great season ----------
    if (this.screen === 'mgrJobs' && MG && MG.exists) {
      head('JOB OFFERS', 'After your great season, bigger clubs want you. Move, or stay where you are?');
      (MG.jobOffers || []).forEach((o, i) => {
        const y = 130 + i * 116;
        g.fillStyle = 'rgba(255,255,255,0.08)'; round(g, 56, y, CW - 112, 104, 18); g.fill();
        badge(o.t, 74, y + 10, 84);
        textFit(o.t.name, 176, y + 40, 470, 28, '#fff', 'left', '800');
        textFit(`${o.div} · ★ ${o.s} · a new squad, new money`, 176, y + 76, 470, 20, '#93c5fd', 'left', '600');
        btn('Take the job', CW - 56 - 280, y + 18, 260, 68, () => { A.mgrTakeJob(o.t.id); this.go('mgr'); }, { size: 26 });
      });
      btn(`Stay at ${C ? C.clubName : 'my club'}`, 56, CH - 104, 380, 72, () => { A.mgrStay(); this.go('mgr'); }, { primary: true, size: 26 });
    }
    // ---------- (5.0) THE YOUTH ACADEMY ----------
    const starsAt = (n, x, y, size, col, align = 'left') => {   // n gold stars out of 5 (the rest dim)
      const w = size * 1.05, x0 = align === 'center' ? x - (w * 5) / 2 + w / 2 : x + w / 2;
      for (let i = 0; i < 5; i++) text('★', x0 + i * w, y, size, i < n ? col : 'rgba(148,163,184,0.35)', 'center', '900');
    };
    if (this.screen === 'mgrAcademy' && MG && MG.exists) {
      const AC = MG.academy;
      head('YOUTH ACADEMY', `${AC.kids.length}/8 kids · next scout report in ${AC.next} game${AC.next === 1 ? '' : 's'} · focus players grow faster (2 max) · budget ${MG.fmtM(MG.bank)}`);
      btn(AC.report.length ? `Scout report (${AC.report.length}) ●` : 'Scout report', CW - 56 - 250, 18, 250, 60, () => this.go('mgrScout'), { size: 22, selected: AC.report.length > 0 });
      if (!AC.kids.length) text('No kids yet. Look at the scout report and sign a few!', 58, 160, 22, '#93c5fd', 'left', '600');
      AC.kids.forEach((k, i) => {
        const y = 124 + i * 58;
        g.fillStyle = k.focus ? 'rgba(250,204,21,0.14)' : 'rgba(255,255,255,0.07)'; round(g, 56, y, CW - 112, 52, 12); g.fill();
        textFit(k.name, 72, y + 18, 250, 19, '#fff', 'left', '800');
        text(`${k.pos} · age ${k.age}`, 72, y + 40, 15, '#93c5fd', 'left', '700');
        text(`${k.r}`, 352, y + 27, 26, '#facc15', 'center', '900');
        starsAt(k.stars, 392, y + 20, 17, k.stars >= 5 ? '#f97316' : '#fde047');
        text(`potential ${k.est[0]}–${k.est[1]}`, 392, y + 42, 14, '#bfdbfe', 'left', '600');
        btn(k.focus ? 'Focus ✓' : 'Focus', 590, y + 6, 116, 40, () => { A.mgrFocusKid(k.id); this.draw(); }, { size: 17, selected: k.focus });
        btn('Move up', 714, y + 6, 124, 40, () => { A.mgrPromoteKid(k.id); this.draw(); }, { size: 17, primary: k.r >= 70 });
        btn('Release', 846, y + 6, 116, 40, () => { A.mgrReleaseKid(k.id); this.draw(); }, { size: 17 });
      });
      backTo('mgr');
    }
    if (this.screen === 'mgrScout' && MG && MG.exists) {
      const AC = MG.academy;
      head('SCOUT REPORT', `Young players your scouts found · next report in ${AC.next} game${AC.next === 1 ? '' : 's'} · academy ${AC.kids.length}/8`);
      if (!AC.report.length) text('You\'ve seen them all. A new report comes soon.', 58, 160, 22, '#93c5fd', 'left', '600');
      AC.report.forEach((k, i) => {
        const x = 56 + i * 308, y = 128;
        g.fillStyle = k.stars >= 5 ? 'rgba(249,115,22,0.18)' : 'rgba(255,255,255,0.08)'; round(g, x, y, 296, 390, 18); g.fill();
        if (k.stars >= 5) text('WONDERKID!', x + 148, y + 34, 22, '#f97316', 'center', '900');
        textFit(k.name, x + 148, y + 74, 270, 26, '#fff', 'center', '900');
        text(`${k.pos} · age ${k.age}`, x + 148, y + 110, 20, '#93c5fd', 'center', '700');
        text(`${k.r}`, x + 148, y + 170, 58, '#facc15', 'center', '900');
        text('now', x + 148, y + 206, 16, '#93c5fd', 'center', '600');
        starsAt(k.stars, x + 148, y + 248, 30, k.stars >= 5 ? '#f97316' : '#fde047', 'center');
        text(`potential ${k.est[0]}–${k.est[1]}`, x + 148, y + 284, 18, '#bfdbfe', 'center', '700');
        btn(`Sign (${MG.fmtM(k.cost)})`, x + 20, y + 310, 256, 64, () => { A.mgrSignKid(k.id); this.draw(); }, { primary: true, size: 22 });
      });
      backTo('mgrAcademy');
    }
    // ---------- (5.0) MAKE YOUR OWN CLUB ----------
    if ((this.screen === 'myclub' || this.screen === 'myclubPick') && !this.myDraft) {
      const M0 = st.myClub;
      this.myDraft = M0 ? { ...M0 } : { base: null, name: '', short: '', c1: '#1d4ed8', c2: '#ffffff', shape: 'classic', sym: 'star', kit: 'plain' };
    }
    if (this.screen === 'myclub') {
      const d = this.myDraft, O = st.myOpts;
      text('MY CLUB', 56, 52, 44, '#fff', 'left', 'italic 900');
      textFit('Make your own club: it takes the place of a club you pick, in Career, Manager and every match', 58, 94, CW - 120, 19, '#93c5fd', 'left', '600');
      // the preview: your badge and your shirt
      const prev = { id: '__preview__' + [d.name, d.c1, d.c2, d.shape, d.sym].join('|'), name: d.name || 'My Club', short: d.short, c1: d.c1, c2: d.c2, alt: '#ffffff',
        shape: d.shape === 'round' ? 'round' : 'shield', variant: d.shape === 'round' ? null : d.shape, mySym: d.sym, div: 2 };
      drawClubBadge(g, prev, 76, 124, 210);
      { // a simple shirt in your kit
        const x0 = 90, y0 = 360, w = 180, h = 190, c1 = d.c1, c2 = d.c2;
        g.save(); g.beginPath();
        g.moveTo(x0 + 50, y0); g.lineTo(x0 + 130, y0); g.lineTo(x0 + 180, y0 + 30); g.lineTo(x0 + 160, y0 + 70); g.lineTo(x0 + 140, y0 + 60);
        g.lineTo(x0 + 140, y0 + h); g.lineTo(x0 + 40, y0 + h); g.lineTo(x0 + 40, y0 + 60); g.lineTo(x0 + 20, y0 + 70); g.lineTo(x0, y0 + 30); g.closePath();
        g.fillStyle = c1; g.fill(); g.clip(); g.fillStyle = c2;
        if (d.kit === 'stripes') for (let i = 0; i < 6; i++) g.fillRect(x0 + 10 + i * 32, y0, 16, h);
        if (d.kit === 'pin') for (let i = 0; i < 12; i++) g.fillRect(x0 + 8 + i * 15, y0, 3, h);
        if (d.kit === 'hoops') for (let i = 0; i < 5; i++) g.fillRect(x0, y0 + 20 + i * 40, w, 20);
        if (d.kit === 'halves') g.fillRect(x0 + w / 2, y0, w / 2, h);
        if (d.kit === 'band') g.fillRect(x0, y0 + 70, w, 34);
        if (d.kit === 'yoke') g.fillRect(x0, y0, w, 40);
        if (d.kit === 'sleeves') { g.fillRect(x0, y0, 44, 80); g.fillRect(x0 + 136, y0, 44, 80); }
        if (d.kit === 'sash') { g.beginPath(); g.moveTo(x0 + 30, y0); g.lineTo(x0 + 70, y0); g.lineTo(x0 + 160, y0 + h); g.lineTo(x0 + 120, y0 + h); g.closePath(); g.fill(); }
        g.restore();
        g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.stroke();
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(x0 + 90, y0 + 2, 18, 0, Math.PI); g.fill();
      }
      const cx = 350;
      btn(d.name || 'Tap to name your club', cx, 120, 440, 62, () => { this.kbMode = 'club'; this.nameDraft = d.name || ''; this.nameMsg = ''; this.go('name'); }, { size: 26, selected: !d.name });
      btn(d.short || 'ABC', cx + 452, 120, 166, 62, () => { this.kbMode = 'clubshort'; this.nameDraft = d.short || ''; this.nameMsg = ''; this.go('name'); }, { size: 26, sub: '' });
      label('Main colour', cx + 2, 204);
      O.colours.forEach((c, i) => {
        const x = cx + i * 51, y = 224, hv = this.items.length === this.hover;
        this.items.push({ x, y, w: 46, h: 40, do: () => { d.c1 = c; this.draw(); } });
        g.fillStyle = c; round(g, x, y, 46, 40, 8); g.fill();
        g.lineWidth = d.c1 === c ? 4 : hv ? 3 : 1.5; g.strokeStyle = d.c1 === c ? ACCENT : 'rgba(255,255,255,0.5)'; round(g, x, y, 46, 40, 8); g.stroke();
      });
      label('Second colour', cx + 2, 290);
      O.colours.forEach((c, i) => {
        const x = cx + i * 51, y = 310, hv = this.items.length === this.hover;
        this.items.push({ x, y, w: 46, h: 40, do: () => { d.c2 = c; this.draw(); } });
        g.fillStyle = c; round(g, x, y, 46, 40, 8); g.fill();
        g.lineWidth = d.c2 === c ? 4 : hv ? 3 : 1.5; g.strokeStyle = d.c2 === c ? ACCENT : 'rgba(255,255,255,0.5)'; round(g, x, y, 46, 40, 8); g.stroke();
      });
      label('Badge', cx + 2, 386);
      O.shapes.forEach((sh, i) => btn({ classic: 'Shield', heater: 'Pointed', arch: 'Arch', round: 'Round' }[sh], cx + 124 + i * 124, 366, 116, 44, () => { d.shape = sh; this.draw(); }, { size: 19, selected: d.shape === sh }));
      const cyc = (list, cur, dir) => list[(list.indexOf(cur) + dir + list.length) % list.length];
      label('Symbol', cx + 2, 442);
      btn('‹', cx + 124, 422, 60, 46, () => { d.sym = cyc(O.symbols, d.sym, -1); this.draw(); }, { size: 30 });
      text(d.sym.charAt(0).toUpperCase() + d.sym.slice(1), cx + 284, 446, 24, '#fff', 'center', '800');
      btn('›', cx + 384, 422, 60, 46, () => { d.sym = cyc(O.symbols, d.sym, 1); this.draw(); }, { size: 30 });
      label('Kit', cx + 2, 498);
      btn('‹', cx + 124, 478, 60, 46, () => { d.kit = cyc(O.kits, d.kit, -1); this.draw(); }, { size: 30 });
      text(d.kit.charAt(0).toUpperCase() + d.kit.slice(1), cx + 284, 502, 24, '#fff', 'center', '800');
      btn('›', cx + 384, 478, 60, 46, () => { d.kit = cyc(O.kits, d.kit, 1); this.draw(); }, { size: 30 });
      const baseT = d.base ? A.myClubBase(d.base) : null;
      btn(baseT ? `Replaces ${baseT.name}` : 'Pick which club it replaces', cx, 536, 618, 56, () => this.go('myclubPick'), { size: 22, selected: !baseT, sub: '' });
      if (this.myMsg) textFit(this.myMsg, CW - 60, 50, 480, 20, this.myMsgOk ? '#86efac' : '#fca5a5', 'right', '800');
      btn('‹ Back', 56, CH - 100, 200, 72, () => { this.myDraft = null; this.myMsg = ''; this.go(this.myBack || 'main'); }, { size: 26 });
      if (st.myClub) btn('Remove my club', 272, CH - 100, 240, 72, () => { A.removeMyClub(); this.myDraft = null; this.myMsg = ''; this.go(this.myBack || 'main'); }, { size: 21 });
      btn('Save my club ✓', CW - 56 - 300, CH - 100, 300, 72, () => {
        const r = A.saveMyClub(d);
        if (r.ok) { this.myMsg = ''; this.myDraft = null; this.go(this.myBack || 'main'); } else { this.myMsg = r.reason; this.myMsgOk = false; this.draw(); }
      }, { primary: true, size: 26 });
    }
    if (this.screen === 'myclubPick') {
      title('My club', 'Pick the club yours replaces (its league, stadium and strength)');
      const cdiv = this.clubDiv || 2;
      leaguePicker(cdiv, (dv) => { this.clubDiv = dv; this.draw(); });
      TEAMS.filter((t) => t.div === cdiv).forEach((t, i) => {
        const o = A.myClubBase(t.id), x = 40 + (i % 5) * 190, y = 160 + Math.floor(i / 5) * 108;
        const hovered = this.items.length === this.hover;
        btn('', x, y, 176, 104, () => { this.myDraft.base = t.id; this.go('myclub'); }, { size: 1, selected: this.myDraft && this.myDraft.base === t.id });
        badge(t, x + 4, y + 4, 76);
        const words = o.name.split(' ');
        textFit(words.slice(0, Math.ceil(words.length / 2)).join(' '), x + 82, y + 28, 90, 17, hovered ? '#fff' : '#e0e7ff');
        textFit(words.slice(Math.ceil(words.length / 2)).join(' '), x + 82, y + 50, 90, 17, hovered ? '#fff' : '#e0e7ff');
        text('★ ' + t.strength, x + 82, y + 78, 16, '#facc15', 'left', '700');
      });
      backTo('myclub');
    }

    // ---------- (4.0) SQUAD: everyone, with contracts ----------
    const happyCol = (h) => (h === 'happy' ? '#86efac' : h === 'ok' ? '#fde047' : '#fca5a5');
    const yrsTxt = (y) => (y <= 0 ? 'Ends this summer!' : y === 1 ? '1 season left' : `${y} seasons left`);
    if (this.screen === 'mgrSquadList' && MG && MG.exists) {
      head('SQUAD', `${MG.size}/${MG.maxSquad} players · budget ${MG.fmtM(MG.bank)} · wages ${MG.fmtW(MG.bill)} of ${MG.fmtW(MG.cap)} · tap a player`);
      const per = 8, pages = Math.max(1, Math.ceil(MG.squad.length / per)), pg = Math.min(this.page || 0, pages - 1);
      ['', 'POS', 'AGE', '★', 'CONTRACT', 'ROLE', ''].forEach((h, i) => text(h, [70, 400, 462, 524, 584, 790, 924][i], 126, 15, '#93c5fd', 'left', '800'));
      MG.squad.slice(pg * per, pg * per + per).forEach((p, i) => {
        const y = 140 + i * 56;
        btn('', 56, y, CW - 112, 50, () => { this.mgrSel = p.mid; this.go('mgrPlayer'); }, { size: 1, selected: p.years <= 0 });
        textFit(`${p.num}  ${p.name}`, 70, y + 25, 318, 20, '#fff', 'left', '800');
        text(p.pos, 400, y + 25, 18, '#93c5fd', 'left', '800');
        text(`${p.age}`, 462, y + 25, 18, '#e0e7ff', 'left', '700');
        text(`${p.rating}`, 524, y + 25, 22, '#facc15', 'left', '900');
        textFit(`${p.years <= 0 ? 'ENDS' : p.years + ' yr' + (p.years > 1 ? 's' : '')} · ${MG.fmtW(p.wage).replace(' a week', '')}`, 584, y + 25, 196, 17, p.years <= 0 ? '#fca5a5' : p.years === 1 ? '#fde047' : '#e0e7ff', 'left', '700');
        textFit(MG.roleName[p.role], 790, y + 25, 124, 17, '#e0e7ff', 'left', '600');
        g.fillStyle = happyCol(p.happy); g.beginPath(); g.arc(936, y + 25, 8, 0, Math.PI * 2); g.fill();
        if (p.listed) text('SALE', 950, y + 25, 13, '#fca5a5', 'left', '900');
      });
      text('● happy  ● okay  ● unhappy (plays worse, wants to leave)', 58, 598, 15, '#93c5fd', 'left', '600');
      backTo('mgr');
      if (pages > 1) { btn('‹', 272, CH - 104, 80, 72, () => { this.page = Math.max(0, pg - 1); this.draw(); }, { size: 36 }); text(`${pg + 1} / ${pages}`, 400, CH - 68, 22, '#e0e7ff', 'center'); btn('›', 448, CH - 104, 80, 72, () => { this.page = Math.min(pages - 1, pg + 1); this.draw(); }, { size: 36 }); }
      btn('Transfers', CW - 56 - 220, CH - 104, 220, 72, () => { this.mktPage = 0; this.go('mgrMarket'); }, { size: 24 });
    }
    if (this.screen === 'mgrPlayer' && MG && MG.exists) {
      const p = MG.squad.find((x) => x.mid === this.mgrSel);
      if (!p) { head('He has gone', ''); backTo('mgrSquadList'); }
      else {
        head(`${p.num} ${p.name}`, `${p.pos} · age ${p.age} · ★ ${p.rating} · worth ${MG.fmtM(p.value)}${p.listed ? ' · ON THE TRANSFER LIST' : ''}`);
        g.fillStyle = 'rgba(255,255,255,0.08)'; round(g, 56, 124, CW - 112, 250, 18); g.fill();
        text('CONTRACT', 84, 156, 17, '#facc15', 'left', '900');
        text(yrsTxt(p.years), 84, 190, 24, p.years <= 0 ? '#fca5a5' : p.years === 1 ? '#fde047' : '#fff', 'left', '800');
        text(`${MG.fmtW(p.wage)} · ${MG.roleName[p.role]}`, 84, 224, 22, '#e0e7ff', 'left', '600');
        text(p.clause ? `Release clause ${MG.fmtM(p.clause)}` : 'No release clause', 84, 258, 20, '#93c5fd', 'left', '600');
        text('THIS SEASON', 560, 156, 17, '#facc15', 'left', '900');
        text(`${p.apps} games · ${p.starts} starts`, 560, 190, 22, '#fff', 'left', '700');
        text(`Fitness ${p.fit}%`, 560, 224, 20, fitCol(p.fit), 'left', '700');
        text(p.happy === 'happy' ? 'Happy' : p.happy === 'ok' ? 'Okay' : 'UNHAPPY — he wants to play more', 560, 258, 20, happyCol(p.happy), 'left', '800');
        text(p.role === 'star' || p.role === 'starter' ? `He was promised to be a ${MG.roleName[p.role].toLowerCase()}: he wants to start most games.` : p.role === 'rotation' ? 'Rotation: he wants to play some games.' : 'Backup: he\'s fine on the bench.', 84, 330, 18, '#93c5fd', 'left', '500');
        btn(p.canTalk ? 'Contract talk ▶' : 'He won\'t talk yet', 56, 392, 440, 92, () => { if (p.canTalk) A.mgrRenew(p.mid); }, { primary: p.canTalk, sub: p.canTalk ? 'In your office: years, role, wages' : 'Try again in a few games' });
        btn(p.listed ? 'Take off the list' : 'Transfer list', CW - 56 - 440, 392, 440, 92, () => { A.mgrList(p.mid); this.draw(); }, { sub: p.listed ? 'Clubs stop asking about him' : 'More clubs make offers (summer + January)' });
        btn(`Release him (${MG.fmtM(p.releaseCost)})`, 56, 500, 440, 76, () => this.go('mgrRelC'), { size: 24, sub: 'He leaves for free · you pay half his contract' });
        backTo('mgrSquadList');
      }
    }
    if (this.screen === 'mgrRelC' && MG) {
      const p = MG.squad.find((x) => x.mid === this.mgrSel);
      title(p ? `Release ${p.name}?` : 'Release?', p ? `It costs ${MG.fmtM(p.releaseCost)} and he leaves straight away` : '');
      btn('Yes, release him', 56, 240, 440, 112, () => { const r = A.mgrRelease(this.mgrSel); this.go(r && r.ok ? 'mgrSquadList' : 'mgrPlayer'); });
      btn('No, keep him', CW - 56 - 440, 240, 440, 112, () => this.go('mgrPlayer'), { primary: true });
    }
    // ---------- (4.0) TRANSFER MARKET: every club's players, league by league ----------
    if (this.screen === 'mgrMarket' && MG && MG.exists) {
      text('TRANSFERS', 56, 52, 44, '#fff', 'left', 'italic 900');
      const div = this.mktDiv || C.div, line = this.mktLine || 'ALL';
      leaguePicker(div, (d) => { this.mktDiv = d; this.mktPage = 0; this.draw(); });
      textFit(MG.window.open ? `WINDOW OPEN (${MG.window.name}${MG.window.left ? ` · ${MG.window.left} game${MG.window.left > 1 ? 's' : ''} left` : ''}) · budget ${MG.fmtM(MG.bank)} · squad ${MG.size}/${MG.maxSquad}`
        : `Window closed: ${MG.window.name} · you can look, but not buy`, 58, 130, CW - 120, 20, MG.window.open ? '#86efac' : '#fca5a5', 'left', '700');
      ['ALL', 'GK', 'DEF', 'MID', 'FWD'].forEach((k, i) => btn(k === 'ALL' ? 'All' : k, 56 + i * 124, 148, 116, 46, () => { this.mktLine = k; this.mktPage = 0; this.draw(); }, { size: 20, selected: line === k }));
      btn(this.mktCheap ? 'I can afford ✓' : 'I can afford', 682, 148, 180, 46, () => { this.mktCheap = !this.mktCheap; this.mktPage = 0; this.draw(); }, { size: 18, selected: !!this.mktCheap });
      const list = (A.mgrMarket(div, line) || []).filter((t) => !this.mktCheap || t.value <= MG.bank), per = 6, pages = Math.max(1, Math.ceil(list.length / per)), pg = Math.min(this.mktPage || 0, pages - 1);
      text(`${list.length}`, CW - 58, 172, 18, '#93c5fd', 'right', '600');
      list.slice(pg * per, pg * per + per).forEach((t, i) => {
        const y = 206 + i * 62;
        btn('', 56, y, CW - 112, 56, () => { this.mgrKey = t.key; this.mgrFee = null; this.go('mgrTarget'); }, { size: 1 });
        badge(teamById(t.club), 66, y + 6, 44);
        textFit(t.name, 120, y + 19, 330, 20, '#fff', 'left', '800');
        textFit(t.clubName, 120, y + 41, 330, 15, '#93c5fd', 'left', '600');
        text(t.pos, 470, y + 28, 18, '#93c5fd', 'left', '800');
        text(`${t.age}`, 540, y + 28, 18, '#e0e7ff', 'left', '700');
        text(`${t.rating}`, 600, y + 28, 24, '#facc15', 'left', '900');
        text(MG.fmtM(t.value), CW - 76, y + 28, 22, t.value > MG.bank ? '#fca5a5' : '#86efac', 'right', '800');
      });
      backTo('mgr');
      if (pages > 1) { btn('‹', 272, CH - 104, 80, 72, () => { this.mktPage = Math.max(0, pg - 1); this.draw(); }, { size: 36 }); text(`${pg + 1} / ${pages}`, 400, CH - 68, 22, '#e0e7ff', 'center'); btn('›', 448, CH - 104, 80, 72, () => { this.mktPage = Math.min(pages - 1, pg + 1); this.draw(); }, { size: 36 }); }
      btn(MG.offers.length ? `Offers (${MG.offers.length})` : 'Offers', CW - 56 - 220, CH - 104, 220, 72, () => this.go('mgrOffers'), { size: 24 });
    }
    if (this.screen === 'mgrTarget' && MG && MG.exists) {
      const t = A.mgrTarget(this.mgrKey);
      if (!t) { head('He isn\'t there any more', ''); backTo('mgrMarket'); }
      else {
        const step = Math.max(0.01, Math.round(t.value * 0.05 * 100) / 100);
        if (this.mgrFee == null || this.mgrKeyFee !== t.key) { this.mgrFee = t.value; this.mgrKeyFee = t.key; }
        head(t.name, `${t.pos} · age ${t.age} · ★ ${t.rating} · ${t.clubName}`);
        badge(t.club, CW - 56 - 100, 18, 100);
        g.fillStyle = 'rgba(255,255,255,0.08)'; round(g, 56, 124, CW - 112, 150, 18); g.fill();
        text(`Worth about ${MG.fmtM(t.value)}`, 84, 158, 26, '#fff', 'left', '800');
        text(`Contract: ${t.years} season${t.years > 1 ? 's' : ''} left${t.years <= 1 ? ' (his club will sell cheaper)' : ''}${t.star ? ' · their STAR player (expensive)' : ''}`, 84, 196, 19, '#e0e7ff', 'left', '600');
        text(`He'd expect to be a ${t.expect.toLowerCase()} at your club · your budget ${MG.fmtM(MG.bank)}`, 84, 232, 19, '#93c5fd', 'left', '600');
        if (t.agreed) {
          text(`FEE AGREED: ${MG.fmtM(t.agreed)} ✓`, CW / 2, 318, 34, '#86efac', 'center', '900');
          text('Now agree his contract. If he says no, you keep your money.', CW / 2, 360, 20, '#93c5fd', 'center', '600');
          btn('Contract talk ▶', CW / 2 - 230, 400, 460, 100, () => A.mgrSign(t.key), { primary: true, sub: 'He comes to your office' });
        } else if (!t.window) {
          text('The transfer window is closed.', CW / 2, 330, 28, '#fca5a5', 'center', '800');
          text(MG.window.name, CW / 2, 370, 20, '#93c5fd', 'center', '600');
        } else {
          text('YOUR OFFER', 84, 306, 17, '#facc15', 'left', '900');
          btn('−', 84, 324, 90, 80, () => { this.mgrFee = Math.max(0.01, Math.round((this.mgrFee - step) * 100) / 100); this.draw(); }, { size: 44 });
          text(MG.fmtM(this.mgrFee), 334, 364, 40, '#fff', 'center', '900');
          btn('+', 494, 324, 90, 80, () => { this.mgrFee = Math.round((this.mgrFee + step) * 100) / 100; this.draw(); }, { size: 44 });
          btn(`Make offer`, 610, 324, 330, 80, () => { A.mgrBid(t.key, this.mgrFee); this.draw(); }, { primary: true, size: 28, sub: `${3 - t.tries} tr${3 - t.tries === 1 ? 'y' : 'ies'} left this window` });
          if (t.msg) textFit(t.msg.msg, CW / 2, 446, CW - 140, 24, t.msg.ok ? '#86efac' : t.msg.counter ? '#fde047' : '#fca5a5', 'center', '800');
          if (t.msg && t.msg.counter) btn(`Offer ${MG.fmtM(t.msg.counter)}`, CW / 2 - 170, 476, 340, 70, () => { this.mgrFee = t.msg.counter; A.mgrBid(t.key, t.msg.counter); this.draw(); }, { size: 24 });
          if (t.full) text(`Your squad is full (${MG.maxSquad}). Sell or release someone first.`, CW / 2, 566, 20, '#fca5a5', 'center', '700');
        }
        backTo('mgrMarket');
      }
    }
    // ---------- (4.0) OFFERS for your players + the latest moves ----------
    if (this.screen === 'mgrOffers' && MG && MG.exists) {
      head('OFFERS', MG.window.open ? `Clubs want your players · budget ${MG.fmtM(MG.bank)}` : `The window is closed: ${MG.window.name}`);
      if (!MG.offers.length) text(MG.window.open ? 'No offers right now. Put players on the transfer list to get more.' : 'Offers come in while a window is open.', 58, 150, 22, '#93c5fd', 'left', '600');
      MG.offers.slice(0, 4).forEach((o, i) => {
        const y = 128 + i * 92;
        g.fillStyle = 'rgba(255,255,255,0.08)'; round(g, 56, y, CW - 112, 82, 14); g.fill();
        badge(o.club, 68, y + 9, 64);
        textFit(`${o.club.name} offer ${MG.fmtM(o.fee)}`, 146, y + 28, 470, 22, '#fff', 'left', '800');
        textFit(`for ${o.name} (${o.pos} · ★ ${o.rating} · worth ${MG.fmtM(o.value)})`, 146, y + 58, 470, 17, '#93c5fd', 'left', '600');
        btn('Sell', 640, y + 12, 150, 58, () => { A.mgrAccept(o.id); this.draw(); }, { size: 24, primary: true });
        btn('No', 806, y + 12, 150, 58, () => { A.mgrReject(o.id); this.draw(); }, { size: 24 });
      });
      text('LATEST', 58, 512, 16, '#facc15', 'left', '900');
      (MG.log.length ? MG.log.slice(0, 3) : ['Nothing yet']).forEach((l, i) => textFit(l, 58, 538 + i * 22, CW - 120, 16, '#e0e7ff', 'left', '600'));
      backTo('mgr');
      btn('Squad', 272, CH - 104, 200, 72, () => { this.page = 0; this.go('mgrSquadList'); }, { size: 24 });
      btn('Transfers', 488, CH - 104, 200, 72, () => this.go('mgrMarket'), { size: 24 });
    }
    // ---------- (4.0) THE CONTRACT TALK (in your office) ----------
    if (this.screen === 'mgrTalkC' && MG) {
      const T = MG.talk2;
      if (!T) { head('CONTRACT TALK', 'He has left the office'); btn('Back', 56, CH - 104, 220, 72, () => this.go('mgrSquadList'), { size: 26 }); }
      else {
        const sn = surn(T.name), O = T.offer;
        head(`${T.kind === 'sign' ? 'SIGNING' : 'CONTRACT'} · ${sn}`, `${T.pos} · age ${T.age} · ★ ${T.rating} · worth ${MG.fmtM(T.value)}${T.fee ? ` · fee agreed ${MG.fmtM(T.fee)} with ${T.club.name}` : ''}`);
        if (T.now) textFit(`Now: ${yrsTxt(T.now.years)} · ${MG.fmtW(T.now.wage)} · ${MG.roleName[T.now.role]}${T.now.clause ? ` · clause ${MG.fmtM(T.now.clause)}` : ''}`, 58, 126, CW - 120, 18, '#93c5fd', 'left', '600');
        if (T.done) {
          text(T.ok ? (T.kind === 'sign' ? 'SIGNED! ✓' : 'NEW CONTRACT ✓') : 'NO DEAL', CW / 2, 250, 64, T.ok ? '#86efac' : '#fca5a5', 'center', '900');
          textFit(T.msg ? T.msg.msg : '', CW / 2, 330, CW - 140, 26, '#fff', 'center', 'italic 700');
          if (T.ok) text(`${O.years} season${O.years > 1 ? 's' : ''} · ${MG.fmtW(O.wage)} · ${MG.roleName[O.role]}`, CW / 2, 380, 24, '#e0e7ff', 'center', '700');
          btn('Back ▶', CW / 2 - 180, CH - 120, 360, 84, () => A.mgrLeaveOffice(), { primary: true, size: 30 });
        } else {
          const rowL = (t, y) => text(t, 58, y + 33, 20, '#bfdbfe', 'left', '700');
          rowL('Years', 140); [1, 2, 3, 4, 5].forEach((y, i) => btn(`${y}`, 220 + i * 112, 140, 104, 66, () => { A.mgrOfferSet('years', y); this.draw(); }, { size: 26, selected: O.years === y, sub: y === T.want ? 'he wants' : ' ' }));
          rowL('Role', 214); MG.roles.forEach((r, i) => btn(MG.roleName[r], 220 + i * 186, 214, 178, 66, () => { A.mgrOfferSet('role', r); this.draw(); }, { size: 21, selected: O.role === r, sub: r === T.exp ? 'he expects' : ' ' }));
          rowL('Clause', 288); T.clauses.forEach((c, i) => btn(c.x ? MG.fmtM(c.fee) : 'None', 220 + i * 186, 288, 178, 66, () => { A.mgrOfferSet('clauseX', c.x); this.draw(); }, { size: 21, selected: (O.clauseX || 0) === c.x, sub: c.x === 1.5 ? 'cheaper · risky' : c.x === 0 ? 'costs more' : ' ' }));
          rowL('Wages', 362);
          const step = O.wage >= 10 ? 1 : 0.5;
          btn('−', 220, 362, 80, 66, () => { A.mgrOfferSet('wage', Math.max(0.5, O.wage - step)); this.draw(); }, { size: 40 });
          text(MG.fmtW(O.wage), 432, 395, 30, '#fff', 'center', '900');
          btn('+', 564, 362, 80, 66, () => { A.mgrOfferSet('wage', O.wage + step); this.draw(); }, { size: 40 });
          if (T.ask != null) { textFit(`He wants about ${MG.fmtW(T.ask)}`, 664, 378, 300, 20, '#fde047', 'left', '800'); btn('Match it', 664, 394, 150, 34, () => { A.mgrOfferSet('wage', T.ask); this.draw(); }, { size: 16 }); }
          else textFit(`He won't be a ${MG.roleName[O.role].toLowerCase()}!`, 664, 395, 300, 20, '#fca5a5', 'left', '800');
          g.fillStyle = 'rgba(255,255,255,0.08)'; round(g, 56, 440, CW - 112, 70, 14); g.fill();
          textFit(T.msg ? T.msg.msg : `"${T.kind === 'sign' ? 'So, what are you offering me?' : 'You wanted to see me, boss?'}"`, CW / 2, 475, CW - 150, 24, T.msg ? (T.msg.ok ? '#86efac' : T.msg.close ? '#fde047' : '#fca5a5') : '#fff', 'center', 'italic 700');
          const after = T.bill + O.wage;
          textFit(`Wage bill after: ${MG.fmtW(after)} of ${MG.fmtW(T.cap)} · tries left: ${4 - T.tries}`, 58, 530, CW - 120, 18, after > T.cap ? '#fca5a5' : '#93c5fd', 'left', '600');
          btn('Leave', 56, CH - 104, 220, 72, () => A.mgrLeaveOffice(), { size: 26 });
          btn('Offer contract ▶', CW - 56 - 380, CH - 112, 380, 84, () => { A.mgrOffer(); this.draw(); }, { primary: true, size: 30 });
        }
      }
    }
    // ---------- LINE-UP (before a game) / SUBS (in a game) ----------
    if (this.screen === 'mgrSquad' && MG && MG.exists) {
      const live = MG.live, P = this.mgrPick;
      head(live ? 'SUBS' : 'LINE-UP', live ? `${MG.subsLeft} sub${MG.subsLeft === 1 ? '' : 's'} left · tap a player on the pitch, then who comes on${MG.ht ? ' (second half)' : ' (next stoppage)'}`
        : `${formationName(MG.shape)} · your 11: ★ ${MG.strength} · tap a player, then where he goes (or a bench player)`);
      if (!live) MG.shapes.forEach((sh, i) => btn(formationName(sh), CW - 56 - (MG.shapes.length - i) * 104 + 6, 18, 98, 44, () => { A.mgrShape(sh); this.draw(); }, { size: 19, selected: sh === MG.shape }));
      // the pitch (our goal at the bottom)
      const px = 40, py = 118, pw = 600, ph = 464;
      g.fillStyle = '#14532d'; round(g, px, py, pw, ph, 14); g.fill();
      g.save(); round(g, px, py, pw, ph, 14); g.clip();
      for (let i = 0; i < 8; i++) if (i % 2) { g.fillStyle = 'rgba(255,255,255,0.04)'; g.fillRect(px, py + i * ph / 8, pw, ph / 8); }
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2;
      g.strokeRect(px + 10, py + 10, pw - 20, ph + 40);
      g.strokeRect(px + pw / 2 - 120, py + ph - 70, 240, 80); g.beginPath(); g.arc(px + pw / 2, py + 10, 60, 0, Math.PI); g.stroke();
      g.restore();
      // where each card goes: rows by how far forward, kept apart so they never overlap
      const S = MG.slots, idx = S.map((_, i) => i).sort((a, b) => S[a].p[0] - S[b].p[0]), rows = [];
      for (const i of idx) { const r = rows[rows.length - 1]; if (r && S[i].p[0] - r.f < 0.09) { r.s.push(i); r.f = S[i].p[0]; } else rows.push({ f: S[i].p[0], s: [i] }); }
      const at = new Array(S.length);
      let y = py + ph - 44;
      rows.forEach((r, k) => {
        if (k > 0) y = Math.min(y - 60, py + ph - 44 - (r.f + 0.95) / 1.07 * (ph - 88));
        const xs = r.s.slice().sort((a, b) => S[a].p[1] - S[b].p[1]).map((i) => ({ i, x: S[i].p[1] * 248 }));
        for (let it = 0; it < 6; it++) for (let j = 1; j < xs.length; j++) { const d = xs[j].x - xs[j - 1].x; if (d < 112) { xs[j].x += (112 - d) / 2; xs[j - 1].x -= (112 - d) / 2; } }
        const lo = xs.length ? xs[0].x : 0, hi = xs.length ? xs[xs.length - 1].x : 0, sh = lo < -244 ? -244 - lo : hi > 244 ? 244 - hi : 0;
        for (const o of xs) at[o.i] = { x: px + pw / 2 + o.x + sh, y };
      });
      const top = Math.min(...at.map((a) => a.y)); if (top < py + 30) { const k = (py + ph - 44 - (py + 30)) / (py + ph - 44 - top); for (const a of at) a.y = py + ph - 44 - (py + ph - 44 - a.y) * k; }
      const pickedSlot = P && P.slot !== undefined ? P.slot : -1, pickedBench = P && P.id ? P.id : null;
      MG.xi.forEach((pl) => {
        const a = at[pl.slot], x = a.x - 52, yy = a.y - 28, sl = S[pl.slot];
        if (pl.empty) { g.fillStyle = 'rgba(0,0,0,0.35)'; round(g, x, yy, 104, 56, 10); g.fill(); text('Sent off', a.x, a.y, 16, '#fca5a5', 'center', '800'); btn('', -999, -999, 0, 0, () => {}); return; }
        btn('', x, yy, 104, 56, () => {
          if (live) {
            if (pl.q) { A.mgrUnsub(pl.mid); this.mgrPick = null; }
            else if (pickedBench) { A.mgrSub(pl.mid, pickedBench); this.mgrPick = null; }
            else this.mgrPick = pickedSlot === pl.slot ? null : { slot: pl.slot, mid: pl.mid };
          } else if (pickedBench || (P && P.rid)) { A.mgrSwap(pl.slot, pickedBench || P.rid); this.mgrPick = null; }
          else if (pickedSlot >= 0 && pickedSlot !== pl.slot) { A.mgrSwap(pickedSlot, pl.mid); this.mgrPick = null; }
          else this.mgrPick = pickedSlot === pl.slot ? null : { slot: pl.slot, mid: pl.mid };
        }, { size: 1, selected: pickedSlot === pl.slot || pl.q });
        textFit(`${pl.num} ${surn(pl.name)}`, a.x, yy + 17, 96, 16, '#fff', 'center', '800');
        text(`${sl.label}`, x + 8, yy + 38, 14, '#93c5fd', 'left', '800');
        text(`${pl.rating}`, x + 96, yy + 38, 18, pl.out ? '#fca5a5' : '#facc15', 'right', '900');
        g.fillStyle = 'rgba(0,0,0,0.35)'; round(g, x + 8, yy + 48, 88, 4, 2); g.fill();
        g.fillStyle = fitCol(pl.fit); round(g, x + 8, yy + 48, Math.max(4, 88 * pl.fit / 100), 4, 2); g.fill();
        if (pl.hurt) text('✚', x + 50, yy + 38, 16, '#f87171', 'center', '900');
        if (pl.yellow) { g.fillStyle = '#facc15'; g.fillRect(x + 92, yy + 4, 8, 11); }
        if (pl.q) text('⇄', x + 4, yy + 12, 16, '#86efac', 'left', '900');
      });
      // the bench (7 in the matchday squad) and (4.0) the reserves (not in the squad for the match)
      const tab = live ? 'bench' : this.mgrTab || 'bench', pickedRes = P && P.rid ? P.rid : null;
      if (live) text('BENCH · tap who comes on', 660, 132, 18, '#facc15', 'left', '900');
      else {
        btn(`Bench (${MG.bench.length})`, 660, 116, 158, 42, () => { this.mgrTab = 'bench'; this.draw(); }, { size: 18, selected: tab === 'bench' });
        btn(`Reserves (${MG.reserves.length})`, 826, 116, 158, 42, () => { this.mgrTab = 'res'; this.draw(); }, { size: 18, selected: tab === 'res' });
      }
      (tab === 'res' ? MG.reserves : MG.bench).forEach((b, i) => {
        const x = 660, yy = (live ? 148 : 166) + i * 58;
        btn('', x, yy, 324, 52, () => {
          if (live) { if (b.q) return; if (P && P.mid && P.slot !== undefined) { A.mgrSub(P.mid, b.mid); this.mgrPick = null; } else this.mgrPick = pickedBench === b.mid ? null : { id: b.mid }; }
          else if (tab === 'res') {
            if (pickedSlot >= 0) { A.mgrSwap(pickedSlot, b.mid); this.mgrPick = null; }   // (into the 11: the starter goes to the reserves)
            else if (pickedBench) { A.mgrBench(MG.bench.findIndex((x2) => x2.mid === pickedBench), b.mid); this.mgrPick = null; }
            else this.mgrPick = pickedRes === b.mid ? null : { rid: b.mid };
          }
          else if (pickedRes) { A.mgrBench(i, pickedRes); this.mgrPick = null; }
          else if (pickedSlot >= 0) { A.mgrSwap(pickedSlot, b.mid); this.mgrPick = null; }
          else this.mgrPick = pickedBench === b.mid ? null : { id: b.mid };
        }, { size: 1, selected: pickedBench === b.mid || pickedRes === b.mid || b.q });
        textFit(`${b.num}  ${b.name}`, x + 16, yy + 17, 220, 18, '#fff', 'left', '800');
        text(`${b.pos}`, x + 16, yy + 39, 15, '#93c5fd', 'left', '800');
        text(b.q ? 'coming on' : `fit ${b.fit}%`, x + 70, yy + 39, 15, b.q ? '#86efac' : fitCol(b.fit), 'left', '700');
        text(`${b.rating}`, x + 308, yy + 26, 26, '#facc15', 'right', '900');
      });
      if (!(tab === 'res' ? MG.reserves : MG.bench).length) text(tab === 'res' ? 'No reserves' : 'No one left on the bench', 660, 196, 20, '#93c5fd', 'left', '600');
      text(live ? 'Red rating = out of position' : 'Red rating = out of position · the bar = fitness (rest tired players!)', 40, 591, 15, '#93c5fd', 'left', '500');
      backTo(this.mgrBack || 'mgr');
      if (!live) btn('Auto pick', 272, CH - 104, 200, 72, () => { A.mgrAuto(); this.mgrPick = null; this.draw(); }, { size: 24, sub: 'Best fit 11' });
      btn('Tactics', 488, CH - 104, 180, 72, () => this.go('mgrTactics'), { size: 24 });
    }
    // ---------- TACTICS ----------
    if (this.screen === 'mgrTactics' && MG && MG.exists) {
      head('TACTICS', MG.live ? 'Changes work straight away' : 'How your team plays');
      label('Formation', 58, 132);
      MG.shapes.forEach((sh, i) => btn(formationName(sh), 56 + i * 154, 150, 144, 56, () => { A.mgrShape(sh); this.draw(); }, { size: 22, selected: sh === MG.shape }));
      label('Mentality', 58, 234);
      ['attack', 'balanced', 'defend'].forEach((k, i) => btn(MG.mentality[k].name, 56 + i * 308, 252, 296, 76, () => { A.mgrTactic('mentality', k); this.draw(); }, { size: 26, sub: MG.mentality[k].sub, selected: MG.tactics.mentality === k }));
      label('Pressing', 58, 352);
      ['high', 'normal', 'low'].forEach((k, i) => btn(MG.pressing[k].name, 56 + i * 308, 370, 296, 76, () => { A.mgrTactic('press', k); this.draw(); }, { size: 26, sub: MG.pressing[k].sub, selected: MG.tactics.press === k }));
      label('Set pieces  (tap = next player)', 58, 470);
      [['pen', 'Penalties'], ['fk', 'Free kicks'], ['corner', 'Corners']].forEach(([k, nm], i) => btn(nm, 56 + i * 308, 488, 296, 76, () => { A.mgrTaker(k); this.draw(); }, { size: 24, sub: MG.takers[k] }));
      backTo(MG.live ? (MG.ht ? 'mgrHT' : 'mgrTablet') : this.mgrBack || 'mgr');
      btn(MG.live ? 'Subs' : 'Line-up', 272, CH - 104, 200, 72, () => this.go('mgrSquad'), { size: 24 });
    }
    // ---------- the TEAM TALK (dressing room, before the game and at half-time) ----------
    if ((this.screen === 'mgrRoom' || this.screen === 'mgrHT') && MG && MG.exists) {
      const ht = this.screen === 'mgrHT', T = MG.talk, said = T && (ht ? T.ht : T.pre);
      if (ht && MG.score) head(`HALF-TIME · ${MG.score[0]} – ${MG.score[1]}`, `v ${MG.opp ? MG.opp.name : ''} · say something to your players`);
      else { const N = C && (C.cupTie || C.next); head('TEAM TALK', N ? `v ${N.opponent.name} · ${N.isHome ? 'Home' : 'Away'} · what do you say to your players?` : ''); }
      if (!said) {
        const KIND = { fire: 'Fire them up', calm: 'Keep them calm', risky: 'Risky! It can fire them up… or their heads drop' };
        MG.talks.forEach((o, i) => btn(`“${o.say}”`, 56, 128 + i * 100, CW - 112, 88, () => { A.mgrTalk(i); this.draw(); }, { size: 26, sub: KIND[o.kind] }));
      } else {
        g.fillStyle = 'rgba(255,255,255,0.08)'; round(g, 56, 128, CW - 112, 276, 20); g.fill();
        text('YOU SAID', 86, 168, 18, '#facc15', 'left', '900');
        textFit(`“${said.say}”`, 86, 214, CW - 172, 32, '#fff', 'left', 'italic 800');
        text('THE PLAYERS', 86, 282, 18, '#facc15', 'left', '900');
        textFit(said.reaction, 86, 326, CW - 172, 28, said.v >= 1.2 ? '#86efac' : said.v > 0 ? '#fde047' : '#fca5a5', 'left', '800');
        text(said.v > 0 ? 'They\'ll play a bit sharper and quicker.' : 'They might be sloppier now…', 86, 370, 20, '#93c5fd', 'left', '500');
      }
      const qy = 432;
      if (ht && MG.queue.length) textFit('Changes: ' + MG.queue.map((q) => `${q.onName} on for ${q.offName}`).join(' · '), 58, 420, CW - 120, 18, '#86efac', 'left', '700');
      btn(ht ? `Subs (${MG.subsLeft} left)` : 'Line-up', 56, qy, 280, 86, () => { this.mgrBack = this.screen; this.go('mgrSquad'); }, { size: 26 });
      btn('Tactics', 352, qy, 280, 86, () => { this.mgrBack = this.screen; this.go('mgrTactics'); }, { size: 26, sub: `${formationName(MG.shape)} · ${MG.mentality[MG.tactics.mentality].name}` });
      btn(ht ? 'Quick sim the rest' : 'Quick sim', 648, qy, 320, 86, () => (ht ? A.mgrSimRest() : A.mgrSimAll()), { size: 24, sub: 'Straight to the final score' });
      btn(ht ? 'Second half ▶' : 'To the touchline ▶', CW - 56 - 400, CH - 110, 400, 80, () => A.mgrGo(), { primary: true, size: 30 });
      text('or walk out of the door', CW - 56 - 420, CH - 70, 20, '#93c5fd', 'right', '500');
    }
    // ---------- the TOUCHLINE TABLET (the menu in a match) ----------
    if (this.screen === 'mgrTablet' && MG && MG.live) {
      head(`${MG.score[0]} – ${MG.score[1]}  ·  ${MG.minute}`, `${C ? C.club.short || C.clubName : ''} v ${MG.opp ? MG.opp.name : ''} · you're on the touchline`);
      btn('Resume', 56, 130, 440, 104, () => A.resume(), { primary: true, size: 34 });
      btn(`Subs (${MG.subsLeft} left)`, CW - 56 - 440, 130, 440, 104, () => { this.mgrBack = 'mgrTablet'; this.go('mgrSquad'); }, { size: 32, sub: MG.queue.length ? `${MG.queue.length} waiting for a stoppage` : 'Tap a player, then who comes on' });
      btn('Tactics', 56, 252, 440, 104, () => { this.mgrBack = 'mgrTablet'; this.go('mgrTactics'); }, { size: 32, sub: `${formationName(MG.shape)} · ${MG.mentality[MG.tactics.mentality].name} · ${MG.pressing[MG.tactics.press].name}` });
      btn('Quick sim the rest', CW - 56 - 440, 252, 440, 104, () => A.mgrSimRest(), { size: 30, sub: 'Straight to the final score' });
      btn('Settings', 56, 374, 440, 90, () => this.go('settings'), { size: 28 });
      btn('Quit match', CW - 56 - 440, 374, 440, 90, () => this.go('quitconfirm'), { size: 28, sub: 'The result won\'t count' });
      const lines = [...MG.subsDone.map((x) => `${x.min}'  ${x.on} on · ${x.off} off`), ...MG.queue.map((q) => `next stoppage: ${q.onName} on · ${q.offName} off`)];
      lines.slice(-4).forEach((l, i) => textFit(l, 58, 500 + i * 30, CW - 120, 20, i >= MG.subsDone.length ? '#86efac' : '#e0e7ff', 'left', '600'));
      text('Hold Y = this menu', CW / 2, CH - 40, 22, '#93c5fd', 'center', '400');
    }
    // ---------- FULL TIME (manager) ----------
    if (this.screen === 'mgrFull' && st.fulltime && st.fulltime.mgr) {
      const F = st.fulltime, mine = C && F.home.id === C.club.id ? F.hg : F.ag, theirs = C && F.home.id === C.club.id ? F.ag : F.hg;
      const res = F.outcome || (mine > theirs ? 'W' : mine < theirs ? 'L' : 'D');
      head('FULL TIME', F.cup ? `${F.cup.name || ''} · ${F.cup.round || ''}${F.cup.pens ? ` · pens ${F.cup.pens[0]}–${F.cup.pens[1]}` : ''}` : F.skipped ? 'Quick sim' : '');
      g.fillStyle = 'rgba(255,255,255,0.08)'; round(g, 56, 124, CW - 112, 200, 20); g.fill();
      badge(F.home, 86, 150, 120); badge(F.away, CW - 86 - 120, 150, 120);
      text(`${F.hg} – ${F.ag}`, CW / 2, 206, 72, '#fff', 'center', '900');
      textFit(F.home.name, 86 + 60, 296, 260, 22, '#e0e7ff', 'center', '700'); textFit(F.away.name, CW - 86 - 60, 296, 260, 22, '#e0e7ff', 'center', '700');
      text(res === 'W' ? 'WIN!' : res === 'L' ? 'DEFEAT' : 'DRAW', CW / 2, 276, 30, res === 'W' ? '#86efac' : res === 'L' ? '#fca5a5' : '#fde047', 'center', '900');
      let yy = 362;
      if (F.trophy) { text(`🏆 ${F.trophy.title}!`, 58, yy, 30, '#facc15', 'left', '900'); yy += 44; }
      text(`League: ${ord(F.position)} · ${F.mgr.record ? `P${F.mgr.record.p} W${F.mgr.record.w} D${F.mgr.record.d} L${F.mgr.record.l}` : ''}`, 58, yy, 24, '#e0e7ff', 'left', '600'); yy += 38;
      if (F.mgr.talk && F.mgr.talk.pre) { textFit(`Team talk: “${F.mgr.talk.pre.say}”`, 58, yy, CW - 120, 20, '#93c5fd', 'left', '600'); yy += 32; }
      if (F.mgr.subs.length) { textFit('Subs: ' + F.mgr.subs.map((x) => `${x.min}' ${x.on} for ${x.off}`).join(' · '), 58, yy, CW - 120, 20, '#93c5fd', 'left', '600'); yy += 32; }
      text('Players who played are tired now — check the line-up before the next game.', 58, yy, 20, '#93c5fd', 'left', '500');
      btn('Continue', CW - 56 - 320, CH - 104, 320, 72, () => this.go('mgr'), { primary: true, size: 30 });
      btn('League table', 56, CH - 104, 260, 72, () => { this.tableDiv = C ? C.div : 1; this.go('table'); }, { size: 24 });
      if (st.replayOK && !F.skipped) btn('Watch replay', 332, CH - 104, 260, 72, () => A.watchReplay(), { size: 24 });
    }

    // ---------- career: new player ----------
    if (this.screen === 'newlevel') {
      title('New career', 'Step 1 of 3 · Choose your difficulty');
      const LV = st.levels;
      ['beginner', 'intermediate', 'expert'].forEach((id, i) => {
        btn(LV[id].name, 56, 176 + i * 128, CW - 112, 112, () => { A.pickLevel(id); this.go('newpos'); }, { sub: LV[id].desc, size: 38, primary: id === 'intermediate' });
      });
      text('You can change this later in your career hub.', 58, 590, 22, '#93c5fd', 'left', '400');
      backTo('main');
    }
    if (this.screen === 'newpos') {
      title('New career', 'Step 2 of 3 · Choose your position');
      POSITIONS.forEach((p, i) => {
        const x = 56 + (i % 4) * 230, y = 176 + Math.floor(i / 4) * 124;
        btn(p.id, x, y, 214, 108, () => { A.pickPos(p.id); this.go('newclub'); }, { sub: p.name, size: 40 });
      });
      text('You start at 60 overall. Your AI teammates play every other position.', 58, 590, 22, '#93c5fd', 'left', '400');
      backTo('newlevel');
    }
    if (this.screen === 'newclub') {
      title('New career', 'Step 3 of 3 · Choose your club');
      const cdiv = this.clubDiv || 1;
      leaguePicker(cdiv, (d) => { this.clubDiv = d; this.draw(); });
      TEAMS.filter((t) => t.div === cdiv).forEach((t, i) => {
        const x = 40 + (i % 5) * 190, y = 160 + Math.floor(i / 5) * 108;
        const hovered = this.items.length === this.hover;
        btn('', x, y, 176, 104, () => A.startCareer(t.id), { size: 1 });
        badge(t, x + 4, y + 4, 76);
        const words = t.name.split(' ');
        const l1 = words.slice(0, Math.ceil(words.length / 2)).join(' '), l2 = words.slice(Math.ceil(words.length / 2)).join(' ');
        textFit(l1, x + 82, y + 28, 90, 17, hovered ? '#fff' : '#e0e7ff');
        textFit(l2, x + 82, y + 50, 90, 17, hovered ? '#fff' : '#e0e7ff');
        text('★ ' + t.strength, x + 82, y + 78, 16, '#facc15', 'left', '700');
        if (t.mine) text('MY CLUB', x + 170, y + 12, 13, '#f97316', 'right', '900');   // (5.0)
      });
      backTo('newpos');
      btn(st.myClub ? 'Edit my club' : 'Make my own club', CW - 56 - 300, CH - 104, 300, 72, () => { this.myBack = 'newclub'; this.myDraft = null; this.go('myclub'); }, { size: 24, sub: '' });
    }

    // ---------- career hub ----------
    if (this.screen === 'hub' && C) {
      badge(C.club, 40, 20, 136);
      textFit(C.clubName, 186, 64, 556, 44, '#fff', 'left', '900');
      textFit(`${C.divName} · Season ${C.season} · GW ${Math.min(38, C.week + 1)}/38 · ${ord(C.position)}${C.goingUp ? ' (promotion zone)' : C.goingDown ? ' (relegation zone)' : ''}`, 188, 112, 556, 24, C.goingUp ? '#86efac' : C.goingDown ? '#fca5a5' : '#93c5fd', 'left', '400');
      textFit(`${st.name || 'Player'} · ${C.posName} · ${C.overall} overall · ${C.points} upgrade point${C.points === 1 ? '' : 's'} · Fans ${C.fans}%`, 188, 146, 556, 24, '#e0e7ff', 'left', '400');
      // 0.5: your squad (everyone's ratings) and your stadium (grows with good seasons)
      btn('Squad', CW - 56 - 214, 22, 214, 64, () => { this.squadTab = 'mine'; this.go('squad'); }, { size: 26 });
      btn('', CW - 56 - 214, 96, 214, 64, () => this.go('ground'), { size: 1 });
      text('Stadium', CW - 56 - 107, 116, 24, '#fff', 'center', '800');
      drawStars(g, C.ground.stars, CW - 56 - 107 - 4 * 6.5 * 1.15, 142, 6.5);
      if (C.next || C.cupTie) {
        const nx = 56, ny = 186, N = C.cupTie || C.next;
        const EL = C.cupTie && C.cupTie.comp === 'elite';
        g.fillStyle = EL ? 'rgba(168,85,247,0.22)' : C.cupTie ? 'rgba(250,204,21,0.16)' : 'rgba(255,255,255,0.08)'; round(g, nx, ny, CW - 112, 150, 18); g.fill();
        text(C.cupTie ? `${C.cupTie.compName.toUpperCase()} · ${C.cupTie.round}${C.cupTie.final ? ` at ${EL ? C.elite.final : C.cupFinal}` : ` · ${N.isHome ? 'Home' : 'Away'}`}` : `Gameweek ${C.next.week} · ${C.next.isHome ? 'Home' : 'Away'}`, nx + 24, ny + 28, 22, EL ? '#d8b4fe' : C.cupTie ? '#facc15' : '#93c5fd', 'left', C.cupTie ? '900' : '600');
        if (C.nextDerby) text('DERBY DAY!', CW - nx - 24, ny + 28, 22, '#f97316', 'right', '900');   // (5.0)
        const home = N.isHome ? C.club : N.opponent, away = N.isHome ? N.opponent : C.club;
        badge(home, nx + 30, ny + 40, 104); text(home.name, nx + 146, ny + 92, 26, '#fff', 'left', '800');
        const plays = (t) => `${formationName(t.id === C.club.id ? C.myShape : (C.oppShape || formationOf(t)))} · ${(TEAM_STYLES[t.style] || TEAM_STYLES.balanced).name}${TEAM_TRAITS[t.trait] ? ' · ' + TEAM_TRAITS[t.trait].name : ''}`;
        textFit(plays(home), nx + 146, ny + 122, 270, 18, '#93c5fd', 'left', '600');
        textFit(plays(N.isHome ? N.opponent : C.club), CW - nx - 146, ny + 122, 270, 18, '#93c5fd', 'right', '600');
        text('v', CW / 2, ny + 92, 34, '#facc15', 'center', '900');
        badge(away, CW - nx - 134, ny + 40, 104); text(away.name, CW - nx - 146, ny + 92, 26, '#fff', 'right', '800');
        if (C.body && C.body.injured) btn('Skip match', 56, 356, 330, 100, () => A.skipMatch(), { primary: true, sub: `You're injured · back in ${C.body.injury ? C.body.injury.days : 1} day${C.body.injury && C.body.injury.days === 1 ? '' : 's'}` });
        else btn('Play match', 56, 356, 330, 100, () => A.playMatch(), { primary: true, sub: C.big ? `${C.big.label} · training first` : `3 min halves · 11 v 11` });
      } else {
        g.fillStyle = 'rgba(255,255,255,0.08)'; round(g, 56, 186, CW - 112, 150, 18); g.fill();
        const head = C.position === 1 ? (isTopDiv(C.div) ? 'CHAMPIONS!' : 'CHAMPIONS — PROMOTED!') : C.goingUp ? `PROMOTED! You finished ${ord(C.position)}` : C.goingDown ? `Relegated — you finished ${ord(C.position)}` : `Season over — you finished ${ord(C.position)}`;
        text(head, CW / 2, 240, 38, C.position === 1 || C.goingUp ? '#facc15' : C.goingDown ? '#fca5a5' : '#fff', 'center', '900');
        text(`${C.stats.goals} goals · ${C.stats.assists} assists in ${C.stats.apps} games`, CW / 2, 292, 26, '#93c5fd', 'center');
        const AW = C.awards;   // (0.8) AWARDS NIGHT comes first
        if (AW && !AW.seen) btn('Awards night ●', 56, 356, 330, 100, () => { A.seeAwards(); this.go('awards'); }, { primary: true, sub: 'See who won the awards' });
        else btn(`Start season ${C.season + 1}`, 56, 356, 330, 100, () => A.newSeason(), { primary: true, sub: C.joining ? `at ${C.joining.name}` : C.goingUp ? `in the ${divById(C.country.divs[0]).name}` : C.goingDown ? `in the ${divById(C.country.divs[1]).name}` : '' });
        if (AW && AW.seen) btn(AW.won.length ? `Awards ★${AW.won.length}` : 'Awards', CW - 56 - 200, 266, 184, 56, () => this.go('awards'), { size: 22 });
      }
      btn('League table', CW - 56 - 330, 356, 330, 100, () => { this.tableDiv = C.div; this.go('table'); }, { sub: `${ord(C.position)} · ${C.row.pts} pts` });
      // MEDICAL ROOM (0.8): your fitness and injuries
      if (C.body) {
        const B = C.body, fc = B.fit >= 80 ? '#22c55e' : B.fit >= 60 ? '#facc15' : '#ef4444';
        btn(B.injured ? 'Medical ●' : 'Medical', 402, 356, 220, 100, () => A.medical(), { sub: B.injured ? 'Injured' : `Fitness ${B.fit}%`, selected: B.injured || B.fit < 70, size: 30 });
        g.fillStyle = 'rgba(0,0,0,0.3)'; round(g, 420, 440, 184, 8, 4); g.fill();
        g.fillStyle = B.injured ? '#ef4444' : fc; round(g, 420, 440, Math.max(8, 184 * B.fit / 100), 8, 4); g.fill();
      }
      btn('Upgrade', 56, 470, 172, 100, () => this.go('upgrade'), { sub: `${C.points} point${C.points === 1 ? '' : 's'}`, size: 26 });
      // FC NEWS: star players, upsets, the title race
      btn(C.news && !C.news.seen ? 'FC News ●' : 'FC News', 240, 470, 172, 100, () => { A.readNews?.(); this.go('cnews'); },
        { sub: C.news ? (C.news.stories.some((x) => x.kind === 'title') ? 'Title race' : `${C.news.stories.length} stories`) : 'After a match', selected: !!(C.news && !C.news.seen), size: 26 });
      // (0.9) CONTRACT: your deal, and offers from your club
      const CO = C.contractOffer, CT = C.contract;
      btn(CO ? 'Contract ●' : 'Contract', 424, 470, 172, 100, () => { this.cMsg = ''; this.go('contract'); },
        { sub: CO ? 'New offer!' : CT ? `${CT.years} season${CT.years === 1 ? '' : 's'} left` : '', selected: !!CO, size: 26 });
      // TRANSFER MARKET (0.5)
      const M = C.market, mOpen = !!(M && !M.signed && !M.closed);
      btn(mOpen ? 'Transfers ●' : 'Transfers', 608, 470, 172, 100, () => this.go('transfers'),
        { sub: C.joining ? `Joining ${C.joining.short}` : mOpen ? `${M.offers.length} offers!` : C.window ? 'Window open' : C.week < 19 ? 'Opens GW 19' : 'Opens in summer', selected: mOpen, size: 26 });
      btn('Fixtures', 792, 470, 176, 100, () => { this.page = Math.floor(Math.min(37, C.week) / 10); this.go('fixtures'); }, { sub: `${C.stats.goals} goals · ${C.stats.assists} ast`, size: 26 });
      backTo('main');
      btn(`Level: ${C.levels[C.difficulty].name}`, 272, CH - 104, 220, 72, () => {
        const order = ['beginner', 'intermediate', 'expert'];
        A.setDifficulty(order[(order.indexOf(C.difficulty) + 1) % 3]); this.draw();
      }, { size: 21 });
      btn(C.inCup ? `${C.cupName} ★` : C.cupName, 508, CH - 104, 150, 72, () => { this.cupRound = C.cup ? C.cup.round : 0; this.go('cup'); }, { size: 21, selected: !!C.cupTie && C.cupTie.comp === 'cup' });
      btn(C.inElite ? 'Elite Cup ★' : 'Elite Cup', 674, CH - 104, 150, 72, () => { this.eliteTab = C.elite && C.elite.koRound >= 0 ? 'ko' : 'groups'; this.go('elite'); }, { size: 21, selected: !!C.cupTie && C.cupTie.comp === 'elite' });
      btn('New career', 840, CH - 104, 128, 72, () => this.go('resetconfirm'), { size: 19 });
    }
    // ---------- PRESS CONFERENCE (0.8) ----------
    if (this.screen === 'press' && !(C && C.press)) { text('No press conference right now', CW / 2, CH / 2, 30, '#fff', 'center', '800'); backTo('main'); }
    if (this.screen === 'press' && C && C.press) {
      const P = C.press, TN = C.pressTones, R = this.pressReact, done = P.i >= P.qs.length;
      const wrapLines = (t, maxW, font) => { g.font = font; const out = []; let line = ''; for (const w of t.split(' ')) { const tl = line ? line + ' ' + w : w; if (line && g.measureText(tl).width > maxW) { out.push(line); line = w; } else line = tl; } if (line) out.push(line); return out; };
      text('PRESS CONFERENCE', 56, 48, 36, '#facc15', 'left', '900');
      // fans + team morale (top right)
      const mor = Math.round(P.morale * 2) / 2;
      textFit(`Fans ${C.fans}%  ·  Team morale ${mor > 0 ? '▲'.repeat(Math.ceil(mor)) : mor < 0 ? '▼' : '–'}`, CW - 56, 48, 420, 22, '#bfdbfe', 'right', '800');
      if (!done && !R) {
        const q = P.qs[P.i];
        textFit(`${q.who} · ${q.outlet}`, 56, 100, 640, 22, '#93c5fd', 'left', '700');
        text(`Question ${P.i + 1} of ${P.qs.length}`, CW - 56, 100, 22, '#e0e7ff', 'right', '700');
        // the question in a speech bubble
        g.fillStyle = '#ffffff'; round(g, 56, 122, CW - 112, 140, 22); g.fill();
        g.beginPath(); g.moveTo(110, 122); g.lineTo(130, 104); g.lineTo(150, 122); g.fill();
        const ql = wrapLines(q.q, CW - 160, '800 32px sans-serif').slice(0, 3);
        ql.forEach((l, i) => text(l, 80, 192 + (i - (ql.length - 1) / 2) * 40, 32, '#0f172a', 'left', '800'));
        // your 3 answers: point at one and pull the trigger
        q.answers.forEach((a, k) => {
          const y = 282 + k * 106, h = 96, tone = TN[a.tone];
          btn('', 56, y, CW - 112, h, () => { const r = A.pressAnswer(k); if (r) { this.pressReact = { k, a: r }; this.draw(); } }, {});
          g.fillStyle = tone.col; round(g, 72, y + h / 2 - 20, 150, 40, 12); g.fill();
          text(tone.name, 147, y + h / 2, 19, '#0f172a', 'center', '900');
          const al = wrapLines(`"${a.t}"`, CW - 112 - 200, '700 27px sans-serif').slice(0, 2);
          al.forEach((l, i) => text(l, 240, y + h / 2 + (i - (al.length - 1) / 2) * 32, 27, '#fff', 'left', '700'));
        });
        text('Point at an answer and pull the trigger', CW / 2, 616, 20, '#93c5fd', 'center', '600');
        btn('Skip', CW - 56 - 150, CH - 70, 150, 52, () => { this.pressReact = null; A.pressSkip(); }, { size: 22 });
      } else if (R) {
        // what you said, and what everyone thought of it
        const a = R.a, tone = TN[a.tone], q = P.qs[P.i - 1];
        textFit(q.q, 56, 104, CW - 112, 22, '#93c5fd', 'left', '600');
        g.fillStyle = 'rgba(250,204,21,0.16)'; round(g, 56, 128, CW - 112, 150, 22); g.fill();
        g.strokeStyle = tone.col; g.lineWidth = 4; round(g, 58, 130, CW - 116, 146, 20); g.stroke();
        text('YOU:', 84, 168, 22, tone.col, 'left', '900');
        const al = wrapLines(`"${a.t}"`, CW - 220, '800 32px sans-serif').slice(0, 2);
        al.forEach((l, i) => text(l, 160, 168 + i * 42, 32, '#fff', 'left', '800'));
        text(a.reaction, CW / 2, 330, 30, '#fde047', 'center', '900');
        const chips = [];
        if (a.f) chips.push([`Fans ${a.f > 0 ? '+' : ''}${a.f}`, a.f > 0 ? '#86efac' : '#fca5a5']);
        if (a.m > 0) chips.push(['Team morale ▲', '#86efac']); else if (a.m < 0) chips.push(['Team morale ▼', '#fca5a5']);
        if (a.o > 0) chips.push(['Their team fired up', '#fdba74']);
        if (a.p) chips.push([`Promise: ${C.promises[a.p]}`, '#facc15']);
        const cw = 236, cx0 = CW / 2 - (chips.length * (cw + 14) - 14) / 2;
        chips.forEach(([t, col], i) => { const x = cx0 + i * (cw + 14); g.fillStyle = 'rgba(0,0,0,0.3)'; round(g, x, 380, cw, 56, 14); g.fill(); textFit(t, x + cw / 2, 408, cw - 20, 22, col, 'center', '800'); });
        btn(done ? 'Finish ›' : 'Next question ›', CW / 2 - 180, 486, 360, 88, () => { this.pressReact = null; this.draw(); }, { primary: true, size: 32 });
      } else {
        // the end: what it means for today
        text("That's the end of the press conference", CW / 2, 120, 32, '#fff', 'center', '900');
        const lines = [];
        if (P.skipped) lines.push(['You skipped the questions today.', '#cbd5e1']);
        if (P.morale > 0) lines.push([`Team morale ${'▲'.repeat(Math.ceil(P.morale))}: your team-mates will play a bit better today`, '#86efac']);
        else if (P.morale < 0) lines.push(['Team morale ▼: your team-mates are a bit down today', '#fca5a5']);
        if (P.opp > 0) lines.push([`${P.vs || 'They'} heard what you said. They are fired up!`, '#fdba74']);
        for (const pr of P.promises) lines.push([`Promise: ${C.promises[pr]}. Keep it for +2 upgrade points and happy fans`, '#facc15']);
        lines.push([`Fans: ${C.fans}%${C.fans !== P.fans0 ? ` (${C.fans > P.fans0 ? '+' : ''}${C.fans - P.fans0})` : ''}`, '#bfdbfe']);
        lines.forEach(([t, col], i) => textFit(t, CW / 2, 200 + i * 50, CW - 140, 26, col, 'center', '800'));
        btn('To the locker room ›', CW / 2 - 210, 520, 420, 96, () => A.pressDone(), { primary: true, size: 32 });
      }
    }
    // ---------- AWARDS NIGHT (0.8) ----------
    if (this.screen === 'awards' && C && !C.awards) this.screen = 'hub';
    if (this.screen === 'awards' && C && C.awards) {
      const AW = C.awards, I = C.awardInfo, me = st.name || 'You';
      text('AWARDS NIGHT', 56, 50, 40, '#facc15', 'left', '900');
      const total = (C.cabinet || []).length + AW.won.length;
      textFit(`Season ${C.season} · ${AW.divName}${total ? ` · ${total} award${total === 1 ? '' : 's'} in your career` : ''}`, CW - 56, 50, 440, 20, '#93c5fd', 'right', '600');
      const who = (p) => (p ? (p.you ? `YOU (${me})` : p.who) : '—');
      const card = (A, x, y, w, h) => {
        const won = A.won;
        g.fillStyle = won ? 'rgba(250,204,21,0.2)' : 'rgba(255,255,255,0.07)'; round(g, x, y, w, h, 16); g.fill();
        if (won) { g.strokeStyle = '#facc15'; g.lineWidth = 4; round(g, x + 2, y + 2, w - 4, h - 4, 14); g.stroke(); }
        drawAwardIcon(g, A.k, x + 64, y + h / 2 - 4, 96);
        text(I[A.k].name, x + 128, y + 32, 25, '#facc15', 'left', '900');
        textFit(I[A.k].what, x + 128, y + 55, w - 140, 17, '#93c5fd', 'left', '600');
        const W = A.winner, t = W && teamById(W.id);
        if (t) badge(t, x + 128, y + 66, 40);
        textFit(who(W), x + 176, y + 84, w - 190, 21, W && W.you ? '#fde047' : '#fff', 'left', '800');
        const unit = I[A.k].unit;
        textFit(W ? `${t ? t.short || t.name : ''}${unit ? ` · ${W.n} ${W.n === 1 ? unit[0] : unit[1]}` : W.line ? ` · ${W.line}` : ''}` : 'No winner', x + 176, y + 104, w - 190, 17, '#cbd5e1', 'left', '600');
        const foot = won ? `YOU WON IT!  +${I[A.k].coins} coins` : A.notYou ? A.notYou
          : A.you ? (unit ? `You: ${A.you.n} ${A.you.n === 1 ? unit[0] : unit[1]}${A.you.place <= 10 ? ` · ${ord(A.you.place)}` : ''}` : A.you.place <= 10 ? `You came ${ord(A.you.place)}` : 'You weren\'t in the top 10') : '';
        textFit(foot, x + 128, y + h - 16, w - 140, 18, won ? '#fde047' : '#93c5fd', 'left', won ? '900' : '600');
      };
      const four = AW.list.filter((A) => A.k !== 'ball');
      four.forEach((A, i) => card(A, 40 + (i % 2) * 480, 86 + Math.floor(i / 2) * 160, 464, 150));
      // the GOLDEN BALL: top 3 in the world
      const B = AW.list.find((A) => A.k === 'ball');
      if (B) {
        const x = 40, y = 410, w = CW - 80, h = 176;
        g.fillStyle = B.won ? 'rgba(250,204,21,0.24)' : 'rgba(124,58,237,0.2)'; round(g, x, y, w, h, 18); g.fill();
        if (B.won) { g.strokeStyle = '#facc15'; g.lineWidth = 4; round(g, x + 2, y + 2, w - 4, h - 4, 16); g.stroke(); }
        drawAwardIcon(g, 'ball', x + 80, y + h / 2 + 2, 124);
        text(I.ball.name, x + 160, y + 36, 30, '#facc15', 'left', '900');
        textFit(`${I.ball.what} · all 5 countries`, x + 160, y + 62, 300, 17, '#c4b5fd', 'left', '600');
        const foot = B.won ? `YOU WON THE GOLDEN BALL!  +${I.ball.coins} coins` : B.notYou ? B.notYou : B.you ? (B.you.place <= 10 ? `You came ${ord(B.you.place)}` : 'You weren\'t in the top 10') : '';
        textFit(foot, x + 160, y + h - 18, 300, 19, B.won ? '#fde047' : '#93c5fd', 'left', B.won ? '900' : '700');
        const cw = (w - 480) / 3;
        B.top.forEach((p, i) => {
          const cx = x + 470 + i * cw, t = teamById(p.id);
          g.fillStyle = p.you ? 'rgba(250,204,21,0.25)' : 'rgba(0,0,0,0.22)'; round(g, cx, y + 14, cw - 10, h - 28, 12); g.fill();
          text(['1st', '2nd', '3rd'][i], cx + 12, y + 40, 22, ['#facc15', '#e2e8f0', '#fdba74'][i], 'left', '900');
          if (t) badge(t, cx + cw - 62, y + 20, 44);
          textFit(p.you ? 'YOU' : p.who, cx + 12, y + 84, cw - 32, 20, p.you ? '#fde047' : '#fff', 'left', '800');
          textFit(`${t ? t.short || t.name : ''}${p.country ? ' · ' + p.country : ''}`, cx + 12, y + 108, cw - 32, 15, '#cbd5e1', 'left', '600');
          textFit(p.line || '', cx + 12, y + 130, cw - 32, 15, '#93c5fd', 'left', '600');
          if (p.tag) textFit(p.tag, cx + 12, y + 150, cw - 32, 15, '#fde047', 'left', '800');
        });
      }
      backTo('hub');
      btn(`Start season ${C.season + 1}`, CW - 56 - 330, CH - 104, 330, 72, () => { A.newSeason(); this.go('hub'); }, { primary: true, size: 26 });
    }
    // ---------- FC NEWS (career) ----------
    if (this.screen === 'cnews' && C) {
      const N = C.news;
      text('FC NEWS', 56, 52, 40, '#fff', 'left', '900');
      text(N ? `Gameweek ${N.gw} · Season ${C.season}` : 'No news yet', 250, 52, 24, '#93c5fd', 'left', '600');
      const COL = { title: '#facc15', you: '#93c5fd', star: '#86efac', upset: '#fca5a5', boot: '#fdba74', transfer: '#c4b5fd', rumour: '#f9a8d4', injury: '#f87171', back: '#4ade80', contract: '#fde047' };
      const BG = { contract: 'rgba(250,204,21,0.2)', title: 'rgba(250,204,21,0.16)', upset: 'rgba(239,68,68,0.13)', star: 'rgba(34,197,94,0.11)', transfer: 'rgba(139,92,246,0.18)', rumour: 'rgba(236,72,153,0.13)', injury: 'rgba(239,68,68,0.22)', back: 'rgba(34,197,94,0.2)' };
      if (!N) text('Play a match and the news will tell you about the star players, shock results and the title race.', 56, 140, 24, '#cbd5e1');
      (N ? N.stories : []).forEach((st, i) => {
        const y = 80 + i * 86, h = 80;
        g.fillStyle = BG[st.kind] || 'rgba(255,255,255,0.07)'; round(g, 40, y, CW - 80, h, 14); g.fill();
        // badges: one or two clubs
        const ids = st.teams.slice(0, 2);
        ids.forEach((id, k) => { const t = teamById(id); if (t) badge(t, 52 + k * 40, y + 10 + (ids.length > 1 ? (k ? 14 : -4) : 4), ids.length > 1 ? 46 : 60); });
        text(st.head, 150, y + 24, 22, COL[st.kind] || '#fff', 'left', '900');
        // the story, over up to two lines
        g.font = '600 19px sans-serif';
        const words = st.text.split(' '), lines = [''];
        for (const w of words) { const t = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w; if (g.measureText(t).width > CW - 210 && lines.length < 2) lines.push(w); else lines[lines.length - 1] = t; }
        lines.forEach((ln, k) => textFit(ln, 150, y + 47 + k * 21, CW - 200, 19, '#e2e8f0', 'left', '600'));
      });
      backTo('hub');
    }
    // ---------- THE ELITE CUP (0.5) ----------
    if (this.screen === 'elite' && C) {
      const E = C.elite, me = C.club.id;
      text('ELITE CUP', 56, 50, 40, '#d8b4fe', 'left', '900');
      text(!E ? 'It starts next season: the top 5 of every top league get in' : E.winner ? `Winners: ${E.winner.name}!` : C.inElite ? `You're in it! ${E.koRound >= 0 ? E.ko[E.koRound].name : `Group stage · matchday ${Math.min(5, E.md + 1)} of 5`}` : E.wasIn ? 'You\'re out this season · finish top 5 in a top league to play in it again' : 'You\'re not in it this season · finish top 5 in a top league to get in',
        58, 88, 20, C.inElite ? '#86efac' : '#cbd5e1', 'left', '700');
      if (E) {
        btn('Groups', CW - 56 - 330, 20, 160, 56, () => { this.eliteTab = 'groups'; this.draw(); }, { selected: this.eliteTab !== 'ko', size: 22 });
        btn('Knockouts', CW - 56 - 160, 20, 160, 56, () => { this.eliteTab = 'ko'; this.draw(); }, { selected: this.eliteTab === 'ko', size: 22 });
      }
      if (E && this.eliteTab !== 'ko') {
        // 5 group tables: top 3 across, 2 below
        E.groups.forEach((G, i) => {
          const x = i < 3 ? 40 + i * 320 : 200 + (i - 3) * 320, y = i < 3 ? 118 : 352, w = 304;
          g.fillStyle = 'rgba(255,255,255,0.07)'; round(g, x, y, w, 222, 14); g.fill();
          text(`GROUP ${G.name}`, x + 14, y + 22, 18, '#d8b4fe', 'left', '900');
          text('P', x + w - 64, y + 22, 14, '#93c5fd', 'right', '700'); text('Pts', x + w - 14, y + 22, 14, '#93c5fd', 'right', '700');
          G.table.forEach((r, k) => {
            const yy = y + 40 + k * 35, mine = r.team.id === me;
            if (mine) { g.fillStyle = 'rgba(253,224,71,0.25)'; g.fillRect(x + 6, yy - 1, w - 12, 33); }
            if (k === 0) { g.fillStyle = 'rgba(34,197,94,0.8)'; g.fillRect(x + 6, yy - 1, 5, 33); } else if (k === 1) { g.fillStyle = 'rgba(250,204,21,0.7)'; g.fillRect(x + 6, yy - 1, 5, 33); }
            badge(r.team, x + 16, yy, 30);
            textFit(r.team.name, x + 52, yy + 16, w - 140, 16, mine ? '#fde047' : '#fff', 'left', mine ? '800' : '600');
            text(String(r.p), x + w - 64, yy + 16, 15, '#cbd5e1', 'right', '600');
            text(String(r.pts), x + w - 14, yy + 16, 16, '#fff', 'right', '900');
          });
        });
        text('Group winners + the 3 best runners-up → quarter-finals', 58, 592, 16, '#93c5fd', 'left', '600');
      } else if (E) {
        // the knockouts: quarter-finals, semi-finals, final
        E.ko.forEach((R, i) => {
          const x = 40 + i * 320, w = 300;
          text(R.name.toUpperCase(), x + w / 2, 122, 20, '#d8b4fe', 'center', '900');
          text(`Gameweek ${R.week}${R.name === 'Final' ? ' · ' + E.final : ''}`, x + w / 2, 146, 14, '#93c5fd', 'center', '600');
          if (!R.ties.length) { text(i === 0 ? 'After the group stage' : 'After the round before', x + w / 2, 190, 16, '#94a3b8', 'center', '600'); return; }
          const gap = i === 0 ? 106 : i === 1 ? 212 : 0, y0 = i === 0 ? 166 : i === 1 ? 218 : 300;
          R.ties.forEach((t, k) => {
            const y = y0 + k * gap, mine = t.h === me || t.a === me;
            g.fillStyle = mine ? 'rgba(253,224,71,0.2)' : 'rgba(255,255,255,0.07)'; round(g, x, y, w, 92, 12); g.fill();
            for (const [id, yy, gls] of [[t.h, y + 24, t.hg], [t.a, y + 66, t.ag]]) {
              const T = teamById(id), won = t.winner === id;
              badge(T, x + 10, yy - 16, 32);
              textFit(T.name, x + 50, yy, w - 110, 17, t.winner && !won ? '#94a3b8' : '#fff', 'left', won ? '900' : '600');
              if (t.winner) text(String(gls), x + w - 16, yy, 20, '#fff', 'right', '900');
            }
            if (t.pens) text(`(${t.pens[0]}–${t.pens[1]} pens)`, x + w - 46, y + 46, 13, '#facc15', 'right', '700');
          });
        });
      }
      backTo('hub');
    }
    // ---------- SQUAD: every player's rating (0.5) ----------
    if (this.screen === 'squad' && C) {
      const opp = this.squadTab === 'opp' && C.oppSquad, S = opp ? C.oppSquad : C.squad;
      textFit(S.team.name, 56, 58, 520, 44, '#fff', 'left', '900');
      textFit(`${S.manager ? `Manager: ${S.manager} · ` : ''}${S.shape} · Team ${S.strength} · avg ${Math.round(S.players.reduce((a, p) => a + p.rating, 0) / 11)}`, 58, 100, 480, 22, '#93c5fd', 'left', '600');
      badge(S.team, 548, 20, 96);
      btn('Your team', CW - 56 - 330, 24, 160, 60, () => { this.squadTab = 'mine'; this.draw(); }, { selected: !opp, size: 22 });
      if (C.oppSquad) btn(`v ${C.oppSquad.team.short}`, CW - 56 - 160, 24, 160, 60, () => { this.squadTab = 'opp'; this.draw(); }, { selected: !!opp, size: 22 });
      const LC = { GK: '#ca8a04', LB: '#2563eb', CB: '#2563eb', RB: '#2563eb', LWB: '#2563eb', RWB: '#2563eb', CM: '#16a34a', CDM: '#16a34a', CAM: '#16a34a', LM: '#16a34a', RM: '#16a34a', LW: '#dc2626', ST: '#dc2626', RW: '#dc2626' };
      const rc = (r) => (r >= 85 ? '#facc15' : r >= 75 ? '#22c55e' : r >= 65 ? '#60a5fa' : '#94a3b8');
      text('#', 92, 140, 18, '#93c5fd', 'right', '700'); text('Pos', 140, 140, 18, '#93c5fd', 'center', '700'); text('Player', 190, 140, 18, '#93c5fd', 'left', '700'); text('Rating', CW - 76, 140, 18, '#93c5fd', 'right', '700');
      S.players.forEach((p, i) => {
        const y = 156 + i * 39;
        if (p.you) { g.fillStyle = 'rgba(253,224,71,0.22)'; round(g, 44, y, CW - 88, 36, 10); g.fill(); }
        else if (i % 2) { g.fillStyle = 'rgba(255,255,255,0.05)'; round(g, 44, y, CW - 88, 36, 10); g.fill(); }
        text(String(p.num), 92, y + 19, 20, '#fff', 'right', '800');
        g.fillStyle = LC[p.pos] || '#475569'; round(g, 112, y + 6, 56, 24, 8); g.fill();
        text(p.pos, 140, y + 19, 16, '#fff', 'center', '800');
        text(p.you ? `${p.name} (YOU)` : p.name, 190, y + 19, 22, p.you ? '#fde047' : '#fff', 'left', p.you ? '900' : '600');
        if (p.star) text('★ STAR PLAYER', 470, y + 19, 16, '#facc15', 'left', '800');
        else if (p.out) textFit(`+ in for ${p.out.name} (injured)`, 430, y + 19, 200, 15, '#fca5a5', 'left', '700');   // (0.8) a reserve
        else if (p.you && !opp && C.body && C.body.injured) text('+ INJURED', 470, y + 19, 16, '#fca5a5', 'left', '900');
        // rating bar + number
        g.fillStyle = 'rgba(255,255,255,0.1)'; round(g, 640, y + 12, 220, 12, 6); g.fill();
        g.fillStyle = rc(p.rating); round(g, 640, y + 12, 220 * Math.max(0.05, (p.rating - 40) / 59), 12, 6); g.fill();
        g.fillStyle = rc(p.rating); round(g, CW - 136, y + 3, 60, 30, 8); g.fill();
        text(String(p.rating), CW - 106, y + 19, 22, '#0b1220', 'center', '900');
      });
      backTo('hub');
    }
    // ---------- YOUR STADIUM (0.5): grows after good seasons, shrinks after bad ones ----------
    if (this.screen === 'ground' && C) {
      const G0 = C.ground, ladder = [['tiny', 'Tiny', 1], ['compact', 'Compact', 1.5], ['small', 'Small', 2], ['mid', 'Medium', 3], ['big', 'Big', 4], ['elite', 'Super', 5]];
      title('Your stadium', G0.name);
      drawStars(g, G0.stars, 66, 196, 17);
      text(G0.info, 310, 198, 24, '#fff', 'left', '700');
      // the 6 sizes, yours lit up
      ladder.forEach(([id, name, stars], i) => {
        const x = 56 + i * 152, y = 236, on = id === G0.tier;
        g.fillStyle = on ? 'rgba(250,204,21,0.25)' : 'rgba(255,255,255,0.07)'; round(g, x, y, 140, 76, 12); g.fill();
        if (on) { g.strokeStyle = '#facc15'; g.lineWidth = 3; round(g, x, y, 140, 76, 12); g.stroke(); }
        text(name, x + 70, y + 26, 20, on ? '#fde047' : '#cbd5e1', 'center', '800');
        drawStars(g, stars, x + 18, y + 54, 8);
      });
      // the meter: -3 (shrinks) … +3 (grows)
      const mx = 120, mw = CW - 240, my = 372, m = G0.meter;
      text('SHRINKS', mx - 10, my - 18, 16, '#fca5a5', 'left', '900'); text('GROWS', mx + mw + 10, my - 18, 16, '#86efac', 'right', '900');
      for (let k = 0; k < 6; k++) { g.fillStyle = k < 3 ? `rgba(239,68,68,${0.25 + (2 - k) * 0.15})` : `rgba(34,197,94,${0.25 + (k - 3) * 0.15})`; g.fillRect(mx + (k * mw) / 6 + 2, my, mw / 6 - 4, 20); }
      const px = mx + ((m + 3) / 6) * mw;
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(px, my - 4); g.lineTo(px - 10, my - 18); g.lineTo(px + 10, my - 18); g.closePath(); g.fill();
      g.fillRect(px - 2, my - 4, 4, 28);
      text(`Stadium points: ${m > 0 ? '+' : ''}${m}`, CW / 2, my + 52, 24, '#fff', 'center', '800');
      text(G0.tier === 'elite' && m >= 0 ? 'It is already the biggest size there is!' : G0.tier === 'tiny' && m <= 0 ? 'It can\'t get any smaller.' : m >= 0 ? `${3 - m} more point${3 - m === 1 ? '' : 's'} and it grows a size!` : `Lose ${3 + m} more point${3 + m === 1 ? '' : 's'} and it shrinks a size.`,
        CW / 2, my + 86, 22, m >= 0 ? '#86efac' : '#fca5a5', 'center', '700');
      if (C.week >= 1) text(`If the season ended now: ${G0.ifNow > 0 ? '+' : ''}${G0.ifNow} (you are ${ord(C.position)})`, CW / 2, my + 120, 20, '#93c5fd', 'center', '600');
      text('Points at the end of each season:', 58, 546, 20, '#facc15', 'left', '800');
      text('Champions +3 · Top 4 +2 · Top 8 +1 · 9th–14th 0 · 15th–17th −1 · Bottom 3 −2 · Win the cup +1', 58, 576, 18, '#e0e7ff', 'left', '600');
      backTo('hub');
    }

    // ---------- TRANSFER MARKET (0.5) ----------
    if (this.screen === 'transfers' && C) {
      const M = C.market, W = C.window, divName = (d) => divById(d).name;
      text('TRANSFER MARKET', 56, 50, 40, '#fff', 'left', '900');
      text(W ? (W.kind === 'january' ? `January window · ${W.left} gameweek${W.left === 1 ? '' : 's'} left` : `Summer window · pick your club for season ${C.season + 1}`) : 'The window is closed', 58, 92, 22, W ? '#86efac' : '#fca5a5', 'left', '700');
      badge(C.club, CW - 56 - 64, 22, 64);
      text(`You: ${C.overall} overall · ${C.posName}`, CW - 56 - 76, 48, 20, '#e0e7ff', 'right', '700');
      text(C.clubName, CW - 56 - 76, 76, 20, '#93c5fd', 'right', '600');
      const panel = (y, h) => { g.fillStyle = 'rgba(255,255,255,0.07)'; round(g, 56, y, CW - 112, h, 18); g.fill(); };
      if (!W || !M) {
        panel(130, 250);
        text('Clubs can only sign you in a transfer window:', 90, 180, 26, '#fff', 'left', '800');
        text('• JANUARY: after Gameweek 19 (open for 3 gameweeks)', 90, 232, 24, '#e0e7ff');
        text('• SUMMER: when the season is over', 90, 274, 24, '#e0e7ff');
        text('3 clubs make you an offer: one from your country and two from abroad.', 90, 330, 22, '#93c5fd');
        text('Play well (goals, assists, upgrades) and bigger clubs come in for you!', 90, 360, 22, '#93c5fd');
        const moves = C.transfers.slice(-3).reverse();
        if (moves.length) {
          text('Your moves', 90, 420, 24, '#facc15', 'left', '900');
          moves.forEach((mv, i) => { const f = teamById(mv.from), t = teamById(mv.to); text(`Season ${mv.season}: ${f.name}  ➜  ${t.name}`, 90, 458 + i * 34, 22, '#e0e7ff'); });
        }
      } else if (M.signed || M.closed) {
        panel(130, 320);
        const t = M.signed;
        if (t) {
          badge(t, CW / 2 - 90, 150, 180);
          text('DONE DEAL!', CW / 2, 372, 44, '#facc15', 'center', '900');
          text(M.kind === 'summer' ? `You join ${t.name} when season ${C.season + 1} starts` : `You play for ${t.name} now · ${divName(C.div)}`, CW / 2, 420, 26, '#fff', 'center', '700');
        } else {
          badge(C.club, CW / 2 - 70, 160, 140);
          text(`You are staying at ${C.clubName}`, CW / 2, 350, 32, '#fff', 'center', '900');
          text('New offers come in the next window', CW / 2, 396, 22, '#93c5fd', 'center', '600');
        }
      } else {
        text('These clubs want to sign you:', 56, 136, 24, '#fff', 'left', '800');
        M.offers.forEach((o, i) => {
          const w = 296, x = 56 + i * (w + 16), y = 156, h = 420, t = o.team;
          g.fillStyle = isTopDiv(o.div) ? 'rgba(250,204,21,0.12)' : 'rgba(96,165,250,0.12)'; round(g, x, y, w, h, 18); g.fill();
          badge(t, x + w / 2 - 55, y + 10, 110);
          textFit(t.name, x + w / 2, y + 146, w - 24, 26, '#fff', 'center', '900');
          text(divName(o.div), x + w / 2, y + 178, 20, isTopDiv(o.div) ? '#facc15' : '#93c5fd', 'center', '800');
          text(countryOfDiv(o.div).name + (M.kind === 'summer' ? ' · next season' : ''), x + w / 2, y + 200, 16, '#cbd5e1', 'center', '600');
          text('★'.repeat(o.stars) + '☆'.repeat(Math.max(0, 5 - o.stars)), x + w / 2, y + 228, 24, '#facc15', 'center', '700');
          text(`Team rating ${o.strength}`, x + w / 2, y + 258, 20, '#e0e7ff', 'center', '700');
          textFit(o.style, x + w / 2, y + 284, w - 24, 18, '#93c5fd', 'center', '600');
          // why they want you (two lines)
          g.font = '600 17px sans-serif';
          const words = o.why.split(' '), lines = [''];
          for (const wd of words) { const tt = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + wd : wd; if (g.measureText(tt).width > w - 30 && lines.length < 2) lines.push(wd); else lines[lines.length - 1] = tt; }
          lines.forEach((ln, k) => textFit(ln, x + w / 2, y + 314 + k * 21, w - 24, 17, '#e2e8f0', 'center', '600'));
          btn('Sign', x + 24, y + h - 54 - 14, w - 48, 54, () => { this.offerPick = t.id; this.go('signconfirm'); }, { primary: true, size: 28 });
        });
        btn(`Stay at ${C.club.short}`, CW - 56 - 300, CH - 104, 300, 72, () => { A.stayPut(); this.draw(); }, { size: 26 });
      }
      backTo('hub');
    }
    // ---------- (0.9) CONTRACT: your deal + offers (sign / ask for more / no thanks) ----------
    if (this.screen === 'contract' && C) {
      const CT = C.contract, O = C.contractOffer, money = (w) => '£' + Number(w).toLocaleString('en-GB');
      title('Contract', C.clubName);
      badge(C.club, CW - 56 - 120, 26, 110);
      g.fillStyle = 'rgba(255,255,255,0.08)'; round(g, 56, 166, CW - 112, 124, 18); g.fill();
      text('YOUR CONTRACT', 80, 196, 18, '#93c5fd', 'left', '800');
      if (CT) {
        text(`${money(CT.wage)} a week`, 80, 240, 40, '#fff', 'left', '900');
        text(`${CT.years} season${CT.years === 1 ? '' : 's'} left · signed in season ${CT.season}`, 80, 274, 21, '#cbd5e1', 'left', '600');
      }
      text(C.form != null ? `Form: ${C.form.toFixed(1)}` : 'Form: –', CW - 80, 232, 30, C.form >= 7.3 ? '#4ade80' : C.form != null && C.form < 6.3 ? '#fca5a5' : '#fff', 'right', '900');
      text('average rating, last 5 games', CW - 80, 262, 17, '#93c5fd', 'right', '600');
      if (C.contractNote) text(C.contractNote, CW / 2, 314, 19, '#fde047', 'center', '700');
      if (O) {
        g.fillStyle = 'rgba(250,204,21,0.16)'; round(g, 56, 322, CW - 112, 136, 18); g.fill();
        text(`NEW OFFER from ${C.club.name}`, 80, 350, 20, '#facc15', 'left', '900');
        text(`${O.years} seasons · ${money(O.wage)} a week`, 80, 396, 38, '#fff', 'left', '900');
        text(`+${O.bonus} coins signing bonus · ${O.why}`, 80, 434, 20, '#fde68a', 'left', '700');
        if (this.cMsg) text(this.cMsg, CW / 2, 480, 21, this.cMsgOk ? '#86efac' : '#fca5a5', 'center', '800');
        btn('No thanks', 56, 502, 230, 76, () => { A.contractDecline(); this.cMsg = ''; this.go('hub'); }, { size: 26 });
        btn(O.asked ? 'Asked already' : 'Ask for more', CW / 2 - 150, 502, 300, 76, () => {
          if (O.asked) return;
          const r = A.contractAsk();
          this.cMsg = r === 'better' ? 'They said YES! A better offer is on the table.' : r === 'firm' ? '"That\'s our best offer." Take it or leave it.' : r === 'walked' ? 'They said no and walked away. Play well and they\'ll come back.' : '';
          this.cMsgOk = r === 'better'; this.draw();
        }, { size: 26, sub: O.asked ? '' : 'Good form = better chance' });
        btn('Sign it!', CW - 56 - 260, 502, 260, 76, () => { A.contractSign(); this.cMsg = ''; this.go('hub'); }, { primary: true, size: 30 });
      } else {
        if (this.cMsg) text(this.cMsg, CW / 2, 360, 22, this.cMsgOk ? '#86efac' : '#fca5a5', 'center', '800');
        text('Play well and your club will offer you a better contract.', CW / 2, 410, 24, '#fff', 'center', '800');
        text('Good form (match ratings), goals and upgrades all help.', CW / 2, 446, 20, '#93c5fd', 'center', '600');
        text('Bigger clubs make offers in the transfer windows (Transfers).', CW / 2, 476, 20, '#93c5fd', 'center', '600');
      }
      backTo('hub');
    }
    if (this.screen === 'signconfirm' && C) {
      const t = teamById(this.offerPick), M = C.market;
      if (!t || !M) { this.go('transfers'); return; }
      title(`Sign for ${t.name}?`, M.kind === 'summer' ? `You join them when season ${C.season + 1} starts` : 'You play for them from your next match');
      badge(C.club, 200, 200, 170); badge(t, CW - 370, 200, 170);
      text('➜', CW / 2, 290, 90, '#facc15', 'center', '900');
      text(C.club.name, 285, 400, 22, '#cbd5e1', 'center', '700'); text(t.name, CW - 285, 400, 22, '#fff', 'center', '800');
      { const of = M.offers.find((o) => o.id === t.id); if (of && of.wage) text(`Contract: ${of.years} seasons · £${of.wage.toLocaleString('en-GB')} a week · +${of.bonus} coins`, CW / 2, 436, 21, '#fde68a', 'center', '800'); }   // (0.9)
      btn('Yes, sign!', CW - 56 - 400, 460, 400, 100, () => { A.signFor(t.id); this.go('transfers'); }, { primary: true, size: 34 });
      btn('No', 56, 460, 300, 100, () => this.go('transfers'), { size: 32 });
    }
    if (this.screen === 'resetconfirm') {
      title('Start a new career?', 'Your current career will be deleted');
      btn('Yes, delete it', 56, 220, 440, 112, () => A.resetCareer());
      btn('No, keep it', CW - 56 - 440, 220, 440, 112, () => this.go('hub'), { primary: true });
    }

    // ---------- league table ----------
    if (this.screen === 'table' && C) {
      const td = this.tableDiv || C.div, T = C.tables[td], dn = divById(td).name, top = isTopDiv(td), tc = countryOfDiv(td);
      text(dn, 56, 40, 32, '#fff', 'left', '900');
      text(`${tc.name} · Season ${C.season}`, 58, 70, 18, '#facc15', 'left', '700');
      text(top ? `Top = champions · bottom ${C.upDown} go down` : `Top ${C.upDown} go up · they swap with the ${divById(tc.divs[0]).short}'s bottom ${C.upDown}`, 58, 94, 16, '#93c5fd', 'left', '500');
      leaguePicker(td, (d) => { this.tableDiv = d; this.draw(); });
      const cols = [['P', 640], ['W', 690], ['D', 740], ['L', 790], ['GD', 860], ['Pts', 950]];
      cols.forEach(([h, x]) => text(h, x, 120, 18, '#93c5fd', 'right', '700'));
      T.forEach((r, i) => {
        const y = 131 + i * 23, me = r.team.id === C.club.id;
        if (me) { g.fillStyle = 'rgba(253,224,71,0.25)'; g.fillRect(40, y - 2, CW - 80, 23); }
        if ((top && i === 0) || (!top && i < C.upDown)) { g.fillStyle = 'rgba(34,197,94,0.7)'; g.fillRect(40, y - 2, 8, 23); }
        if (top && i >= T.length - C.upDown) { g.fillStyle = 'rgba(239,68,68,0.7)'; g.fillRect(40, y - 2, 8, 23); }
        text(String(i + 1), 84, y + 10, 18, '#fff', 'right', '700');
        badge(r.team, 94, y - 2, 25);
        text(r.team.name, 128, y + 10, 18, me ? '#fde047' : '#fff', 'left', me ? '800' : '500');
        [r.p, r.w, r.d, r.l, (r.gd > 0 ? '+' : '') + r.gd, r.pts].forEach((v, k) => text(String(v), cols[k][1], y + 10, 18, k === 5 ? '#fff' : '#cbd5e1', 'right', k === 5 ? '800' : '500'));
      });
      if (td !== C.div) btn('Your league ›', CW - 56 - 300, CH - 96, 300, 64, () => { this.tableDiv = C.div; this.draw(); }, { size: 24 });
      backTo('hub');
    }

    // ---------- fixtures & results ----------
    if (this.screen === 'fixtures' && C) {
      const pg = this.page || 0;
      text(`Fixtures & results · GW ${pg * 10 + 1}–${Math.min(38, pg * 10 + 10)}`, 56, 50, 32, '#fff', 'left', '900');
      C.fixtures.slice(pg * 10, pg * 10 + 10).forEach((f, i) => {
        const y = 96 + i * 46, gw = pg * 10 + i + 1;
        if (gw === C.week + 1) { g.fillStyle = 'rgba(253,224,71,0.2)'; g.fillRect(40, y - 4, CW - 80, 42); }
        text(`GW${gw}`, 60, y + 17, 20, '#93c5fd', 'left', '700');
        text(f.isHome ? 'H' : 'A', 150, y + 17, 20, '#93c5fd', 'left', '700');
        badge(f.opponent, 186, y, 34);
        text(f.opponent.name, 232, y + 17, 22, '#fff', 'left', '600');
        if (f.derby) text('DERBY', 700, y + 17, 17, '#f97316', 'right', '900');   // (5.0)
        if (f.result) {
          const col = f.result.outcome === 'W' ? '#22c55e' : f.result.outcome === 'L' ? '#ef4444' : '#e5e7eb';
          text(`${f.result.mine} – ${f.result.theirs}`, 800, y + 17, 24, '#fff', 'right', '800');
          g.fillStyle = col; round(g, 820, y + 4, 34, 28, 6); g.fill();
          text(f.result.outcome, 837, y + 18, 18, '#0a1f5c', 'center', '900');
        } else text('–', 800, y + 17, 24, '#64748b', 'right', '800');
      });
      if (pg > 0) btn('‹ Prev', CW - 56 - 420, CH - 104, 200, 72, () => { this.page = pg - 1; this.draw(); }, { size: 26 });
      if (pg < 3) btn('Next ›', CW - 56 - 200, CH - 104, 200, 72, () => { this.page = pg + 1; this.draw(); }, { size: 26 });
      backTo('hub');
    }

    // ---------- upgrades ----------
    if (this.screen === 'upgrade' && C) {
      title('Upgrade stats', `${C.points} point${C.points === 1 ? '' : 's'} to spend · ${C.overall} overall (${C.posName})`);
      ATTRS.forEach((a, i) => {
        const y = 158 + i * 66, v = C.attrs[a.id];
        text(a.name, 58, y + 20, 28, '#fff', 'left', '800');
        text(a.what, 58, y + 50, 18, '#93c5fd', 'left', '400');
        g.fillStyle = 'rgba(255,255,255,0.12)'; round(g, 380, y + 14, 420, 22, 11); g.fill();
        g.fillStyle = v >= 85 ? '#22c55e' : v >= 70 ? '#facc15' : '#60a5fa'; round(g, 380, y + 14, Math.max(22, 420 * v / 99), 22, 11); g.fill();
        text(String(v), 840, y + 26, 30, '#fff', 'right', '900');
        btn('+', 870, y + 2, 96, 56, () => A.upgrade(a.id), { size: 40, primary: C.points > 0 && v < 99 });
      });
      textFit('Earn: +1 a goal · +1 an assist · clean sheet: +3 defenders, +5 goalkeepers', 280, CH - 68, CW - 300, 17, '#93c5fd', 'left', '400');
      backTo('hub');
    }

    // ---------- FC Cup ----------
    if (this.screen === 'cup' && C) {
      title(C.cupName, !C.cup && C.cupNext ? `New country! You play in the ${C.cupName} from next season` : !C.cup ? `Top 8 of the ${divById(C.country.divs[0]).short} + top 8 of the ${divById(C.country.divs[1]).short} · drawn after gameweek 2`
        : C.cup.winner ? `Winners: ${teamName(C.cup.winner)}` : C.inCup ? `You're in the ${C.cup.rounds[C.cup.round].name}!` : 'Knockout cup · surprises happen');
      if (C.cup) {
        const R = C.cup.rounds;
        const cr = Math.min(this.cupRound ?? C.cup.round, R.length - 1);
        R.forEach((r, i) => btn(r.name, 56 + i * 232, 172, 216, 56, () => { this.cupRound = i; this.draw(); }, { selected: i === cr, size: 22 }));
        const ties = R[cr].ties;
        text(ties.length ? `Gameweek ${R[cr].week}${R[cr].name === 'Final' ? ` · ${C.cupFinal}` : ''}` : `Gameweek ${R[cr].week} · drawn when the round before is finished`, 58, 254, 20, '#93c5fd', 'left', '600');
        ties.forEach((t, i) => {
          const y = 272 + i * 41, mine = t.h === C.club.id || t.a === C.club.id;
          if (mine) { g.fillStyle = 'rgba(253,224,71,0.22)'; g.fillRect(40, y - 1, CW - 80, 40); }
          const H = teamObj(t.h), Aw = teamObj(t.a);
          badge(H, 300 - 40, y - 1, 39); text(H.name, 300 - 48, y + 18, 19, t.winner === t.h ? '#fff' : '#cbd5e1', 'right', t.winner === t.h ? '800' : '500');
          badge(Aw, 724 + 2, y - 1, 39); text(Aw.name, 724 + 48, y + 18, 19, t.winner === t.a ? '#fff' : '#cbd5e1', 'left', t.winner === t.a ? '800' : '500');
          text(t.winner ? `${t.hg} – ${t.ag}` : 'v', CW / 2, y + 18, 22, '#fff', 'center', '900');
          if (t.pens) text(`(${t.pens[0]}–${t.pens[1]} pens)`, CW / 2 + 70, y + 18, 15, '#facc15', 'left', '700');
        });
      }
      backTo('hub');
    }

    // ---------- full time ----------
    if (this.screen === 'fulltime' && st.fulltime) {
      const F = st.fulltime;
      text('FULL TIME', CW / 2, 52, 40, '#facc15', 'center', '900');
      badge(F.home, 105, 80, 150); badge(F.away, CW - 255, 80, 150);
      text(`${F.hg} – ${F.ag}`, CW / 2, 160, 96, '#fff', 'center', '900');
      text(F.home.name, 185, 248, 22, '#fff', 'center', '700'); text(F.away.name, CW - 185, 248, 22, '#fff', 'center', '700');
      const col = F.outcome === 'W' ? '#22c55e' : F.outcome === 'L' ? '#ef4444' : '#e5e7eb';
      if (F.cup && F.cup.knockout === false) {   // Elite Cup group game
        text(`${F.cup.name} · ${F.cup.round}`, CW / 2, 86, 22, '#d8b4fe', 'center', '800');
        text(F.outcome === 'W' ? 'WIN' : F.outcome === 'L' ? 'LOSS' : 'DRAW', CW / 2, 250, 30, col, 'center', '900');
      } else if (F.cup) {
        const pens = F.cup.pens ? ` (${F.cup.pens[0]}–${F.cup.pens[1]} on penalties)` : '';
        const cn = F.cup.name || (C && C.cupName) || 'FC Cup';
        const msg = F.cup.won ? (F.cup.final ? `${cn.toUpperCase()} WINNERS!` : `THROUGH!${pens}`) : `Knocked out${pens}`;
        text(`${cn} · ${F.cup.round}`, CW / 2, 86, 22, '#facc15', 'center', '800');
        text(msg, CW / 2, 250, 30, F.cup.won ? '#22c55e' : '#ef4444', 'center', '900');
      } else text(F.outcome === 'W' ? 'WIN' : F.outcome === 'L' ? 'LOSS' : 'DRAW', CW / 2, 250, 30, col, 'center', '900');
      g.fillStyle = 'rgba(255,255,255,0.08)'; round(g, 56, 290, CW - 112, 170, 18); g.fill();
      const Bf = F.body;
      if (F.skipped) {   // (0.8) you were injured: the team played without you
        text('You missed this match', 90, 330, 32, '#fca5a5', 'left', '900');
        text(Bf && Bf.injury ? `Injured: ${Bf.injury.name}` : 'Injured', 90, 378, 26, '#e0e7ff', 'left', '600');
        text(Bf && Bf.out ? `Back in ${Bf.days} day${Bf.days === 1 ? '' : 's'} · see the physio!` : 'You are FIT for the next match!', 90, 424, 26, Bf && Bf.out ? '#fde68a' : '#86efac', 'left', '800');
      } else {
        text(`Your rating: ${F.rating.toFixed(1)}`, 90, 330, 32, '#fff', 'left', '900');
        text(`Goals ${F.goals} · Assists ${F.assists}${F.clean ? ' · Clean sheet' : ''}`, 90, 378, 26, '#e0e7ff', 'left', '600');
        text(`+${F.earned} upgrade points${F.coins ? `  ·  +${F.coins} coins` : ''}`, 90, 424, 28, '#facc15', 'left', '800');
        if (F.press) {   // (0.8) your press conference promise
          const Pr = F.press, nm = (k) => (C && C.promises ? C.promises[k] : k).toLowerCase();
          if (Pr.kept.length && Pr.broken.length) textFit(`Promises: ${Pr.kept.map(nm).join(', ')} ✓ · ${Pr.broken.map(nm).join(', ')} ✗ · +${Pr.points} points`, 90, 464, 560, 22, '#fde68a', 'left', '800');
          else if (Pr.kept.length) textFit(`Promise kept: ${Pr.kept.map(nm).join(', ')} ✓  +${Pr.points} points · fans +${Pr.fans}`, 90, 464, 560, 22, '#86efac', 'left', '800');
          else textFit(`Promise broken: ${Pr.broken.map(nm).join(', ')} · fans ${Pr.fans}`, 90, 464, 560, 22, '#fca5a5', 'left', '800');
        }
      }
      text(`League position: ${ord(F.position)}`, CW - 90, 330, 28, '#fff', 'right', '800');
      if (Bf) {
        const fc = Bf.fit >= 80 ? '#86efac' : Bf.fit >= 60 ? '#fde047' : '#fca5a5';
        text(`Fitness ${Bf.fit}%`, CW - 90, 378, 24, fc, 'right', '800');
        if (Bf.injury && !F.skipped) text(Bf.cameOff ? `Came off hurt (${Bf.cameOff}')` : `INJURED: ${Bf.injury.name}`, CW - 90, 414, 21, '#fca5a5', 'right', '800');
        if (Bf.injury && !F.skipped) text(Bf.out ? `Out for ${Bf.days} days` : 'Fit for the next match', CW - 90, 442, 19, '#fde68a', 'right', '700');
        else if (Bf.mates && !F.skipped) text(`${Bf.mates} team-mate${Bf.mates === 1 ? '' : 's'} injured`, CW - 90, 420, 20, '#fdba74', 'right', '700');
      }
      const TR = F.trophy && !F.trophy.done ? F.trophy : null;
      if (TR) {   // you won something: CHAMPIONS / FC CUP WINNERS / PROMOTED
        g.fillStyle = 'rgba(250,204,21,0.2)'; round(g, 56, 470, CW - 112, 110, 18); g.fill();
        text(TR.kind === 'promoted' ? 'PROMOTED!' : TR.kind === 'cup' ? `${TR.label.toUpperCase()} WINNERS!` : 'CHAMPIONS!', 90, 512, 40, '#facc15', 'left', '900');
        text(TR.kind === 'promoted' ? 'Go and celebrate with the fans' : `Go and lift the ${TR.label} trophy`, 92, 554, 22, '#fff', 'left', '600');
        btn(TR.kind === 'promoted' ? 'Celebrate!' : 'Lift the trophy!', CW - 56 - 360, 484, 330, 82, () => A.liftTrophy(), { primary: true, size: 32 });
      }
      btn('Continue', CW - 56 - 300, CH - 104, 300, 72, () => this.go('hub'), { primary: !TR, size: 30 });
      if (st.replayOK) btn('Watch replay', CW / 2 - 150, CH - 104, 300, 72, () => A.watchReplay(), { size: 28 });   // (2.0) the whole match again
      if (F.body && (F.body.out || F.body.fit < 70)) btn('Medical room', 56, CH - 104, 300, 72, () => A.medical(), { size: 28, sub: F.body.out ? 'See the physio' : 'Get your fitness back' });
      else btn('Upgrade stats', 56, CH - 104, 300, 72, () => this.go('upgrade'), { size: 28 });
    }

    if (this.screen === 'maps') {
      const P = this.pickFor === 'practice', pm = this.pmap || 'stadium';
      title(P ? 'Make a practice' : 'Maps', P ? 'Pick the map · other players join you there' : 'Choose where to play');
      const bw = 440, bh = 92;
      const list = P ? [{ id: 'practice', name: 'Practice Cage', desc: 'Walled cage · the ball never goes out' }, ...st.maps] : st.maps;
      list.forEach((m, i) => {
        const x = 56 + (i % 2) * (bw + 32), y = 176 + Math.floor(i / 2) * (bh + 14);
        btn(m.name, x, y, bw, bh, () => { if (P) this.pmap = m.id; else A.setMap(m.id); this.draw(); }, { selected: P ? m.id === pm : m.id === st.mapId, sub: m.desc, size: 30 });
      });
      {
        const i = list.length, x = 56 + (i % 2) * (bw + 32), y = 176 + Math.floor(i / 2) * (bh + 14);
        btn('Club stadiums', x, y, bw, bh, () => this.go('stadiums'), { primary: true, selected: (P ? pm : st.mapId).startsWith('home:'), sub: P && pm.startsWith('home:') ? st.mapLabel(pm) : '200 grounds · 5 countries', size: 30 });
      }
      if (P) {
        btn('Make practice', CW - 56 - 300, CH - 104, 300, 72, () => A.makePractice(pm), { primary: true, size: 30 });
        btn('‹ Back', 56, CH - 104, 200, 72, () => { A.browsePractice(); this.go('practice'); }, { size: 30 });
      } else {
        btn('Play here', CW - 56 - 300, CH - 104, 300, 72, () => A.freePlay(), { primary: true, size: 30 });
        back();
      }
    }

    if (this.screen === 'stadiums') {
      const P = this.pickFor === 'practice';
      title('Club stadiums', P ? 'Pick a ground for your practice' : 'Every club\'s home ground');
      const sdiv = this.stadDiv || 1;
      leaguePicker(sdiv, (d) => { this.stadDiv = d; this.draw(); });
      st.teams.filter((t) => t.div === sdiv).forEach((t, i) => {
        const x = 40 + (i % 5) * 190, y = 164 + Math.floor(i / 5) * 104;
        const hovered = this.items.length === this.hover;
        btn('', x, y, 176, 96, () => { if (P) this.pmap = 'home:' + t.id; else A.setVenue(t.id); this.draw(); }, { size: 1, selected: (P ? this.pmap : st.mapId) === 'home:' + t.id });
        badge(t, x + 4, y + 4, 72);
        const words = t.name.split(' ');
        const l1 = words.slice(0, Math.ceil(words.length / 2)).join(' '), l2 = words.slice(Math.ceil(words.length / 2)).join(' ');
        textFit(l1, x + 80, y + 26, 92, 16, hovered ? '#fff' : '#e0e7ff');
        textFit(l2, x + 80, y + 48, 92, 16, hovered ? '#fff' : '#e0e7ff');
        drawStars(g, stadiumStars(t), x + 88, y + 76, 8);
      });
      if (P) btn('Make practice', CW - 56 - 300, CH - 104, 300, 72, () => A.makePractice(this.pmap || 'stadium'), { primary: true, size: 30 });
      else btn('Play here', CW - 56 - 300, CH - 104, 300, 72, () => A.freePlay(), { primary: true, size: 30 });
      backTo('maps');
    }

    if (this.screen === 'locker') {
      title('Locker', 'Your boots, balls, hats and gloves · swipe sideways to see them all');
      const X0 = 80, XW = CW - 160;
      const rowLabel = (t, y) => { g.fillStyle = '#bfdbfe'; g.font = '800 22px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(t, X0, y); };
      // boots: the free colours + Store boots you own
      const boots = [...BOOT_COLOURS.map(([n, c], i) => ({ kind: 'colour', i, name: n, d: { upper: c, accent: 0xffffff, panel: new THREE.Color(c).multiplyScalar(0.6).getHex(), plate: 0x0f172a } })),
        ...st.shopBoots.filter((b) => st.owned.boots.includes(b.id)).map((b) => ({ kind: 'design', id: b.id, name: b.name, d: b }))];
      rowLabel(`BOOTS  ${boots.length}`, 172);
      // (1.0) BOOT SHAPE: Classic · Knit · Flow (free for everyone — only the look changes)
      const ownShape = st.bootDesign && st.shopBoots.find((b) => b.id === st.bootDesign && b.shape);   // (2.0) a boot with its own shape (Crimson Edge)
      if (ownShape) text(`${ownShape.name} has its own special shape`, CW - 80, 172, 18, '#fca5a5', 'right', '800');
      else {
      text('SHAPE', CW - 80 - 4 * 108 - 10, 172, 17, '#93c5fd', 'right', '900');   // (2.0) + Blaze
      [['classic', 'Classic'], ['knit', 'Knit'], ['flow', 'Flow'], ['blaze', 'Blaze']].forEach(([id, nm], i) => {
        btn(nm, CW - 80 - (4 - i) * 108 + 4, 156, 100, 32, () => { A.setBootShape(id); this.draw(); }, { size: 18, pill: true, selected: (st.bootShape || 'classic') === id, primary: (st.bootShape || 'classic') === id });
      });
      }
      carousel('lk_boots', X0, 188, XW, 112, boots.length, 150, 12, (i, x, y, w, h, o) => {
        const b = boots[i], using = b.kind === 'colour' ? (!st.bootDesign && st.boot === b.i) : st.bootDesign === b.id;
        btn('', x, y, w, h, () => { if (b.kind === 'colour') A.setBoot(b.i); else A.equipBoot(b.id); this.draw(); }, { size: 1, selected: using, ...o });
        drawBootIcon(g, b.d, x + w / 2, y + 48, 110);
        textFit(b.name, x + w / 2, y + 82, w - 16, 18, '#fff', 'center', '800');
        if (using) text('IN USE', x + w / 2, y + 99, 13, ACCENT, 'center', '900');
      });
      const balls = st.balls;
      rowLabel(`BALLS  ${balls.length}`, 330);
      carousel('lk_balls', X0, 346, XW, 112, balls.length, 150, 12, (i, x, y, w, h, o) => {
        const b = balls[i], using = st.ball === b.id;
        btn('', x, y, w, h, () => { A.setBall(b.id); this.draw(); }, { size: 1, selected: using, ...o });
        drawBallIcon(g, b, x + w / 2, y + 40, 28);
        textFit(b.name, x + w / 2, y + 82, w - 16, 18, '#fff', 'center', '800');
        if (using) text('IN USE', x + w / 2, y + 99, 13, ACCENT, 'center', '900');
      });
      const hats = [{ id: null, name: 'No hat' }, ...st.shopHats.filter((hh) => st.owned.hats.includes(hh.id))];
      // (2.0) hats on the left, keeper GLOVES on the right (gloves used to be only in the Store)
      const HW = Math.floor((XW - 104) / 2), GX = X0 + HW + 104;   // (room between them for both scroll arrows)
      rowLabel(`HATS  ${hats.length - 1}`, 488);
      carousel('lk_hats', X0, 504, HW, 92, hats.length, 130, 12, (i, x, y, w, h, o) => {
        const hh = hats[i], using = (st.hat || null) === hh.id;
        btn('', x, y, w, h, () => { A.equipHat(hh.id); this.draw(); }, { size: 1, selected: using, ...o });
        if (hh.id) drawHatIcon(g, hh.id, x + w / 2, y + 32, 64);
        else { g.strokeStyle = '#93c5fd'; g.lineWidth = 3; g.beginPath(); g.arc(x + w / 2, y + 30, 17, 0, Math.PI * 2); g.moveTo(x + w / 2 - 12, y + 42); g.lineTo(x + w / 2 + 12, y + 18); g.stroke(); }
        textFit(hh.name, x + w / 2, y + 66, w - 16, 17, '#fff', 'center', '800');
        if (using) text('ON', x + w / 2, y + 81, 12, ACCENT, 'center', '900');
      });
      if (hats.length === 1) text('Get hats in the Store', X0 + 150, 550, 18, '#93c5fd', 'left', '600');
      const gloves = st.shopGloves.filter((gl) => st.owned.gloves.includes(gl.id));
      g.fillStyle = '#bfdbfe'; g.font = '800 22px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(`GLOVES  ${gloves.length}`, GX, 488);
      text('for keepers', GX + HW, 488, 16, '#93c5fd', 'right', '700');
      carousel('lk_gloves', GX, 504, HW, 92, gloves.length, 130, 12, (i, x, y, w, h, o) => {
        const gl = gloves[i], using = (st.glove || 'classic') === gl.id;
        btn('', x, y, w, h, () => { A.equipGlove(gl.id); this.draw(); }, { size: 1, selected: using, ...o });
        drawGloveIcon(g, gl, x + w / 2, y + 31, 46);
        textFit(gl.name, x + w / 2, y + 66, w - 16, 17, '#fff', 'center', '800');
        if (using) text('ON', x + w / 2, y + 81, 12, ACCENT, 'center', '900');
      });
      btn('Store', CW - 56 - 240, CH - 96, 240, 68, () => { this.shopTab = 'bundles'; this.go('shop'); }, { icon: 'bag', size: 26, iconSize: 26 });
      // (2.0) your GOAL CELEBRATION — tap to change it (the mirror shows it); other players see it when you score online
      btn(`Celebration: ${st.celName}`, 290, CH - 96, 404, 68, () => A.pickCel(1), { size: 24 });
      back();
    }

    // ---------- (2.0) FULL GAME REPLAY: timeline, play/pause, 2× speed, exit ----------
    if (this.screen === 'replay') {
      const RP = st.replay;
      if (!RP) { title('Replay', 'Not watching a replay'); back(); }
      else {
        title('Replay', RP.line);
        const tx = 56, ty = 214, tw = CW - 112, th = 60, fr = RP.len > 0 ? Math.min(1, RP.t / RP.len) : 0;
        g.fillStyle = 'rgba(255,255,255,0.1)'; round(g, tx, ty, tw, th, 16); g.fill();
        g.fillStyle = ACCENT; round(g, tx, ty, Math.max(32, tw * fr), th, 16); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(tx + Math.max(16, tw * fr - 16), ty + th / 2, 20, 0, Math.PI * 2); g.fill();
        // tap anywhere on the bar to jump there
        for (let i = 0; i < 48; i++) this.items.push({ x: tx + (i * tw) / 48, y: ty - 12, w: tw / 48, h: th + 24, do: () => A.replaySeek((i + 0.5) / 48) });
        const mm = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
        text('Tap the bar to jump', tx, ty + th + 30, 20, '#93c5fd', 'left', '700');
        text(`${mm(RP.t)} / ${mm(RP.len)}`, tx + tw, ty + th + 30, 22, '#fff', 'right', '800');
        btn('−10 s', 56, 330, 200, 96, () => A.replaySkip(-10), { size: 34 });
        btn(RP.playing ? 'Pause' : '▶ Play', 276, 330, 260, 96, () => A.replayToggle(), { primary: true, size: 36 });
        btn('+10 s', 556, 330, 200, 96, () => A.replaySkip(10), { size: 34 });
        btn(RP.speed === 2 ? '2× speed' : 'Normal', 776, 330, 192, 96, () => A.replaySpeed(), { selected: RP.speed === 2, size: 28, sub: RP.speed === 2 ? 'tap: normal' : 'tap: 2× speed' });
        text(st.inVR ? 'Left stick: fly · Right stick: turn, and up / down · hold Grip: fly fast' : 'Move to fly · look with the mouse · Shift: fly fast', CW / 2, 478, 22, '#e0e7ff', 'center', '700');
        text(st.inVR ? 'A: pause · B: 2× speed on / off · X: back 10 s · hold Y: this menu' : 'C: pause · R: 2× speed on / off', CW / 2, 512, 22, '#e0e7ff', 'center', '700');
        btn('Back to replay', CW - 56 - 320, CH - 104, 320, 72, () => this.close(), { primary: true, size: 28 });
        btn('Exit replay', 56, CH - 104, 260, 72, () => A.replayExit(), { size: 28 });
      }
    }

    // ---------- (2.0) LEADERBOARD ----------
    if (this.screen === 'leaderboard') {
      const L = st.lb || {}, by = L.by || 'ovr';
      title('Leaderboard', 'The best VRCM players, from everyone\'s game');
      [['ovr', 'Overall'], ['goals', 'Online goals'], ['cgoals', 'Career goals']].forEach(([id, nm], i) =>
        btn(nm, 56 + i * 214, 168, 202, 52, () => A.lbSort(id), { selected: by === id, size: 22 }));
      const rows = L.rows || [];
      if (!rows.length) {
        const msg = L.status === 'offline' ? 'No internet right now — try again in a moment'
          : L.status === 'empty' ? 'No one on it yet — play a match and be the first!' : 'Loading…';
        text(msg, CW / 2, 400, 28, '#e0e7ff', 'center', '800');
      } else {
        const MED = ['#facc15', '#d1d5db', '#d97706'];
        rows.forEach((r, i) => {
          const y = 246 + i * 37;
          if (r.me) { g.fillStyle = 'rgba(250,204,21,0.16)'; round(g, 50, y - 4, CW - 100, 34, 10); g.fill(); }
          else if (i % 2 === 0) { g.fillStyle = 'rgba(255,255,255,0.04)'; round(g, 50, y - 4, CW - 100, 34, 10); g.fill(); }
          text(`#${r.rank}`, 70, y + 13, 22, MED[i] || '#93c5fd', 'left', '900');
          let nx = 140;
          textFit(r.name + (r.me ? '  (you)' : ''), nx, y + 13, 470, 22, '#fff', 'left', '800');
          g.font = '800 22px sans-serif'; nx += Math.min(470, g.measureText(r.name + (r.me ? '  (you)' : '')).width) + 12;
          if (r.badge) drawBadge(g, r.badge, nx, y + 13, 24, 'left');
          if (r.pid) text(r.pid, CW - 260, y + 13, 18, '#94a3b8', 'right', '700');
          text(Number(r.value).toLocaleString('en-GB'), CW - 70, y + 13, 24, '#fff', 'right', '900');
        });
      }
      const me = L.me;
      text(me ? `You: #${me.rank} of ${L.total} · ${Number(me.value).toLocaleString('en-GB')}` : 'You\'re not on it yet — it updates every few minutes', 56, CH - 128, 20, '#facc15', 'left', '800');
      text('Scores come from each player\'s own game.', 56, CH - 98, 16, '#64748b', 'left', '700');
      btn('Refresh', CW - 56 - 200, CH - 104, 200, 72, () => A.openBoard(), { size: 26 });
      btn('‹ Back', CW - 56 - 200 - 16 - 180, CH - 104, 180, 72, () => this.go('online'), { size: 26 });
    }

    // ---------- (2.0) HOW TO PLAY: the real controls, in short lines ----------
    if (this.screen === 'howto') {
      title('How to play', 'Your controllers are your boots');
      const key = (k, x, y, w = 150) => { g.fillStyle = '#facc15'; round(g, x, y - 19, w, 38, 19); g.fill(); textFit(k, x + w / 2, y + 1, w - 14, 19, '#0b1120', 'center', '900'); };
      const head = (t, x, y) => { text(t, x, y, 18, '#93c5fd', 'left', '900'); g.fillStyle = 'rgba(147,197,253,0.35)'; g.fillRect(x, y + 14, 440, 2); };
      const rows = (x, y, list, w = 150) => list.forEach(([k, d], i) => { key(k, x, y + i * 46, w); textFit(d, x + w + 14, y + i * 46 + 1, 466 - w - 14, 21, '#fff', 'left', '700'); });
      const L = 50, R = 528;
      head('MOVE AND KICK', L, 196);
      rows(L, 236, [
        ['Swing', 'Swing a controller to kick'],
        ['Left stick', 'Run'],
        ['Hold Grip', 'Sprint'],
        ['Right stick', 'Turn'],
        ['Hold Trigger', 'Laces (instep) — a harder shot'],
        ['Head + chest', 'The ball bounces off them too'],
      ]);
      head('BUTTONS', R, 196);
      rows(R, 236, [
        ['Hold Y', 'Open / close this menu'],
        ['B', 'Ball to your feet (free play)'],
        ['A', 'Call for the ball (matches)'],
      ]);
      head('GOALKEEPERS', R, 386);
      rows(R, 426, [
        ['Tap Y', 'Switch gloves / feet'],
        ['Trigger', 'Catch near the ball · let go to throw'],
        ['Trigger', 'Away from the ball: dive'],
      ]);
      head('REPLAYS', L, 532);
      textFit('Menu › Watch replay · fly round · A pause · B 2× · X back 10 s', L, 572, 450, 20, '#e0e7ff', 'left', '700');
      textFit('Tip: keep your controllers low, where your feet would be', L, 636, 560, 19, '#94a3b8', 'left', '700');
      btn('Got it', CW - 56 - 220, CH - 104, 220, 72, () => this.go('main'), { primary: true, size: 30 });
    }

    // ---------- What's new ----------
    if (this.screen === 'news') {
      const N = NEWS[0], maxW = CW - 88 - 56, lh = 25, top = 178, bottom = CH - 124;
      title("What's new", `${N.title} · the latest changes in VRCM`);
      // wrap every item to the width of the screen, then split into pages if it is too long
      const pages = [[]]; let y = top;
      for (const t of N.items) {
        const coming = t.startsWith('COMING'), weight = coming ? '900' : '500';
        g.font = `${weight} 19px sans-serif`;
        const lines = []; let line = '';
        for (const w of t.split(' ')) { const tryLine = line ? line + ' ' + w : w; if (line && g.measureText(tryLine).width > maxW) { lines.push(line); line = w; } else line = tryLine; }
        if (line) lines.push(line);
        if (y + lines.length * lh > bottom && pages[pages.length - 1].length) { pages.push([]); y = top; }
        lines.forEach((l, k) => pages[pages.length - 1].push({ t: l, y: y + k * lh, bullet: k === 0, coming, weight }));
        y += lines.length * lh + 10;
      }
      const pg = Math.min(this.newsPage || 0, pages.length - 1);
      for (const r of pages[pg]) {
        if (r.bullet) { g.fillStyle = ACCENT; g.beginPath(); g.arc(70, r.y, 5, 0, Math.PI * 2); g.fill(); }
        text(r.t, 88, r.y, 19, r.coming ? '#facc15' : '#e0e7ff', 'left', r.weight);
      }
      if (pages.length > 1) {
        text(`Page ${pg + 1} of ${pages.length}`, CW / 2, CH - 68, 22, '#93c5fd', 'center', '700');
        if (pg > 0) btn('‹ Prev', CW - 56 - 380, CH - 104, 180, 72, () => { this.newsPage = pg - 1; this.draw(); }, { size: 26 });
        if (pg < pages.length - 1) btn('Next ›', CW - 56 - 180, CH - 104, 180, 72, () => { this.newsPage = pg + 1; this.draw(); }, { size: 26 });
      }
      btn('‹ Back', 56, CH - 104, 200, 72, () => { this.newsPage = 0; this.go('main'); }, { size: 30 });
    }

    // ---------- VRCM Store ----------
    if (this.screen === 'shop') {
      // real-money bundles are hidden until real-money buying is switched on (PAYMENTS_ON in shop.js)
      const money = !!st.paymentsOn;
      // (0.8) COIN PACKS: only when the Meta Horizon Store really sells them (billing.js) — otherwise no tab at all
      const packs = st.coinPacks || [], coinsOn = packs.length > 0;
      title('VRCM Store', money ? 'Original VRCM boots, balls, hats, gloves & bundles' : 'Original VRCM boots, balls, hats & gloves');
      chip();
      let tab = this.shopTab || (money ? 'bundles' : 'boots');
      if (!money && tab === 'bundles') tab = 'boots';
      if (!coinsOn && tab === 'coins') tab = 'boots';
      [...(coinsOn ? [['coins', 'Coins']] : []), ...(money ? [['bundles', 'Bundles']] : []), ['boots', 'Boots'], ['balls', 'Balls'], ['hats', 'Hats'], ['gloves', 'Gloves']].forEach(([id, nm], i) =>
        btn(nm, 56 + i * (coinsOn ? 126 : 140), 168, coinsOn ? 116 : 130, 56, () => { this.shopTab = id; this.shopMsg = ''; this.draw(); }, { selected: tab === id, size: 24 }));
      if (this.shopMsg && tab !== 'coins') text(this.shopMsg, CW - 60, 196, 21, this.shopMsgOk ? '#86efac' : '#fca5a5', 'right', '800');
      if (tab === 'coins') {
        const n = packs.length, gap = 24, w = Math.min(300, (CW - 112 - gap * (n - 1)) / n), x0 = (CW - (w * n + gap * (n - 1))) / 2, y = 248, h = 300;
        packs.forEach((p, i) => {
          const x = x0 + i * (w + gap);
          btn('', x, y, w, h, () => {
            if (this.coinBusy) return;
            this.coinBusy = true; this.shopMsg = 'Opening the Meta Store…'; this.shopMsgOk = true; this.draw();
            Promise.resolve(A.buyCoins(p.sku)).then((r) => {
              this.coinBusy = false;
              this.shopMsg = r.ok ? `+${r.coins.toLocaleString('en-GB')} coins · thank you!` : r.reason; this.shopMsgOk = r.ok;
              this.draw();
            });
          }, { size: 1 });
          drawCoinStack(g, x + w / 2, y + 104, 1 + i * 2);
          text(`${p.coins.toLocaleString('en-GB')}`, x + w / 2, y + 196, 40, '#fde047', 'center', '900');
          text('coins', x + w / 2, y + 226, 20, '#fef3c7', 'center', '700');
          g.fillStyle = '#fde047'; round(g, x + 30, y + h - 62, w - 60, 46, 14); g.fill();
          textFit(p.price || '', x + w / 2, y + h - 39, w - 80, 26, '#0a1f5c', 'center', '900');
          if (p.tag) { g.fillStyle = i === n - 1 ? '#16a34a' : '#dc2626'; round(g, x + w - 134, y + 12, 122, 26, 8); g.fill(); text(p.tag, x + w - 73, y + 25, 13, '#fff', 'center', '900'); }
        });
        if (this.shopMsg) text(this.shopMsg, CW / 2, y + h + 28, 24, this.shopMsgOk ? '#86efac' : '#fca5a5', 'center', '800');
        else text('Paid through the Meta Horizon Store · coins are added straight away', CW / 2, y + h + 28, 18, '#93c5fd', 'center', '500');
      } else if (tab === 'bundles') {
        const B = st.bundles[0], owned = Object.entries(B.items).every(([k, ids]) => ids.every((id) => st.owned[k].includes(id)));
        const x = 56, y = 244, w = CW - 112, h = 300;
        btn('', x, y, w, h, () => { this.bundleId = B.id; this.go('bundle'); }, { size: 1 });
        const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, 'rgba(200,16,27,0.35)'); gr.addColorStop(1, 'rgba(20,20,20,0.35)');
        g.fillStyle = gr; round(g, x + 4, y + 4, w - 8, h - 8, 16); g.fill();
        g.font = 'italic 900 54px sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(B.name.toUpperCase(), x + 36, y + 76);
        text(B.desc, x + 38, y + 112, 22, '#fecaca', 'left', '700');
        drawBootIcon(g, st.shopBoots.find((b) => b.id === 'ogboot'), x + 160, y + 200, 200);
        drawBallIcon(g, st.shopBalls.find((b) => b.id === 'ogball'), x + 410, y + 200, 52);
        drawHatIcon(g, 'og', x + 620, y + 196, 150);
        g.fillStyle = owned ? '#16a34a' : '#fde047'; round(g, x + w - 236, y + 30, 200, 70, 18); g.fill();
        text(owned ? 'OWNED' : B.price[st.currency] || B.price.USD, x + w - 136, y + 66, owned ? 30 : 40, owned ? '#fff' : '#0a1f5c', 'center', '900');
        g.fillStyle = '#dc2626'; round(g, x + w - 236, y + 112, 200, 30, 9); g.fill(); text('LIMITED · OG', x + w - 136, y + 127, 16, '#fff', 'center', '900');
        text('Tap to see the bundle', x + w - 40, y + h - 30, 18, '#bfdbfe', 'right', '600');
      } else {
        const all = tab === 'boots' ? st.shopBoots : tab === 'hats' ? st.shopHats : tab === 'gloves' ? st.shopGloves : st.shopBalls;
        const items = (money ? all : all.filter((it) => !it.bundle || st.owned[tab].includes(it.id))).filter((it) => !it.giftOnly || st.owned[tab].includes(it.id));   // (bundle-only + gift-only items: only if you already own them)
        carousel('shop_' + tab, 80, 248, CW - 160, 300, Math.ceil(items.length / 2), 210, 14, (col, x, y, w, h, o) => {
          for (let r = 0; r < 2; r++) {
            const it = items[col * 2 + r]; if (!it) continue;
            const yy = y + r * 154, hh = 144;
            const owned = st.owned[tab].includes(it.id);
            const using = tab === 'boots' ? st.bootDesign === it.id : tab === 'hats' ? st.hat === it.id : tab === 'gloves' ? st.glove === it.id : st.ball === it.id;
            btn('', x, yy, w, hh, () => {
              if (owned && tab === 'hats' && using) { A.equipHat(null); this.shopMsg = 'Hat off'; this.shopMsgOk = true; this.draw(); return; }
              if (owned) { if (tab === 'boots') A.equipBoot(it.id); else if (tab === 'hats') A.equipHat(it.id); else if (tab === 'gloves') A.equipGlove(it.id); else A.setBall(it.id); this.shopMsg = `Now using ${it.name}`; this.shopMsgOk = true; this.draw(); return; }
              if (it.bundle) { this.bundleId = it.bundle; this.go('bundle'); return; }
              this.buyItem = { kind: tab, it }; this.go('buy');
            }, { size: 1, selected: using, ...o });
            if (tab === 'boots') drawBootIcon(g, it, x + w / 2, yy + 54, 140); else if (tab === 'hats') drawHatIcon(g, it.id, x + w / 2, yy + 52, 110); else if (tab === 'gloves') drawGloveIcon(g, it, x + w / 2, yy + 48, 82); else drawBallIcon(g, it, x + w / 2, yy + 50, 34);
            textFit(it.name, x + w / 2, yy + 104, w - 20, 20, '#fff', 'center', '800');
            const soldOut = !owned && it.until && st.playerId && !st.owner && st.idIndex(st.playerId) >= st.idIndex(it.until);
            text(using ? 'In use' : owned ? 'Owned · tap to use' : it.bundle ? 'OG Bundle only' : soldOut ? 'Sold out' : it.free ? 'Free' : `🪙 ${it.price}`, x + w / 2, yy + 128, 17, using ? ACCENT : owned ? '#86efac' : it.bundle ? '#fca5a5' : soldOut ? '#fca5a5' : '#facc15', 'center', '800');
            if (it.until || it.bundle) { g.fillStyle = '#dc2626'; round(g, x + w - 86, yy + 8, 78, 22, 7); g.fill(); text(it.bundle ? 'BUNDLE' : 'LIMITED', x + w - 47, yy + 19, 12, '#fff', 'center', '900'); }
          }
        });
      }
      text('50 free coins every day (new day at 12 am UK time)', 300, CH - 66, 18, '#93c5fd', 'left', '500');
      back();
    }
    if (this.screen === 'bundle' && !st.paymentsOn) { this.screen = 'shop'; this.shopTab = 'boots'; this.draw(); return; }
    if (this.screen === 'bundle') {
      const B = st.bundles.find((b) => b.id === (this.bundleId || 'og')) || st.bundles[0];
      const owned = Object.entries(B.items).every(([k, ids]) => ids.every((id) => st.owned[k].includes(id)));
      title(B.name, B.desc);
      chip();
      g.fillStyle = 'rgba(0,0,0,0.25)'; round(g, 56, 170, CW - 112, 300, 24); g.fill();
      drawBootIcon(g, st.shopBoots.find((b) => b.id === 'ogboot'), 230, 300, 230);
      drawBallIcon(g, st.shopBalls.find((b) => b.id === 'ogball'), 520, 300, 62);
      drawHatIcon(g, 'og', 790, 296, 190);
      text('OG Camo boots', 230, 430, 22, '#fff', 'center', '800'); text('OG Ball', 520, 430, 22, '#fff', 'center', '800'); text('OG Bucket Hat', 790, 430, 22, '#fff', 'center', '800');
      if (this.shopMsg) text(this.shopMsg, CW / 2, 506, 22, this.shopMsgOk ? '#86efac' : '#fca5a5', 'center', '800');
      else if (!owned && !st.paymentsOn) text('Real-money payments are not switched on yet — coming when VRCM is on the Meta Quest Store.', CW / 2, 506, 18, '#93c5fd', 'center', '500');
      if (owned) btn('Wear it all', CW - 56 - 300, CH - 104, 300, 72, () => { A.equipBoot('ogboot'); A.setBall('ogball'); A.equipHat('og'); this.shopMsg = 'OG fit on!'; this.shopMsgOk = true; this.draw(); }, { primary: true, size: 30 });
      else btn(`Buy for ${B.price[st.currency] || B.price.USD}`, CW - 56 - 300, CH - 104, 300, 72, () => { const r = A.buyBundle(B.id); this.shopMsg = r.ok ? 'Bought!' : r.reason; this.shopMsgOk = r.ok; this.draw(); }, { primary: true, size: 30 });
      btn('‹ Back', 56, CH - 104, 220, 72, () => { this.shopMsg = ''; this.go('shop'); }, { size: 30 });
    }
    if (this.screen === 'buy' && this.buyItem) {
      const { kind, it } = this.buyItem;
      title(`Buy ${it.name}?`, `🪙 ${it.price} coins · you have ${st.coins}`);
      if (kind === 'boots') drawBootIcon(g, it, CW / 2, 300, 360); else if (kind === 'hats') drawHatIcon(g, it.id, CW / 2, 320, 300); else if (kind === 'gloves') drawGloveIcon(g, it, CW / 2, 300, 230); else drawBallIcon(g, it, CW / 2, 300, 100);
      if (kind === 'gloves') text('Keepers (or anyone in Free Play): tap Y to switch between gloves and feet', CW / 2, 470, 21, '#93c5fd', 'center', '500');
      if (kind === 'hats') text('Other players see it on you online · try it on in the Hub mirror', CW / 2, 470, 21, '#93c5fd', 'center', '500');
      if (it.until) text(`LIMITED · only for players with an ID before ${it.until}`, CW / 2, 505, 21, '#fca5a5', 'center', '800');
      btn('Buy', CW - 56 - 300, CH - 104, 300, 72, () => {
        const r = A.buy(kind, it.id);
        this.shopMsg = r.ok ? `Bought ${it.name}!` : r.reason; this.shopMsgOk = r.ok;
        this.go('shop');
      }, { primary: true, size: 32 });
      btn('‹ Back', 56, CH - 104, 220, 72, () => this.go('shop'), { size: 30 });
    }

    if (this.screen === 'custom') {
      title('Customise player');
      label('Name', 58, 150);
      text(st.name || 'Player', 220, 150, 34, '#fff', 'left', '800');
      btn('Change name', CW - 56 - 260, 112, 260, 54, () => { this.kbMode = 'name'; this.nameDraft = st.name || ''; this.nameMsg = ''; this.go('name'); }, { size: 28 });
      label('Boots', 58, 214);
      btn('Boots, balls & hats are in your Locker', 220, 176, 560, 76, () => this.go('locker'), { icon: 'locker', size: 24, iconSize: 28 });
      label('Socks', 58, 330);
      SOCK_COLOURS.forEach(([n, c], i) => btn(n, 220 + i * 104, 292, 88, 76, () => A.setSock(i), { swatch: c, selected: st.sock === i }));
      label('Position', 58, 446);
      btn('Outfield', 220, 408, 300, 76, () => A.setRole('outfield'), { selected: st.role === 'outfield', size: 30 });
      btn('Goalkeeper', 540, 408, 300, 76, () => A.setRole('keeper'), { selected: st.role === 'keeper', size: 30 });
      g.fillStyle = '#93c5fd'; g.font = '24px sans-serif'; g.textAlign = 'left';
      g.fillText('Your name shows in career mode and to other players online.', 290, 644);
      back();
    }

    // ---------- change your name (on-screen keyboard) ----------
    // (1.0) A FULL KEYBOARD like the Meta one: lower/upper case keys, Shift (tap twice = Caps Lock),
    // a number row, - _ . keys, a wide Space bar, Backspace, ◀ ▶ to move the cursor, ✕ to clear,
    // and a blue Done key. Room/friend/owner codes only take what they allow (and always in capitals).
    if (this.screen === 'name') {
      const owner = this.kbMode === 'owner', code = this.kbMode === 'code', friend = this.kbMode === 'friend', club = this.kbMode === 'club', cshort = this.kbMode === 'clubshort', plain = !owner && !code && !friend && !cshort;
      title(owner ? 'Owner code' : code ? 'Join a private room' : friend ? 'Add a friend' : club ? 'Your club\'s name' : cshort ? 'Short name' : 'Your name', owner ? 'Only the owner has this code' : code ? 'Type the 4-letter room code from your friend' : friend ? `Type your friend's ${st.friendLen || 6}-character friend code` : club ? 'Make it up! Letters, numbers, space . -' : cshort ? '3 letters, like on a scoreboard' : 'Capitals anywhere (⇧ = one, tap twice = all) · letters, numbers, space . _ -');
      const draft = this.nameDraft || '';
      const max = code ? 4 : friend ? (st.friendLen || 6) : owner ? 12 : club ? 22 : cshort ? 3 : 16;
      const allowed = code || cshort ? /^[A-Z]$/ : friend || owner ? /^[A-Z0-9]$/ : club ? /^[A-Za-z0-9 .-]$/ : /^[A-Za-z0-9 ._-]$/;
      const caps = !plain || this.kbShift > 0;            // letters shown (and typed) as capitals?
      let cur = Math.max(0, Math.min(draft.length, this.kbCur ?? draft.length));
      const set = (d, c) => { this.nameDraft = d; this.kbCur = c; this.nameMsg = ''; };
      const type = (ch) => {
        if (!plain) ch = ch.toUpperCase();
        else if (/[a-z]/i.test(ch)) ch = this.kbShift > 0 ? ch.toUpperCase() : ch.toLowerCase();
        if (!allowed.test(ch)) { this.nameMsg = code ? 'Room codes are letters only' : 'You can\'t use that here'; this.nameMsgOk = false; return; }
        if (draft.length >= max) { this.nameMsg = `${max} characters at most`; this.nameMsgOk = false; return; }
        if (ch === ' ' && (cur === 0 || draft[cur - 1] === ' ' || draft[cur] === ' ')) return;   // no double spaces / leading space
        set(draft.slice(0, cur) + ch + draft.slice(cur), cur + 1);
        if (plain && this.kbShift === 1 && /[A-Za-z]/.test(ch)) this.kbShift = 0;          // one capital, then back to small
      };
      // the text box: what you typed, with the cursor where you are
      g.fillStyle = 'rgba(2,6,23,0.55)'; round(g, 56, 160, CW - 112, 80, 18); g.fill();
      g.strokeStyle = 'rgba(147,197,253,0.55)'; g.lineWidth = 2; round(g, 57, 161, CW - 114, 78, 17); g.stroke();
      const shown = owner ? draft.replace(/./g, '•') : draft;
      g.font = '800 40px sans-serif';
      const before = shown.slice(0, cur), caretX = 84 + g.measureText(before).width;
      if (shown) text(shown, 84, 200, 40, '#fff', 'left', '800');
      else text(club ? 'Type your club\'s name…' : cshort ? 'ABC' : plain ? 'Type your name…' : 'Type the code…', 84, 200, 34, 'rgba(148,163,184,0.7)', 'left', '700');
      g.fillStyle = '#38bdf8'; g.fillRect(caretX + 1, 176, 4, 48);                              // the cursor
      text(`${draft.length}/${max}`, CW - 140, 200, 22, draft.length >= max ? '#fca5a5' : '#93c5fd', 'right', '700');
      // a little round ✕ to clear it all
      const keyItem = (x, y, w, h, fn) => { const i = this.items.length; this.items.push({ x, y, w, h, do: fn }); return i === this.hover; };
      { const hv = keyItem(CW - 124, 172, 56, 56, () => set('', 0) || (this.kbShift = plain ? 1 : 0));
        g.fillStyle = hv ? 'rgba(248,113,113,0.9)' : 'rgba(255,255,255,0.14)'; g.beginPath(); g.arc(CW - 96, 200, 22, 0, Math.PI * 2); g.fill();
        text('✕', CW - 96, 201, 22, '#fff', 'center', '900'); }
      // the keys (Meta-style: dark rounded keys, lighter special keys, a blue Done key)
      const key = (label, x, y, w, h, fn, kind = 'k', on = false, size = 30) => {
        const hv = keyItem(x, y, w, h, fn);
        const c = kind === 'go' ? ['#60a5fa', '#2563eb'] : kind === 's' ? ['#4b5563', '#374151'] : ['#374151', '#1f2937'];
        const gr = g.createLinearGradient(0, y, 0, y + h);
        gr.addColorStop(0, hv ? '#93c5fd' : c[0]); gr.addColorStop(1, hv ? '#3b82f6' : c[1]);
        if (hv) { g.shadowColor = 'rgba(147,197,253,0.7)'; g.shadowBlur = 18; }
        g.fillStyle = 'rgba(0,0,0,0.45)'; round(g, x, y + 3, w, h, 12); g.fill();               // a little 3D edge underneath
        g.fillStyle = gr; round(g, x, y, w, h, 12); g.fill(); g.shadowBlur = 0;
        g.strokeStyle = on ? ACCENT : 'rgba(255,255,255,0.12)'; g.lineWidth = on ? 4 : 1.5; round(g, x + 1, y + 1, w - 2, h - 2, 11); g.stroke();
        text(label, x + w / 2, y + h / 2 + 1, size, '#f8fafc', 'center', kind === 'k' ? '600' : '800');
      };
      const KW = 82, KH = 60, GP = 8, top = 258;
      const rowAt = (n, i) => (CW - (n * KW + (n - 1) * GP)) / 2 + i * (KW + GP);
      const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
      ROWS.forEach((r, ri) => {
        const y = top + ri * (KH + GP);
        if (ri < 3) [...r].forEach((ch, ci) => { const L = caps ? ch.toUpperCase() : ch; key(L, rowAt(r.length, ci), y, KW, KH, () => type(ch), 'k', false, 30); });
        else {
          // ⇧ Shift · z x c v b n m · ⌫ Backspace
          const x0 = rowAt(r.length, 0);
          if (plain) key(this.kbShift === 2 ? '⇪' : '⇧', x0 - (KW * 1.5 + GP), y, KW * 1.5, KH, () => {
            const now = performance.now();
            if (this.kbShift === 2) this.kbShift = 0;
            else if (this.kbShift === 1 && now - (this.kbTapT || 0) < 800) this.kbShift = 2;      // tap twice = Caps Lock (2.0: easier to hit in the headset)
            else this.kbShift = this.kbShift ? 0 : 1;
            this.kbTapT = now;
          }, 's', this.kbShift > 0, 30);
          [...r].forEach((ch, ci) => key(caps ? ch.toUpperCase() : ch, x0 + ci * (KW + GP), y, KW, KH, () => type(ch), 'k', false, 30));
          key('⌫', x0 + r.length * (KW + GP), y, KW * 1.5, KH, () => {
            if (cur > 0) set(draft.slice(0, cur - 1) + draft.slice(cur), cur - 1);
            if (plain && !this.nameDraft) this.kbShift = 1;
          }, 's', false, 30);
        }
      });
      // bottom row: - _ · Space · . · ◀ ▶
      const y4 = top + 4 * (KH + GP), SW = KW * 4 + GP * 3;
      const items4 = plain ? [['-', KW, 'k'], ['_', KW, 'k'], ['space', SW, 'k'], ['.', KW, 'k'], ['◀', KW, 's'], ['▶', KW, 's']] : [['◀', KW, 's'], ['▶', KW, 's']];
      const tw = items4.reduce((t, [, w]) => t + w, 0) + GP * (items4.length - 1);
      let x4 = (CW - tw) / 2;
      for (const [k, w, kind] of items4) {
        const fn = k === '◀' ? () => { this.kbCur = Math.max(0, cur - 1); } : k === '▶' ? () => { this.kbCur = Math.min(draft.length, cur + 1); } : k === 'space' ? () => type(' ') : () => type(k);
        key(k === 'space' ? 'space' : k, x4, y4, w, KH, fn, kind, false, k === 'space' ? 24 : 30);
        x4 += w + GP;
      }
      if (this.nameMsg) text(this.nameMsg, CW - 60, 104, 24, this.nameMsgOk ? '#86efac' : '#fca5a5', 'right', '800');
      const done = () => {
        if (club || cshort) {   // (5.0) your own club
          const r = club ? A.myClubCheck(this.nameDraft || '') : A.myShortCheck(this.nameDraft || '');
          if (!r.ok) { this.nameMsg = r.reason; this.nameMsgOk = false; this.draw(); return; }
          if (!this.myDraft) this.myDraft = { base: null, name: '', short: '', c1: '#1d4ed8', c2: '#ffffff', shape: 'classic', sym: 'star', kit: 'plain' };
          if (club) { this.myDraft.name = r.name; if (!this.myDraft.short) this.myDraft.short = (r.name.replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).map((w) => w[0]).join('') + r.name.replace(/[^A-Za-z]/g, '')).toUpperCase().slice(0, 3).padEnd(3, 'X'); }
          else this.myDraft.short = r.short;
          this.kbMode = ''; this.go('myclub'); return;
        }
        if (friend) {
          const r = A.addFriend(this.nameDraft || '');
          if (r.ok) { this.kbMode = ''; this.go('friends'); } else { this.nameMsg = r.reason; this.nameMsgOk = false; this.draw(); }
          return;
        }
        if (code) {
          if ((this.nameDraft || '').length !== 4) { this.nameMsg = 'Codes are 4 letters'; this.nameMsgOk = false; this.draw(); return; }
          A.joinPrivate(this.nameDraft); this.kbMode = ''; this.go('online'); return;
        }
        if (owner) {
          A.claimOwner(this.nameDraft || '').then((ok) => {
            if (ok) { this.kbMode = ''; this.go('settings'); } else { this.nameMsg = 'That code isn\'t right'; this.nameMsgOk = false; this.draw(); }
          });
          return;
        }
        const res = A.setName(this.nameDraft || '');
        if (res.ok) { this.nameMsg = ''; this.go('custom'); } else { this.nameMsg = res.reason; this.nameMsgOk = false; }
      };
      key(friend ? 'Add ✓' : owner || code ? 'Enter ✓' : 'Done ✓', CW - 56 - 240, CH - 92, 240, 64, done, 'go', false, 28);
      btn('‹ Cancel', 56, CH - 92, 220, 64, () => { const back = owner ? 'settings' : code ? 'online' : friend ? 'friends' : club || cshort ? 'myclub' : 'custom'; this.kbMode = ''; this.go(back); }, { size: 28 });
    }

    // ---------- loading screen (shown when you enter VR) ----------
    if (this.screen === 'loading') {
      const L = st.loading || { p: 0, text: 'Loading…' };
      const pic = this.logoImg && this.logoImg.complete && this.logoImg.naturalWidth > 0;
      if (pic) {
        // Nathan's logo style: stadium picture with the big VRCM title (the picture fills the whole card)
        g.save(); round(g, 0, 0, CW, CH, 36); g.clip(); g.drawImage(this.logoImg, 0, 0, CW, CH); g.restore();
      } else {
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
        g.font = 'italic 900 150px sans-serif'; g.fillText('VRCM', CW / 2, 250);
        g.fillStyle = '#93c5fd'; g.font = '600 32px sans-serif'; g.fillText('Virtual Reality Career Mode', CW / 2, 300);
      }
      const by = pic ? 470 : 370;
      g.fillStyle = 'rgba(0,0,0,0.45)'; round(g, 158, by - 4, 708, 34, 17); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.18)'; round(g, 162, by, 700, 26, 13); g.fill();
      g.fillStyle = ACCENT; round(g, 162, by, Math.max(26, 700 * L.p), 26, 13); g.fill();
      g.save(); g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 6;
      text(L.text, CW / 2, by + 66, 28, '#ffffff', 'center', '700');
      text('Tip: stand straight, arms by your sides, hold A + X to calibrate your boots', CW / 2, by + 132, 22, '#e0e7ff', 'center', '600');
      text('Hold Y any time to open the menu', CW / 2, by + 166, 22, '#e0e7ff', 'center', '600');
      g.restore();
    }

    if (this.screen === 'settings') {
      title('Settings');
      text(`Player ID: ${st.playerId || 'pending'}`, CW - 60, 70, 26, '#e0e7ff', 'right', '800');
      if (st.badge) {
        // (0.7) your badge, and a button to turn it off and on
        g.save(); if (!st.badgeOn) g.globalAlpha = 0.35; const bw = drawBadge(g, st.badge, CW - 60, 108, 30, 'right'); g.restore();
        btn(st.badgeOn ? 'Badge: On' : 'Badge: Off', CW - 60 - bw - 14 - 140, 86, 140, 44, () => A.toggleBadge(), { selected: st.badgeOn, size: 20 });
        if (st.badgePicks) btn('Change badge', CW - 60 - bw - 14 - 140 - 12 - 170, 86, 170, 44, () => A.pickBadge(), { size: 20 });   // (2.0) owner: any badge · co-owner: co-owner or any below it
      }
      text(st.playerId || st.owner ? '' : 'Getting your ID… (needs internet)', CW - 60, 104, 17, '#93c5fd', 'right', '400');
      // secret owner entrance: tap the Player ID 5 times quickly (no button, so nobody else knows)
      if (!st.owner) this.items.push({ x: CW - 460, y: 44, w: 410, h: 76, do: () => {
        const now = performance.now();
        this.idTaps = now - (this.idTapT || 0) < 1500 ? (this.idTaps || 0) + 1 : 1; this.idTapT = now;
        if (this.idTaps >= 5) { this.idTaps = 0; this.kbMode = 'owner'; this.nameDraft = ''; this.nameMsg = ''; this.go('name'); }
      } });
      const row = (name, value, y, minus, plus) => {
        label(name, 58, y + 34);
        let fs = 32; g.font = `bold ${fs}px sans-serif`;
        while (g.measureText(value).width > 176 && fs > 22) { fs -= 2; g.font = `bold ${fs}px sans-serif`; }   // (1.0) long values ("Smooth fast") fit between the buttons
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(value, 640, y + 36);
        btn('−', 460, y, 80, 68, minus, { size: 44 });
        btn('+', 740, y, 80, 68, plus, { size: 44 });
      };
      // (1.0) Turning: Smooth · Smooth fast · Snap 30° … 90°
      row('Turning', st.snap === 'smooth' ? 'Smooth' : st.snap === 'fast' ? 'Smooth fast' : `Snap ${st.snap}°`, 170, () => A.adjust('snap', -1), () => A.adjust('snap', 1));
      // (2.0) run speed is the same for everyone now — shown, not changed
      label('Run speed', 58, 284);
      text('Jog 13 km/h · Sprint 28 km/h', 640, 286, 30, '#fff', 'center', '800');
      text('the same for everyone', 640, 312, 18, '#93c5fd', 'center', '700');
      // (0.9) how far your boots swing when you turn your hand: Exact (default) · Medium · Calm
      row('Leg swing', st.legSwing || 'Exact', 330, () => A.adjust('legSwing', -1), () => A.adjust('legSwing', 1));
      label('Sound', 58, 444);
      btn(st.sound ? 'On' : 'Off', 170, 410, 130, 68, () => A.adjust('sound', 0), { selected: st.sound, size: 28 });
      label('Crowd noise', 330, 444);
      btn(st.crowd ? 'On' : 'Off', 500, 410, 130, 68, () => A.adjust('crowd', 0), { selected: st.crowd, size: 28 });
      label('Graphics', 660, 444);
      btn(st.quality === '2k' ? '2K' : 'Normal', 790, 410, 180, 68, () => A.adjust('quality', 0), { selected: st.quality === '2k', size: 28 });
      // (0.9) the match commentator and goal replays
      label('Commentary', 58, 518);
      btn(st.commentary ? 'On' : 'Off', 240, 488, 110, 58, () => A.adjust('commentary', 0), { selected: st.commentary, size: 26 });
      label('Goal replays', 374, 518);
      btn(st.replays ? 'On' : 'Off', 554, 488, 110, 58, () => A.adjust('replays', 0), { selected: st.replays, size: 26 });
      label('Rain sound', 688, 518);   // (2.0)
      btn(st.rainSound ? 'On' : 'Off', 858, 488, 110, 58, () => A.adjust('rain', 0), { selected: st.rainSound, size: 26 });
      g.fillStyle = '#93c5fd'; g.font = '17px sans-serif'; g.textAlign = 'left';
      g.fillText('Leg swing: Exact = your boot follows your controller exactly · 2K = sharpest picture, Normal = smoother', 70, 568);
      g.fillText('Boots wrong? Stand up straight, arms by your sides, and press Recalibrate (or hold A + X).', 70, 590);
      btn(st.voiceOn ? 'Voice chat: On' : 'Voice chat: Off', 276, CH - 104, 372, 72, () => A.adjust('voice', 0), { selected: st.voiceOn, size: 26 });
      btn('Recalibrate', CW - 56 - 300, CH - 104, 300, 72, () => A.recalibrate(), { primary: true, size: 30 });
      back();
    }
    this.tex.needsUpdate = true;
    this.lastState = st;
    this.drawSide('left'); this.drawSide('dock');
  }

  // ---------- (1.0) the side panels ----------
  drawSide(key) {
    const S = this.side[key], st = this.lastState;
    if (!S || !st) return;
    const DOCK_SCREENS = ['main', 'online', 'friends', 'locker', 'shop', 'maps', 'stadiums', 'custom', 'settings', 'news', 'discord', 'practice', 'hub', 'howto'];
    const show = this.isOpen && !st.inMatch && (key === 'left' ? this.screen === 'main' : DOCK_SCREENS.includes(this.screen) && !(st.online && st.online.phase && st.online.phase !== 'off' && this.screen === 'online'));
    S.mesh.visible = show;
    if (!show) { S.items = []; return; }
    const g = S.g, A = this.actions;
    S.items = []; g.clearRect(0, 0, S.W, S.H);
    const text = (t, x, y, size = 20, col = '#e2e8f0', align = 'left', weight = '700') => { g.fillStyle = col; g.font = `${weight} ${size}px sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, x, y); };
    const fit = (t, x, y, maxW, size, col, align = 'left', weight = '800') => { g.font = `${weight} ${size}px sans-serif`; while (size > 10 && g.measureText(t).width > maxW) { size--; g.font = `${weight} ${size}px sans-serif`; } text(t, x, y, size, col, align, weight); };
    const card = (x, y, w, h, r = 26) => { g.fillStyle = 'rgba(11,16,31,0.95)'; round(g, x, y, w, h, r); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.09)'; g.lineWidth = 2; round(g, x + 1, y + 1, w - 2, h - 2, r - 1); g.stroke(); };
    // a button: pushed to this panel's list; hover = lighter with a gold edge
    const sbtn = (label, x, y, w, h, fn, o = {}) => {
      const i = S.items.length, hov = i === S.hover; S.items.push({ x, y, w, h, do: fn });
      if (o.invisible) { if (hov) { g.strokeStyle = 'rgba(253,224,71,0.6)'; g.lineWidth = 3; round(g, x + 2, y + 2, w - 4, h - 4, o.r ?? 24); g.stroke(); } return hov; }
      const r = o.r ?? h / 2;
      g.fillStyle = o.fill ? o.fill : o.primary ? (hov ? '#fff3a0' : '#facc15') : o.white ? (hov ? '#ffffff' : '#e5e7eb') : hov ? 'rgba(255,255,255,0.26)' : 'rgba(255,255,255,0.09)';
      if (hov) { g.shadowColor = 'rgba(253,224,71,0.45)'; g.shadowBlur = 16; }
      round(g, x, y, w, h, r); g.fill(); g.shadowBlur = 0;
      if (hov && !o.primary) { g.strokeStyle = 'rgba(253,224,71,0.6)'; g.lineWidth = 2; round(g, x + 1, y + 1, w - 2, h - 2, r - 1); g.stroke(); }
      const ink = o.primary || o.white ? '#0b1120' : '#fff';
      if (o.icon && label) { drawIcon(g, o.icon, x + 30, y + h / 2, o.iconSize || 26, ink); text(label, x + 54, y + h / 2 + 1, o.size || 20, ink, 'left', '800'); }
      else if (o.icon) drawIcon(g, o.icon, x + w / 2, y + h / 2, o.iconSize || 26, o.ink || ink);
      else text(label, x + w / 2, y + h / 2 + 1, o.size || 20, ink, 'center', '800');
      return hov;
    };
    if (key === 'left') this.drawLeft(S, st, g, A, text, fit, card, sbtn);
    else this.drawDock(S, st, g, A, text, fit, card, sbtn);
    S.tex.needsUpdate = true;
  }

  // the player rating card, coins + Store, calibration and friends
  drawLeft(S, st, g, A, text, fit, card, sbtn) {
    const W = S.W, C = st.career, R = st.rating || { overall: 40, skills: [] };
    // 1) PLAYER RATING: a gold hexagon with your overall, your name, and a bar for each skill
    card(0, 0, W, 360);
    g.save(); round(g, 0, 0, W, 132, 26); g.clip();
    const tg = g.createLinearGradient(0, 0, W, 132); tg.addColorStop(0, C ? C.club.c1 : '#24304f'); tg.addColorStop(1, '#0b1020');
    g.fillStyle = tg; g.fillRect(0, 0, W, 132);
    g.globalAlpha = 0.12; g.fillStyle = C ? C.club.c2 : '#facc15';
    for (let x = -132; x < W; x += 30) { g.beginPath(); g.moveTo(x, 132); g.lineTo(x + 132, 0); g.lineTo(x + 140, 0); g.lineTo(x + 8, 132); g.closePath(); g.fill(); }
    g.restore();
    // the hexagon
    const hxc = 76, hyc = 70, hr = 54;
    g.beginPath(); for (let k = 0; k < 6; k++) { const an = Math.PI / 6 + k * Math.PI / 3; g.lineTo(hxc + Math.cos(an) * hr, hyc + Math.sin(an) * hr); } g.closePath();
    const hg = g.createLinearGradient(0, hyc - hr, 0, hyc + hr); hg.addColorStop(0, '#fde68a'); hg.addColorStop(1, '#d4a017');
    g.fillStyle = hg; g.fill(); g.strokeStyle = '#fff8d6'; g.lineWidth = 3; g.stroke();
    fit(String(R.overall), hxc, hyc - 6, 84, 46, '#0b1120', 'center', 'italic 900');   // (1.0: up to 100,000)
    text('OVERALL', hxc, hyc + 28, 12, '#3f2d05', 'center', '900');
    fit(st.name || 'Player', 148, 50, W - 170, 32, '#fff', 'left', '900');
    const idTxt = `ID ${st.owner ? 'A-0' : st.playerId || 'pending'}`;
    text(idTxt, 148, 86, 16, '#cbd5e1', 'left', '800');
    if (st.badge) { g.save(); if (!st.badgeOn) g.globalAlpha = 0.35; g.font = '800 16px sans-serif'; drawBadge(g, st.badge, 148 + g.measureText(idTxt).width + 12, 86, 20); g.restore(); }
    text(C ? `${C.posName} · ${C.clubName}` : 'PLAYER RATING', 148, 112, 13, '#fde68a', 'left', '900');
    // skill bars
    (R.skills || []).forEach((sk, i) => {
      const y = 158 + i * 38;
      text(sk.name.toUpperCase(), 24, y, 14, '#94a3b8', 'left', '900');
      // (1.0) the bar = how close you are to the next +1 (skills go up to 100,000)
      g.fillStyle = 'rgba(255,255,255,0.08)'; slant(g, 150, y - 8, 160, 16, 6); g.fill();
      const pct = Math.max(0.06, sk.progress || 0);
      const bgr = g.createLinearGradient(150, 0, 310, 0); bgr.addColorStop(0, '#f59e0b'); bgr.addColorStop(1, '#4ade80');
      g.fillStyle = bgr; slant(g, 150, y - 8, Math.max(14, 160 * pct), 16, 6); g.fill();
      fit(String(sk.value), W - 24, y, W - 340, 22, '#fff', 'right', '900');
    });
    text('Bar = next +1 · max 100,000 · tap for Career', 24, 344, 13, '#64748b', 'left', '700');
    sbtn('', 0, 0, W, 360, () => A.openCareer(), { invisible: true, r: 26 });
    // 2) coins + Store
    card(0, 372, W, 120);
    text('COINS', 24, 398, 14, '#94a3b8', 'left', '900');
    g.fillStyle = '#facc15'; g.beginPath(); g.arc(38, 432, 14, 0, Math.PI * 2); g.fill(); g.fillStyle = '#a16207'; g.font = '900 15px sans-serif'; g.textAlign = 'center'; g.fillText('C', 38, 433);
    fit(String(st.coins), 60, 432, 140, 32, '#facc15', 'left', '900');
    const bd = st.bootDesign && st.shopBoots.find((b) => b.id === st.bootDesign);
    const bootCol = (BOOT_COLOURS[st.boot] || BOOT_COLOURS[0])[1];
    drawBootIcon(g, bd || { upper: bootCol, panel: 0x0f172a, accent: 0xffffff, plate: 0x111827 }, W - 150, 420, 116);
    const ballObj = (st.balls || []).find((b) => b.id === st.ball);
    if (ballObj) drawBallIcon(g, ballObj, W - 44, 426, 22);
    sbtn('Store', 24, 452, 170, 32, () => { this.shopTab = this.shopTab || 'bundles'; A.ensureId?.(); this.go('shop'); }, { primary: true, size: 17 });
    sbtn('Locker', 206, 452, 170, 32, () => this.go('locker'), { size: 17 });
    // 3) calibration
    card(0, 504, W, 96);
    text('BOOTS IN THE WRONG PLACE?', 24, 530, 14, '#94a3b8', 'left', '900');
    text('Stand up straight,', 24, 556, 16, '#e2e8f0', 'left', '600');
    text('arms by your sides', 24, 578, 16, '#e2e8f0', 'left', '600');
    sbtn('Recalibrate', W - 172, 534, 150, 48, () => A.recalibrate(), { primary: true, size: 18 });
    // 4) friends
    const fOn = (st.friends || []).filter((f) => f.live).length;
    card(0, 612, W, 92);
    drawIcon(g, 'people', 44, 658, 34, '#fde047');
    text('Friends', 78, 644, 22, '#fff', 'left', '800');
    fit(`${fOn} online${st.friendCode ? ` · your code ${st.friendCode}` : ''}`, 78, 674, 210, 15, '#94a3b8', 'left', '700');
    sbtn('Open', W - 122, 634, 100, 48, () => this.go('friends'), { size: 18 });
  }

  // (1.0) the SCOREBOARD BAR on top of the menu: a VRCM block, tabs, who's online, the time, Exit VR and close
  drawDock(S, st, g, A, text, fit, card, sbtn) {
    const W = S.W, H = S.H, sc = this.screen, k = 14;
    g.fillStyle = 'rgba(9,13,26,0.97)'; slant(g, 0, 4, W, H - 8, k); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.1)'; g.lineWidth = 2; slant(g, 1, 5, W - 2, H - 10, k); g.stroke();
    // the VRCM block (gold), like a TV score bug
    g.fillStyle = '#facc15'; slant(g, 0, 4, 112, H - 8, k); g.fill();
    text('VRCM', 56, H / 2 + 1, 24, '#0b1120', 'center', 'italic 900');
    const careerScreens = ['hub', 'cnews', 'table', 'fixtures', 'squad', 'transfers', 'upgrade', 'contract', 'awards', 'cup', 'elite', 'ground'];
    const tabs = [
      ['HOME', () => this.go('main'), ['main']],
      ['CAREER', () => A.openCareer(), careerScreens],
      ['ONLINE', () => this.go('online'), ['online', 'practice', 'friends']],
      ['LOCKER', () => this.go('locker'), ['locker', 'custom']],
      ['STORE', () => { this.shopTab = this.shopTab || 'bundles'; A.ensureId?.(); this.go('shop'); }, ['shop']],
      ['MAPS', () => this.go('maps'), ['maps', 'stadiums']],
      ['NEWS', () => this.go('news'), ['news']],
      ['HELP', () => this.go('howto'), ['howto']],   // (2.0) How to play
      ['@gear', () => this.go('settings'), ['settings']],   // (Settings: a gear, to fit)
    ];
    let x = 122; const ty = 10, th = H - 20;
    for (const [label, fn, scr] of tabs) {
      const active = scr.includes(sc);
      const isIcon = label[0] === '@';
      g.font = '900 15px sans-serif'; const w = isIcon ? 46 : g.measureText(label).width + 20;
      const i = S.items.length, hov = i === S.hover; S.items.push({ x, y: ty, w, h: th, do: fn });
      if (active) { g.fillStyle = 'rgba(250,204,21,0.92)'; slant(g, x, ty, w, th, 10); g.fill(); }
      else if (hov) { g.fillStyle = 'rgba(255,255,255,0.16)'; slant(g, x, ty, w, th, 10); g.fill(); }
      if (isIcon) drawIcon(g, label.slice(1), x + w / 2, H / 2, 22, active ? '#0b1120' : hov ? '#fff' : '#cbd5e1');
      else text(label, x + w / 2, H / 2 + 1, 15, active ? '#0b1120' : hov ? '#fff' : '#cbd5e1', 'center', '900');
      if (hov && !active) { g.fillStyle = '#facc15'; g.fillRect(x + 12, ty + th - 4, w - 24, 3); }
      x += w + 4;
    }
    // right side: close, Exit VR, the time, who's online
    let r = W - 10;
    const sq = (label, w, fn, o = {}) => {
      const i = S.items.length, hov = i === S.hover; r -= w; S.items.push({ x: r, y: ty, w, h: th, do: fn });
      g.fillStyle = o.fill ? (hov ? o.hot : o.fill) : hov ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.07)'; slant(g, r, ty, w, th, 10); g.fill();
      if (o.icon) drawIcon(g, o.icon, r + w / 2, H / 2, 22, '#fff'); else text(label, r + w / 2, H / 2 + 1, 15, '#fff', 'center', '900');
      r -= 6;
    };
    sq('', 48, () => this.close(), { icon: 'x', fill: '#b91c1c', hot: '#ef4444' });
    sq('', 48, () => A.exit(), { icon: 'exit' });
    const d = new Date(), tm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    r -= 58; text(tm, r + 29, H / 2 + 1, 18, '#fde047', 'center', '900'); r -= 6;
    const off = typeof navigator !== 'undefined' && navigator.onLine === false;
    const ol = off ? 'OFFLINE' : st.onlineCount ? `${st.onlineCount} ONLINE` : 'ONLINE';
    g.font = '900 15px sans-serif'; const ow = g.measureText(ol).width + 44;
    const oi = S.items.length, ohov = oi === S.hover; r -= ow; S.items.push({ x: r, y: ty, w: ow, h: th, do: () => this.go('online') });
    g.fillStyle = ohov ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.07)'; slant(g, r, ty, ow, th, 10); g.fill();
    g.fillStyle = off ? '#f87171' : '#4ade80'; g.beginPath(); g.arc(r + 20, H / 2, 6, 0, Math.PI * 2); g.fill();
    text(ol, r + 32, H / 2 + 1, 15, '#fff', 'left', '900');
  }
}

function makeLaser(geo) {
  const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.8, fog: false }));
  l.visible = false;
  return l;
}

// a parallelogram leaning right by k pixels (VRCM's sporty "TV graphics" shape)
function slant(g, x, y, w, h, k = 14) {
  g.beginPath(); g.moveTo(x + k, y); g.lineTo(x + w, y); g.lineTo(x + w - k, y + h); g.lineTo(x, y + h); g.closePath();
}
function round(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
