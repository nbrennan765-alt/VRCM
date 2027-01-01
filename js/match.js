// ============================================================
// match.js — 11 v 11 matches.
// Your team (team 0) attacks the +x goal; the opponents (team 1)
// attack -x. You play one position; 10 AI teammates and 11 AI
// opponents play the rest in a 4-3-3.
//
// AI: holds formation shape (shifting with the ball), the nearest
// player chases the ball, and on the ball chooses to shoot, pass
// or dribble. Keepers position, dive, catch or parry, and kick out.
// Rules: kick-off, goals, throw-ins, corners, goal kicks, half-time,
// full time. (No offside or fouls yet.)
// ============================================================
import { buildManager, buildDugout } from './managers.js';
import { paintShirt, paintSleeve } from './kitart.js';   // (2.0) nicer kits
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Referees } from './referee.js';
import { FORMATIONS } from './formations.js';
import { CONFIG } from './config.js';
import { Breath } from './breath.js';        // (5.0) breath on cold nights
import { BallBoys } from './ballboys.js';    // (5.0) ball boys round the pitch
import { LAST } from './career.js';           // (5.0) surnames for subs' shirts

const L = CONFIG.pitch.length, W = CONFIG.pitch.width, G = 9.81;
const GW = CONFIG.goal.width, GH = CONFIG.goal.height;
// (0.8) FLOODLIGHT SHADOWS (like on TV): under floodlights every player casts a long, faint shadow
// away from EACH light tower (4 of them, in a cross). All of them are one InstancedMesh = one draw call.
let FLOOD_TEX = null;
function floodShadowTex() {
  if (FLOOD_TEX) return FLOOD_TEX;
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
  // dark at the feet (bottom of the picture), fading out toward the head end
  const along = g.createLinearGradient(0, 256, 0, 0); along.addColorStop(0, 'rgba(0,0,0,1)'); along.addColorStop(0.7, 'rgba(0,0,0,0.45)'); along.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = along; g.fillRect(0, 0, 64, 256);
  g.globalCompositeOperation = 'destination-in';
  const across = g.createLinearGradient(0, 0, 64, 0); across.addColorStop(0, 'rgba(0,0,0,0)'); across.addColorStop(0.5, 'rgba(0,0,0,1)'); across.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = across; g.fillRect(0, 0, 64, 256);
  FLOOD_TEX = new THREE.CanvasTexture(c);
  return FLOOD_TEX;
}
const UPV = new THREE.Vector3(0, 1, 0), SH_M = new THREE.Matrix4(), SH_Q = new THREE.Quaternion(), SH_P = new THREE.Vector3(), SH_S = new THREE.Vector3();

// (0.8) THE 6-YARD BOX: at a goal kick, or while a keeper holds the ball, the OTHER team has to
// stay out of the box at that end (5.5 m out from the goal line, 5.5 m wider than each post).
export const BOX6 = { depth: 5.5, half: GW / 2 + 5.5 };
export function pushOutOfBox(pos, end, margin = 0.25) {
  const inX = Math.abs(pos.x) - (L / 2 - BOX6.depth), inZ = BOX6.half - Math.abs(pos.z);
  if (Math.sign(pos.x) !== end || inX <= -margin || inZ <= -margin || Math.abs(pos.x) > L / 2 + 0.5) return false;
  // out the nearest side: the front of the box, or a side of it
  if (inX + margin < inZ + margin) pos.x = end * (L / 2 - BOX6.depth - margin);
  else pos.z = Math.sign(pos.z || 1) * (BOX6.half + margin);
  return true;
}

// 4-3-3 shape. [forward, across] in half-pitch units; forward is toward the goal you attack.
export const FORMATION = [
  [-0.95, 0], [-0.62, -0.66], [-0.66, -0.24], [-0.66, 0.24], [-0.62, 0.66],
  [-0.28, -0.34], [-0.42, 0], [-0.28, 0.34], [0.02, -0.64], [0.1, 0], [0.02, 0.64],
];
const JUMP_T = 0.78;   // (0.9) a header jump: crouch 0.08 s + air 0.56 s + landing 0.14 s
// Career difficulty. 'theirs' = the other team, 'mine' = your AI teammates.
//   speed: running speed ×   error: passing/shooting inaccuracy ×   shoot: how often they shoot ×
//   tackle: winning tackles ×   save: keeper save chance +   think: extra hesitation (s)   floor/cap: team strength
export const DIFFICULTY = {
  // 0.5: Beginner made a LOT easier, Intermediate a bit easier (Expert unchanged)
  beginner: {
    name: 'Beginner', desc: 'The other team is slow, sloppy and tires quickly; your team is good',
    theirs: { speed: 0.68, error: 3.6, shoot: 0.3, tackle: 0.28, save: -0.32, think: 0.75, cap: 52, shift: -12, feint: 1, sprint: 6 },
    mine: { speed: 1.05, error: 0.85, shoot: 1.1, tackle: 1.1, save: 0.05, think: 0, floor: 78 },
  },
  intermediate: {
    name: 'Intermediate', desc: 'Decent AI, but beatable. A weak team against a strong team still struggles',
    theirs: { speed: 0.84, error: 2.1, shoot: 0.6, tackle: 0.6, save: -0.14, think: 0.3, shift: -7, feint: 0.75, sprint: 8 },
    mine: { speed: 1, error: 1.1, shoot: 1, tackle: 0.95, save: 0, think: 0.05, shift: -1 },
  },
  expert: {
    name: 'Expert', desc: 'Sharp, quick AI that punishes mistakes (the hardest)',
    // (0.9) gk: sharper keepers — react sooner, dive further, narrow the angle, and a ball that reaches
    // their hands cleanly is usually saved (corners and hard, high shots still beat them)
    // (2.0) a bit better again: a little quicker, more accurate passing and shooting, harder tackling,
    // they think faster, fall for your skills less, and their keeper is a touch sharper
    theirs: { speed: 1.09, error: 0.68, shoot: 1.2, tackle: 1.22, save: 0.13, think: -0.12, shift: 4, feint: 0.42, gk: { react: 0.76, reach: 0.24 } },
    mine: { speed: 1, error: 1, shoot: 1, tackle: 1, save: 0.05, think: 0, gk: { react: 0.85, reach: 0.15 } },
  },
};
// a team's strength after difficulty
export function levelStrength(s, side) {
  if (side.floor) s = Math.max(s, side.floor);
  if (side.shift) s += side.shift;
  if (side.cap) s = Math.min(s, side.cap);
  return s;
}

// TEAM PLAY STYLES (0.3) — every club plays its own way (teams.js says which).
//   passMul: how often they pass   passMin/passMax: pass length (m)   forward/open/short: what makes a good pass
//   (forward = gaining ground, open = a free team-mate, short = keep it short)   need: how good a pass must be
//   shootRange (m) / shootMul: when they shoot   target: the slot they always look for (9 = striker)
//   wide: bonus for passes out wide   cross: wingers cross from near the box   push/drop: team higher / deeper (m)
//   carry: dribbling speed + (m/s)
export const TEAM_STYLES = {
  balanced: { name: 'Balanced', passMul: 1, passMin: 5, passMax: 42, forward: 1, open: 1, short: 1, need: 4, shootRange: 34, shootMul: 1,
    target: -1, targetBonus: 0, wide: 0, cross: false, push: 0, drop: 0, carry: 0 },
  possession: { name: 'Lots of passing', passMul: 1.8, passMin: 4, passMax: 30, forward: 0.45, open: 1.6, short: 3.5, need: 0, shootRange: 23, shootMul: 0.75, push: 4, carry: -0.6 },
  direct: { name: 'Long balls to the striker', passMul: 1.35, passMin: 8, passMax: 68, forward: 1.5, open: 0.7, short: 0, need: 2, shootRange: 30, shootMul: 1.05, target: 9, targetBonus: 14, push: 2, drop: -2 },
  shooter: { name: 'Shoots on sight', passMul: 0.8, shootRange: 40, shootMul: 1.9, need: 5, push: 2, carry: 0.4 },
  counter: { name: 'Counter-attack', passMax: 58, forward: 1.9, open: 0.9, need: 3, shootRange: 30, shootMul: 1.1, push: 5, drop: -9, carry: 1.0 },
  wings: { name: 'Down the wings', passMul: 1.2, forward: 0.9, wide: 5, cross: true, shootRange: 27, shootMul: 0.9, push: 2 },
};
// …and each club's EXTRA TRAIT (teams.js) on top of its style
//   tempo: think time after each touch (s, − = quicker)   press: a second player hunts the ball in their attacking half
//   tackleMul: tackle strength   jump: extra header height (m)   errMul: kick accuracy (lower = more accurate)
export const TEAM_TRAITS = {
  highPress: { name: 'High press', press: true, push: 3 },
  quick: { name: 'Quick tempo', tempo: -0.1, carry: 0.3, passMul: 1.1 },
  patient: { name: 'Patient', tempo: 0.08, need: 2, shootMul: 0.9 },
  physical: { name: 'Physical', tackleMul: 1.25, jump: 0.1 },
  deep: { name: 'Deep defence', drop: -5, push: -3 },
  flair: { name: 'Flair', carry: 0.7, passMul: 0.85 },
  aerial: { name: 'Strong in the air', jump: 0.18 },
  clinical: { name: 'Clinical', errMul: 0.7, shootMul: 1.1 },
};
const NUM_DEFAULTS = { tempo: 0, press: false, tackleMul: 1, jump: 0, errMul: 1 };
// teamStyle('possession')  or  teamStyle({ style, trait, id }) — a club's full way of playing
export function teamStyle(x) {
  const o = typeof x === 'object' && x ? x : { style: x };
  const base = { ...TEAM_STYLES.balanced, ...NUM_DEFAULTS, ...(TEAM_STYLES[o.style] || {}) };
  const tr = TEAM_TRAITS[o.trait];
  if (tr) {
    for (const [k, v] of Object.entries(tr)) {
      if (k === 'name') continue;
      if (k === 'passMul' || k === 'shootMul' || k === 'tackleMul' || k === 'errMul') base[k] *= v;
      else if (typeof v === 'number') base[k] += v;
      else base[k] = v;
    }
  }
  // a little of the club's own flavour on top (same every match for that club)
  if (o.id) {
    let h = 7; for (const c of o.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const j = (k) => 1 + (((h >>> (k * 4)) & 15) / 15 - 0.5) * 0.16;   // ±8 %
    base.passMul *= j(0); base.shootMul *= j(1); base.shootRange *= j(2); base.carry += (j(3) - 1) * 3;
  }
  base.styleName = (TEAM_STYLES[o.style] || TEAM_STYLES.balanced).name;
  base.traitName = tr ? tr.name : '';
  return base;
}

const LINE = ['GK', 'DEF', 'DEF', 'DEF', 'DEF', 'MID', 'MID', 'MID', 'FWD', 'FWD', 'FWD'];
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;

// ---------- player models (VRFS-style rounded footballers in team kit) ----------
// Built from smooth, rounded parts: head with hair, shirt with collar + sleeves + number
// on the back, shorts, skin, striped socks, rounded boots. Skin tone and hair vary.
const cap = (r, len, rs = 12) => new THREE.CapsuleGeometry(r, len, 6, rs);
// 0.8: an athletic limb from y = top down to y = top − len: round ends, a muscle bulge (rMid) and a taper
function limb(len, rTop, rMid, rBot, midAt = 0.35, top = 0.006, segs = 14, lo = false) {
  const pts = [], R = (t) => (t < midAt ? rTop + (rMid - rTop) * Math.sin((t / midAt) * Math.PI / 2)
    : rBot + (rMid - rBot) * Math.cos(((t - midAt) / (1 - midAt)) * Math.PI / 2));
  const yTop = top - rTop * 0.6, yBot = top - len + rBot * 0.6, E = lo ? 2 : 4, M = lo ? 5 : 10;   // (2.0: lo = the far-away version)
  for (let i = 0; i <= E; i++) { const a = (i / E) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(1e-4, rBot * Math.sin(a)), yBot - rBot * 0.6 * Math.cos(a))); }
  for (let i = 1; i < M; i++) { const t = 1 - i / M; pts.push(new THREE.Vector2(R(t), yTop + (yBot - yTop) * t)); }
  for (let i = 0; i <= E; i++) { const a = Math.PI / 2 - (i / E) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(1e-4, rTop * Math.sin(a)), yTop + rTop * 0.6 * Math.cos(a))); }
  return new THREE.LatheGeometry(pts, segs);
}
const down = (geo, len) => { geo.translate(0, -len / 2, 0); return geo; };
// ---------- (2.0) MORE REALISTIC HEADS ----------
// A sculpted head (a jaw that narrows to the chin, cheekbones, a brow ridge, eye sockets, a fuller back of the
// skull) with a painted face (brows, eyelids, nose shading, lips — multiplied by the skin colour, so one picture
// works for every skin tone), real hairstyles with a hairline (buzz, short, quiff, curly top, afro, shaved) and
// beards on some players. Still ONE mesh per player (it's all baked like before), and the far-away version is lighter.
const HEAD_R = 0.112;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// a point on the unit sphere → the sculpted head's surface (still roughly unit size)
function sculpt(x, y, z) {
  if (y < 0) { const k = Math.pow(-y, 1.55); x *= 1 - 0.3 * k; z *= 1 - (z < 0 ? 0.2 : 0.06) * k; }   // the jaw narrows toward the chin
  if (z > 0) z += 0.07 * Math.exp(-((y + 0.78) ** 2) / 0.02) * Math.exp(-(x * x) / 0.08);           // the chin
  if (z < 0 && y > -0.35) z *= 1.06;                                                                 // a fuller back of the skull
  if (z > 0.4) {
    z += 0.045 * Math.exp(-((y - 0.32) ** 2) / 0.006) * Math.exp(-(x * x) / 0.3);                   // brow ridge
    for (const ex of [-0.34, 0.34]) z -= 0.05 * Math.exp(-(((x - ex) ** 2) + ((y - 0.15) ** 2) * 1.6) / 0.012);   // eye sockets
    x *= 1 + 0.05 * Math.exp(-((y + 0.05) ** 2) / 0.02) * sm(0.45, 0.8, Math.abs(x));               // cheekbones
  }
  return [x, y, z];
}
function headGeo(ws, hs) {
  const g = new THREE.SphereGeometry(HEAD_R, ws, hs), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = sculpt(p.getX(i) / HEAD_R, p.getY(i) / HEAD_R, p.getZ(i) / HEAD_R);
    p.setXYZ(i, x * HEAD_R, y * HEAD_R, z * HEAD_R);
    // the face picture is projected straight onto the front (the back of the head is plain skin)
    if (z > -0.15) uv.setXY(i, 0.5 + x * 0.5, 0.5 + y * 0.5); else uv.setXY(i, 0.03, 0.5);
  }
  g.computeVertexNormals(); return g;
}
// hair: a cap that follows the head, from the crown down to a hairline (low at the back, higher at the front)
// thick(phi, theta): how thick the hair is there (phi = round the head, 0 = front; theta = down from the top)
function capGeo(top, bottom, thick, np, nt) {
  const pos = [], idx = [];
  for (let i = 0; i <= nt; i++) for (let j = 0; j <= np; j++) {
    const phi = -Math.PI + (j / np) * Math.PI * 2, f = i / nt;
    const th = top(phi) + (bottom(phi) - top(phi)) * f;
    const dx = Math.sin(th) * Math.sin(phi), dy = Math.cos(th), dz = Math.sin(th) * Math.cos(phi);
    const [x, y, z] = sculpt(dx, dy, dz), r = HEAD_R * (1 + thick(phi, th, f) / HEAD_R);
    pos.push(x * r, y * r, z * r);
  }
  for (let i = 0; i < nt; i++) for (let j = 0; j < np; j++) { const a = i * (np + 1) + j, b = a + np + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const uvs = []; for (let i = 0; i <= nt; i++) for (let j = 0; j <= np; j++) uvs.push(j / np, 1 - i / nt);   // (strands run down the head)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
const hairLine = (phi) => { const b = (1 - Math.cos(phi)) / 2; return 1.0 + 1.02 * Math.pow(b, 0.85) + 0.12 * Math.sin(b * Math.PI); };   // forehead → temples → nape
const hairEdge = (f) => 0.35 + 0.65 * (1 - sm(0.82, 1, f));   // the hair thins out at the hairline (no hard step)
const HAIR_STYLES = {
  buzz: (lo) => capGeo(() => 0, hairLine, (p, t, f) => 0.0022 * hairEdge(f), lo ? 10 : 30, lo ? 4 : 10),
  short: (lo) => capGeo(() => 0, hairLine, (p, t, f) => (0.006 + 0.007 * Math.cos(t) ** 2) * hairEdge(f), lo ? 10 : 30, lo ? 4 : 10),
  quiff: (lo) => capGeo(() => 0, hairLine, (p, t, f) => (0.005 + 0.012 * (0.5 + 0.5 * Math.cos(p)) * Math.sin(Math.min(Math.PI, t * 2.6)) + 0.006 * Math.cos(t) ** 2) * hairEdge(f), lo ? 10 : 30, lo ? 4 : 12),   // more on top, swept up at the front
  curly: (lo) => capGeo(() => 0, hairLine, (p, t, f) => (0.003 + 0.03 * Math.max(0, Math.cos(t * 1.25)) ** 1.5 + 0.003 * Math.sin(p * 9) * Math.sin(t * 7)) * hairEdge(f), lo ? 10 : 32, lo ? 4 : 12),
  afro: (lo) => capGeo(() => 0, (p) => hairLine(p) + 0.05, (p, t, f) => (0.038 * Math.max(0.25, Math.cos(t * 0.75)) + 0.004 * Math.sin(p * 11) * Math.sin(t * 9)) * hairEdge(f), lo ? 12 : 32, lo ? 5 : 14),
};
// a beard round the jaw and chin, up to the sideburns (and a moustache)
const BEARD = (lo) => {
  const top = (phi) => { const a = Math.abs(phi); return a > 1.75 ? Math.PI : 1.55 + 0.42 * (1 - sm(0.2, 1.5, a)); };   // under the mouth at the front, up to the ears at the sides
  return capGeo(top, (phi) => (Math.abs(phi) > 1.75 ? Math.PI : 2.75), (p, t, f) => (Math.abs(p) > 1.75 ? 0 : 0.0045 * (1 - sm(0.85, 1, f)) * (1 - sm(1.45, 1.75, Math.abs(p)))), lo ? 10 : 26, lo ? 3 : 7);
};
// a sleeve: open at the elbow, straight, then a rounded dome over the shoulder (the cuff is painted at the open end)
function sleeveGeo(segs, dome) {
  const pts = [new THREE.Vector2(0.066, -0.22), new THREE.Vector2(0.069, -0.15), new THREE.Vector2(0.072, -0.06), new THREE.Vector2(0.073, 0)];
  for (let i = 1; i <= dome; i++) { const a = (i / dome) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(1e-4, 0.073 * Math.cos(a)), 0.044 * Math.sin(a))); }   // (2.0: a rounder shoulder)
  const g = new THREE.LatheGeometry(pts, segs), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setY(i, (p.getY(i) + 0.22) / 0.264);   // (so the cuff stripe stays a thin band at the end)
  return g;
}
const MOUSTACHE = (() => { const g = new THREE.CapsuleGeometry(0.006, 0.03, 3, 6); g.rotateZ(Math.PI / 2); g.scale(1, 0.8, 0.6); return g; })();
// the painted face: white = skin (it's multiplied by the skin colour), darker = brows, lids, nose, lips
function faceCanvas(stubble) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S);
  const X = (x) => (0.5 + x * 0.5) * S, Y = (y) => (0.5 - y * 0.5) * S;   // head coords (unit) → picture
  const blob = (x, y, rx, ry, col) => { g.save(); g.translate(X(x), Y(y)); g.scale(rx * S / 2, ry * S / 2); const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore(); };
  // soft shape: sockets, under the cheekbones, under the jaw, the sides of the nose
  for (const s of [-1, 1]) { blob(s * 0.34, 0.15, 0.2, 0.14, 'rgba(70,40,30,0.22)'); blob(s * 0.48, -0.32, 0.22, 0.2, 'rgba(70,40,30,0.12)'); blob(s * 0.07, -0.05, 0.06, 0.2, 'rgba(70,40,30,0.18)'); }
  blob(0, -0.86, 0.5, 0.18, 'rgba(60,35,25,0.18)');
  if (stubble) {   // stubble: lots of fine dark dots over the jaw, chin and upper lip
    let seed = 3; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 2600; i++) {
      const x = (r() - 0.5) * 1.4, y = -0.25 - r() * 0.7;
      if ((x * x) / 0.5 + ((y + 0.6) ** 2) / 0.2 > 1.2 && y < -0.35) continue;
      if (Math.abs(x) < 0.2 && y > -0.62 && y < -0.48) continue;   // (not on the lips)
      g.fillStyle = `rgba(30,20,15,${0.18 + r() * 0.22})`; g.fillRect(X(x), Y(y), 1.6, 1.6);
    }
  }
  // eyebrows
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    g.strokeStyle = 'rgba(38,24,16,0.92)'; g.lineWidth = 6.5;
    g.beginPath(); g.moveTo(X(s * 0.2), Y(0.38)); g.quadraticCurveTo(X(s * 0.36), Y(0.46), X(s * 0.52), Y(0.39)); g.stroke();
    // upper eyelid line + lashes, and a soft lower lid
    g.strokeStyle = 'rgba(30,18,12,0.85)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(X(s * 0.23), Y(0.17)); g.quadraticCurveTo(X(s * 0.34), Y(0.24), X(s * 0.46), Y(0.17)); g.stroke();
    g.strokeStyle = 'rgba(60,35,25,0.35)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(X(s * 0.25), Y(0.1)); g.quadraticCurveTo(X(s * 0.34), Y(0.07), X(s * 0.44), Y(0.1)); g.stroke();
  }
  // nose: nostrils + the tip's shadow
  for (const s of [-1, 1]) blob(s * 0.07, -0.27, 0.04, 0.025, 'rgba(40,20,15,0.75)');
  blob(0, -0.32, 0.12, 0.04, 'rgba(70,40,30,0.25)');
  // lips: a darker, redder mouth with a line between
  g.fillStyle = 'rgba(190,105,100,0.55)';
  g.beginPath(); g.moveTo(X(-0.21), Y(-0.53)); g.quadraticCurveTo(X(-0.08), Y(-0.45), X(0), Y(-0.48)); g.quadraticCurveTo(X(0.08), Y(-0.45), X(0.21), Y(-0.53)); g.quadraticCurveTo(X(0), Y(-0.55), X(-0.21), Y(-0.53)); g.fill();
  g.fillStyle = 'rgba(200,120,115,0.45)';
  g.beginPath(); g.moveTo(X(-0.19), Y(-0.54)); g.quadraticCurveTo(X(0), Y(-0.66), X(0.19), Y(-0.54)); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(70,30,28,0.8)'; g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(X(-0.21), Y(-0.535)); g.quadraticCurveTo(X(0), Y(-0.56), X(0.21), Y(-0.535)); g.stroke();
  blob(0, -0.72, 0.14, 0.05, 'rgba(70,40,30,0.18)');   // the dip under the lip
  return c;
}
// hair strands: fine light and dark streaks (multiplied by the hair colour)
const HAIR_TEX = (() => {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, S, S);
  let seed = 11; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 420; i++) {
    const x = r() * S, w = 0.6 + r() * 1.4, light = r() < 0.45;
    g.strokeStyle = light ? `rgba(255,255,255,${0.25 + r() * 0.4})` : `rgba(0,0,0,${0.2 + r() * 0.35})`; g.lineWidth = w;
    g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (r() - 0.5) * 8, S * 0.35, x + (r() - 0.5) * 8, S * 0.7, x + (r() - 0.5) * 6, S); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const hairMats = new Map();
function hairMat(base) {
  if (!hairMats.has(base)) hairMats.set(base, new THREE.MeshStandardMaterial({ color: base.color.clone().multiplyScalar(1.12), map: HAIR_TEX, roughness: 0.9 }));
  return hairMats.get(base);
}
const FACE_TEX = [false, true].map((st) => { const t = new THREE.CanvasTexture(faceCanvas(st)); t.colorSpace = THREE.SRGBColorSpace; return t; });
const faceMats = new Map();   // skin material + face → the head's material (shared)
const FACE_MATS = new Set();  // (5.0) (the same materials, to spot skin when baking)
function faceMat(skin, stubble) {
  const k = skin.uuid + (stubble ? 's' : '');
  if (!faceMats.has(k)) { const m = new THREE.MeshStandardMaterial({ color: skin.color, map: FACE_TEX[stubble ? 1 : 0], roughness: 0.6 }); faceMats.set(k, m); FACE_MATS.add(m); }
  return faceMats.get(k);
}
// ---------- (2.0) MORE REALISTIC BODIES ----------
// Same joints and parts as before (so every animation is the same), but real body shapes: a V-shaped chest
// (wider at the chest, in at the waist, the loose shirt flaring a little at the hem, a hint of pecs and
// shoulder blades), sloping shoulders, rounder deltoids, biceps, forearms that taper to the wrist, real hands
// (palm, fingers and thumb — keepers get the same shape as big gloves), quads at the front of the thigh and
// calves at the back of the leg. About the same number of triangles as before.
const knots = (K) => (t) => {   // smooth curve through [t, value] points
  if (t <= K[0][0]) return K[0][1];
  for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const [t0, a] = K[i - 1], [t1, b] = K[i], k = (t - t0) / (t1 - t0); return a + (b - a) * (0.5 - 0.5 * Math.cos(k * Math.PI)); }
  return K[K.length - 1][1];
};
const TORSO_H = 0.52;   // t = 0 at the shirt hem (y 1.04), 1 at the armpits (y 1.56)
const TW = knots([[0, 0.19], [0.14, 0.18], [0.32, 0.172], [0.56, 0.184], [0.78, 0.196], [0.92, 0.198], [1, 0.192]]);   // half-width
const TF = knots([[0, 0.138], [0.16, 0.128], [0.34, 0.12], [0.6, 0.128], [0.78, 0.136], [0.92, 0.13], [1, 0.12]]);    // half-depth, front
const TB = knots([[0, 0.132], [0.3, 0.12], [0.55, 0.128], [0.7, 0.136], [0.86, 0.138], [1, 0.124]]);                  // half-depth, back
const SUPER = 0.78;   // cross-section between an oval (1) and a rounded box (smaller)
function torsoPoint(t, th) {   // th = 0 at the front, turning toward +x
  const sx = Math.sin(th), cz = Math.cos(th), X = Math.sign(sx) * Math.pow(Math.abs(sx), SUPER), Z = Math.sign(cz) * Math.pow(Math.abs(cz), SUPER);
  let d = cz > 0 ? TF(t) : TB(t);
  if (cz > 0) d *= 1 + 0.045 * Math.exp(-((t - 0.78) ** 2) / 0.012) * (1 - 0.55 * Math.exp(-(sx * sx) / 0.03));   // pecs (a dip down the middle)
  else d *= 1 + 0.03 * Math.exp(-((t - 0.8) ** 2) / 0.015) * Math.exp(-((Math.abs(sx) - 0.45) ** 2) / 0.05);       // shoulder blades
  return [TW(t) * X, d * Z];
}
function torsoGeo(rs, hs) {
  const g = new THREE.CylinderGeometry(1, 1, TORSO_H, rs, hs), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z), t = (y + TORSO_H / 2) / TORSO_H;
    const [X, Z] = torsoPoint(t, Math.atan2(x, z)); p.setXYZ(i, X * r, y, Z * r);
  }
  g.computeVertexNormals(); return g;
}
// how far out the shirt is at height y (relative to the chest centre) and sideways position x — for the numbers
function torsoDepth(y, x, front) {
  const t = (y + TORSO_H / 2) / TORSO_H; let best = 0, bd = 1e9;
  for (let i = 0; i <= 200; i++) { const th = front ? -Math.PI / 2 + (i / 200) * Math.PI : Math.PI / 2 + (i / 200) * Math.PI, [X, Z] = torsoPoint(t, th); if (Math.abs(X - x) < bd) { bd = Math.abs(X - x); best = Math.abs(Z); } }
  return best;
}
// the top of the shirt: slopes down from the neck to the shoulders (no flat lid)
function yokeGeo(rs, rings) {
  const g = new THREE.SphereGeometry(1, rs, rings, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position, t0 = 0.96;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.min(1, Math.hypot(x, z)), [X, Z] = torsoPoint(t0, Math.atan2(x, z));
    p.setXYZ(i, X * r * 1.012, 0.1 * (1 - Math.pow(r, 1.65)), Z * r * 1.012);
  }
  g.computeVertexNormals(); return g;
}
// push a limb (made along -y from 0 to -len) out at the front / back: f(t) and b(t), t = 0 at the top
function muscle(geo, len, f, b, side = null) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, -p.getY(i) / len)), x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r < 1e-6) continue;
    const c = z / r; p.setZ(i, z * (1 + f(t) * Math.max(0, c) ** 2 + b(t) * Math.max(0, -c) ** 2));
    if (side) p.setX(i, x * (1 + side(t) * (x / r) ** 2));
  }
  geo.computeVertexNormals(); return geo;
}
const bump = (c, w, h) => (t) => h * Math.exp(-((t - c) ** 2) / w);
// a relaxed hand hanging from the wrist: palm, fingers together, thumb in front (palms face the legs)
function handGeo(lo = false, k = 1) {
  const pieces = [];
  const palm = new THREE.SphereGeometry(1, lo ? 6 : 10, lo ? 4 : 8); palm.scale(0.02 * k, 0.046 * k, 0.037 * k); palm.translate(0, -0.03 * k, 0.002 * k); pieces.push(palm);   // (its top tucks into the wrist)
  if (!lo) {
    const fing = new THREE.CapsuleGeometry(0.016 * k, 0.04 * k, 3, 8); fing.scale(1.0, 1, 2.1); fing.rotateX(-0.12); fing.translate(0.001 * k, -0.09 * k, 0.008 * k); pieces.push(fing);
    const th = new THREE.CapsuleGeometry(0.011 * k, 0.036 * k, 3, 6); th.rotateX(-0.32); th.translate(0, -0.052 * k, 0.034 * k); pieces.push(th);
  } else { palm.scale(1, 1.4, 1); palm.translate(0, -0.016 * k, 0); }
  for (const q of pieces) { q.deleteAttribute('uv'); }
  const out = pieces.length > 1 ? mergeGeometries(pieces) : pieces[0];   // (all indexed, so the baked player stays indexed = light)
  if (pieces.length > 1) pieces.forEach((q) => q.dispose());
  const n = out.attributes.position.count; out.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  return out;
}
const thighGeo = (segs = 14, lo = false) => muscle(limb(0.445, 0.082, 0.086, 0.054, 0.26, 0.006, segs, lo), 0.445, bump(0.42, 0.05, 0.14), bump(0.3, 0.06, 0.06), bump(0.35, 0.06, 0.04));   // quads + hamstrings
const shinGeo = (segs = 14, lo = false) => muscle(limb(0.4, 0.054, 0.062, 0.04, 0.28, 0.004, segs, lo), 0.4, (t) => -0.06 * Math.exp(-((t - 0.4) ** 2) / 0.08), bump(0.26, 0.025, 0.2), bump(0.27, 0.025, 0.07));   // flat shin, calf at the back and sides
const upperArmGeo = (segs = 14, lo = false) => muscle(limb(0.33, 0.054, 0.06, 0.043, 0.45, 0.005, segs, lo), 0.33, bump(0.55, 0.03, 0.12), bump(0.4, 0.04, 0.06));   // biceps + triceps (a bit past the elbow, so a bent arm looks joined)
const foreArmGeo = (segs = 14, lo = false) => { const g = limb(0.32, 0.046, 0.05, 0.029, 0.24, 0.032, segs, lo); g.scale(1, 1, 0.9); return g; };   // (starts a little above the elbow)

// (5.0) REAL BOOTS for every AI player (they had a plain rounded lump): a shaped upper (low at the toe, a higher
// collar round the ankle), a soleplate in its own colour with studs, a laces panel and a flash down each side.
// In the foot's space: heel at z -0.085, toe at z 0.225, the sole sits on the grass.
const BOOT_Z0 = -0.085, BOOT_LEN5 = 0.31, BOOT_Y0 = -0.066;
const BW5 = knots([[0, 0.022], [0.05, 0.035], [0.14, 0.042], [0.35, 0.047], [0.62, 0.052], [0.8, 0.049], [0.93, 0.038], [1, 0.016]]);   // half-width
const BH5 = knots([[0, 0.082], [0.06, 0.098], [0.2, 0.098], [0.34, 0.088], [0.5, 0.066], [0.7, 0.05], [0.86, 0.036], [1, 0.014]]);      // height over the sole
function bootPt(t, a, grow = 0) {   // a point on the upper: t heel → toe, a round the foot (0 = outside edge on the sole, π/2 = top)
  const c = Math.cos(a), s = Math.sin(a), W = BW5(t) + grow, H = BH5(t) + grow;
  const x = W * Math.sign(c) * Math.pow(Math.abs(c), s >= 0 ? 0.7 : 0.35);
  const y = BOOT_Y0 + (s >= 0 ? H * Math.pow(s, 0.75) : 0.004 * s);
  return [x, y, BOOT_Z0 + t * BOOT_LEN5];
}
function gridGeo(nu, nv, f, closeU = true, caps = null) {   // a tube of nu × nv points (closed round u), optional end fans
  const pos = [], idx = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) pos.push(...f(i / (closeU ? nu : nu - 1), j / (nv - 1)));
  const U = closeU ? nu : nu - 1;
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < U; i++) {
    const a = j * nu + i, b = j * nu + (i + 1) % nu, c = a + nu, d = b + nu;
    idx.push(a, b, c, b, d, c);   // (faces point outward)
  }
  if (caps) for (const [j, pt, flip] of caps) {   // fan at ring j round a centre point
    const ci = pos.length / 3; pos.push(...pt);
    for (let i = 0; i < nu; i++) { const a = j * nu + i, b = j * nu + (i + 1) % nu; if (flip) idx.push(ci, b, a); else idx.push(ci, a, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
const bootUpperGeo = (nu, nv) => gridGeo(nu, nv, (u, v) => bootPt(v, u * Math.PI * 2), true,
  [[0, [0, BOOT_Y0 + 0.042, BOOT_Z0 - 0.006], true], [nv - 1, [0, BOOT_Y0 + 0.006, BOOT_Z0 + BOOT_LEN5 + 0.004], false]]);
const bootSoleGeo = (nv) => {   // a flat plate a little wider than the upper, rounded at the toe and heel
  const sec = [[-1.02, 0.3], [-1, -1], [1, -1], [1.02, 0.3], [1, 1], [-1, 1]];
  return gridGeo(sec.length, nv, (u, v) => {
    const t = 0.01 + v * 0.98, k = Math.round(u * sec.length) % sec.length, [sx, sy] = sec[k], W = BW5(t) * 1.06 + 0.002;
    return [sx * W, BOOT_Y0 - 0.0065 + sy * 0.0065, BOOT_Z0 + t * BOOT_LEN5];
  }, true, [[0, [0, BOOT_Y0 - 0.0065, BOOT_Z0 - 0.002], true], [nv - 1, [0, BOOT_Y0 - 0.0065, BOOT_Z0 + BOOT_LEN5 + 0.002], false]]);
};
const bootStudsGeo = () => {
  const list = [];
  for (const [x, t] of [[0.026, 0.86], [-0.026, 0.86], [0.03, 0.66], [-0.03, 0.66], [0.022, 0.12], [-0.022, 0.12]]) {
    const g = new THREE.CylinderGeometry(0.0055, 0.0075, 0.011, 6, 1); g.translate(x, BOOT_Y0 - 0.0185, BOOT_Z0 + t * BOOT_LEN5); list.push(g);
  }
  const out = mergeGeometries(list); list.forEach((g) => g.dispose()); return out;
};
// a ribbon stuck on the upper: t from t0 to t1, centred on angle ac(t), half-width hw(t) (radians round the foot)
const bootRibbon = (n, t0, t1, ac, hw, mirror = false) => gridGeo(3, n, (u, v) => {
  const t = t0 + (t1 - t0) * v, a0 = ac(t) + (u * 2 - 1) * hw(t), a = mirror ? Math.PI - a0 : a0;
  return bootPt(t, a, 0.0016);
}, false);
const bootFlashGeo = (n) => {   // (original design: a sweeping flash from low at the heel up toward the laces, both sides)
  const ac = (t) => 0.28 + 0.75 * sm(0.2, 0.78, t), hw = (t) => 0.13 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.16) / 0.62)));
  const a = bootRibbon(n, 0.16, 0.78, ac, hw), b = bootRibbon(n, 0.16, 0.78, ac, hw, true);
  const out = mergeGeometries([a, b]); a.dispose(); b.dispose(); return out;
};
const bootLacesGeo = () => bootRibbon(6, 0.36, 0.7, () => Math.PI / 2, (t) => 0.42 * (1 - 0.35 * (t - 0.36) / 0.34));
// colour sets: [upper, flash + laces, soleplate]
const BOOT_SETS = [[0x19c6d0, 0xffffff, 0xf1f5f9], [0xef4444, 0x111111, 0x111111], [0x111111, 0xa3e635, 0xa3e635], [0xf8fafc, 0x2563eb, 0x2563eb],
  [0xfacc15, 0x111111, 0xf8fafc], [0x22c55e, 0xffffff, 0x111111], [0xf97316, 0x111111, 0x111111], [0xec4899, 0xffffff, 0xffffff],
  [0x7c3aed, 0xfacc15, 0xfacc15], [0x1e3a8a, 0xf97316, 0xf8fafc], [0xe5e7eb, 0xdc2626, 0x111111], [0x0f172a, 0xf8fafc, 0xdc2626]];
const plainMats = new Map();
const plainMat = (hex, rough = 0.42) => { const k = hex + ':' + rough; if (!plainMats.has(k)) plainMats.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: rough, envMapIntensity: 0.6 })); return plainMats.get(k); };

const GEO = {
  // VRFS-style footballer: slim athletic body, baggy kit, chunky boots and hands, a face
  chest: torsoGeo(24, 10),   // (2.0) a real V-shaped chest in a loose shirt
  shoulders: yokeGeo(24, 6),  // (2.0) sloping shoulders
  vneck: (() => { const g = new THREE.BoxGeometry(0.018, 0.1, 0.012); return g; })(),
  collar: (() => { const g = new THREE.CylinderGeometry(0.065, 0.07, 0.034, 20, 1, true); g.scale(1, 1, 0.94); return g; })(),
  shorts: (() => { const g = new THREE.CylinderGeometry(0.18, 0.205, 0.2, 20); g.scale(1, 1, 0.72); return g; })(),
  shortLeg: down(new THREE.CylinderGeometry(0.098, 0.112, 0.24, 14), 0.24),   // loose shorts
  thigh: thighGeo(),                                                            // (2.0) quads at the front
  shin: shinGeo(),                                                              // socks pulled up to the knee (2.0: a real calf at the back)
  sockTop: down(new THREE.CylinderGeometry(0.068, 0.066, 0.05, 14), 0.05),
  sockStripe: down(new THREE.CylinderGeometry(0.0665, 0.065, 0.022, 14), 0.022),
  boot: bootUpperGeo(16, 13),     // (5.0) a real boot shape (see bootPt)
  sole: bootSoleGeo(12),          // (5.0) soleplate…
  studs: bootStudsGeo(),          // …with studs
  bootStripe: bootFlashGeo(10),   // (5.0) a flash down each side
  laces: bootLacesGeo(),          // (5.0) the laces panel
  armband: new THREE.CylinderGeometry(0.0758, 0.0748, 0.044, 16, 1, true),   // (5.0) the captain's armband (on the left sleeve)
  cuff: new THREE.CylinderGeometry(0.031, 0.03, 0.026, 10, 1, true),           // (5.0) the cuff of a long sleeve
  upperArm: upperArmGeo(),
  sleeve: sleeveGeo(14, 6),   // (2.0) loose sleeves to the elbow, with a rounded shoulder (no flat top) and open at the end
  foreArm: foreArmGeo(),
  hand: handGeo(),            // (2.0) a real hand: palm, fingers, thumb
  glove: handGeo(false, 1.5), // (2.0) keeper gloves: a big hand shape
  neck: (() => { const g = new THREE.CylinderGeometry(0.053, 0.062, 0.11, 14); g.scale(1, 1, 0.94); return g; })(),
  head: headGeo(28, 20),                                                     // (2.0) sculpted, with a painted face
  hair: new THREE.SphereGeometry(0.117, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
  hairs: Object.fromEntries(Object.entries(HAIR_STYLES).map(([k, f]) => [k, f(false)])),
  beard: BEARD(false), moustache: MOUSTACHE,
  ear: (() => { const g = new THREE.SphereGeometry(0.026, 10, 8); g.scale(0.38, 1, 0.72); return g; })(),   // (2.0) flat, ear-shaped
  eye: new THREE.SphereGeometry(0.0125, 10, 8),
  pupil: new THREE.SphereGeometry(0.0062, 8, 6),
  brow: new THREE.BoxGeometry(0.036, 0.008, 0.01),
  nose: (() => { const g = new THREE.SphereGeometry(0.016, 12, 10); g.scale(0.62, 1.45, 0.85);   // (2.0) a smooth nose: a ridge down to a rounded tip
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) + 0.008 * Math.max(0, -y / 0.023) - 0.004 * Math.max(0, y / 0.023)); }
    g.computeVertexNormals(); return g; })(),
  numPlate: new THREE.PlaneGeometry(0.24, 0.24),
  numFront: new THREE.PlaneGeometry(0.08, 0.08),
};
// (2.0) FAR-AWAY PLAYERS: the same shapes with fewer triangles (a player ~22 m+ away uses these). Same size, same
// joints, same kit — from that far it looks the same, and a full match draws about a third of the triangles.
// Tiny face details (eyes, brows, nose, ears) are left off: they're a few pixels at that distance.
// (2.0) the shirt numbers sit just off the new chest shape
const NUM_BACK_Z = torsoDepth(1.36 - 1.3, 0, false) + 0.006, NUM_FRONT_Z = torsoDepth(1.45 - 1.3, -0.075, true) + 0.006;
// (5.0) the name across the back: a strip that follows the curve of the shirt, just below the collar
const NAME_Y = 1.512, NAME_SPLIT = 256 / 320;   // (NAME_SPLIT: the number's part of the shirt picture, from the bottom)
GEO.nameStrip = (() => {
  const g = new THREE.PlaneGeometry(0.27, 0.0675, 10, 1), P = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < P.count; i++) { P.setZ(i, torsoDepth(NAME_Y - 1.3 + P.getY(i), P.getX(i), false) + 0.007); uv.setY(i, NAME_SPLIT + uv.getY(i) * (1 - NAME_SPLIT)); }
  g.rotateY(Math.PI); g.translate(0, NAME_Y, 0); g.computeVertexNormals(); return g;
})();
const LO_SKIP = new Set([GEO.vneck, GEO.collar, GEO.ear, GEO.eye, GEO.pupil, GEO.brow, GEO.nose, GEO.moustache, GEO.studs, GEO.laces, GEO.bootStripe, GEO.cuff]);
const GEO_LO = new Map([
  [GEO.chest, torsoGeo(10, 4)],
  [GEO.shoulders, yokeGeo(10, 3)],
  [GEO.shorts, (() => { const g = new THREE.CylinderGeometry(0.18, 0.205, 0.2, 10); g.scale(1, 1, 0.72); return g; })()],
  [GEO.shortLeg, down(new THREE.CylinderGeometry(0.098, 0.112, 0.24, 7), 0.24)],
  [GEO.thigh, thighGeo(7, true)],
  [GEO.shin, shinGeo(7, true)],
  [GEO.sockTop, down(new THREE.CylinderGeometry(0.068, 0.066, 0.05, 7), 0.05)],
  [GEO.boot, bootUpperGeo(8, 7)],
  [GEO.sole, bootSoleGeo(5)],
  [GEO.armband, new THREE.CylinderGeometry(0.0758, 0.0748, 0.044, 8, 1, true)],
  [GEO.upperArm, upperArmGeo(6, true)],
  [GEO.sleeve, sleeveGeo(7, 3)],
  [GEO.foreArm, foreArmGeo(6, true)],
  [GEO.hand, handGeo(true)],
  [GEO.glove, handGeo(true, 1.5)],
  [GEO.neck, new THREE.CylinderGeometry(0.053, 0.062, 0.11, 6)],
  [GEO.head, headGeo(12, 9)],
  ...Object.keys(HAIR_STYLES).map((k) => [GEO.hairs[k], HAIR_STYLES[k](true)]),
  [GEO.beard, BEARD(true)],
  [GEO.hair, new THREE.SphereGeometry(0.117, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.55)],
]);
export const LOD_FAR = 24, LOD_NEAR = 20;   // swap to the far version beyond 24 m, back to full detail inside 20 m
// realistic shading: soft sheen on skin, fabric-like kits (lit by the stadium + reflections)
// (2.0) more natural skin tones (deep to light) and hair colours
export const SKINS = [0x3d2418, 0x5c3a21, 0x7a4a2c, 0x8d5524, 0xa86b42, 0xc68642, 0xd29a6c, 0xdfab82, 0xe6b894, 0xebc2a0].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.58, envMapIntensity: 0.5 }));
export const HAIRS = [0x0d0a08, 0x1a120c, 0x2e1d12, 0x4a2f1b, 0x6e4a2c, 0xa8834f, 0xc9a65f, 0x7e3415].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, envMapIntensity: 0.25 }));
// darker skin → mostly black / dark brown hair; lighter skin → any colour (blond and ginger only on light skin)
const hairFor = (si) => HAIRS[si < 4 ? Math.floor(Math.random() * 2) : si < 6 ? Math.floor(Math.random() * 4) : Math.floor(Math.random() * HAIRS.length)];
const STYLE_ODDS = [['short', 30], ['buzz', 22], ['quiff', 16], ['curly', 14], ['afro', 6], ['shaved', 6]];
function pickStyle(si) {
  const list = STYLE_ODDS.map(([k, w]) => [k, k === 'afro' || k === 'curly' ? (si < 5 ? w * 2.2 : w * 0.5) : w]);
  let r = Math.random() * list.reduce((a, x) => a + x[1], 0);
  for (const [k, w] of list) { if ((r -= w) <= 0) return k; }
  return 'short';
}
const SKIN = SKINS[0];
const WHITE = new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.8, envMapIntensity: 0.4 });
const SOLE = new THREE.MeshLambertMaterial({ color: 0x111111 });
const BOOTS = [0x19c6d0, 0xef4444, 0x111111, 0xf8fafc, 0xfacc15, 0x22c55e].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, envMapIntensity: 0.6 }));
const GK_GLOVE = new THREE.MeshLambertMaterial({ color: 0x15161a });
const PLAYER_GLOVE = new THREE.MeshStandardMaterial({ color: 0x1b1d23, roughness: 0.7 });   // (5.0) players' winter gloves
// yellow armband — black on a yellow / gold shirt
const armbandFor = (hex) => { const h = new THREE.Color(hex || '#ffffff').getHSL({}); return ARMBAND[h.h > 0.1 && h.h < 0.2 && h.s > 0.45 && h.l > 0.35 ? 1 : 0]; };
export const ARMBAND = [new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 }), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.55 })];
const EYE_W = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
const EYE_P = new THREE.MeshStandardMaterial({ color: 0x1b130c, roughness: 0.2 });
const BROW = new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.9 });
function numberTex(num, ink, edge) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.font = '900 92px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = edge; g.strokeText(String(num), 64, 70);   // outline so it reads on any pattern
  g.fillStyle = ink; g.fillText(String(num), 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// (5.0) the back of the shirt: the NAME on top (a band 64 high), the number under it (256 × 256) — see NAME_SPLIT
function shirtTex(num, name, ink, edge) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 320;
  const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  let fs = 46; g.font = `900 ${fs}px sans-serif`;
  while (g.measureText(name).width > 238 && fs > 18) { fs -= 2; g.font = `900 ${fs}px sans-serif`; }
  g.lineWidth = Math.max(4, fs * 0.16); g.strokeStyle = edge; g.strokeText(name, 128, 34); g.fillStyle = ink; g.fillText(name, 128, 34);
  g.font = '900 184px sans-serif'; g.lineWidth = 18; g.strokeText(String(num), 128, 204); g.fillText(String(num), 128, 204);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function inkFor(hex) { const c = new THREE.Color(hex); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.6 ? '#111111' : '#ffffff'; }
const css = (c) => '#' + new THREE.Color(c).getHexString();
function canvasMap(c, wrap) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (wrap) { t.wrapS = THREE.RepeatWrapping; t.offset.x = 0.5; }   // canvas centre = front of the body
  return t;
}
const cloth = (map, extra = {}) => new THREE.MeshStandardMaterial({ map, color: 0xffffff, roughness: 0.62, envMapIntensity: 0.4, ...extra });
// the shirt body, unrolled: x = round the body (256 = front, 0/512 = back), y = top → bottom
function shirtCanvas(kit) {   // (2.0) drawn by kitart.js: pattern, side panels + piping, collar, tonal print, sponsor, badge
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  paintShirt(c.getContext('2d'), W, H, kit, 256, { badgeAt: [44, 62, 36], sponsorY: 104 });
  return c;
}
function stripCanvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
export function sockMaterial(sockCol, trimCol) {
  const map = canvasMap(stripCanvas(32, 128, (g, w, h) => {
    g.fillStyle = css(sockCol); g.fillRect(0, 0, w, h);
    g.fillStyle = css(trimCol); g.fillRect(0, 10, w, 6); g.fillRect(0, 22, w, 4);       // two stripes under the turnover
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, h - 22, w, 22);                       // a bit darker round the ankle
  }));
  return cloth(map, { roughness: 0.8 });
}
export function kitMats(kit) {
  const trim = kit.trim || inkFor(kit.shirt), sockCol = kit.socks ?? kit.shirt;
  const ink = inkFor(kit.shirt);
  const sleeveCol = kit.pattern === 'sleeves' ? (kit.second || kit.shirt) : kit.pattern === 'halves' ? kit.shirt : kit.shirt;
  return {
    shirt: cloth(canvasMap(shirtCanvas(kit), true)),
    shoulders: new THREE.MeshStandardMaterial({ color: kit.pattern === 'yoke' ? (kit.second || kit.shirt) : kit.shirt, roughness: 0.62, envMapIntensity: 0.4 }),
    longSleeve: new THREE.MeshStandardMaterial({ color: sleeveCol, roughness: 0.66, envMapIntensity: 0.4 }),   // (5.0) long sleeves
    sleeve: cloth(canvasMap(stripCanvas(64, 64, (g, w, h) => paintSleeve(g, w, h, sleeveCol, trim)))),   // (2.0) double cuff
    shorts: cloth(canvasMap(stripCanvas(128, 64, (g, w, h) => {
      g.fillStyle = css(kit.shorts); g.fillRect(0, 0, w, h);
      const st = css(dist2(kit.shorts, trim) > 0.25 ? trim : kit.shirt);
      g.fillStyle = st; g.fillRect(w * 0.25 - 4, 0, 8, h); g.fillRect(w * 0.75 - 4, 0, 8, h);   // side stripes
      g.fillRect(0, 0, w, 4);                                                               // waistband
      g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(0, h - 5, w, 5);                         // (2.0) a hem at the bottom of the legs
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.08)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }), true)),
    sock: sockMaterial(sockCol, trim),
    sockTop: new THREE.MeshStandardMaterial({ color: trim, roughness: 0.8, envMapIntensity: 0.3 }),
    trim: new THREE.MeshStandardMaterial({ color: trim, roughness: 0.6, envMapIntensity: 0.4 }),
    ink, edge: ink === '#ffffff' ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.6)',
  };
}
function dist2(a, b) { const x = new THREE.Color(a), y = new THREE.Color(b); return Math.hypot(x.r - y.r, x.g - y.g, x.b - y.b); }
export const NUMBERS = [1, 2, 5, 4, 3, 6, 8, 10, 7, 9, 11];
// LOCKER ROOM (0.5): a shirt hanging on its peg, seen from the back (name + number)
export function hangingShirt(kit, name, num) {
  const W = 256, H = 280, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const body = () => { g.beginPath(); g.moveTo(92, 18); g.quadraticCurveTo(128, 36, 164, 18); g.lineTo(234, 50); g.lineTo(212, 112); g.lineTo(190, 102);
    g.lineTo(194, 270); g.lineTo(62, 270); g.lineTo(66, 102); g.lineTo(44, 112); g.lineTo(22, 50); g.closePath(); };
  g.save(); body(); g.clip();
  const sc = shirtCanvas({ ...kit, badge: null });
  g.drawImage(sc, 384, 0, 128, 256, 0, 6, 128, H - 6); g.drawImage(sc, 0, 0, 128, 256, 128, 6, 128, H - 6);   // the back of the shirt
  const sleeveCol = kit.pattern === 'sleeves' ? (kit.second || kit.shirt) : kit.shirt, trim = css(kit.trim || inkFor(kit.shirt));
  for (const s of [-1, 1]) {
    const X = (x) => 128 + s * (x - 128);
    g.fillStyle = css(sleeveCol); g.beginPath(); g.moveTo(X(22), 50); g.lineTo(X(44), 112); g.lineTo(X(68), 101); g.lineTo(X(76), 30); g.closePath(); g.fill();
    g.strokeStyle = trim; g.lineWidth = 9; g.beginPath(); g.moveTo(X(24), 54); g.lineTo(X(44), 109); g.stroke();
  }
  g.fillStyle = trim; g.beginPath(); g.moveTo(92, 18); g.quadraticCurveTo(128, 36, 164, 18); g.lineTo(164, 26); g.quadraticCurveTo(128, 44, 92, 26); g.closePath(); g.fill();
  g.restore();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3; body(); g.stroke();
  const ink = inkFor(kit.shirt), edge = ink === '#ffffff' ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.6)';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const nm = String(name).toUpperCase(); let fs = 30; g.font = `900 ${fs}px sans-serif`;
  while (g.measureText(nm).width > 116 && fs > 14) { fs -= 1; g.font = `900 ${fs}px sans-serif`; }
  g.lineWidth = 5; g.strokeStyle = edge; g.strokeText(nm, 128, 74); g.fillStyle = ink; g.fillText(nm, 128, 74);
  g.font = '900 112px sans-serif'; g.lineWidth = 9; g.strokeText(String(num), 128, 170); g.fillText(String(num), 128, 170);
  return c;
}
const SPRINT_MAX = 10;   // seconds an AI player can run flat out before he has to slow down
// opts (used for YOUR avatar in the mirror): { skin, hair, boot (hex), sock (hex), hat (Object3D) }
export function buildPlayer(m, slot = 5, gk = false, opts = {}) {
  const root = new THREE.Group();
  const si = opts.skin ? Math.max(0, SKINS.indexOf(opts.skin)) : Math.floor(Math.random() * SKINS.length);
  const skin = opts.skin || SKINS[si];
  // (0.8) every part goes in `parts`; at the end they're baked into ONE skinned mesh (see bakePlayer)
  const parts = [], torso = new THREE.Bone(); root.add(torso);
  // (5.0) the bottom of the shirt is on its own joint, so it can flap and billow when he runs (see Match.animate)
  const hem = new THREE.Bone(); hem.position.y = 1.42; hem.userData.hem = true; torso.add(hem);
  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); parent.add(o); parts.push(o); return o; };
  const sockMat = opts.sock !== undefined ? sockMaterial(opts.sock, m.trim.color) : m.sock;
  // body (front of the player faces +z)
  add(root, GEO.chest, m.shirt, 0, 1.3, 0).userData.flap = true;
  add(root, GEO.shoulders, m.shoulders || m.shirt, 0, 1.54, 0);
  add(root, GEO.collar, m.trim || WHITE, 0, 1.607, 0);   // (2.0) a collar round the neck (the old white V stuck out upside down)
  add(root, GEO.shorts, m.shorts, 0, 0.98, 0);
  add(root, GEO.neck, skin, 0, 1.63, 0);
  const head = new THREE.Bone(); head.position.y = 1.77; root.add(head);
  // (2.0) a sculpted head with a painted face, a hairstyle, and a beard / stubble on some players
  const HS = [0.93, 1.07, 1];   // (the head is a bit narrower and taller than round)
  const hairCol = hairMat(opts.hair || hairFor(si)), facial = Math.random();
  const stubble = !opts.noBeard && facial > 0.55 && facial < 0.8, beard = !opts.noBeard && facial >= 0.8;
  add(head, GEO.head, faceMat(skin, stubble || beard)).scale.set(...HS);
  if (!opts.hat) {
    const style = opts.hairStyle || pickStyle(si);
    if (style !== 'shaved') add(head, GEO.hairs[style], hairCol).scale.set(...HS);
  } else { opts.hat.position.set(0, 0.075, -0.005); opts.hat.scale.setScalar(1.15); head.add(opts.hat); }
  if (beard) { add(head, GEO.beard, hairCol).scale.set(...HS); add(head, GEO.moustache, hairCol, 0, -0.045, 0.106); }
  for (const s of [-1, 1]) add(head, GEO.ear, skin, s * 0.1, 0.004, -0.008).rotation.y = s * 0.35;
  // eyes: set into the sockets (the brows, lids and lips are painted on the face)
  for (const ex of [-0.0355, 0.0355]) {
    add(head, GEO.eye, EYE_W, ex, 0.017, 0.093).scale.set(1.25, 0.7, 0.55);
    add(head, GEO.pupil, EYE_P, ex, 0.017, 0.0995).scale.set(1, 1, 0.5);
  }
  add(head, GEO.nose, skin, 0, -0.01, 0.1);
  // shirt numbers: big on the back, small on the front
  if (!opts.noNumber) {   // (referees have no numbers)
    const num = opts.num ?? NUMBERS[slot] ?? slot + 1;   // (opts.num: a sub's own number)
    const nm = opts.shirtName ? String(opts.shirtName).trim().split(/\s+/).pop().toUpperCase().slice(0, 12) : '';
    // back + front numbers in one mesh (0.8: one draw call) · (5.0) with his NAME across the back, above the number
    // (one picture: the name along the top, the number under it — each plate shows its own part)
    const numTex = nm ? shirtTex(num, nm, m.ink, m.edge || 'rgba(0,0,0,0)') : numberTex(num, m.ink, m.edge || 'rgba(0,0,0,0)');
    const back = GEO.numPlate.clone(), front = GEO.numFront.clone(), list = [back, front];
    if (nm) for (const g of [back, front]) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * NAME_SPLIT); }
    back.rotateY(Math.PI); back.translate(0, 1.36, -NUM_BACK_Z);
    front.translate(-0.075, 1.45, NUM_FRONT_Z);
    if (nm) list.push(GEO.nameStrip.clone());
    const nums = new THREE.Mesh(mergeGeometries(list), new THREE.MeshBasicMaterial({ map: numTex, transparent: true }));
    list.forEach((g) => g.dispose()); nums.userData.ownGeo = true; root.add(nums);
  }
  // (5.0) boots: an upper, a flash + laces and a soleplate, each in its own colour
  const bset = opts.boot !== undefined ? [opts.boot, opts.boot === 0xffffff || opts.boot === 0xf8fafc ? 0x111111 : 0xffffff, 0x1f2937] : BOOT_SETS[Math.floor(Math.random() * BOOT_SETS.length)];
  const bootM = plainMat(bset[0], 0.36), flashM = plainMat(bset[1], 0.5), soleM = plainMat(bset[2], 0.55), studM = plainMat(0xc8ccd2, 0.35);
  const longArms = !!opts.longSleeves && !opts.jacket, sleeveM = longArms ? (m.longSleeve || m.shoulders || skin) : null;
  const legs = [], arms = [];
  const bones = [torso, head, hem], elbows = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Bone(); hip.position.set(s * 0.1, 0.95, 0); root.add(hip);
    const knee = new THREE.Bone(); knee.position.y = -0.44; hip.add(knee);
    const foot = new THREE.Bone(); foot.position.y = -0.42; knee.add(foot);
    if (!opts.noLegs) {   // (online players: their legs come from their boots instead)
      add(hip, GEO.shortLeg, m.shorts, 0, 0.06, 0);
      add(hip, GEO.thigh, opts.trousers || skin);   // (managers: long trousers)
      add(knee, GEO.shin, opts.trousers || sockMat);
      add(knee, GEO.sockTop, opts.trousers || m.sockTop || sockMat, 0, 0.02, 0);   // turnover in the trim colour (the stripes are painted on)
      add(foot, GEO.boot, bootM); add(foot, GEO.sole, soleM); add(foot, GEO.studs, studM); add(foot, GEO.bootStripe, flashM); add(foot, GEO.laces, flashM);
    }
    legs.push({ hip, knee });
    const sh = new THREE.Bone(); sh.position.set(s * 0.232, 1.5, 0); root.add(sh);
    add(sh, GEO.sleeve, m.sleeve || m.shirt); add(sh, GEO.upperArm, opts.jacket || sleeveM || skin);   // (managers: long sleeves) (5.0: cold nights: some players wear long sleeves)
    if (opts.captain && s === 1) add(sh, GEO.armband, opts.captain, 0, -0.135, 0);   // (5.0) the captain's armband, on his left arm
    const elbow = new THREE.Bone(); elbow.position.y = -0.3; elbow.rotation.x = -0.35; sh.add(elbow);
    bones.push(hip, knee, foot, sh, elbow); elbows.push(elbow);
    add(elbow, GEO.foreArm, opts.jacket || (gk ? (m.shoulders || m.shirt) : sleeveM || skin));
    if (longArms && !gk) add(elbow, GEO.cuff, m.trim || WHITE, 0, -0.282, 0);
    add(elbow, gk ? GEO.glove : GEO.hand, gk ? GK_GLOVE : opts.gloves ? PLAYER_GLOVE : skin, 0, -0.3, 0);   // (5.0) thin gloves on cold nights
    sh.rotation.z = s * 0.1; arms.push(sh);
  }
  // soft shadow on the grass under the player
  if (!opts.noShadow) { const sh = new THREE.Mesh(SHADOW_GEO, SHADOW_MAT); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.012; root.add(sh); }   // (match players: one shared shadow mesh, see Match.drawShadows)
  root.userData = { legs, arms, head, elbows, hem };
  bakePlayer(root, parts, torso, bones);
  return root;
}

// ---------- 0.8: ONE MESH PER PLAYER (the frame-rate fix) ----------
// A player used to be ~42 separate meshes = 42 draw calls; a full match was ~700 a frame (twice in VR),
// so the headset fell to 15–30 fps whenever players were in view (and went back to 72 looking down).
// Now all the parts are baked into ONE skinned mesh: the joints that move (hips, knees, shoulders, head…)
// are bones, so every animation works exactly as before, and the kit pictures (shirt, sleeves, shorts,
// socks) are packed into one picture per kit (an atlas). Plain-coloured parts (skin, hair, boots, eyes…)
// use a white spot in the atlas and get their colour from the vertices.
// A player is now 3 draw calls: body, numbers, shadow.
const ATLAS_W = 1024, ATLAS_H = 512, PAD = 4;
const ATLAS_SLOTS = [[0, 0, 512, 512], [512, 0, 256, 256], [768, 0, 256, 256], [512, 256, 256, 256], [768, 256, 128, 128], [896, 256, 128, 128], [768, 384, 128, 128]];
const ATLAS_WHITE = [(896 + 64) / ATLAS_W, 1 - (384 + 64) / ATLAS_H];   // the white corner (896..1024, 384..512)
const atlasCache = new WeakMap();   // kit's first texture → Map(list of textures → { mat, regions })
function atlasFor(maps) {
  const key = maps.map((t) => t.uuid).join('|'), anchor = maps[0] || WHITE;
  let byKey = atlasCache.get(anchor);
  if (!byKey) { byKey = new Map(); atlasCache.set(anchor, byKey); }
  if (byKey.has(key)) return byKey.get(key);
  const c = document.createElement('canvas'); c.width = ATLAS_W; c.height = ATLAS_H;
  const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, ATLAS_W, ATLAS_H);
  const regions = new Map();
  maps.slice(0, ATLAS_SLOTS.length).forEach((t, i) => {
    const [x, y, w, h] = ATLAS_SLOTS[i], img = t.image, off = t.wrapS === THREE.RepeatWrapping ? (t.offset.x % 1 + 1) % 1 : 0;
    if (off) {   // the texture was turned round the body (offset): bake that in
      const sx = Math.round(off * img.width), wa = w * (img.width - sx) / img.width;
      g.drawImage(img, sx, 0, img.width - sx, img.height, x, y, wa, h);
      if (sx > 0) g.drawImage(img, 0, 0, sx, img.height, x + wa, y, w - wa, h);
    } else g.drawImage(img, x, y, w, h);
    // (0.8) a fine fabric weave on the kit, so shirts and shorts don't look like plastic up close
    g.save(); g.fillStyle = fabricPattern(g); g.fillRect(x, y, w, h); g.restore();
    regions.set(t, { u0: (x + PAD) / ATLAS_W, du: (w - 2 * PAD) / ATLAS_W, v0: 1 - (y + h - PAD) / ATLAS_H, dv: (h - 2 * PAD) / ATLAS_H });
  });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const out = { mat: new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.66, envMapIntensity: 0.45 }), regions };
  addMud(out.mat);   // (5.0) muddy in the rain
  byKey.set(key, out);
  return out;
}
// (5.0) MUD: in a rain match the boots, socks, knees and shorts slowly get splashed with mud as the match goes on.
// One number for everyone (MUD.value, 0 = clean … 1 = filthy, main.js sets it); the splashes are fixed to each
// player's body, so they don't crawl about when he runs. Cheap: skipped completely when it's 0.
export const MUD = { value: 0 };
// (5.0) SWEAT: late in a match the players' skin (face, neck, arms, legs) gets a wet shine under the lights. 0 … 1, main.js sets it.
export const SWEAT = { value: 0 };
function addMud(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uMud = MUD; sh.uniforms.uSweat = SWEAT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMudP;\nattribute float aSkin;\nvarying float vSkin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMudP = position; vSkin = aSkin;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vMudP; uniform float uMud; varying float vSkin; uniform float uSweat;
float mudH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float mudN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(mudH(i), mudH(i + vec3(1.0, 0.0, 0.0)), f.x), mix(mudH(i + vec3(0.0, 1.0, 0.0)), mudH(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(mudH(i + vec3(0.0, 0.0, 1.0)), mudH(i + vec3(1.0, 0.0, 1.0)), f.x), mix(mudH(i + vec3(0.0, 1.0, 1.0)), mudH(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  if (uMud > 0.001) {
    float low = 1.0 - smoothstep(0.06, 0.72, vMudP.y);
    float n = mudN(vMudP * 23.0) * 0.6 + mudN(vMudP * 6.5) * 0.4;
    float m = smoothstep(0.55, 0.85, n + (low * 0.42 + 0.05) * uMud - 0.12) * clamp(low + 0.15, 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.21, 0.15, 0.1), m * min(1.0, uMud * 1.3) * 0.88);
  }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.2, vSkin * uSweat);   // sweaty skin shines under the lights
  diffuseColor.rgb *= 1.0 - 0.08 * vSkin * uSweat;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += vec3(1.0, 0.95, 0.9) * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0) * 0.18 * vSkin * uSweat;   // a wet sheen round the edges`);
  };
  mat.customProgramCacheKey = () => 'vrcm-mud-2';
}
let _fabric = null;
function fabricPattern(g) {
  if (!_fabric) {
    const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
      const k = ((i + j) % 4 < 2 ? 1 : -1) * 0.05 + (Math.random() - 0.5) * 0.05;   // little diagonal weave + noise
      x.fillStyle = k > 0 ? `rgba(255,255,255,${k.toFixed(3)})` : `rgba(0,0,0,${(-k).toFixed(3)})`; x.fillRect(i, j, 1, 1);
    }
    _fabric = c;
  }
  return g.createPattern(_fabric, 'repeat');
}
function bakePlayer(root, parts, torso, bones) {
  root.updateMatrixWorld(true);
  const maps = [];
  for (const p of parts) { const t = p.material.map; if (t && t.image && !maps.includes(t)) maps.push(t); }
  maps.sort((a, b) => b.image.width * b.image.height - a.image.width * a.image.height);   // (2.0) the shirt, then the face, get the big slots
  const A = atlasFor(maps), geos = [], geosLo = [], hemI = bones.findIndex((b) => b.userData && b.userData.hem);
  for (const p of parts) {
    const bone = p.parent === root ? torso : p.parent, bi = bones.indexOf(bone);
    const isSkin = SKINS.includes(p.material) || FACE_MATS.has(p.material);
    for (const lo of [false, true]) {   // (2.0) the full model, then the far-away one
    if (lo && LO_SKIP.has(p.geometry)) continue;
    const geo = (lo ? GEO_LO.get(p.geometry) || p.geometry : p.geometry).clone();
    geo.applyMatrix4(p.matrixWorld);   // (the root is at the origin while it's built)
    const n = geo.attributes.position.count, uv = geo.attributes.uv, R = p.material.map ? A.regions.get(p.material.map) : null;
    for (let i = 0; i < n; i++) {
      if (R) uv.setXY(i, R.u0 + Math.min(1, Math.max(0, uv.getX(i))) * R.du, R.v0 + Math.min(1, Math.max(0, uv.getY(i))) * R.dv);
      else uv.setXY(i, ATLAS_WHITE[0], ATLAS_WHITE[1]);
    }
    const col = new Float32Array(n * 3), c = p.material.color || new THREE.Color(1, 1, 1);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { si[i * 4] = Math.max(0, bi); sw[i * 4] = 1; }
    if (p.userData.flap && hemI >= 0) {   // (5.0) the lower shirt follows the hem joint (more toward the bottom)
      const P = geo.attributes.position;
      for (let i = 0; i < n; i++) { const w = sm(1.33, 1.06, P.getY(i)); if (w > 0) { si[i * 4 + 1] = hemI; sw[i * 4] = 1 - w; sw[i * 4 + 1] = w; } }
    }
    geo.setAttribute('aSkin', new THREE.Float32BufferAttribute(new Float32Array(n).fill(isSkin ? 1 : 0), 1));   // (5.0) for the sweat shine
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color', 'skinIndex', 'skinWeight', 'aSkin'].includes(k)) geo.deleteAttribute(k);
    (lo ? geosLo : geos).push(geo);
    }
    p.parent.remove(p);
  }
  // all indexed or none (mergeGeometries needs them the same)
  const bake = (gs) => {
    const anyIndexed = gs.some((g) => g.index), allIndexed = gs.every((g) => g.index);
    const list = anyIndexed && !allIndexed ? gs.map((g) => (g.index ? g.toNonIndexed() : g)) : gs;
    const merged = mergeGeometries(list, false);
    gs.forEach((g) => g.dispose()); if (list !== gs) list.forEach((g) => g.dispose());
    return merged;
  };
  const merged = bake(geos), mergedLo = bake(geosLo);
  merged.computeBoundingSphere(); mergedLo.boundingSphere = merged.boundingSphere.clone();
  const body = new THREE.SkinnedMesh(merged, A.mat);
  body.userData.ownGeo = true; body.userData.geoHi = merged; body.userData.geoLo = mergedLo; body.userData.far = false;
  root.add(body);
  root.updateMatrixWorld(true);
  body.bind(new THREE.Skeleton(bones));
  root.userData.body = body;
}
const SHADOW_GEO = new THREE.CircleGeometry(0.5, 24);
const SHADOW_MAT = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
})();

// a speech bubble (white = mad / talking, green = encouraging), as a texture for a Sprite
export function bubbleTexture(text, good = false) {
  const mad = good === 'mad'; if (mad) good = false;   // (the manager's angry team-talk lines: red)
  const bg = good ? '#dcfce7' : mad ? '#fee2e2' : '#ffffff', fg = good ? '#14532d' : mad ? '#7f1d1d' : '#111827';   // encouragement = green
  const c = document.createElement('canvas'); c.width = 512; c.height = 168;
  const g = c.getContext('2d');
  g.font = '900 64px sans-serif';
  const w = Math.min(496, g.measureText(text).width + 70), x0 = 256 - w / 2;
  g.fillStyle = bg; g.strokeStyle = good ? '#16a34a' : mad ? '#dc2626' : '#111827'; g.lineWidth = 7;
  g.beginPath(); g.roundRect(x0, 8, w, 120, 40); g.moveTo(236, 126); g.lineTo(256, 160); g.lineTo(276, 126); g.fill(); g.stroke();
  g.fillStyle = bg; g.fillRect(238, 118, 36, 10);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let s = 64; while (g.measureText(text).width > w - 40 && s > 24) { s -= 4; g.font = `900 ${s}px sans-serif`; }
  g.fillText(text, 256, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const CORNER_CARRY = 1.17, CORNER_LIFT = 1.09;   // (3.0) see cornerKick (tuned with tests)
const _fightT = new THREE.Vector3(), _shM = new THREE.Matrix4(), _fightU = new THREE.Vector3();

export class Match {
  // opts: { scene, teams:[clubA, clubB], kits:[kitA, kitB], strengths:[sA, sB], userSlot, minutes, homeIs: 0|1, onGoal, onWhistle }
  constructor(opts) {
    this.o = opts;
    this.scene = opts.scene;
    this.group = new THREE.Group(); this.scene.add(this.group);
    this.score = [0, 0];
    this.clock = 0;                        // real seconds played
    this.length = opts.minutes * 60;       // real seconds for 90 minutes
    this.half = 1;
    // 0.6: the game clock in match minutes, ADDED TIME at the end of each half and the LAST ATTACK
    this.gameMin = 0; this.stoppage = null; this.lastAttack = null; this.addedNow = 0;
    this.halfEvents = { goals: 0, cards: 0, fouls: 0 };
    this.finished = false;
    this.frozen = true;                    // ball held still (kick-offs, restarts)
    this.restart = null;                   // { kind, team, spot, t, taker }
    this.held = null;                      // keeper holding the ball
    this.touches = [];                     // [{ team, user, p, t }]
    this.userStats = { goals: 0, assists: 0, touches: 0, tackles: 0, passes: 0, saves: 0, shots: 0 };   // (1.0 + tackles, passes, saves, shots: for the half-time talk)
    this.lastTouch = { team: 0, user: false, p: null, t: 0 };
    this.shot = null;                      // current shot keepers are reacting to
    this.colliders = [];
    this.message = ''; this.msgT = 0;
    this.style = [teamStyle(opts.styles && opts.styles[0]), teamStyle(opts.styles && opts.styles[1])];
    this.players = [];
    // FORMATIONS (0.5): each team lines up in its own shape (4-3-3, 4-4-2, 4-2-3-1, 3-5-2, 5-3-2, 4-1-2-1-2)
    this.form = [0, 1].map((t) => (FORMATIONS[(opts.formations && opts.formations[t]) || '433'] || FORMATIONS['433']).slots);
    const mats = opts.kits.map(kitMats); this.mats = mats;
    this.gkMats0 = null;   // (2.0) (our keeper kit, for a keeper who comes on for you)
    const gkMats = [kitMats({ shirt: '#22c55e', shorts: '#111827', trim: '#14532d', second: '#16a34a', pattern: 'pin', badge: opts.kits[0].badge }),
                    kitMats({ shirt: '#facc15', shorts: '#111827', trim: '#111827', second: '#eab308', pattern: 'pin', badge: opts.kits[1].badge })];
    this.gkMats0 = gkMats[0];
    // (5.0) COLD NIGHTS: lots of players wear long sleeves, some wear gloves (and you can see their breath)
    this.cold = opts.cold || 0;
    // (5.0) CAPTAINS: each team's best player (not you) wears the armband
    const captains = [0, 1].map((team) => {
      let best = -1, bv = -1e9;
      for (let slot = 0; slot < 11; slot++) {
        if (team === 0 && slot === opts.userSlot) continue;
        const v = opts.ratings ? opts.ratings[team][slot] : opts.offsets ? opts.offsets[team][slot] : slot === 4 ? 1 : 0;
        if (v > bv) { bv = v; best = slot; }
      }
      return best;
    });
    for (let team = 0; team < 2; team++) {
      for (let slot = 0; slot < 11; slot++) {
        if (team === 0 && slot === opts.userSlot) continue; // that's you
        // PLAYER RATINGS (0.5): each player plays to his own rating (career), else the team ± a little
        const s = opts.strengths[team] + (opts.offsets ? opts.offsets[team][slot] : rnd(-3, 3));
        // difficulty: how sharp the OTHER team is (and on Beginner your teammates are solid)
        const ai = (opts.ai || DIFFICULTY.expert)[team === 0 ? 'mine' : 'theirs'];
        const num = opts.nums && opts.nums[team] ? opts.nums[team][slot] : undefined;   // (4.0) the manager's squad: each player's own number
        const cap = slot === captains[team] ? armbandFor(slot === 0 ? (team === 0 ? '#22c55e' : '#facc15') : opts.kits[team].shirt) : null;
        const shirtName = opts.shirtNames && opts.shirtNames[team] ? opts.shirtNames[team][slot] : undefined;   // (5.0) his name on his back
        const mesh = buildPlayer(slot === 0 ? gkMats[team] : mats[team], slot, slot === 0, { noShadow: true, num, captain: cap, shirtName, ...this.dress() });
        mesh.rotation.order = 'YXZ';   // (0.9) leaning (running, heading, falling) is relative to where he faces
        this.group.add(mesh);
        const p = { team, slot, line: this.form[team][slot].line, gk: slot === 0, mesh, skill: s, ai, rating: opts.ratings ? opts.ratings[team][slot] : Math.round(s),
          num, mid: opts.mids && opts.mids[team] ? opts.mids[team][slot] : undefined, pname: opts.pnames && opts.pnames[team] ? opts.pnames[team][slot] : undefined,
          // speed in line with your own jog 3.6 / sprint ~6 m/s
          speed: (4.6 + (s - 60) * 0.05) * rnd(0.96, 1.04) * ai.speed, pos: new THREE.Vector3(), vel: new THREE.Vector3(), cool: 0, phase: Math.random() * 6,
          lefty: Math.random() < 0.2 };   // (0.9) about 1 in 5 players is left-footed
        this.players.push(p);
        this.colliders.push({ p, a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0.2, soft: true, bounce: 0.3 });
      }
    }
    // REFEREES (0.5): the referee + 2 assistants (kit clashes with nobody; the ball bounces off the ref)
    this.cards = []; this.leaving = [];
    this.ref = new Referees(this, { buildPlayer, kitMats, L, W }, [opts.kits[0].shirt, opts.kits[1].shirt, '#22c55e', '#facc15']);
    // MANAGERS (0.6): each club's manager stands in his technical area in front of the dugout,
    // with three subs on the bench. Ours is on the left of the halfway line, theirs on the right.
    this.managers = []; this.bench = [[], []];
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 });
    if (opts.teams) for (let team = 0; team < 2; team++) {
      const club = opts.teams[team]; if (!club) continue;
      const home = team === 0 ? -11 : 11, zD = -(W / 2 + 3.3);
      const dug = buildDugout(club); dug.position.set(home, 0, zD); this.group.add(dug);
      for (let i = 0; i < 3; i++) {
        const sub = buildPlayer(mats[team], 1, false, { noNumber: true });
        const { legs, arms, head } = sub.userData;
        legs[0].hip.rotation.x = legs[1].hip.rotation.x = -1.5; legs[0].knee.rotation.x = legs[1].knee.rotation.x = 1.5;
        arms[0].rotation.set(-0.75, 0, 0.12); arms[1].rotation.set(-0.75, 0, -0.12); head.rotation.y = (i - 1) * 0.3;
        sub.position.set(home + dug.userData.seatX(2 + i * 2), -0.43, zD + dug.userData.seatZ + 0.12);
        this.group.add(sub); this.bench[team].push(sub);
      }
      // the technical area: a white box on the grass in front of the dugout
      for (const [w, d, x, z] of [[6.2, 0.06, 0, -(W / 2 + 1)], [0.06, 1.9, -3.1, -(W / 2 + 1.95)], [0.06, 1.9, 3.1, -(W / 2 + 1.95)]]) {
        const ln = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineMat); ln.rotation.x = -Math.PI / 2; ln.position.set(home + x, 0.015, z); this.group.add(ln);
      }
      const mesh = buildManager({ buildPlayer, kitMats }, club);
      const M = { team, mesh, pos: new THREE.Vector3(home, 0, -(W / 2 + 1.7)), vel: new THREE.Vector3(), home, ph: Math.random() * 6,
        talkT: 10 + Math.random() * 15, emote: null, isManager: true, info: mesh.userData.manager };
      mesh.position.copy(M.pos); this.group.add(mesh); this.managers.push(M);
    }
    this.colliders.push({ p: this.ref.ref, a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0.2, soft: true, bounce: 0.3 });
    // (5.0) ball boys round the pitch (career + manager matches in a stadium) · breath on cold nights
    this.boys = opts.teams ? new BallBoys(this.group, this.scene, { buildPlayer, kitMats }, L, W) : null;
    this.breath = this.cold > 0 ? new Breath(this.group) : null;
    // SUBSTITUTIONS (0.7): each manager makes 3 changes in the second half (at a throw-in, goal kick, free kick…)
    this.subs = []; this.usedNums = [new Set(), new Set()];
    this.injuries = []; this.injQ = [];   // (0.8) hurt players: our team's (career slots) + the ones waiting to come off
    this.subPlan = opts.teams ? [0, 1].map(() => [rnd(56, 64), rnd(65, 74), rnd(75, 84)].map(Math.round)) : [[], []];
    // (4.0) MANAGER CAREER: YOU make our subs (up to 5, any time the ball is out), so our AI manager makes none
    this.mgr = !!opts.mgr; this.mgrQ = []; this.mgrSubs = 0; this.mgrOff = []; this.morale = [0, 0];
    if (this.mgr) { this.subPlan[0] = []; this.youOff = true; }
    // FIGHTS (0.7): in some matches a bad foul turns into pushing and shoving between the two teams
    this.fightPlan = opts.fight ? { min: rnd(18, 70) } : null; this.fight = null; this.fightDone = false;
    // (3.0) FIGHTS WITH YOU: after a bad foul on you, the player who did it can square up to you.
    // Hit him with your gloves and the ref punishes you: 1st hit a warning, 2nd a yellow, 3rd a red.
    this.userFightN = 0; this.userHits = 0; this.userYellows = 0; this.punchCool = 0;
    // MARKING (0.4): how well each team marks — from how good the team is (and the difficulty).
    // 1 = tight man-marking that sticks to you, 0.1 = loose, lazy and late.
    this.markQ = [0, 1].map((team) => {
      const ps = this.players.filter((q) => q.team === team);
      const sk = ps.reduce((a, q) => a + q.skill, 0) / Math.max(1, ps.length);
      return clamp((sk - 52) / 38, 0.1, 1) * clamp(ps[0] ? ps[0].ai.tackle : 1, 0.25, 1.1);
    });
    this.marks = [new Map(), new Map()];   // defender → the attacker he marks
    this.markT = [0, 0];
    this.kickoff(0, true);
  }

  // (2.0) the match is over but its replay can still be watched: take it off the pitch (dispose() later)
  park() {
    if (this.boys) this.boys.dispose();
    for (const p of [...this.players, ...(this.managers || [])]) this.endMood(p);
    if (this.bubbles) { for (const t of this.bubbles.values()) t.dispose(); this.bubbles.clear(); }
    this.scene.remove(this.group);
  }
  dispose() {
    if (this.boys) this.boys.dispose();
    if (this.breath) { this.breath.dispose(); this.breath = null; }
    for (const p of [...this.players, ...(this.managers || [])]) this.endMood(p);
    if (this.bubbles) { for (const t of this.bubbles.values()) t.dispose(); this.bubbles.clear(); }
    this.scene.remove(this.group);
    // shared materials (skins, hair, boots…) stay; per-kit + number materials are freed
    const shared = new Set([...SKINS, ...HAIRS, ...BOOTS, ...plainMats.values(), PLAYER_GLOVE, ...ARMBAND, WHITE, SOLE, GK_GLOVE, SHADOW_MAT, EYE_W, EYE_P, BROW]);
    this.group.traverse((o) => {
      if (o.userData && o.userData.ownGeo) { o.geometry.dispose(); if (o.userData.geoHi) { o.userData.geoHi.dispose(); o.userData.geoLo.dispose(); } if (o.skeleton) o.skeleton.dispose(); }
      if (!o.material) return;
      for (const mt of Array.isArray(o.material) ? o.material : [o.material]) if (!shared.has(mt)) { mt.map?.dispose(); mt.dispose?.(); }
    });
  }

  // (5.0) long sleeves / gloves for a player (more on cold nights; a few players always wear long sleeves)
  dress() {
    const c = this.cold || 0, long = Math.random() < 0.08 + 0.5 * c;
    return { longSleeves: long, gloves: c > 0 && Math.random() < (long ? 0.55 : 0.15) * c };
  }
  dir(team) { return team === 0 ? 1 : -1; }
  // formation position for a player (world coordinates), optionally shifted by the game state
  homePos(team, slot, out, ball, attacking) {
    const d = this.dir(team), F = this.form[team][slot], [fx, fz] = F.p, line = F.line;
    let x = fx * (L / 2 - 2), z = fz * (W / 2 - 4);
    if (ball) {
      const bx = ball.x * d, bz = ball.z * d;
      const st = this.style[team];
      const K = L / 115;   // the lines were tuned on a 115 m pitch: scale them to the pitch we have
      x += bx * 0.5 + (attacking ? 13 * K + st.push : -3 * K + st.drop);
      z += (bz - z) * 0.22;
      const maxX = { GK: -L / 2 + 2, DEF: 8 * K, MID: 30 * K, FWD: L / 2 - 8 }[line];
      x = clamp(x, -L / 2 + 4, maxX);
      // defenders hold a line (about the edge of the box) instead of standing on the goal line —
      // they only drop deeper when the ball is closer to goal than that
      if (line === 'DEF') x = Math.max(x, Math.min(-L / 2 + 18, bx - 3), -L / 2 + 6);
      // forwards play on the shoulder of the last defender when we attack…
      if (this.offLine && attacking && line === 'FWD') x = Math.min(maxX, Math.max(x, this.offLine[team] - 1.3));
      // …and try to stay onside (mostly — now and then one drifts too far)
      if (this.offLine && slot !== 0) x = Math.min(x, this.offLine[team] - 0.8 + (line === 'FWD' ? this.drift(team, slot) : 0));
    }
    return out.set(x * d, 0, z * d);
  }

  // SKILL MOVE: you drag the ball from one foot to the other (side to side) while a defender
  // is close → he can go the WRONG way. Beginner: always · Intermediate: 3 in 4 · Expert: 1 in 2.
  skillCheck(ball, user, time) {
    const lt = this.lastTouch;
    if (!user || this.celeb || !lt.user || time - lt.t > 0.7) { this.fs = null; return; }   // you must be dribbling
    if (Math.hypot(ball.pos.x - user.pos.x, ball.pos.z - user.pos.z) > 1.7 || ball.pos.y > 0.6) return;
    let d = null, bd = 7.5;
    for (const p of this.players) if (p.team === 1 && !p.gk && !(p.fallT > 0) && !(p.fooledT > 0)) {
      const dd = Math.hypot(p.pos.x - user.pos.x, p.pos.z - user.pos.z); if (dd < bd) { bd = dd; d = p; }
    }
    if (!d) { this.fs = null; return; }
    const fx = (d.pos.x - user.pos.x) / bd, fz = (d.pos.z - user.pos.z) / bd;
    const sp = Math.hypot(ball.vel.x - (user.vel ? user.vel.x : 0), ball.vel.z - (user.vel ? user.vel.z : 0));
    if (sp > 7) return;                                                   // that's a pass or a shot, not a skill
    const lat = (ball.vel.x - (user.vel ? user.vel.x : 0)) * -fz + (ball.vel.z - (user.vel ? user.vel.z : 0)) * fx;   // sideways, as the defender sees it
    if (Math.abs(lat) < 0.7) return;
    const s = Math.sign(lat), F = this.fs;
    if (!F || F.d !== d || s === F.s) { this.fs = { d, s, t: time }; return; }
    // the ball switched sides (left foot → right foot): did he buy it?
    const quick = time - F.t < 1.1;
    this.fs = { d, s, t: time };
    if (!quick || d.feintCD > time) return;
    const chance = d.ai.feint ?? 0.5;
    if (Math.random() < chance) {
      // he goes the wrong way: towards where the ball WAS going
      const px = -fz * F.s, pz = fx * F.s;
      d.fooledT = 1.0; d.cool = Math.max(d.cool, 1.2); d.feintCD = time + 2.5;
      d.fooledTo = new THREE.Vector3(d.pos.x + px * 2.8 - fx * 0.6, 0, d.pos.z + pz * 2.8 - fz * 0.6);
      d.vel.set(px * 3, 0, pz * 3);
      this.userStats.skills = (this.userStats.skills || 0) + 1;
      this.say('SKILL! He went the wrong way');
      if (Math.random() < 0.5) this.mood(d, 'arms', 'user', pick(['Hey!', 'Come back!', 'Not again!', 'How?!', 'Too quick!', 'Stop him!']), 1.4, 0.9);
      this.mateGood('thumbs', ['Nice skill!', 'Wow!', 'Go on!', 'Class!', 'Unreal!', 'Skills!'], 0.4, 1.5, 0.6);
      this.o.onSkill?.(true);
    } else {
      d.feintCD = time + 1.2;
      this.say('He read it!');
      this.o.onSkill?.(false);
    }
  }

  // MARKING: when the other team has the ball, defenders and midfielders each pick up an attacker
  // (the most dangerous ones first) and stay goal-side of him. Good teams re-check often and
  // stick tight; poor teams are slow to react, leave big gaps and drift back to their zone.
  updateMarks(team, dt, user, chaser) {
    this.markT[team] -= dt;
    if (this.markT[team] > 0) return;
    const q = this.markQ[team];
    this.markT[team] = 1.25 - q * 0.95;                                 // 0.3 s (great) … 1.2 s (poor)
    const M = this.marks[team], old = new Map(M); M.clear();
    const goalX = -this.dir(team) * L / 2;
    const attackers = this.mates(1 - team, user).filter((a) => !a.gk)
      // the most dangerous first (closest to our goal) — good teams make sure YOU are picked up
      .map((a) => ({ a, danger: Math.hypot(a.pos.x - goalX, a.pos.z) - (a === user ? 10 * q : 0) }))
      .filter((o) => o.danger < 62)
      .sort((x, y) => x.danger - y.danger);
    const free = this.players.filter((p) => p.team === team && !p.gk && p.line !== 'FWD' && p !== chaser && !(p.fallT > 0));
    const want = new Set(attackers.map((o) => o.a));
    // keep the same man if you still can (good markers stick, poor ones swap about)
    if (Math.random() < 0.5 + q * 0.5) for (const [d, a] of old) {
      const i = free.indexOf(d);
      if (i >= 0 && want.has(a) && d.pos.distanceTo(a.pos) < 35) { M.set(d, a); free.splice(i, 1); want.delete(a); }
    }
    for (const { a } of attackers) {
      if (!want.has(a) || !free.length) continue;
      let best = -1, bd = 1e9;
      free.forEach((d, i) => { const dd = d.pos.distanceTo(a.pos); if (dd < bd) { bd = dd; best = i; } });
      if (bd > 32) continue;                                            // nobody near enough to pick him up
      M.set(free[best], a); free.splice(best, 1);
    }
  }
  markTarget(p, base) {
    const a = this.marks[p.team].get(p);
    if (!a) return false;
    const q = this.markQ[p.team], goalX = -this.dir(p.team) * L / 2;
    const gx = goalX - a.pos.x, gz = -a.pos.z, gl = Math.hypot(gx, gz) || 1;
    const gap = 4.6 - q * 3.4;                                          // 1.2 m (tight) … 4.6 m (loose)
    const mx = a.pos.x + (gx / gl) * gap, mz = a.pos.z + (gz / gl) * gap;
    const w = 0.3 + q * 0.68;                                          // how much he follows the man vs. holds his zone
    base.x += (mx - base.x) * w; base.z += (mz - base.z) * w;
    return true;
  }

  // how far a forward is drifting past the offside line right now (re-rolled every ~4 s)
  drift(team, slot) {
    const k = team * 11 + slot, now = this.clock;
    this.drifts = this.drifts || {};
    const D = this.drifts[k];
    if (!D || now > D.until) this.drifts[k] = { v: Math.random() < 0.4 ? rnd(0.8, 3) : rnd(-1, 0), until: now + rnd(3, 6) };
    return this.drifts[k].v;
  }

  // all players of a team (AI + you), for passing decisions
  mates(team, user) {
    const list = this.players.filter((p) => p.team === team);
    if (team === 0 && user) list.push(user);
    return list;
  }

  // ---------- OFFSIDE (0.4) ----------
  // The line for `team`'s attackers, measured forwards (attacking direction = +): the 2nd-last
  // opponent (the keeper counts), but never behind the ball or the halfway line.
  offsideLine(team) {
    const d = this.dir(team), xs = [];
    for (const q of this.players) if (q.team !== team) xs.push(q.pos.x * d);
    if (team === 1 && this.lastUser) xs.push(this.lastUser.pos.x * d);   // YOU defend for team 0
    xs.sort((a, b) => b - a);
    const bx = this.ballRef ? this.ballRef.pos.x * d : 0;
    return Math.max(0, xs[1] ?? 0, bx);
  }
  // who is offside right now, if `passer` plays it (not the passer himself, not keepers)
  offsideSnapshot(team, passer) {
    const d = this.dir(team), line = this.offsideLine(team), set = new Set();
    for (const m of this.mates(team, this.lastUser)) {
      if (m === passer || m.gk) continue;
      const x = m.pos.x * d;
      if (x > 0 && x > line + 0.3) set.add(m);
    }
    // now and then the striker forgets he's offside and goes for it anyway (then the ref blows)
    return { team, set, mistake: Math.random() < 0.3 };
  }
  isOffside(team, m) { const d = this.dir(team); return m.pos.x * d > 0 && m.pos.x * d > this.offsideLine(team) + 0.3; }
  callOffside(who, team) {
    const spot = who.pos.clone();
    this.say(who === this.lastUser ? 'OFFSIDE! (you were offside)' : 'Offside!');
    this.whistle('offside');
    this.ref.onOffside(spot);
    this.setFreeKick(1 - team, spot);
  }

  // ---------- FOULS (0.4) ----------
  // a mistimed tackle: the player who had the ball falls over (AI), whistle, free kick
  // to the fouled team — or a PENALTY if it happened in the penalty box.
  foul(offender, victim, victimIsUser, ball) {
    this.halfEvents.fouls++;
    if (this.o.onTurf) this.o.onTurf(victimIsUser ? ball.pos : victim.pos, 1);   // (5.0) grass flies up
    const team = victimIsUser ? 0 : victim.team;
    const spot = ball.pos.clone();
    if (!victimIsUser) { victim.fallT = 1.9; victim.fallDir = Math.random() < 0.5 ? -1 : 1; victim.vel.set(0, 0, 0); }
    else if (Math.random() < 0.75) this.mood(offender, 'arms', 'user', pick(['I got the ball!', 'He dived!', 'No way, ref!', 'Get up!', 'Never a foul!', 'I won it!', 'That\'s soft!']), 2.2, 0.3);
    const boss = this.manager(offender.team);
    if (boss && Math.random() < 0.45) this.mood(boss, 'arms', 'ref', pick(['Never a foul!', 'Ref!', 'Come on, ref!', 'You\'re joking!', 'Open your eyes!']), 1.8, 0.5);
    offender.cool = 1.4; offender.vel.multiplyScalar(0.3);
    const d = this.dir(team);
    const inBox = spot.x * d > L / 2 - 16.5 && Math.abs(spot.z) < 20.16;
    this.whistle('foul');
    this.ref.onFoul(team, spot, inBox);
    this.o.onFoul?.(team, inBox, victimIsUser);
    // INJURIES (0.8): now and then the player who went down is hurt (he limps off at the next stoppage)
    const hurt = !victimIsUser && this.o.injRate && !victim.gk && !victim.hurt && Math.random() < this.o.injRate;
    if (hurt) this.hurtPlayer(victim);
    // the player who was fouled takes it: YOU if it was you, otherwise the AI who went down (not if he's hurt)
    const who = victimIsUser ? 'user' : hurt ? null : victim;
    if (inBox) { this.setPenalty(team, who); this.say(victimIsUser ? 'PENALTY! Your penalty' : 'PENALTY!'); }
    else { this.setFreeKick(team, spot, who); this.say(victimIsUser ? 'You were fouled! Your free kick' : 'Foul! Free kick'); }
    // the referee might book him: about 1 foul in 3 is a yellow card, 1 in 50 is a straight red
    // FIGHT (0.7): this foul starts it (the cards come when the ref has split them up)
    if (victimIsUser) this.o.onUserFouled?.(offender);   // (0.8) main decides if you're hurt
    // (3.0) he squares up to YOU now and then (not if you're hurt; at most twice a match)
    if (victimIsUser && !this.fight && this.userFightN < 2 && (this.o.canFight ? this.o.canFight() : true) && Math.random() < (this.o.userFightP ?? 0.35) && this.startUserFight(offender, spot)) return;
    if (this.fightPlan && !this.fightDone && this.gameMin >= this.fightPlan.min && this.startFight(offender, victim, victimIsUser, spot)) return;
    const r = Math.random();
    if (r < 0.02) this.book(offender, 'red'); else if (r < 0.34) this.book(offender, 'yellow');
  }

  // ---------- INJURIES (0.8) ----------
  // an AI player is hurt: he stays down a bit longer, limps, and comes off at the next stoppage
  // (if his team has a sub left). Our team's injuries go into your career (he misses games).
  hurtPlayer(p) {
    p.hurt = true; p.fallT = Math.max(p.fallT || 0, 3); p.baseSpeed = p.speed; p.speed *= 0.6;
    this.injQ.push(p);
    if (p.team === 0 && !p.subOn) this.injuries.push(p.slot);
    const num = p.num ?? NUMBERS[p.slot];
    this.say(`#${num} is hurt!`); this.msgT = 2.5;
    const M = p.team === 0 && this.manager(0);
    if (M) this.mood(M, 'arms', null, pick(['Is he OK?', 'Get the physio!', 'Oh no!', 'Stay down!', 'Medic!']), 2, 0.4);
  }
  // YOU came off injured: the rest of the match is played for you (diff = our team − theirs)
  simulateRest(diff = 0) {
    const left = Math.max(0, Math.min(1, (90 - this.gameMin) / 90)), r = diff / 10;
    const pois = (l) => { let k = 0, q = 1; const E = Math.exp(-l); do { k++; q *= Math.random(); } while (q > E); return k - 1; };
    this.score[0] += pois(1.3 * left * Math.exp(0.38 * r));
    this.score[1] += pois(1.3 * left * Math.exp(-0.38 * r));
    this.cameOff = Math.max(1, Math.floor(this.gameMin));
    this.gameMin = 90; this.minute = 90; this.half = 2;
    this.finished = true; this.frozen = true; this.so = null;
  }

  // ---------- FIGHTS (0.7) ----------
  // A bad foul and it kicks off: the player who made the foul and one of the other team go
  // chest to chest, pushing and shoving, and 3 from each team run in (some pull them apart, some
  // join in). The ref runs in, splits them up and shows the cards. Then the free kick is taken.
  startFight(off, victim, victimIsUser, spot) {
    const other = 1 - off.team, ok = (q) => !q.gk && !(q.fallT > 0) && !this.leaving.some((o) => o.p === q);
    const byDist = (a, b) => a.pos.distanceTo(spot) - b.pos.distanceTo(spot);
    const rival = this.players.filter((q) => q.team === other && q !== victim && ok(q)).sort(byDist)[0];
    if (!rival || !ok(off)) return false;
    const not = [off, rival, victim];
    const near = (team) => this.players.filter((q) => q.team === team && ok(q) && !not.includes(q) && q.pos.distanceTo(spot) < 26).sort(byDist).slice(0, 3);
    const ring = [...near(off.team), ...near(other)];
    const c = new THREE.Vector3(clamp(off.pos.x, -L / 2 + 3, L / 2 - 3), 0, clamp(off.pos.z, -W / 2 + 3, W / 2 - 3));
    if (c.distanceTo(spot) < 1.5) c.add(new THREE.Vector3(spot.z > 0 ? 0 : 0, 0, spot.z > 0 ? -2 : 2));   // (not on top of the player lying down)
    const ab = new THREE.Vector3(1, 0, 0.3).normalize();
    const F = { t: 0, dur: 8.2, c, ab, a: off, b: rival, ring, who: new Set([off, rival, ...ring]), slots: new Map(), booked: false, whistled: false };
    ring.forEach((q, i) => { const ang = (i / ring.length) * Math.PI * 2 + rnd(-0.3, 0.3), r = rnd(1.4, 2.1); F.slots.set(q, new THREE.Vector3(Math.cos(ang) * r, 0, Math.sin(ang) * r)); });
    this.fight = F; this.fightDone = true;
    if (this.restart) this.restart.t = Math.max(this.restart.t, 9);
    this.mood(off, 'push', rival, pick(['Get off me!', 'Back off!', 'What?!', "Don't touch me!"]), 4.6, 1.0);
    this.mood(rival, 'push', off, pick(['What was that?!', 'Dirty tackle!', 'Say sorry!', "Don't do that!"]), 4.6, 0.8);
    const calm = ['Leave it!', 'Calm down!', 'Walk away!', 'Not worth it!'], angry = ['Ref!', 'Off! Off!', 'Get off him!', 'Come on then!', victimIsUser ? 'Leave him alone!' : 'Disgrace!'];
    ring.forEach((q, i) => this.mood(q, pick(['arms', 'point', 'wave', 'arms']), c, pick(Math.random() < 0.45 ? calm : angry), 2.6, 1.5 + i * 0.4));
    for (const M of this.managers || []) this.mood(M, 'arms', 'ref', pick(['Ref! Do something!', 'Send him off!', 'Get in there, ref!', 'Break it up!']), 3, 1.2);
    this.say('FIGHT! Pushing and shoving!'); this.msgT = 3.5;
    this.o.onFight?.(F);
    return true;
  }
  // (3.0) a fight with YOU: the player who fouled you comes chest to chest with you, shouting, a few from
  // each team run in round you. The ref whistles, comes in and splits it up, and books him. If YOU hit
  // anyone from the other team (your gloves: tap Y), the ref punishes you too (see userPunch).
  startUserFight(off, spot) {
    const U = this.lastUser; if (!U || !U.pos) return false;
    const ok = (q) => !q.gk && !(q.fallT > 0) && !this.leaving.some((o) => o.p === q);
    if (!ok(off)) return false;
    const c = new THREE.Vector3(U.pos.x, 0, U.pos.z), byDist = (a, b) => a.pos.distanceTo(c) - b.pos.distanceTo(c);
    const near = (team) => this.players.filter((q) => q.team === team && ok(q) && q !== off && q.pos.distanceTo(c) < 26).sort(byDist).slice(0, team === 0 ? 2 : 3);
    const ring = [...near(0), ...near(1)];
    const F = { user: true, t: 0, dur: 9, splitAt: 5.4, c, a: off, b: null, ring, who: new Set([off, ...ring]), slots: new Map(), booked: false, whistled: false, hits: 0 };
    const toHim = new THREE.Vector3().subVectors(off.pos, c).setY(0); const ah = Math.atan2(toHim.x, toHim.z) || 0;
    ring.forEach((q, i) => { const ang = ah + 0.9 + (i / Math.max(1, ring.length)) * (Math.PI * 2 - 1.8) + rnd(-0.2, 0.2), r = rnd(1.6, 2.3); F.slots.set(q, new THREE.Vector3(Math.sin(ang) * r, 0, Math.cos(ang) * r)); });   // (leaves the gap between you and him)
    this.fight = F; this.fightDone = true; this.userFightN++;
    if (this.restart) this.restart.t = Math.max(this.restart.t, 10);
    this.mood(off, 'push', 'user', pick(['Come on then!', 'What?!', 'You dived!', 'Get up!', 'What you gonna do?']), 4.8, 0.6);
    const calm = ['Leave it!', 'Calm down!', 'Walk away!', 'Not worth it!'], angry = ['Ref!', 'Off! Off!', 'Get off him!', 'Leave him alone!'];
    ring.forEach((q, i) => this.mood(q, pick(['arms', 'point', 'wave', 'arms']), 'user', pick(q.team === 0 || Math.random() < 0.5 ? calm : angry), 2.6, 1.4 + i * 0.4));
    for (const M of this.managers || []) this.mood(M, 'arms', 'ref', pick(['Ref! Do something!', 'Break it up!', 'Get in there, ref!']), 3, 1.2);
    this.say('FIGHT! He wants a go at you!'); this.msgT = 3.5;
    this.o.onFight?.(F);
    return true;
  }
  userFightUpdate(dt) {
    const F = this.fight, U = this.lastUser;
    if (U && U.pos) F.c.lerp(_fightU.set(U.pos.x, 0, U.pos.z), Math.min(1, dt * 3));   // (it follows you round)
    if (!F.whistled && F.t > 2.0) { F.whistled = true; this.whistle('foul'); this.say('The ref is coming in!'); }
    if (!F.booked && F.t > F.splitAt + 0.6) { F.booked = true; if (this.players.includes(F.a)) this.book(F.a, Math.random() < 0.2 ? 'red' : 'yellow'); }
    const away = U && U.pos && F.a && F.a.pos.distanceTo(U.pos) > 7 && F.t > 3;   // you walked away from it
    if (F.t > F.dur || !this.restart || this.youOff || away) {
      for (const p of F.who) { p.cool = Math.max(p.cool, 0.6); p.knockT = 0; if (p.emote && p.emote.kind === 'push') this.endMood(p); }
      this.fight = null; this.o.onFightEnd?.(F);
    }
  }
  // you swung a glove: did it hit someone from the other team in the fight? (hand + its speed, world space)
  userPunch(hand, vel) {
    const F = this.fight; if (!F || !F.user || this.youOff || F.t < 0.4 || this.punchCool > 0) return null;
    const sp = vel.length(); if (sp < 2.2) return null;
    for (const p of F.who) {
      if (p.team === 0 || p.fallT > 0 || !this.players.includes(p)) continue;
      const dx = p.pos.x - hand.x, dz = p.pos.z - hand.z, h = Math.hypot(dx, dz);
      if (hand.y < 0.9 || hand.y > 1.95 || h > 0.38) continue;
      if ((vel.x * dx + vel.z * dz) / (h || 1) < 1.0) continue;   // (moving at him, not away)
      this.punchCool = 0.9;
      const k = 1 / (h || 1); p.knockV = new THREE.Vector3(dx * k, 0, dz * k).multiplyScalar(Math.min(2, 0.5 + sp * 0.28)); p.knockT = 0.32;
      if (sp > 5) { p.fallT = 1.5; p.fallDir = Math.random() < 0.5 ? -1 : 1; p.vel.set(0, 0, 0); }   // a hard one: he goes down
      else this.mood(p, 'arms', 'ref', pick(['Ref!', 'Did you see that?!', 'He hit me!', 'Ow!']), 2, 0.2);
      for (const q of F.ring) if (q.team === 1 && Math.random() < 0.6) this.mood(q, 'point', 'user', pick(['Off! Off!', 'Red card!', 'Ref!!']), 2.2, 0.3 + Math.random() * 0.5);
      this.userHits++; F.hits++;
      if (this.userHits === 1) {
        this.whistle('foul'); this.say("REF: That's your warning! Hit him again and you're booked"); this.msgT = 4;
        F.splitAt = Math.min(F.splitAt, F.t + 1.2); F.dur = Math.max(F.dur, F.t + 4);
        this.o.onUserWarn?.();
      } else if (this.userHits === 2) { F.splitAt = Math.min(F.splitAt, F.t + 0.6); this.bookUser('yellow'); }
      else if (this.userHits === 3) this.bookUser('red');
      return { p, n: this.userHits, hard: sp > 5 };
    }
    return null;
  }
  // (3.0) the ref books YOU (he walks up to you and shows the card); a red = you're sent off
  bookUser(card) {
    const U = this.lastUser; if (!U || !U.pos || this.youOff) return;
    this.userYellows += card === 'yellow' ? 1 : 0;
    const kind = card === 'red' ? 'red' : this.userYellows >= 2 ? 'second' : 'yellow';
    this.cards.push({ team: 0, slot: this.o.userSlot, kind, minute: this.minute || 0, user: true }); this.halfEvents.cards++;
    this.o.onCard?.(0, kind);
    if (this.restart) this.restart.t = Math.max(this.restart.t, 5.2);
    this.ref.showCard({ pos: U.pos, team: 0, user: true }, kind,
      () => { this.say(kind === 'yellow' ? 'YELLOW CARD · you, for fighting' : 'RED CARD! You are sent off for fighting'); this.msgT = 4; this.o.onUserCard?.(kind, 'show'); },
      () => { if (kind !== 'yellow') this.o.onUserCard?.(kind, 'off'); });
  }
  fightUpdate(dt) {
    const F = this.fight; F.t += dt;
    if (this.restart) this.restart.t = Math.max(this.restart.t, 2.5);
    if (F.user) { this.userFightUpdate(dt); return; }
    if (!F.whistled && F.t > 2.2) { F.whistled = true; this.whistle('foul'); this.say('The ref is coming in!'); }
    if (!F.booked && F.t > 5.4) {
      F.booked = true;
      // the cards: the one who started it always, the other one most of the time
      const bad = Math.random() < 0.25 ? 'red' : 'yellow';
      this.book(F.a, bad);
      if (Math.random() < 0.65) this.book(F.b, 'yellow');
    }
    if (F.t > F.dur || !this.restart) {
      for (const p of F.who) { p.cool = Math.max(p.cool, 0.6); if (p.emote && p.emote.kind === 'push') this.endMood(p); }
      this.fight = null;
    }
  }
  fightStep(p, dt, ball) {
    const F = this.fight, T = _fightT;
    if (F.user) {   // (3.0) a fight with you
      const U = this.lastUser, up = U && U.pos ? U.pos : F.c;
      const apart = F.t > F.splitAt ? Math.min(1, (F.t - F.splitAt) / 0.8) : 0;
      if (p === F.a) {
        T.subVectors(p.pos, up).setY(0); const d = T.length(); if (d > 1e-3) T.divideScalar(d); else T.set(1, 0, 0);
        const jos = F.t > 1.0 && F.t < F.splitAt ? Math.sin(F.t * 4.2) * 0.1 : 0;
        T.multiplyScalar(0.62 + apart * 2.2 + jos).add(up); T.y = 0;   // chest to chest with you, then pulled away
      } else T.copy(F.c).addScaledVector(F.slots.get(p), 1 + apart * 0.5);
      if (p.knockT > 0) { p.knockT -= dt; p.pos.addScaledVector(p.knockV, dt * 2.6); }   // you hit him: he staggers back
      this.steer(p, T, p.pos.distanceTo(T) > 2.5 ? p.speed * 1.1 : 2.4, dt);
      this.animate(p, ball, dt);
      if (p === F.a && !(p.knockT > 0)) p.mesh.rotation.y = Math.atan2(up.x - p.pos.x, up.z - p.pos.z);   // in your face
      return;
    }
    const apart = F.t > 4.8 ? Math.min(1, (F.t - 4.8) / 0.8) : 0;   // the ref splits them up
    if (p === F.a || p === F.b) {
      const s = p === F.a ? -1 : 1, jos = F.t > 1.2 && F.t < 4.8 ? Math.sin(F.t * 4.6) * 0.24 : 0;   // shoving back and forth
      T.copy(F.c).addScaledVector(F.ab, s * (0.38 + apart * 1.6) + jos);
    } else T.copy(F.c).addScaledVector(F.slots.get(p), 1 + apart * 0.5);
    this.steer(p, T, p.pos.distanceTo(T) > 2.5 ? p.speed * 1.1 : 2.2, dt);   // sprint in, then shove
    this.animate(p, ball, dt);
  }

  // free kick: everyone walks away from the ball for 3 seconds (so the wall is 9.15 m away),
  // and near goal the defending team lines up a wall between the ball and the goal
  setFreeKick(team, spot, who = null) {
    spot = new THREE.Vector3(clamp(spot.x, -L / 2 + 1, L / 2 - 1), CONFIG.ball.radius, clamp(spot.z, -W / 2 + 1, W / 2 - 1));
    const userOnly = who === 'user' && team === 0, aiOnly = !!who && who !== 'user';
    let taker = userOnly ? null : aiOnly ? who : this.players.filter((p) => p.team === team && !p.gk && !(p.fallT > 0))
      .sort((a, b) => a.pos.distanceTo(spot) - b.pos.distanceTo(spot))[0];
    const d = this.dir(team), goal = new THREE.Vector3(d * L / 2, 0, 0);
    const toGoal = Math.hypot(goal.x - spot.x, spot.z);
    if (!userOnly && toGoal < 34 && this.chosenTaker(team, 'fk')) taker = this.chosenTaker(team, 'fk');   // (4.0) your free-kick taker (in shooting range)
    for (const p of this.players) p.wallPos = null;
    if (toGoal < 34) {
      const u = goal.clone().sub(spot).setY(0).normalize(), side = new THREE.Vector3(-u.z, 0, u.x);
      const c = spot.clone().addScaledVector(u, 9.15); c.y = 0;
      const n = toGoal < 24 ? 4 : 3;
      const defs = this.players.filter((p) => p.team !== team && !p.gk)
        .sort((a, b) => a.pos.distanceTo(c) - b.pos.distanceTo(c)).slice(0, n);
      defs.forEach((p, i) => { p.wallPos = c.clone().addScaledVector(side, (i - (n - 1) / 2) * 0.62); });
    }
    this.restart = { kind: 'free', team, spot, t: 3.3, back: 3, taker, toGoal, userOnly, aiOnly };
    this.frozen = true; this.shot = null; this.held = null; this.offside = null;
    if (userOnly) this.o.onFreeKick?.(team, spot, true);
  }
  setPenalty(team, who = null) {
    const d = this.dir(team), spot = new THREE.Vector3(d * (L / 2 - 11), CONFIG.ball.radius, 0);
    // fouled in the box: the player who was fouled takes it (you, or the AI who went down)
    const youTake = team === 0 && (who === 'user' || (!who && this.o.userSlot === 9));
    const aiOnly = !!who && who !== 'user';
    const taker = youTake ? null : this.chosenTaker(team, 'pen') || (aiOnly ? who : (this.players.find((p) => p.team === team && p.slot === 9 && !(p.fallT > 0))
      || this.players.filter((p) => p.team === team && !p.gk).sort((a, b) => a.pos.distanceTo(spot) - b.pos.distanceTo(spot))[0]));   // (4.0: your penalty taker)
    this.o.onPenalty?.(team, spot, youTake);
    for (const p of this.players) p.wallPos = null;
    this.restart = { kind: 'penalty', team, spot, t: 3.6, back: 3, taker, toGoal: 11, userOnly: youTake, aiOnly };
    this.frozen = true; this.shot = null; this.held = null; this.offside = null;
  }
  // where a player goes while a free kick / penalty is set up
  // (1.0) CORNER PLAN (made once per corner, again if who takes it changes)
  cornerPlan(R, user) {
    const userTakes = !!R.userTakes;
    if (R.plan && R.plan.userTakes === userTakes) return R.plan;
    const att = R.team, def = 1 - att, d = this.dir(att), gx = d * L / 2, zs = Math.sign(R.spot.z) || 1;
    const userIn = att === 0 && !!user && !userTakes && this.o.userSlot !== 0 && Math.abs(user.pos.x - gx) < 30;   // you go up for it (not if you're our keeper, or far away: 3.0)
    const ok = (p) => !p.gk && !p.hurt && !(p.fallT > 0) && !p.subOn;
    const air = (p) => (p.line === 'FWD' ? 2 : p.line === 'DEF' ? 1.6 : 1) + (p.skill || 70) / 100;
    const takerAI = userTakes ? null : R.taker;
    const far = (p) => Math.hypot(p.pos.x - (gx - d * 7), p.pos.z) / 22;   // (3.0) good in the air AND near enough to get there
    const box = this.players.filter((p) => p.team === att && ok(p) && p !== takerAI).sort((a, b) => (air(b) - far(b)) - (air(a) - far(a))).slice(0, userIn ? 1 : 2);
    const spots = [new THREE.Vector3(gx - d * 5.5, 0, zs * 2.2), new THREE.Vector3(gx - d * 9.5, 0, -zs * 0.8), new THREE.Vector3(gx - d * 6.5, 0, -zs * 3.4)];
    const runs = new Map();
    box.forEach((p, i) => runs.set(p, spots[userIn ? 2 : i]));
    // the defending team: mark each runner (and you), one on the near post, two on the six-yard line
    const threats = [...box.map((p) => p.pos)]; if (userIn) threats.push(user.pos);
    const defs = this.players.filter((p) => p.team === def && ok(p)).sort((a, b) => (a.line === 'DEF' ? 0 : 1) - (b.line === 'DEF' ? 0 : 1) || Math.abs(a.pos.x - gx) - Math.abs(b.pos.x - gx));
    const marks = new Map(), zones = new Map(), free = [...defs];
    for (const th of threats) {
      let bi = -1, bd = 1e9;
      free.forEach((q, i) => { const dd = q.pos.distanceTo(th); if (dd < bd) { bd = dd; bi = i; } });
      if (bi >= 0) marks.set(free.splice(bi, 1)[0], th);
    }
    const zoneSpots = [new THREE.Vector3(gx - d * 0.9, 0, zs * 3.3), new THREE.Vector3(gx - d * 5.5, 0, 1.8), new THREE.Vector3(gx - d * 5.5, 0, -1.8)];
    zoneSpots.forEach((z) => { if (free.length) zones.set(free.shift(), z); });
    return (R.plan = { userTakes, userIn, runs, marks, zones, gx, d });
  }
  cornerTarget(p, R, user) {
    const P = this.cornerPlan(R, user);
    if (P.runs.has(p)) return P.runs.get(p);
    if (P.marks.has(p)) {   // goal-side of your man
      const th = P.marks.get(p), to = new THREE.Vector3(P.gx - th.x, 0, -th.z * 0.3).normalize();
      return new THREE.Vector3(th.x + to.x * 0.9, 0, th.z + to.z * 0.9);
    }
    if (P.zones.has(p)) return P.zones.get(p);
    // everyone else: their normal spot, but OUTSIDE the box
    const h = this.homePos(p.team, p.slot, new THREE.Vector3(), R.spot, p.team === R.team).clone();
    if (Math.abs(h.x - P.gx) < 18 && Math.abs(h.z) < 21) h.x = P.gx - P.d * 19;
    return h;
  }

  setPieceTarget(p, R) {
    const mine = p.team === R.team, d = this.dir(R.team);
    if (R.kind === 'penalty') {
      if (p.gk && !mine) return new THREE.Vector3(d * (L / 2 - 0.4), 0, 0);   // keeper on his line
      if (p.gk) return null;
      // everyone else: outside the box, behind the penalty spot
      const bx = d * (L / 2 - 18.5 - (p.slot % 3) * 1.5);
      return new THREE.Vector3(Math.abs(p.pos.x) > L / 2 - 18 && Math.sign(p.pos.x) === d ? bx : p.pos.x, 0, clamp(p.pos.z, -16, 16));
    }
    if (p.wallPos) return p.wallPos;
    const away = p.pos.clone().sub(R.spot).setY(0), dist = away.length();
    if (!mine && dist < 9.6) return R.spot.clone().addScaledVector(away.normalize(), 9.8).setY(0);   // walk back 10 yards
    if (mine && dist < 2.5) return R.spot.clone().addScaledVector(away.normalize(), 3).setY(0);
    return null;   // far enough away: stay
  }
  // (0.8) who must keep out of a 6-yard box right now: { team (the team with the ball), end (+1/-1) } or null
  clearBox() {
    const R = this.restart;
    if (R && R.kind === 'goalkick') return { team: R.team, end: Math.sign(R.spot.x) || 1 };
    if (this.held) return { team: this.held.team, end: Math.sign(this.held.pos.x) || 1 };
    return null;
  }
  // the floodlight shadows: made once, moved every frame
  makeFloodShadows() {
    const lights = (this.o.lights || []).filter((l) => l.pos);
    if (lights.length < 2) return;   // daylight / indoors: just the blob under each player
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, 0.5);   // starts at the feet, goes along +z
    const mat = new THREE.MeshBasicMaterial({ map: floodShadowTex(), transparent: true, opacity: 0.3, depthWrite: false, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2 });
    this.flood = new THREE.InstancedMesh(geo, mat, this.players.length * lights.length);
    this.flood.renderOrder = 1; this.flood.frustumCulled = false; this.flood.userData.ownGeo = true;
    this.floodLights = lights; this.group.add(this.flood);
  }
  floodStep() {
    if (!this.flood) return;
    let i = 0;
    for (const p of this.players) {
      const show = p.mesh.visible && !(p.fallT > 0);
      for (const L0 of this.floodLights) {
        const dx = p.pos.x - L0.pos.x, dz = p.pos.z - L0.pos.z, d = Math.hypot(dx, dz) || 1;
        const len = show ? Math.min(6, Math.max(0.8, 1.85 * d / L0.pos.y)) : 0;
        SH_Q.setFromAxisAngle(UPV, Math.atan2(dx, dz));
        SH_P.set(p.pos.x, 0.013, p.pos.z); SH_S.set(show ? 0.7 : 0, 1, len);
        this.flood.setMatrixAt(i++, SH_M.compose(SH_P, SH_Q, SH_S));
      }
    }
    this.flood.instanceMatrix.needsUpdate = true;
  }
  holdBoxClear() {
    const B = this.clearBox(); if (!B) return;
    for (const p of this.players) if (p.team !== B.team && pushOutOfBox(p.pos, B.end)) p.mesh.position.set(p.pos.x, p.jumpY || 0, p.pos.z);
  }
  // after the 3 seconds: nobody from the other team is allowed nearer than 9.15 m
  holdSetPieceLines() {
    const R = this.restart; if (!R || (R.kind !== 'free' && R.kind !== 'penalty') || R.back > 0) return;
    const d = this.dir(R.team);
    for (const p of this.players) {
      if (p === R.taker) continue;
      if (R.kind === 'penalty') {
        if (p.gk && p.team !== R.team) continue;
        if (Math.sign(p.pos.x) === d && Math.abs(p.pos.x) > L / 2 - 17.5 && Math.abs(p.pos.z) < 21) p.pos.x = d * (L / 2 - 17.5);
        continue;
      }
      if (p.team === R.team) continue;
      const dx = p.pos.x - R.spot.x, dz = p.pos.z - R.spot.z, dist = Math.hypot(dx, dz);
      if (dist < 9.15 && dist > 0.01) { p.pos.x = R.spot.x + (dx / dist) * 9.15; p.pos.z = R.spot.z + (dz / dist) * 9.15; }
    }
  }

  // ---------- kick-offs & restarts ----------
  kickoff(team, first = false) {
    if (this.fight) { for (const q of this.fight.who) this.endMood(q); this.fight = null; }   // (a fight never carries on past a kick-off)
    const v = new THREE.Vector3();
    for (const p of this.players) {
      this.homePos(p.team, p.slot, v);
      v.x = this.dir(p.team) > 0 ? Math.min(v.x, -1) : Math.max(v.x, 1); // own half
      p.pos.copy(v); p.vel.set(0, 0, 0);
    }
    let taker = this.players.find((p) => p.team === team && p.slot === 9);
    if (!taker && !(team === 0 && this.o.userSlot === 9)) taker = this.players.find((p) => p.team === team && !p.gk);   // striker sent off
    if (taker) taker.pos.set(-this.dir(team) * 0.5, 0, 0);
    this.restart = { kind: 'kickoff', team, spot: new THREE.Vector3(0, CONFIG.ball.radius, 0), t: first ? 2.5 : 1.8, taker };
    this.frozen = true; this.held = null; this.shot = null;
    this.koTaker = null;
    if (this.celeb) { this.celeb = null; this.resetPoses(); }
    this.say(first ? `Kick-off! Referee: ${this.ref ? this.ref.name : ''}` : 'Kick-off');
    this.o.onKickoff?.(team, first);   // main puts YOU back in your position
  }

  setRestart(kind, team, spot) {
    const near = (kind === 'corner' && this.chosenTaker(team, 'corner')) || this.players.filter((p) => p.team === team && (kind === 'goalkick' ? p.gk : !p.gk))
      .sort((a, b) => a.pos.distanceTo(spot) - b.pos.distanceTo(spot))[0];   // (4.0: your corner taker)
    this.restart = { kind, team, spot, t: 1.6, taker: near }; this.cornerBall = null;
    this.frozen = true; this.shot = null; this.offside = null;
    for (const p of this.players) p.wallPos = null;
    this.say({ throw: 'Throw-in', corner: 'Corner', goalkick: 'Goal kick' }[kind]);
    if (this.boys && this.ballRef) this.boys.trigger(spot, this.ballRef);   // (5.0) a ball boy throws it back
    this.ref?.onRestart(kind, team, spot);
  }

  say(t) { this.message = t; this.msgT = 2.2; }

  // ---------- ADDED TIME + THE LAST ATTACK (0.6) ----------
  get minuteText() { return this.addedNow ? `${this.minute}+${this.addedNow}'` : `${this.minute || 0}'`; }
  startStoppage(base) {
    const H = this.halfEvents;
    let n = Math.round(1 + H.goals * 0.5 + H.cards * 0.5 + H.fouls * 0.12 + Math.random() * 1.2);
    n = base === 45 ? THREE.MathUtils.clamp(n, 1, 4) : THREE.MathUtils.clamp(n + 1, 2, 6);
    this.stoppage = { base, added: n, end: base + n };
    this.say(`+${n} MINUTE${n > 1 ? 'S' : ''} OF ADDED TIME`);
    this.ref.showAdded(n);
  }
  // is a set piece a chance to score? (penalty, corner, free kick or long throw near their goal)
  dangerRestart(R) {
    const deep = R.spot.x * this.dir(R.team);
    return R.kind === 'penalty' || R.kind === 'corner' || (R.kind === 'free' && deep > L / 2 - 35) || (R.kind === 'throw' && deep > L / 2 - 22);
  }
  // which team (if any) is attacking right now
  attacking(ball) {
    const R = this.restart;
    if (R) return this.dangerRestart(R) ? R.team : null;
    const T = this.lastTouch.team;
    if (T !== 0 && T !== 1) return null;
    return ball.pos.x * this.dir(T) > 12 ? T : null;   // the ball is well into their half
  }
  // added time is up: blow now? (not while an attack is on — the ref lets it finish)
  timeUp(dt, ball) {
    if (this.celeb || this.pendingKickoff) return false;              // a goal: let them celebrate, blow at the kick-off
    if (this.restart && this.restart.kind === 'kickoff') return true;
    let LA = this.lastAttack;
    if (!LA) {
      const A = this.attacking(ball);
      if (A === null) return true;
      LA = this.lastAttack = { team: A, t: 0, touchT: this.lastTouch.t };
      this.say(A === 0 ? 'LAST ATTACK! Score now!' : 'LAST ATTACK! Stop them!');
      return false;
    }
    LA.t += dt;
    if (LA.t > 15) return true;                                       // it can't go on for ever
    const R = this.restart;
    if (R) return !(R.team === LA.team && this.dangerRestart(R));     // their ball → over; our corner / free kick → take it
    if (this.lastTouch.team !== LA.team && this.lastTouch.t !== LA.touchT) return true;   // they won it (or the keeper has it)
    if (ball.pos.x * this.dir(LA.team) < 0) return true;              // back in our own half
    return false;
  }
  endHalf(ball) {
    this.lastAttack = null; this.stoppage = null; this.addedNow = 0;
    this.halfEvents = { goals: 0, cards: 0, fouls: 0 };
    if (this.half === 1) {
      this.halfTimeDone = true; this.half = 2; this.gameMin = 45;
      // a manager whose team is losing often makes a change at half-time (0.7)
      for (let t = 0; t < 2; t++) if (this.subPlan && this.subPlan[t].length === 3 && this.score[t] < this.score[1 - t] && Math.random() < 0.6) this.subPlan[t][0] = 45;
      this.say('Half-time'); this.whistle('half');
      this.kickoff(1);
      // HALF-TIME TEAM TALK (0.6): main takes you to the locker room, so nobody kicks off yet
      if (this.o.onHalfTime && this.o.onHalfTime()) { this.restart.t = 99; this.pendingKickoff = null; this.htBreak = true; }
      return;
    }
    this.gameMin = 90;
    // a cup tie level after 90 minutes goes to a PENALTY SHOOTOUT — and you take our kicks
    if (this.cup && this.score[0] === this.score[1]) { this.whistle('full'); this.startShootout(ball); return; }
    this.finished = true; this.frozen = true; this.say('Full time'); this.whistle('full');
    const d = this.score[0] - this.score[1];
    for (const M of this.managers || []) {
      const mine = M.team === 0 ? d : -d;
      if (mine > 0) this.mood(M, 'pump', null, pick(['Get in!', 'Great win!', 'YES!']), 3, 0.3, M.team === 0);
      else if (mine < 0) this.mood(M, 'head', null, '', 2.5, 0.3);
      else this.mood(M, 'clap', null, '', 2, 0.3);
    }
    // (5.0) …and a few of the players
    const cam = this.camPos;
    const close = this.players.filter((p) => !p.gk && (!cam || Math.hypot(p.pos.x - cam.x, p.pos.z - cam.z) < 30)).sort(() => Math.random() - 0.5).slice(0, 4);
    close.forEach((p, i) => {
      const mine = p.team === 0 ? d : -d;
      const lines = mine > 0 ? ['Get in!', 'Three points!', 'Great win!', 'Yes, lads!'] : mine < 0 ? ['Good game.', 'Unlucky.', "We'll go again.", 'Not our day.'] : ['Good game!', 'Well played!', 'Fair result.', 'Tough game!'];
      this.mood(p, mine > 0 ? 'pump' : mine < 0 ? 'head' : 'clap', null, pick(lines), 2.6, 0.8 + i * 0.7, mine >= 0);
    });
  }

  goalMoods(team, aiScorer, youScored, time) {
    const losers = 1 - team, u = this.lastUser;
    const MW = this.manager(team), ML = this.manager(losers);
    if (MW) this.mood(MW, 'pump', null, pick(['YES!', 'Get in!', 'Come on!']), 2.6, 0.2, team === 0);
    if (ML) this.mood(ML, Math.random() < 0.5 ? 'head' : 'arms', null, pick(['No!', 'Wake up!', 'Defend!', 'Concentrate!', 'Sloppy!']), 2.4, 0.6);
    const gk = this.players.find((p) => p.team === losers && p.gk);
    if (gk) this.mood(gk, 'stomp', null, '', 1.4, 0.4);
    if (team === 0) {
      // we scored: a defender wants offside (at the ref), another has a go at the cheering fans
      if (youScored && u && Math.random() < 0.55) { const d = this.nearestTo(1, u.pos, 25); if (d) this.mood(d, 'claim', 'ref', pick(['Offside!', 'Ref!', 'Handball!', 'Foul!', 'Check it, ref!']), 2, 0.5); }
      if (Math.random() < 0.45) { const o = this.players.filter((p) => p.team === 1 && !p.gk && !p.emote); if (o.length) this.mood(pick(o), 'wave', 'fans', pick(['Be quiet!', 'Calm down!', 'Shhh!', 'Not so loud now!']), 2.2, 1.6); }
      // your team-mates love it
      this.goodCD = 0;
      if (youScored) this.mateGood('pump', ['What a goal!', 'Get in!', 'Superb!', 'Yes!', 'Unbelievable!', 'What a strike!', 'Worldie!'], 0.85, 2.2, 0.8);
      else if (aiScorer && this.touches.slice(-4).some((x) => x.user && time - x.t < 6)) this.mateGood('thumbs', ['Great ball!', 'What a pass!', 'Thanks!', 'Thanks, mate!', 'All you!'], 0.85, 2.2, 1.0, aiScorer);
    } else {
      // they scored: their scorer shushes our fans; if you gave the ball away, a team-mate lets you know
      if (aiScorer && Math.random() < 0.45) this.mood(aiScorer, 'shush', 'fans', 'Shhh!', 2.2, 2.2);
      const T = this.touches, mine = T.slice(-5).some((x) => x.user && time - x.t < 10);
      let blamed = false;
      if (mine && u && Math.random() < 0.6) { const m = this.nearestTo(0, u.pos, 35); if (m) { blamed = this.mood(m, Math.random() < 0.5 ? 'point' : 'arms', 'user', pick(['Wake up!', 'Come on!', 'Track back!', 'Mark him!', 'Where were you?!']), 2, 0.8); this.moodCD = (this.clock || 0) + 9; } }
      if (!blamed) { this.goodCD = 0; this.mateGood('clap', ['Heads up!', 'Keep going!', "We'll get one back!", 'Come on lads!', 'Go again!', 'Shake it off!'], 0.6, 2.2, 2.4); }
    }
  }

  // ---------- MOODS (0.6): players get MAD — at you, at the ref and at the fans ----------
  // A player turns to face who he's angry with, does a gesture and a speech bubble pops up
  // over his head for a moment. Kinds: 'arms' (arms out: "come on!"), 'head' (hands on head),
  // 'point', 'wave' (waving someone off), 'claim' (arm up: "offside!"), 'shush', 'stomp'.
  // look: 'user' | 'ref' | 'fans' | null
  mood(p, kind, look, text = '', dur = 1.8, delay = 0, good = false) {
    if (!p || p.fallT > 0 || this.leaving.some((o) => o.p === p) || !(this.players.includes(p) || (this.managers && this.managers.includes(p)))) return false;
    this.endMood(p);
    p.emote = { kind, look, text, dur, delay, t: 0, bubble: null, good };
    return true;
  }
  endMood(p) {
    const E = p.emote; if (!E) return;
    if (E.bubble) { p.mesh.remove(E.bubble); E.bubble.material.dispose(); }
    p.emote = null;
  }
  bubbleTex(text, good = false) {
    this.bubbles = this.bubbles || new Map();
    const key = (good ? 'g:' : 'b:') + text;
    let t = this.bubbles.get(key);
    if (t) { this.bubbles.delete(key); this.bubbles.set(key, t); return t; }   // (most recently used last)
    if (this.bubbles.size >= 40) { const [k0, t0] = this.bubbles.entries().next().value; this.bubbles.delete(k0); t0.dispose(); }   // (5.0) more lines now: free the oldest
    t = bubbleTexture(text, good); this.bubbles.set(key, t); return t;
  }
  // where "the fans" are for this player: the nearest stand
  fansSpot(p) {
    const ex = Math.abs(p.pos.x) / (L / 2), ez = Math.abs(p.pos.z) / (W / 2);
    return ez > ex * 0.8 ? new THREE.Vector3(p.pos.x, 0, Math.sign(p.pos.z || 1) * (W / 2 + 20)) : new THREE.Vector3(Math.sign(p.pos.x || 1) * (L / 2 + 20), 0, p.pos.z);
  }
  // the nearest AI player of a team to a spot (keepers left out)
  nearestTo(team, spot, maxD = 30, not = null) {
    let best = null, bd = maxD;
    for (const p of this.players) {
      if (p.team !== team || p.gk || p === not || p.fallT > 0 || p.emote) continue;
      const d = Math.hypot(p.pos.x - spot.x, p.pos.z - spot.z); if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  // a team-mate gets mad at YOU (not too often)
  mateMad(kind, texts, chance = 0.6, dur = 1.8) {
    const u = this.lastUser, now = this.clock || 0;
    if (!u || now < (this.moodCD || 0) || Math.random() > chance) return;
    const boss = this.manager(0);
    if (boss && !boss.emote && Math.random() < 0.35) {   // the manager has a go from the touchline
      if (this.mood(boss, 'arms', 'user', pick(['Come on!', 'Concentrate!', 'Keep it simple!', 'Switch on!']), dur)) this.moodCD = now + 9;
      return;
    }
    const m = this.nearestTo(0, u.pos, 32);
    if (m && this.mood(m, kind, 'user', pick(texts), dur)) this.moodCD = now + 9;
  }
  // a team-mate ENCOURAGES you (green bubble, clapping / thumbs up / fist pump)
  mateGood(kind, texts, chance = 0.5, dur = 1.8, delay = 0, who = null) {
    const u = this.lastUser, now = this.clock || 0;
    if (!u || now < (this.goodCD || 0) || Math.random() > chance) return false;
    const boss = this.manager(0);
    const m = who || (boss && !boss.emote && Math.random() < 0.3 ? boss : this.nearestTo(0, u.pos, 32));   // sometimes the manager says it
    if (m && this.mood(m, m === boss ? 'clap' : kind, 'user', pick(texts), dur, delay, true)) { this.goodCD = now + 7; return true; }
    return false;
  }
  manager(team) { return this.managers && this.managers.find((m) => m.team === team); }
  // ---------- (5.0) CHATTER: the players talk all through the match ----------
  // Not just at the big moments any more: they call for the ball, warn you ("Man on!"), tell you to shoot,
  // organise the defence, shout at corners, free kicks and throw-ins, waste time (or hurry up) late on,
  // and the other team talks to each other too. One line at a time, a few seconds apart, from players near
  // you so you can see it. (Talking doesn't slow anyone down: only his arms and the bubble change.)
  chatter(ball, user, time, R) {
    const now = this.clock || 0;
    if (now < (this.chatGap || 0) || this.celeb || this.fight || this.finished || this.held || (this.frozen && !this.restart)) return;
    this.chatGap = now + 0.5;   // (nothing to say: look again in half a second)
    const cd = this.chatCD || (this.chatCD = {});
    const cam = this.camPos || (user && user.pos);
    const near = (p, d = 36) => !cam || Math.hypot(p.pos.x - cam.x, p.pos.z - cam.z) < d;
    const free = (p) => !!p && !p.emote && !(p.fallT > 0) && !(p.receiveT > 0) && !this.leaving.some((o) => o.p === p) && near(p) &&
      (R || p.gk || Math.hypot(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z) > 3.5);   // (not the player about to get the ball)
    const say = (k, p, kind, look, lines, cool, good = false, dur = 1.7) => {
      if (now < (cd[k] || 0) || !free(p)) return false;
      if (!this.mood(p, kind, look, pick(lines), dur, 0, good)) return false;
      cd[k] = now + cool; this.chatGap = now + 3.4 + Math.random() * 3.2;
      return true;
    };
    const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    const oppsNear = (team, spot, r) => this.players.some((q) => q.team !== team && !(q.fallT > 0) && dist(q.pos, spot) < r) || (team === 1 && user && dist(user.pos, spot) < r);
    const mates = (team, f) => this.players.filter((q) => q.team === team && !q.gk && free(q) && f(q));
    const keeper = (team) => this.players.find((q) => q.gk && q.team === team);
    const nearest = (team, spot, not = null) => { let b = null, bd = 30; for (const q of this.players) if (q.team === team && !q.gk && q !== not && free(q)) { const d = dist(q.pos, spot); if (d < bd) { bd = d; b = q; } } return b; };
    const lt = this.lastTouch, fresh = time - lt.t < 1.6, late = this.gameMin > 80, diff = this.score[0] - this.score[1];
    // ---- set pieces
    if (R) {
      const att = R.team, def = 1 - att, goalX = this.dir(att) * L / 2;
      const inBox = (q) => Math.abs(q.pos.x - goalX) < 20 && Math.abs(q.pos.z) < 22;
      if (late && diff !== 0 && R.kind !== 'kickoff') {   // late on: the team in front slows it down, the other one hurries
        const win = diff > 0 ? 0 : 1;
        if (R.team === win && say('slow' + win, nearest(win, R.spot), 'talk', null, ['Take your time!', 'Slow it down!', 'No rush!', 'Keep it!'], 20)) return;
        if (R.team === win && say('hurry', nearest(1 - win, R.spot), 'arms', 'ref', ['Hurry up!', 'Time-wasting, ref!', 'Get on with it!', 'Come on, ref!'], 20)) return;
      }
      if (R.kind === 'corner') {
        if (Math.random() < 0.5 && say('corner-a', pick(mates(att, inBox)), 'claim', null, ['Near post!', 'Far post!', 'Put it in!', 'Whip it in!', 'Back post!', 'Here!', 'Float it!'], 5)) return;
        if (say('corner-gk', keeper(def), 'claim', null, ["Keeper's!", 'Give me room!', 'Attack it!', 'Clear it!'], 12)) return;
        say('corner-d', pick(mates(def, inBox)), 'point', null, ['Mark up!', 'Pick him up!', 'Watch the runner!', 'Stay tight!', 'Attack the ball!', "Who's got him?"], 5);
      } else if (R.kind === 'free' && Math.abs(R.spot.x - goalX) < 34 && Math.abs(R.spot.z) < 30) {
        if (say('fk-gk', keeper(def), 'point', null, ['Wall! Wall!', 'Left a bit!', 'Right a bit!', 'One more!', 'Hold the line!'], 7)) return;
        if (say('fk-d', pick(mates(def, (q) => dist(q.pos, R.spot) < 16)), 'talk', null, ['Get in the wall!', "Don't jump!", 'Stay together!', 'Mark up!'], 7)) return;
        say('fk-a', pick(mates(att, inBox)), 'claim', null, ['Bend it!', 'Go on!', 'Put it in!', 'Top corner!', 'Back post!'], 8);
      } else if (R.kind === 'throw') {
        if (say('throw-a', pick(mates(att, (q) => dist(q.pos, R.spot) < 16)), 'claim', R.userTakes ? 'user' : null, ['Throw it here!', 'Quick!', 'Down the line!', 'Mine!', 'Here, here!', 'Feet!'], 6)) return;
        say('throw-d', pick(mates(def, (q) => dist(q.pos, R.spot) < 16)), 'point', null, ['Mark up!', 'Watch him!', 'Pick up!', 'Tight!'], 8);
      } else if (R.kind === 'goalkick') {
        if (say('gk-a', pick(mates(att, (q) => q.line === 'DEF')), 'point', null, ['Push up!', 'Out! Out!', 'Up the pitch!', 'Squeeze up!'], 9)) return;
        say('gk-d', pick(mates(def, () => true)), 'talk', null, ['Win the header!', 'Second ball!', 'Watch the flick-on!'], 10);
      } else if (R.kind === 'kickoff' && R.t > 0.5) {
        say('ko', pick(mates(Math.random() < 0.6 ? 0 : 1, () => true)), 'clap', null, ['Come on lads!', "Let's go!", 'Focus now!', 'Big effort!', 'Switch on!', 'Here we go!'], 25, true);
      }
      return;
    }
    // ---- YOU have the ball
    if (user && lt.user && fresh && dist(user.pos, ball.pos) < 3) {
      const m = nearest(0, user.pos), up = this.dir(0);
      const chaser = this.players.find((q) => q.team === 1 && !(q.fallT > 0) && dist(q.pos, user.pos) < 4.5 &&
        (q.vel.x * (user.pos.x - q.pos.x) + q.vel.z * (user.pos.z - q.pos.z)) / Math.max(0.5, dist(q.pos, user.pos)) > 1.5);
      if (chaser && say('manon', m, 'point', 'user', ['Man on!', 'Behind you!', 'Man on, man on!', 'Watch your back!'], 7)) return;
      if (!chaser && !oppsNear(0, user.pos, 8) && say('time', m, 'clap', 'user', ['Time!', "You've got time!", 'Turn!', 'Head up!'], 14, true)) return;
      if (Math.hypot(up * L / 2 - user.pos.x, user.pos.z) < 24 && say('shoot', m, 'arms', 'user', ['Shoot!', 'Hit it!', 'Have a go!', 'Bang it!'], 12)) return;
      const open = mates(0, (q) => (q.pos.x - user.pos.x) * up > 2 && dist(q.pos, user.pos) > 7 && dist(q.pos, user.pos) < 32 && !oppsNear(0, q.pos, 5));
      if (open.length) {
        const q = pick(open), wide = Math.abs(q.pos.z) > W / 2 - 14;
        if (say('call', q, 'claim', 'user', wide ? ['Switch it!', 'Out wide!', 'Here, wide!', 'Spread it!'] : ['Pass!', 'Here!', 'Yes!', 'On me!', "I'm free!", 'Play me in!', 'Through!', 'Square it!'], 5)) return;
      }
    }
    // ---- an AI player has it: his team-mates call for it (both teams)
    if (fresh && !lt.user && lt.p && !lt.p.gk) {
      const c = lt.p, team = c.team;
      const open = mates(team, (q) => q !== c && dist(q.pos, c.pos) > 6 && dist(q.pos, c.pos) < 28 && !oppsNear(team, q.pos, 5));
      if (Math.random() < 0.6 && say('call-ai' + team, pick(open), 'claim', c, ['Here!', 'Yes!', 'Give it!', 'Square it!', 'Man on!', 'Turn!', 'Time!', 'Switch it!', 'Feet!'], 7)) return;
    }
    // ---- the other team has it: your team organises
    if (lt.team === 1 && fresh) {
      const ourEnd = ball.pos.x * this.dir(0) < 0;
      if (ourEnd && Math.abs(ball.pos.x) > L / 2 - 30 && say('org-gk', keeper(0), 'point', null, ['Push out!', 'Mark up!', 'Talk to me!', 'Watch the runner!', 'Stay on your feet!', "Don't dive in!"], 11)) return;
      if (say('org', pick(mates(0, (q) => q.line !== 'ATT')), 'point', null, ourEnd ? ['Mark up!', 'Pick him up!', 'Close him down!', 'Stay tight!', 'Drop!', 'Get back!', 'Track him!'] : ['Press!', 'Close him down!', 'Win it back!', 'Go on, press!', 'Push up!'], 9)) return;
    }
    // ---- a high ball coming down by a goal: "Keeper's!" / "Away!"
    if (ball.pos.y > 2.2 && ball.vel.y < 0 && Math.abs(ball.pos.x) > L / 2 - 20 && Math.abs(ball.pos.z) < 20) {
      const defT = Math.sign(ball.pos.x) === this.dir(0) ? 1 : 0, gk = keeper(defT);
      if (gk && dist(gk.pos, ball.pos) < 9 && say('keepers' + defT, gk, 'claim', null, ["Keeper's!", 'Mine!', 'KEEPER!'], 6)) return;
      if (say('away' + defT, pick(mates(defT, (q) => dist(q.pos, ball.pos) < 10)), 'claim', null, ['Away!', 'Head it!', 'Clear it!', 'Mine!'], 6)) return;
    }
    // ---- late on, and quiet moments
    if (late && diff !== 0 && Math.random() < 0.25) {
      const win = diff > 0 ? 0 : 1;
      if (say('late-w', pick(mates(win, () => true)), 'talk', null, ['Concentrate!', 'Stay switched on!', 'Keep it tight!', 'Nearly there!', 'Stay solid!'], 22)) return;
      if (say('late-l', pick(mates(1 - win, () => true)), 'arms', null, ['Push up!', 'Get forward!', 'Come on!', 'Keep going!', 'Still time!'], 22)) return;
    }
    if (Math.random() < 0.12) say('gen', pick(mates(0, () => true)), 'clap', null, ['Come on lads!', 'Keep going!', 'Good shape!', 'Talk to each other!', 'Keep it simple!', 'Nice and tidy!', 'Switch on!', 'Keep the ball!'], 30, true);
  }

  // MANAGERS (0.6): walk about the technical area following the play, and shout instructions
  updateManagers(dt, ball) {
    if (!this.managers) return;
    for (const M of this.managers) {
      const tx = THREE.MathUtils.clamp(M.home + (ball.pos.x - M.home) * 0.12, M.home - 2.7, M.home + 2.7);
      const tz = -(W / 2 + 1.7 + 0.35 * Math.sin((this.clock || 0) * 0.15 + M.ph));
      const dx = tx - M.pos.x, dz = tz - M.pos.z, d = Math.hypot(dx, dz), sp = d > 0.3 ? Math.min(1.3, d) : 0;
      M.vel.set(d > 0.01 ? (dx / d) * sp : 0, 0, d > 0.01 ? (dz / d) * sp : 0);
      M.pos.addScaledVector(M.vel, dt);
      M.mesh.position.set(M.pos.x, 0, M.pos.z);
      const { legs, arms, head } = M.mesh.userData;
      M.ph += sp * dt * 2.6;
      const sw = Math.min(1, sp / 1.3) * 0.4;
      legs[0].hip.rotation.x = Math.sin(M.ph) * sw; legs[1].hip.rotation.x = -Math.sin(M.ph) * sw;
      legs[0].knee.rotation.x = Math.max(0, -Math.sin(M.ph)) * sw; legs[1].knee.rotation.x = Math.max(0, Math.sin(M.ph)) * sw;
      arms[0].rotation.set(-Math.sin(M.ph) * sw * 0.6, 0, -0.12); arms[1].rotation.set(Math.sin(M.ph) * sw * 0.6, 0, 0.12);
      head.rotation.set(0, 0, 0);
      const want = Math.atan2(ball.pos.x - M.pos.x, ball.pos.z - M.pos.z);
      let dr = want - M.mesh.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      M.mesh.rotation.y += dr * Math.min(1, dt * 4);
      // instructions from the touchline now and then (what he shouts depends on the score)
      if (this.finished || this.restart || this.celeb || M.emote) continue;
      M.talkT -= dt;
      if (M.talkT > 0) continue;
      M.talkT = 16 + Math.random() * 22;
      const diff = this.score[M.team] - this.score[1 - M.team], late = (this.minute || 0) >= 70;
      const lines = diff > 0 ? (late ? ['Keep it tight!', 'See it out!', 'Stay calm!', 'Game management!', 'No silly fouls!'] : ['Keep the ball!', 'Good, lads!', 'Stay switched on!', 'Keep it going!', 'More of the same!'])
        : diff < 0 ? (late ? ['Push up!', 'Everyone forward!', 'Come on!', 'Throw the kitchen sink!', 'Get it in the box!'] : ['Press them!', 'Get forward!', 'Win it back!', 'Wake up!', 'Move the ball quicker!'])
        : ['Press them!', 'Width!', 'Pass and move!', 'Stay compact!', 'Talk to each other!', 'Be brave on the ball!', 'Get on the ball!', 'Use the wings!'];
      this.mood(M, 'point', null, pick(lines), 2.4);
    }
  }
  applyMoods(dt) {
    for (const p of this.managers ? [...this.players, ...this.managers] : this.players) {
      const E = p.emote; if (!E) continue;
      if (E.delay > 0) { E.delay -= dt; continue; }
      E.t += dt;
      if (E.t > E.dur || p.fallT > 0) { this.endMood(p); continue; }
      const { legs, arms, head } = p.mesh.userData, t = E.t;
      const k = Math.min(1, t / 0.18, (E.dur - t) / 0.25);
      // the speech bubble over his head
      if (E.text && !E.bubble) {
        E.bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.bubbleTex(E.text, E.good), transparent: true, depthWrite: false }));
        E.bubble.scale.set(1.5, 0.49, 1); E.bubble.position.set(0, 2.45, 0); E.bubble.renderOrder = 5;
        p.mesh.add(E.bubble);
      }
      if (E.bubble) E.bubble.material.opacity = Math.min(1, t / 0.12, (E.dur - t) / 0.3);
      // turn to face who he's mad at (not while sprinting)
      const at = E.look && E.look.isVector3 ? E.look : E.look && E.look.pos ? E.look.pos : E.look === 'user' && this.lastUser ? this.lastUser.pos : E.look === 'ref' && this.ref ? this.ref.ref.pos : E.look === 'fans' ? (E.fans || (E.fans = this.fansSpot(p))) : null;
      if (at && Math.hypot(p.vel.x, p.vel.z) < 3) {
        const want = Math.atan2(at.x - p.pos.x, at.z - p.pos.z);
        let dr = want - p.mesh.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
        p.mesh.rotation.y += dr * Math.min(1, dt * 10);
      }
      const A = (a, x, y, z) => { a.rotation.x = THREE.MathUtils.lerp(a.rotation.x, x, k); a.rotation.y = THREE.MathUtils.lerp(a.rotation.y, y, k); a.rotation.z = THREE.MathUtils.lerp(a.rotation.z, z, k); };
      const shake = t < 0.8 ? Math.sin(t * 16) * 0.3 * k : 0;
      if (E.kind === 'arms') {          // arms out wide, palms up: "come ON!"
        const b = Math.sin(t * 9) * 0.12;
        A(arms[0], -0.55, 0, -1.05 - b); A(arms[1], -0.55, 0, 1.05 + b); head.rotation.y = shake;
      } else if (E.kind === 'push') {   // FIGHT (0.7): both hands shoving the other player in the chest
        const sh = Math.sin(t * 13 + p.slot) * 0.28;
        A(arms[0], -1.45 + sh, 0, 0.18); A(arms[1], -1.45 - sh, 0, -0.18); head.rotation.x = 0.12 * k;
      } else if (E.kind === 'head') {   // hands on head
        A(arms[0], -2.55, 0, 0.2); A(arms[1], -2.55, 0, -0.2); head.rotation.x = -0.15 * k;
      } else if (E.kind === 'point') {  // pointing at him
        A(arms[0], 0, 0, -0.1); A(arms[1], -1.5 + Math.sin(t * 12) * 0.12, 0, 0.05);
      } else if (E.kind === 'wave') {   // waving them off
        A(arms[0], 0, 0, -0.1); A(arms[1], -1.25, 0, 0.55 + Math.sin(t * 9) * 0.45); head.rotation.y = shake * 0.5;
      } else if (E.kind === 'claim') {  // one arm straight up: "offside, ref!"
        A(arms[0], 0, 0, -0.15); A(arms[1], -3.0, 0, 0.12);
      } else if (E.kind === 'shush') {  // finger to his lips at the fans
        A(arms[0], 0, 0, -0.1); A(arms[1], -2.2, 0, -0.55);
      } else if (E.kind === 'clap') {   // clapping you
        const c = 0.3 + Math.sin(t * 20) * 0.22;
        A(arms[0], -1.25, 0, c); A(arms[1], -1.25, 0, -c);
      } else if (E.kind === 'thumbs') { // thumbs up at you
        A(arms[0], 0, 0, -0.1); A(arms[1], -1.9 + Math.sin(t * 10) * 0.12, 0, 0.12);
      } else if (E.kind === 'pump') {   // fist pump
        A(arms[0], -0.3, 0, -0.2); A(arms[1], -2.6 + Math.sin(t * 12) * 0.35, 0, 0.25);
      } else if (E.kind === 'stomp') {  // kicks the grass, head down
        const kick = t > 0.15 && t < 0.55 ? Math.sin((t - 0.15) / 0.4 * Math.PI) : 0;
        legs[1].hip.rotation.x = -0.9 * kick; legs[1].knee.rotation.x = 0.2 * kick;
        A(arms[0], 0.1, 0, -0.25); A(arms[1], 0.1, 0, 0.25); head.rotation.x = 0.35 * k;
      }
    }
  }
  // the whistle: the sound (main) + the referee's hand to his mouth
  whistle(kind) { this.o.onWhistle?.(kind); this.ref?.onWhistle(kind); }

  // ---------- CARDS (0.5) ----------
  // after a foul the referee may book the player: yellow, or straight red now and then.
  // Two yellows = red. A red card: the player walks off and his team plays with 10.
  book(p, card) {
    p.yellows = (p.yellows || 0) + (card === 'yellow' ? 1 : 0);
    const kind = card === 'red' ? 'red' : p.yellows >= 2 ? 'second' : 'yellow';
    this.cards.push({ team: p.team, slot: p.slot, kind, minute: this.minute || 0 }); this.halfEvents.cards++;
    this.o.onCard?.(p.team, kind);   // (0.9)
    if (this.restart) this.restart.t = Math.max(this.restart.t, 5.2);   // the kick waits for the card
    const who = `${(this.o.names && this.o.names[p.team]) || (p.team === 0 ? 'Your' : 'Their')} #${p.num ?? NUMBERS[p.slot]}`;
    this.ref.showCard(p, kind,
      () => {
        this.say(kind === 'yellow' ? `YELLOW CARD · ${who}` : kind === 'second' ? `SECOND YELLOW! ${who} is sent off` : `RED CARD! ${who} is sent off`);
        this.mood(p, 'arms', 'ref', pick(['Ref!', 'Never!', 'What?!']), 1.5);
        if (kind === 'yellow' && Math.random() < 0.6) setTimeout(() => this.mood(p, Math.random() < 0.5 ? 'wave' : 'arms', 'fans', pick(['Be quiet!', 'Leave it!', 'Calm down!']), 2.2), 1700);
      },
      () => { if (kind !== 'yellow') this.sendOff(p); });
  }
  sendOff(p) {
    const i = this.players.indexOf(p); if (i < 0) return;
    this.players.splice(i, 1);
    this.colliders = this.colliders.filter((c) => c.p !== p);
    for (const M of this.marks) { M.delete(p); for (const [k, v] of M) if (v === p) M.delete(k); }
    if (this.restart && this.restart.taker === p) this.restart.taker = null;
    if (this.koTaker === p) this.koTaker = null;
    p.wallPos = null; p.fallT = 0; p.mesh.rotation.x = 0;
    this.leaving.push({ p, to: new THREE.Vector3(clamp(p.pos.x, -L / 2 + 2, L / 2 - 2), 0, Math.sign(p.pos.z || 1) * (W / 2 + 5)) });
  }
  // (0.8) all the players' shadows in ONE mesh (instanced): one draw call instead of one per player
  // (2.0) far-away players (and referees, managers) use their lighter model — it looks the same from that far
  lod(cam) {
    if (!cam) return;
    this.camPos = cam;
    const F2 = LOD_FAR * LOD_FAR, N2 = LOD_NEAR * LOD_NEAR;
    const go = (mesh) => {
      const B = mesh && mesh.userData && mesh.userData.body;
      if (!B || !B.userData.geoLo) return;
      const d2 = (mesh.position.x - cam.x) ** 2 + (mesh.position.z - cam.z) ** 2;
      const far = B.userData.far ? d2 > N2 : d2 > F2;
      if (far !== B.userData.far) { B.userData.far = far; B.geometry = far ? B.userData.geoLo : B.userData.geoHi; }
    };
    for (const p of this.players) go(p.mesh);
    if (this.ref && this.ref.all) for (const o of this.ref.all) go(o.mesh);
    if (this.ref && this.ref.fourth) go(this.ref.fourth.mesh);
    for (const m of this.managers || []) go(m.mesh);
    for (const o of this.leaving || []) if (o.p) go(o.p.mesh);
    for (const side of this.bench || []) for (const s of side) go(s);   // the subs on the bench
    if (this.boys) for (const b of this.boys.boys) go(b.mesh);        // (5.0) the ball boys
  }
  drawShadows() {
    if (!this.shadowMesh) { this.shadowMesh = new THREE.InstancedMesh(SHADOW_GEO, SHADOW_MAT, 40); this.shadowMesh.frustumCulled = false; this.group.add(this.shadowMesh); }
    const S = this.shadowMesh; let k = 0;
    const put = (o) => { if (k >= 40 || !o || !o.visible) return; _shM.makeRotationX(-Math.PI / 2); _shM.setPosition(o.position.x, 0.012, o.position.z); S.setMatrixAt(k++, _shM); };
    for (const p of this.players) put(p.mesh);
    for (const o of this.leaving) put(o.p.mesh);
    S.count = k; S.instanceMatrix.needsUpdate = true;
  }
  // (2.0) YOU CAME OFF INJURED and chose to watch: a sub runs on in your place (from the bench, by the
  // halfway line) and the match goes on without you — main.js then passes no user to update().
  userOff(why = 'hurt') {
    if (this.youOff) return null;
    const slot = this.o.userSlot, team = 0, gk = slot === 0;
    this.youOff = true; this.o.userSlot = -1;
    this.cameOff = Math.max(1, Math.floor(this.gameMin));
    if (this.lastTouch.user) this.lastTouch = { ...this.lastTouch, user: false, p: null };   // (your last touch can't count any more)
    this.offside = null; this.callT = 0;
    if (why === 'red') { this.sentOffUser = true; this.say('Sent off! Your team plays on with 10'); this.msgT = 3.5; return null; }   // (3.0) a red card: no sub
    const s = this.o.strengths[0] + rnd(-3, 3), ai = (this.o.ai || DIFFICULTY.expert).mine;
    const used = this.usedNums[team];
    let num; do num = pick([12, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 26, 27, 28, 29, 30]); while (used.has(num) && used.size < 15); used.add(num);
    const mesh = buildPlayer(gk ? this.gkMats0 : this.mats[team], slot, gk, { num, noShadow: true, shirtName: this.o.shirtNames ? pick(LAST) : undefined, ...this.dress() });
    mesh.rotation.order = 'YXZ';
    this.group.add(mesh);
    const home = -11;
    const p = { team, slot, line: this.form[team][slot].line, gk, mesh, skill: s, ai, rating: Math.round(s), num, subOn: true, late: true,
      speed: (4.6 + (s - 60) * 0.05) * rnd(0.96, 1.04) * ai.speed, pos: new THREE.Vector3(home * 0.35 - 1.2, 0, -(W / 2) + 0.4), vel: new THREE.Vector3(), cool: 0.5, phase: Math.random() * 6,
      lefty: Math.random() < 0.2 };
    mesh.position.copy(p.pos);
    this.players.push(p);
    this.colliders.push({ p, a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0.2, soft: true, bounce: 0.3 });
    const sitter = this.bench[team].pop(); if (sitter) this.group.remove(sitter);   // (he got up off the bench)
    if (this.subPlan[team] && this.subPlan[team].length) this.subPlan[team].shift();  // (it uses one of our subs)
    const offNum = NUMBERS[slot] ?? 10;
    this.ref.showSub?.(offNum, num);
    const nm = (this.o.names && this.o.names[team]) || 'Your team';
    this.say(`SUBSTITUTION · ${nm}: #${num} on for you (injured)`); this.msgT = 3.5;
    this.subs.push({ team, off: offNum, on: num, minute: Math.floor(this.gameMin) });
    this.o.onSub?.(team, offNum, num);
    return p;
  }

  // ---------- SUBSTITUTIONS (0.7) ----------
  // When the ball is out of play in the second half, a manager can make a change: the fourth
  // official holds up the board (red number off, green number on), the player walks off to the
  // dugout and the sub (one from the bench) runs on from the halfway line.
  trySubs() {
    const R = this.restart;
    if (this.htBreak || this.so || this.finished || this.celeb || this.fight || !R || R.kind === 'penalty' || !(R.t > 1)) return;
    if (this.subCool > 0) { this.subCool -= 1 / 60; return; }
    // INJURIES (0.8): a hurt player comes off first (it uses one of his team's 3 subs)
    for (const p of this.injQ) {
      if (!p.hurt || p === R.taker) continue;
      if (this.mgr && p.team === 0) { if (!p.toldMgr) { p.toldMgr = true; this.o.onMgrHurt?.(p); } continue; }   // (4.0) you decide who comes on
      const plan = this.subPlan[p.team];
      if (!plan || !plan.length) { p.hurt = false; continue; }   // no subs left: he has to play on
      plan.shift();
      if (this.doSub(p.team, p)) { this.injQ = this.injQ.filter((q) => q !== p); this.subCool = 2.5; return; }
    }
    this.injQ = this.injQ.filter((q) => q.hurt);
    // (4.0) the manager's subs: made at the next stoppage (not if he's taking it — then at the one after)
    if (this.mgrQ.length) {
      const q = this.mgrQ[0], p = this.players.find((x) => x.team === 0 && x.mid === q.off);
      if (!p) this.mgrQ.shift();   // (sent off meanwhile)
      else if (p !== R.taker && p !== this.koTaker && !(this.ref.book && this.ref.book.p === p)) { this.mgrQ.shift(); if (this.doSub(0, p, q.on)) { this.subCool = 2.5; return; } }
    }
    if (this.half !== 2 || this.lastAttack) return;
    for (let team = 0; team < 2; team++) {
      const plan = this.subPlan[team];
      if (!plan.length || this.gameMin < plan[0]) continue;
      plan.shift();
      if (this.doSub(team)) { this.subCool = 2.5; return; }
    }
  }
  // (4.0) MANAGER: queue a change (off = squad id of the player coming off, on = { mid, num, name, rating })
  mgrSub(off, on) {
    if (this.mgrSubs + this.mgrQ.length >= 5 || this.mgrQ.some((q) => q.off === off || q.on.mid === on.mid)) return false;
    this.mgrQ.push({ off, on }); return true;
  }
  mgrUnsub(off) { this.mgrQ = this.mgrQ.filter((q) => q.off !== off); }
  // (4.0) at half-time the changes happen straight away (the sub comes out for the second half)
  mgrSubNow() {
    let n = 0;
    while (this.mgrQ.length) {
      const q = this.mgrQ.shift(), p = this.players.find((x) => x.team === 0 && x.mid === q.off);
      if (p && this.doSub(0, p, q.on, true)) n++;
    }
    return n;
  }
  // (4.0) a new FORMATION during the game: everyone keeps his number, the shape changes
  setShape(team, shape) {
    const F = FORMATIONS[shape]; if (!F) return;
    this.form[team] = F.slots;
    for (const p of this.players) if (p.team === team) p.line = F.slots[p.slot].line;
  }
  // (4.0) TEAM TALK: how fired up (+) or flat (−) they are — a little sharper/quicker, or sloppier
  setMorale(team, v) {
    const d = v - this.morale[team]; this.morale[team] = v;
    for (const p of this.players) if (p.team === team) { p.skill += d; p.speed *= 1 + d * 0.006; }
    this.style[team] = { ...this.style[team], errMul: (this.style[team].errMul || 1) * (1 - d * 0.04) };
  }
  // (4.0) the manager's set-piece taker (if he's on the pitch and on his feet)
  chosenTaker(team, kind) {
    const T = team === 0 && this.o.takers, mid = T && T[kind]; if (!mid) return null;
    return this.players.find((p) => p.team === 0 && p.mid === mid && !(p.fallT > 0) && !p.hurt) || null;
  }
  doSub(team, forced = null, inc = null, instant = false) {
    const R = this.restart;
    const cands = forced ? [forced] : this.players.filter((q) => q.team === team && !q.gk && !q.subOn && !q.hurt && q !== (R && R.taker) && q !== this.koTaker && !(q.fallT > 0) && !(this.ref.book && this.ref.book.p === q));
    if (!cands.length || (forced && !this.players.includes(forced))) return false;
    // a player on a yellow card often comes off; otherwise one of the weaker ones (or the one who's hurt)
    let p = forced || cands.find((q) => q.yellows && Math.random() < 0.6);
    if (!p) { cands.sort((a, b) => a.rating - b.rating); p = pick(cands.slice(0, 5)); }
    const wasHurt = !!p.hurt;
    const used = this.usedNums[team];
    let num; if (inc) num = inc.num; else { do num = pick([12, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 26, 27, 28, 29, 30]); while (used.has(num) && used.size < 15); }
    used.add(num);
    const offNum = p.num ?? NUMBERS[p.slot], offName = p.pname;
    if (inc) { this.mgrSubs++; this.mgrOff.push(p.mid); }
    this.endMood(p);
    for (const M of this.marks) { M.delete(p); for (const [k, v] of M) if (v === p) M.delete(k); }
    // the player coming off walks to the touchline by the halfway line
    const home = team === 0 ? -11 : 11;
    if (instant) this.group.remove(p.mesh);   // (half-time: he just doesn't come back out)
    else {
      const ghost = { ...p, pos: p.pos.clone(), vel: p.vel.clone(), emote: null, fallT: 0, wallPos: null };
      this.leaving.push({ p: ghost, to: new THREE.Vector3(home * 0.35, 0, -(W / 2 + 1.2)), sub: true, hurt: wasHurt });
    }
    if (wasHurt) { p.hurt = false; p.speed = p.baseSpeed || p.speed; }   // (the sub has fresh legs)
    // the sub: a new player (his own number) in the same position, fresh legs
    const mesh = buildPlayer(p.gk ? (team === 0 && this.gkMats0 ? this.gkMats0 : this.mats[team]) : this.mats[team], p.slot, p.gk, { num, noShadow: true, shirtName: this.o.shirtNames ? (inc ? inc.name : pick(LAST)) : undefined, ...this.dress() });
    mesh.rotation.order = 'YXZ';
    this.group.add(mesh);
    const was = p.pos.clone();
    p.mesh = mesh; p.num = num; p.subOn = true; p.yellows = 0; p.cool = 0.5; p.wallPos = null; p.toldMgr = false;
    p.pos.set(home * 0.35 + (team ? 1.2 : -1.2), 0, -(W / 2) + 0.4); p.vel.set(0, 0, 0);
    if (instant) p.pos.copy(was);
    mesh.position.copy(p.pos);
    if (inc) {   // (4.0) the manager's pick: his own rating (and the team-talk mood carries over)
      const sk = p.skill - p.rating + inc.rating;
      p.speed = p.speed / (4.6 + (p.skill - 60) * 0.05) * (4.6 + (sk - 60) * 0.05); p.baseSpeed = undefined;
      p.skill = sk; p.rating = inc.rating; p.mid = inc.mid; p.pname = inc.name;
    } else p.rating = clamp(p.rating + Math.round(rnd(-2, 2)), 45, 97);
    p.tired = false;
    const sitter = this.bench[team].pop(); if (sitter) this.group.remove(sitter);   // (he got up off the bench)
    this.ref.showSub(offNum, num);
    if (R) R.t = Math.max(R.t, 4.5);
    const nm = (this.o.names && this.o.names[team]) || (team === 0 ? 'Your team' : 'Them');
    const sur = (n) => (n ? n.split(' ').slice(1).join(' ') || n : '');
    this.say(inc ? `SUBSTITUTION · ${nm}: #${num} ${sur(inc.name)} on, #${offNum} ${sur(offName)} off${wasHurt ? ' (injured)' : ''}` : `SUBSTITUTION · ${nm}: #${num} on, #${offNum} off${wasHurt ? ' (injured)' : ''}`); this.msgT = 3.5;
    this.subs.push({ team, off: offNum, on: num, minute: Math.max(instant ? 46 : 0, Math.floor(this.gameMin)), offMid: inc ? this.mgrOff[this.mgrOff.length - 1] : undefined, onMid: inc ? inc.mid : undefined });
    const M = this.manager(team);
    if (M) this.mood(M, 'clap', null, pick(['Go on, son!', 'Make a difference!', 'Fresh legs!', 'Get stuck in!', 'Enjoy it!', 'Show them!']), 2.5, 0.5, true);
    this.o.onSub?.(team, offNum, num);
    return true;
  }
  // sent-off players walk slowly off the pitch, then they're gone
  walkOff(dt, ball) {
    for (const o of this.leaving) {
      this.steer(o.p, o.to, o.hurt ? 1.6 : o.sub ? 3.4 : 2.4, dt); this.animate(o.p, ball, dt);   // (hurt: limping off)
      if (!o.sub) o.p.mesh.userData.head.rotation.x = 0.35;   // head down (sent off)
      if (o.p.pos.distanceTo(o.to) < 0.6) { this.group.remove(o.p.mesh); o.gone = true; }
    }
    this.leaving = this.leaving.filter((o) => !o.gone);
  }

  // you pressed A: "pass it to me!" — the teammate on the ball will pass to you
  callForBall() { this.callT = 2.5; this.say('Calling for the ball!'); }

  // the player touched the ball (called by main)
  userTouch(time, speed = 99) {
    // OUR free kick / corner / penalty…: it only counts once it's had a second to settle and you
    // really KICK it — a boot that's just resting against the ball doesn't take it for you
    const R = this.restart;
    if (R && R.team === 0 && speed < 99 && (!(R.grace <= 0) || speed < 1.2)) return;   // (a brand-new restart is in its grace time too; 99 = a keeper's catch: always counts)
    // you're taking OUR kick-off: it has to go backwards (checked next frame, once the ball moves)
    if (this.restart && this.restart.kind === 'kickoff' && this.restart.team === 0) this.koUserCheck = 3;
    this.registerTouch(0, true, null, time);
    this.userStats.touches++;
    if (this.frozen && this.restart && this.restart.team === 0) { this.frozen = false; this.restart = null; }
  }
  // (3.0) the ball hit a player's BODY (main.js tells us). It counts as his touch — so if it goes out off a
  // defender it's a corner, not a goal kick (body hits used to count for nobody, so the last kicker got the
  // blame). And a ball from a team-mate that he runs onto (a throw, a corner, a pass) doesn't bounce away
  // off his chest any more: he cushions it and it drops in front of him. Hard shots at him still rebound.
  bodyTouch(p, ball, v0) {
    if (!this.players.includes(p) || this.restart) return;   // (the ref: just a bounce)
    const rel = Math.hypot(v0.x - p.vel.x, v0.y, v0.z - p.vel.z), mates = this.lastTouch && !this.lastTouch.user && this.lastTouch.team === p.team && this.lastTouch.p !== p;
    const fromUser = this.lastTouch && this.lastTouch.user && p.team === 0;
    if (((mates || fromUser) && rel < 24) || rel < 9) {
      const yaw = p.mesh ? p.mesh.rotation.y : 0;
      ball.vel.set(p.vel.x * 0.75 + Math.sin(yaw) * 0.9, Math.min(Math.max(ball.vel.y, -1), 0.6), p.vel.z * 0.75 + Math.cos(yaw) * 0.9);
      ball.spin.set(0, 0, 0);
    }
    const t = this.timeNow ?? 0;
    if (t - (p.bodyT ?? -9) > 0.3 || !(this.lastTouch && this.lastTouch.p === p)) { p.bodyT = t; this.registerTouch(p.team, false, p, t); }
  }
  registerTouch(team, user, p, t) {
    // OFFSIDE: a team-mate played it, and this player was offside at that moment → free kick to the other team
    const who = user ? this.lastUser : p, O = this.offside;
    if (O && O.team === team && who && O.set.has(who) && !this.restart) { this.callOffside(who, O.team); return; }
    const exempt = this.noOffsideTouch || (this.restart && ['throw', 'corner', 'goalkick', 'kickoff'].includes(this.restart.kind));
    this.noOffsideTouch = false;
    this.offside = exempt ? null : this.offsideSnapshot(team, who);
    if (this.koTaker && (user || p !== this.koTaker)) this.koTaker = null; // someone else touched it: taker can play again
    const before = this.lastTouch;
    if (team === 1 && p && !p.gk && before.user && t - before.t < 3.5 && !this.restart) {
      if (Math.random() < 0.22 && t - before.t < 1) this.mood(p, 'talk', 'user', pick(['Too slow!', 'Not today!', 'Nice try!', 'Mine!', 'Thank you!']), 1.5);   // (5.0) he gloats
      else if (Math.random() < 0.35) this.mateGood('clap', ['Win it back!', 'Go again!', 'Keep going!', 'Next one!', 'Shake it off!'], 0.8);
      else this.mateMad('arms', ['Come on!', 'Keep the ball!', 'Look up!', 'Hold it up!', 'Move it quicker!', 'Keep it simple!'], 0.55);
    }
    // ENCOURAGEMENT: you win the ball back (or save it, if you're in goal)
    if (team === 0 && user && before.team === 1 && before.p && t - before.t < 3 && !this.restart) {
      this.o.onStat?.(this.o.userSlot === 0 ? 'gksave' : 'tackle');   // (1.0) your player rating
      if (this.o.userSlot === 0) this.userStats.saves++; else this.userStats.tackles++;
      if (this.o.userSlot === 0) this.mateGood('clap', ['Great save!', 'What a save!', 'Brilliant!', 'Big hands!', 'Saved us!'], 0.7);
      else this.mateGood(Math.random() < 0.5 ? 'clap' : 'thumbs', ['Well won!', 'Great tackle!', 'Good work!', 'Yes!', 'Get in there!', 'What a tackle!', 'Brilliant!'], 0.45);
    }
    // (1.0) your pass reached a team-mate: player rating (how far it went)
    if (team === 0 && !user && p && before.user && t - before.t < 3.5 && !this.restart && this.lastUser) { this.o.onStat?.('pass', Math.hypot(p.pos.x - this.lastUser.pos.x, p.pos.z - this.lastUser.pos.z)); this.userStats.passes++; }
    // a good pass from you: the team-mate who gets it says thanks
    if (team === 0 && !user && p && before.user && t - before.t < 3.5 && !this.restart && this.lastUser && Math.hypot(p.pos.x - this.lastUser.pos.x, p.pos.z - this.lastUser.pos.z) > 12)
      this.mateGood('thumbs', ['Nice pass!', 'Great ball!', 'Lovely!', 'Good ball!', 'Cheers!', 'Perfect!', 'Lovely ball!'], 0.35, 1.6, 0.3, p);
    // your shot is saved: unlucky!
    if (team === 1 && p && p.gk && before.user && t - before.t < 2 && !this.restart) { this.mateGood('clap', ['Unlucky!', 'Keep shooting!', 'So close!', 'Good effort!', 'Next time!'], 0.6, 1.8, 0.5); this.o.onStat?.('onTarget'); this.userStats.shots++; }
    this.lastTouch = { team, user, p, t };
    const prev = this.touches[this.touches.length - 1];
    if (!prev || prev.user !== user || prev.p !== p) this.touches.push({ team, user, p, t });
    if (this.touches.length > 12) this.touches.shift();
  }

  // ---------- AI actions (they move the ball by kicking it) ----------
  kickTo(p, ball, target, speed, lift, time, now = false) {
    // (0.9) in open play he WINDS UP first (plants his foot, swings the leg back) while the ball stays at his
    // feet, then strikes it — the ball leaves when his boot hits it (see windStep). Set pieces strike straight away.
    if (this.deferKick && !now && !p.gk) {
      const near = this.nearestOppDist(p), power = clamp(speed / 26 + (lift > 3 ? 0.15 : 0), 0.3, 1);
      const wind = clamp(0.1 + power * 0.12, 0.12, 0.22) * (near < 2.2 ? 0.7 : 1);
      p.pk = { target: target.clone(), speed, lift, t: wind, dur: wind, power, foot: this.kickFoot(p, ball), t0: time, shot: false };
      p.cool = wind + 0.5;
      return true;
    }
    const dx = target.x - ball.pos.x, dz = target.z - ball.pos.z, d = Math.hypot(dx, dz) || 1;
    const err = (1 - clamp(p.skill, 40, 99) / 100) * 0.1 * p.ai.error * this.style[p.team].errMul;
    const a = Math.atan2(dz, dx) + rnd(-err, err);
    ball.vel.set(Math.cos(a) * speed, lift, Math.sin(a) * speed);
    ball.spin.set(0, rnd(-8, 8), 0);
    if (ball.pos.y < ball.r + 0.01) ball.pos.y = ball.r + 0.02;
    p.cool = 0.5;
    p.kick = { t: 0, power: clamp(speed / 26 + (lift > 3 ? 0.15 : 0), 0.3, 1), foot: p.pkFoot ?? this.kickFoot(p, ball) }; p.pkFoot = undefined;   // (0.9) the strike + follow-through
    this.registerTouch(p.team, false, p, time);
    this.o.onKick?.(speed);
    return false;
  }
  // which foot: the ball's side (most players are right-footed and use the right if it's in the middle)
  kickFoot(p, ball) {
    const yaw = p.mesh.rotation.y, rx = -Math.cos(yaw), rz = Math.sin(yaw);   // his right
    const side = (ball.pos.x - p.pos.x) * rx + (ball.pos.z - p.pos.z) * rz;
    return side > 0.15 ? 0 : side < -0.15 ? 1 : (p.lefty ? 1 : 0);              // 0 = right leg, 1 = left leg
  }
  nearestOppDist(p) {
    let m = 99;
    for (const o of this.players) if (o.team !== p.team) m = Math.min(m, Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z));
    if (p.team === 1 && this.lastUser) m = Math.min(m, Math.hypot(this.lastUser.pos.x - p.pos.x, this.lastUser.pos.z - p.pos.z));
    return m;
  }
  // the wind-up: he slows to strike, the ball rolls along with him; anyone else touching it (a tackle) stops it
  windStep(p, ball, dt, time) {
    const K = p.pk, lt = this.lastTouch;
    const d = Math.hypot(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z);
    if (d > 1.5 || ball.pos.y > 0.9 || this.restart || this.held || this.celeb || p.fallT > 0 || (lt.t > K.t0 + 1e-6 && lt.p !== p)) { p.pk = null; p.cool = Math.min(p.cool, 0.15); return; }
    p.vel.multiplyScalar(Math.max(0, 1 - dt * 3.5));
    ball.vel.x = p.vel.x; ball.vel.z = p.vel.z;
    K.t -= dt;
    if (K.t <= 0) {
      p.pk = null; p.pkFoot = K.foot;
      this.kickTo(p, ball, K.target, K.speed, K.lift, time, true);
      if (K.shot) this.shot = { team: p.team, decided: false };
    }
  }
  // time-of-flight based lob to land at target
  // (3.0) a corner: flight time from the distance, then more speed + lift to make up for the air slowing it
  // aim = where it should reach HEAD height (a runner attacks it there): it lands a little further on
  cornerKick(p, ball, aim, time) {
    const d0 = Math.hypot(aim.x - ball.pos.x, aim.z - ball.pos.z) || 1, T0 = clamp(d0 / 22, 1.25, 1.85);
    const past = 1.9 * (d0 / T0) / (0.5 * G * T0) * 0.75;   // (how far it travels coming down from head height)
    const ground = aim.clone().addScaledVector(new THREE.Vector3(aim.x - ball.pos.x, 0, aim.z - ball.pos.z).normalize(), past);
    const d = d0 + past, T = clamp(d / 22, 1.25, 1.85);
    this.lastCornerAim = ground.clone(); this.lastCornerHead = aim.clone();   // (tests)
    this.kickTo(p, ball, ground, (d / T) * CORNER_CARRY, 0.5 * G * T * CORNER_LIFT, time, true);
    ball.spin.set(0, rnd(-3, 3), 0);   // (a little swing, not a big random curl)
  }
  // where p goes while a corner is in the air (null = no job: play as normal). Ends at the first touch.
  cornerJob(p) {
    const C = this.cornerBall, LT = this.lastTouch;
    if (!C || (LT && (LT.user || LT.p !== C.taker)) || this.restart) { this.cornerBall = null; return null; }
    if (C.until < (this.timeNow ?? C.until)) { this.cornerBall = null; return null; }
    if (this.ballRef && this.ballRef.pos.y < 0.6 && (this.timeNow ?? 0) - C.t0 > 0.6) { this.cornerBall = null; return null; }   // it's dropped: a loose ball, everyone plays as normal
    const P = C.plan;
    if (p === C.meant) {   // he reads the flight: where will it come down to head height?
      const B = this.ballRef;
      if (B && B.pos.y > 1.9) {
        const vy = B.vel.y, t = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * (B.pos.y - 1.9)))) / G, k = 0.88;   // (k: the air slows it a little)
        if (!C.miss) { const e = 0.25 + (90 - clamp(p.skill || 70, 50, 95)) * 0.018; C.miss = new THREE.Vector3(rnd(-e, e), 0, rnd(-e, e)); }   // (he misjudges it a little — less if he's good)
        return (C.read || (C.read = new THREE.Vector3())).set(B.pos.x + B.vel.x * t * k + C.miss.x, 0, B.pos.z + B.vel.z * t * k + C.miss.z);
      }
      return C.read || C.head;
    }
    if (P.runs.has(p) && C.read && this.ballRef) {   // the other runner: behind the first one, for a ball that goes over him (the far post)
      const B = this.ballRef, f = new THREE.Vector3(B.vel.x, 0, B.vel.z).normalize();
      return (C.read3 || (C.read3 = new THREE.Vector3())).copy(C.read).addScaledVector(f, 2.2);
    }
    if (P.runs.has(p)) return P.runs.get(p);
    if (P.marks.has(p) && C.meant && P.marks.get(p) === C.meant.pos && C.read) {   // his marker reads it too and fights for it
      const to = new THREE.Vector3(P.gx - C.read.x, 0, -C.read.z * 0.3).normalize();
      return (C.read2 || (C.read2 = new THREE.Vector3())).copy(C.read).addScaledVector(to, 0.5);   // (goal-side of his man)
    }
    if (P.marks.has(p)) { const th = P.marks.get(p), to = new THREE.Vector3(P.gx - th.x, 0, -th.z * 0.3).normalize(); return new THREE.Vector3(th.x + to.x * 0.9, 0, th.z + to.z * 0.9); }
    if (P.zones.has(p)) return P.zones.get(p);
    return null;
  }
  cornerReady(R, user) {
    const P = this.cornerPlan(R, user);
    for (const [q, spot] of P.runs) if (this.players.includes(q) && !(q.fallT > 0) && q.pos.distanceTo(spot) > 3) return false;
    return true;
  }
  lob(p, ball, target, time, flightSpeed = 17) {
    const d = Math.hypot(target.x - ball.pos.x, target.z - ball.pos.z);
    const t = d / flightSpeed;
    this.kickTo(p, ball, target, flightSpeed * 0.93, 0.5 * G * t, time);
  }
  pass(p, ball, mate, time, user) {
    const mv = mate === user ? user.vel : mate.vel;
    // play forwards in behind: lead the pass toward goal
    const lead = (mate === user || mate.line === 'FWD') ? this.dir(p.team) * 4 : 0;
    const tgt = new THREE.Vector3(mate.pos.x + mv.x * 0.6 + lead, 0, mate.pos.z + mv.z * 0.6);
    const d = Math.hypot(tgt.x - ball.pos.x, tgt.z - ball.pos.z);
    if (d > 26 || this.laneBlocked(p.team, ball.pos, tgt)) this.lob(p, ball, tgt, time, clamp(d * 0.6, 12, 22));
    else this.kickTo(p, ball, tgt, clamp(d * 0.55 + 7, 9, 21), 0.4, time);
    if (mate !== user) mate.receiveT = 2;
  }
  laneBlocked(team, from, to) {
    const dx = to.x - from.x, dz = to.z - from.z, l2 = dx * dx + dz * dz || 1;
    return this.players.some((o) => {
      if (o.team === team) return false;
      const t = clamp(((o.pos.x - from.x) * dx + (o.pos.z - from.z) * dz) / l2, 0, 1);
      return Math.hypot(from.x + dx * t - o.pos.x, from.z + dz * t - o.pos.z) < 1.4 && t > 0.05;
    });
  }
  shoot(p, ball, time) {
    const gx = this.dir(p.team) * (L / 2 + 0.5);
    const tz = rnd(-GW / 2 + 0.4, GW / 2 - 0.4), ty = rnd(0.2, 2.1);
    const d = Math.hypot(gx - ball.pos.x, tz - ball.pos.z);
    const speed = clamp(16 + (p.skill - 55) * 0.3, 15, 30);
    const t = d / speed;
    if (this.kickTo(p, ball, new THREE.Vector3(gx, 0, tz), speed, (ty - ball.pos.y) / t + 0.5 * G * t * 0.85, time)) p.pk.shot = true;   // (counts as a shot when it leaves his boot)
    else this.shot = { team: p.team, decided: false };
  }

  // a cross into the box (wing play): lofted toward the penalty spot area, the striker attacks it
  cross(p, ball, time, user) {
    const d = this.dir(p.team);
    const tgt = new THREE.Vector3(d * (L / 2 - rnd(6, 12)), 0, rnd(-6, 6));
    this.lob(p, ball, tgt, time, 19);
    const runner = this.players.filter((m) => m.team === p.team && m !== p && !m.gk && m.line !== 'DEF')
      .sort((a, b) => a.pos.distanceTo(tgt) - b.pos.distanceTo(tgt))[0];
    if (runner) runner.receiveT = 2;
  }
  // keeper / goal kick: where the ball goes depends on the team's style
  distribute(k, ball, time, user, speed = 18) {
    const st = this.style[k.team], mates = this.mates(k.team, user).filter((m) => m !== k && !m.gk);
    const slotOf = (m) => (m === user ? this.o.userSlot : m.slot);
    if (st.target >= 0) {                                  // long ball straight up to the striker
      const t = mates.find((m) => slotOf(m) === st.target);
      if (t) { this.lob(k, ball, t.pos, time, 23); if (t !== user) t.receiveT = 2.5; return; }
    }
    if (st.short > 2) {                                    // play it out short to a defender
      const defs = mates.filter((m) => (m === user ? false : m.line === 'DEF')).sort((a, b) => a.pos.distanceTo(k.pos) - b.pos.distanceTo(k.pos));
      if (defs[0]) { this.pass(k, ball, defs[0], time, user); return; }
    }
    const targets = mates.filter((m) => m !== user && m.line !== 'FWD');
    const m = targets[(Math.random() * targets.length) | 0] || mates[0];
    if (m) this.lob(k, ball, m.pos, time, speed);
  }

  decide(p, ball, time, user) {
    const d = this.dir(p.team);
    const goalX = d * L / 2;
    const toGoal = Math.hypot(goalX - p.pos.x, ball.pos.z);
    const opps = this.players.filter((o) => o.team !== p.team);
    if (p.team === 1 && user) opps.push(user);
    const nearestOpp = Math.min(...opps.map((o) => Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z)));
    // you're calling for it: give it to you
    if (p.team === 0 && user && this.callT > 0) {
      const du = Math.hypot(user.pos.x - p.pos.x, user.pos.z - p.pos.z);
      if (du > 2 && du < 50) { this.callT = 0; return this.pass(p, ball, user, time, user); }
    }
    const st = this.style[p.team];
    // (0.8) a defender trapped near his own goal line with an attacker on him: sometimes plays it safe and
    // knocks it out behind for a corner, like real defenders do
    const ownLine = (p.pos.x * -d) - (L / 2 - 14);  // > 0: within 14 m of his own goal line (tackles end up here too)
    if (p.line !== 'FWD' && ownLine > 0 && Math.abs(p.pos.z) > GW / 2 + 0.5 && nearestOpp < 3 && Math.random() < (p.line === 'DEF' ? 0.5 : 0.3)) {
      const out = Math.sign(p.pos.z), target = new THREE.Vector3(-d * (L / 2 + 4), 0, out * rnd(Math.abs(p.pos.z) + 1, Math.abs(p.pos.z) + 6));
      return this.kickTo(p, ball, target, rnd(9, 13), rnd(0.5, 2.5), time);
    }
    // shoot? (shoot-on-sight teams try it from much further out)
    const shootP = (toGoal < 14 ? 0.92 : toGoal < 22 ? 0.7 : p.line === 'FWD' ? 0.45 : 0.22) * st.shootMul;
    if (toGoal < st.shootRange && Math.random() < Math.min(0.97, shootP) * p.ai.shoot) return this.shoot(p, ball, time);
    // wing play: wide players near the box whip in a cross
    const fromGoal = (goalX - p.pos.x) * d;
    if (st.cross && Math.abs(p.pos.z) > 13 && fromGoal < 26 && fromGoal > 2 && Math.random() < 0.75) return this.cross(p, ball, time, user);
    // long-ball teams: defenders and midfielders look for the striker first, every time
    if (st.target >= 0 && p.line !== 'FWD' && Math.random() < 0.75) {
      const t = this.mates(p.team, user).find((m) => m !== p && (m === user ? this.o.userSlot : m.slot) === st.target);
      if (t && !this.isOffside(p.team, t) && (t.pos.x - p.pos.x) * d > 6 && Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z) < st.passMax) return this.pass(p, ball, t, time, user);
    }
    // pass?
    const pressured = nearestOpp < 3;
    if (pressured || Math.random() < Math.min(0.95, (p.line === 'DEF' ? 0.75 : p.line === 'MID' ? 0.5 : 0.25) * st.passMul)) {
      let best = null, bestS = -1e9;
      for (const m of this.mates(p.team, user)) {
        if (m === p) continue;
        const dist = Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z);
        if (dist < st.passMin || dist > st.passMax) continue;
        const slot = m === user ? this.o.userSlot : m.slot;
        if (this.isOffside(p.team, m) && Math.random() < 0.72 / Math.max(1, p.ai.error * 0.8)) continue;   // he is offside (they sometimes miss it)
        const progress = (m.pos.x - p.pos.x) * d;
        const open = Math.min(...opps.map((o) => Math.hypot(o.pos.x - m.pos.x, o.pos.z - m.pos.z)));
        let s = progress * 0.8 * st.forward + Math.min(open, 8) * 1.2 * st.open - dist * 0.06 * st.short + (m === user ? 3 : 0) + rnd(0, 3);
        if (slot === st.target) s += st.targetBonus * (open > 2.5 ? 1 : 0.5);          // the one player they always look for
        if (st.wide && Math.abs(this.form[p.team][slot].p[1]) > 0.5) s += st.wide;     // a wide player in his team's shape
        if (this.laneBlocked(p.team, ball.pos, m.pos)) s -= st.target >= 0 ? 2 : 6;   // long-ball teams just go over the top
        if (m.gk) s -= 12;
        if (s > bestS) { bestS = s; best = m; }
      }
      if (best && (pressured || bestS > st.need)) return this.pass(p, ball, best, time, user);
    }
    // dribble: push the ball ahead, steering away from the nearest opponent
    const ahead = new THREE.Vector3(d, 0, 0);
    const threat = opps.filter((o) => (o.pos.x - p.pos.x) * d > 0).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
    if (threat && threat.pos.distanceTo(p.pos) < 6) ahead.z += Math.sign(p.pos.z - threat.pos.z || rnd(-1, 1)) * 0.8;
    ahead.z += (-p.pos.z / (W / 2)) * 0.4; // drift back infield
    ahead.normalize();
    const free = !threat || threat.pos.distanceTo(p.pos) > 5;
    const sp = Math.max(3.5, p.vel.length()) + (free ? 2.2 : 0.9) + st.carry; // run into space, or keep it close under pressure
    ball.vel.set(ahead.x * sp, 0, ahead.z * sp);
    p.cool = 0.28;
    p.kick = { t: 0, power: 0.12, foot: this.kickFoot(p, ball), touch: true };   // (0.9) a little push with the foot
    this.registerTouch(p.team, false, p, time);
  }

  // ---------- main update (call before ball physics) ----------
  update(dt, ball, user, time) {
    this.lastUser = user; this.ballRef = ball; this.timeNow = time;
    if (this.boys) this.boys.update(dt, ball, this);                       // (5.0)
    if (this.breath) this.breath.update(dt, this.players, this.camPos);    // (5.0)
    this.punchCool = Math.max(0, (this.punchCool || 0) - dt);
    if (this.finished) { this.ref.update(dt, ball, user); this.updateManagers(dt, ball); this.applyMoods(dt); this.drawShadows(); return; }
    if (this.so) { this.shootout(dt, ball, user, time); this.drawShadows(); return; }
    this.msgT = Math.max(0, this.msgT - dt);
    this.callT = Math.max(0, (this.callT || 0) - dt);
    // clock (stops during kick-off waits)
    if (!(this.restart && this.restart.kind === 'kickoff')) { this.clock += dt; this.gameMin += (dt / this.length) * 90; }
    const baseEnd = this.half === 1 ? 45 : 90;
    // 45 / 90 minutes up: ADDED TIME (the fourth official holds up the board)
    if (!this.stoppage && this.gameMin >= baseEnd) this.startStoppage(baseEnd);
    // added time up: the ref blows — unless there's an attack on, then he lets the LAST ATTACK finish
    if (this.stoppage && this.gameMin >= this.stoppage.end && this.timeUp(dt, ball)) {
      this.endHalf(ball);
      if (this.finished || this.so) return;
    }
    this.minute = Math.min(this.half === 1 ? 45 : 90, Math.floor(this.gameMin));
    this.addedNow = this.stoppage ? Math.max(1, Math.ceil(this.gameMin - this.stoppage.base)) : 0;

    if (this.pendingKickoff) {
      this.pendingKickoff.t -= dt;
      if (this.pendingKickoff.t <= 0) { const t = this.pendingKickoff.team; this.pendingKickoff = null; this.kickoff(t); }
    }
    if (this.koUserCheck > 0) {
      this.koUserCheck--;
      if (ball.vel.x * this.dir(0) > 0.3) { this.koUserCheck = 0; this.kickoff(0); this.say('Kick-off must be passed BACK — retake'); }
    }
    // restarts: ball sits still on the spot until the taker plays it
    const R = this.restart;
    if (R) {
      ball.pos.copy(R.spot); ball.vel.set(0, 0, 0); ball.spin.set(0, 0, 0);
      const t0 = R.t; R.t -= dt; if (R.back > 0) R.back -= dt;
      if (R.grace === undefined) R.grace = R.kind === 'kickoff' ? 0.3 : 0.9;   // you can't take it in the first moment
      R.grace -= dt;
      if (R.kind === 'kickoff' && t0 > 0.35 && R.t <= 0.35) this.whistle('kickoff');   // the ref blows for the kick-off
      if (R.kind === 'penalty' && t0 > 0.5 && R.t <= 0.5) this.whistle('pen');          // …and for a penalty
      const down = R.taker && R.taker.fallT > 0;                          // the fouled AI gets up first
      if (!user && R.team === 0 && !R.taker) R.taker = this.players.filter((p) => p.team === 0 && (R.kind === 'goalkick' ? p.gk : !p.gk))   // (2.0) you're off: someone else takes it
        .sort((a, b) => a.pos.distanceTo(R.spot) - b.pos.distanceTo(R.spot))[0] || null;
      const userTakes = !!user && R.team === 0 && !R.aiOnly && (R.userOnly || !R.taker || ((R.kind === 'corner'
        ? user.pos.distanceTo(R.spot) < 5                                           // (1.0) a corner: yours only if you go to the flag
        : user.pos.distanceTo(R.spot) < R.taker.pos.distanceTo(R.spot))));
      R.userTakes = userTakes;
      // (1.0) a corner YOU take: the AI who was going to take it runs into the box instead of standing next to you
      if (R.taker && !down && !(R.kind === 'corner' && userTakes)) {
        const TS = new THREE.Vector3(R.spot.x - this.dir(R.team) * 0.7, 0, R.spot.z), far = R.taker.pos.distanceTo(TS);
        if (far > 6 && !R.taker.gk) R.takerRun = TS;   // (4.0) far away (your chosen taker): he runs over first
        else { R.takerRun = null; R.taker.pos.lerp(TS, Math.min(1, dt * 3)); }
        if (far > 0.5 && R.t < 0.3 && (R.runWait = (R.runWait || 0) + dt) < 5) R.t = 0.3;   // …and it's taken once he's there
      }
      if (down && R.t < 1) R.t = 1;
      // (3.0) an AI corner waits (up to 3 s more) until the players going into the box are on their spots
      const waitBox = R.kind === 'corner' && !userTakes && R.t <= 0 && R.t > -5 && !this.cornerReady(R, user);
      if (R.t <= 0 && !userTakes && R.taker && !waitBox) this.takeRestart(R, ball, user, time);
      // you took too long: (3.0) the NEAREST team-mate comes over and takes it properly (it used to be whoever was
      // first in the team list — often far away — so his huge lob from the line often went straight out)
      if (R.t <= -6 && userTakes) {
        const mate = this.players.filter((p) => p.team === R.team && (R.kind === 'goalkick' ? p.gk : !p.gk) && !(p.fallT > 0)).sort((a, b) => a.pos.distanceTo(R.spot) - b.pos.distanceTo(R.spot))[0];
        if (mate) { R.aiOnly = true; R.taker = mate; R.t = 1.2; R.plan = null; this.say('Too slow! A team-mate takes it'); this.msgT = 2; }
        else this.takeRestart({ ...R, taker: this.players.find((p) => p.team === R.team && !p.gk) }, ball, user, time);
      }
    }
    // keeper holding the ball
    if (this.held) {
      const k = this.held;
      ball.pos.set(k.pos.x + this.dir(k.team) * 0.35, 1.1, k.pos.z); ball.vel.set(0, 0, 0);
      k.holdT -= dt;
      if (k.holdT <= 0) {
        this.held = null;
        this.distribute(k, ball, time, user, 18);
      }
    }

    if (!R) this.skillCheck(ball, user, time);
    // who chases the ball? nearest AI on each team (your team: only if you aren't closer)
    const pred = new THREE.Vector3(ball.pos.x + ball.vel.x * 0.35, 0, ball.pos.z + ball.vel.z * 0.35);
    const chaser = [null, null];
    for (let team = 0; team < 2; team++) {
      let best = null, bd = 1e9;
      for (const p of this.players) {
        if (p.team !== team || p.gk || p === this.koTaker) continue;
        const d = p.pos.distanceTo(pred) - (p.receiveT > 0 ? 6 : 0);
        if (d < bd) { bd = d; best = p; }
      }
      if (team === 0 && user && user.pos.distanceTo(pred) < bd - 1) best = null;
      chaser[team] = best;
    }
    // (a player caught offside by the last pass doesn't chase it — a team-mate does, if one can)
    const O = this.offside;
    for (let team = 0; team < 2; team++) {
      if (!O || O.mistake || O.team !== team || !chaser[team] || !O.set.has(chaser[team])) continue;
      let best = null, bd = 1e9;
      for (const p of this.players) {
        if (p.team !== team || p.gk || O.set.has(p) || p.fallT > 0) continue;
        const d = p.pos.distanceTo(pred); if (d < bd) { bd = d; best = p; }
      }
      chaser[team] = best;
    }
    // high-press teams: a SECOND player closes down when the other team has it in their own half
    const presser = [null, null];
    for (let team = 0; team < 2; team++) {
      if (!this.style[team].press || this.lastTouch.team === team || (ball.pos.x * this.dir(team)) < 0) continue;
      let best = null, bd = 25;
      for (const p of this.players) {
        if (p.team !== team || p.gk || p === chaser[team] || p.line === 'DEF') continue;
        const d = p.pos.distanceTo(pred); if (d < bd) { bd = d; best = p; }
      }
      presser[team] = best;
    }
    this.chatter(ball, user, time, R);   // (5.0) the players talk
    const possTeam = this.lastTouch.team;
    const tmp = new THREE.Vector3();
    // the team without the ball marks up
    for (let team = 0; team < 2; team++) { if (possTeam !== team && !R) this.updateMarks(team, dt, user, chaser[team]); else this.marks[team].clear(); }
    this.offLine = [this.offsideLine(0), this.offsideLine(1)];   // attackers try to stay onside
    if (this.celeb) this.celeb.t += dt;
    if (this.fight) this.fightUpdate(dt);
    this.trySubs();
    this.drawShadows();
    for (const p of this.players) {
      p.cool = Math.max(0, p.cool - dt); p.receiveT = Math.max(0, (p.receiveT || 0) - dt);
      // jumping (headers): count down the jump
      if (p.jumpT > 0) { p.jumpT -= dt; if (p.jumpT <= 0) { p.jumpT = 0; p.jumpY = 0; p.headed = false; p.crouch = 0; } }
      // after a goal: celebrate (or trudge back)
      if (this.celeb) { this.celebrate(p, dt, user, ball); continue; }
      // fouled: lying on the grass for a moment
      if (p.fallT > 0) { p.fallT -= dt; p.vel.set(0, 0, 0); this.animate(p, ball, dt); continue; }
      // being booked: stand still and face the referee
      if (this.ref.book && this.ref.book.p === p) {
        p.vel.multiplyScalar(Math.max(0, 1 - dt * 6)); p.pos.addScaledVector(p.vel, dt); this.animate(p, ball, dt);
        p.mesh.rotation.y = Math.atan2(this.ref.ref.pos.x - p.pos.x, this.ref.ref.pos.z - p.pos.z); continue;
      }
      if (this.fight && this.fight.who.has(p)) { this.fightStep(p, dt, ball); continue; }
      let target, run = false;
      const setPiece = R && (R.kind === 'free' || R.kind === 'penalty');
      if (setPiece && R.taker !== p && (!p.gk || R.kind === 'penalty')) {
        // free kick / penalty: walk away from the ball (10 yards), or into the wall
        target = this.setPieceTarget(p, R);
        if (p.gk && !target) target = this.keeper(p, ball, dt, time);
        if (target) this.steer(p, target, p.wallPos ? Math.min(p.speed, 5) : 3.2, dt);
        target = null;
      }
      else if (p.gk) target = this.keeper(p, ball, dt, time);
      else if (R && R.kind === 'corner' && (R.taker !== p || R.userTakes)) {
        // (1.0) CORNERS: one taker, two in the box (or one AI and YOU), everyone else outside the box;
        // the defenders mark the runners, one on the near post and two on the six-yard line
        target = this.cornerTarget(p, R, user);
        this.steer(p, target, p.pos.distanceTo(target) > 2.5 ? p.speed * 0.9 : Math.min(p.speed, 3.5), dt);
        target = null;
      }
      else if (R && R.taker === p) target = R.takerRun || null;   // (4.0: running over to take it)
      // (3.0) A CORNER IS IN THE AIR: everyone keeps their corner job until someone touches it — the
      // runner it's meant for attacks the ball, the other runners hold their spots, defenders stay on
      // their man / in their zone (they used to run straight back to their positions, so no one headed it)
      else if (!R && this.cornerBall && this.cornerJob(p)) { target = this.cornerJob(p); run = true; }
      else if (p.fooledT > 0 && !R) { p.fooledT -= dt; target = p.fooledTo; run = true; }   // sold by your skill: wrong way!
      else if (chaser[p.team] === p && !R && !this.held) { target = pred.clone(); run = true; }
      else if (presser[p.team] === p && !R && !this.held) { target = pred.clone().lerp(p.pos, 0.15); run = true; }
      else {
        target = this.homePos(p.team, p.slot, tmp, ball.pos, possTeam === p.team).clone();
        run = p.pos.distanceTo(target) > (p.line === 'FWD' && possTeam === p.team ? 3 : 8);   // forwards sprint up to the line when we attack
        if (possTeam !== p.team && this.markTarget(p, target)) run = p.pos.distanceTo(target) > 2 + (1 - this.markQ[p.team]) * 4;   // marking: keep up with your man
      }
      if (target) this.steer(p, target, run ? p.speed : Math.min(p.speed, 5), dt);
      // separation from teammates
      for (const q of this.players) if (q !== p && q.team === p.team) {
        const dx = p.pos.x - q.pos.x, dz = p.pos.z - q.pos.z, d = Math.hypot(dx, dz);
        if (d < 1.3 && d > 0.01) { p.pos.x += (dx / d) * (1.3 - d) * 0.5; p.pos.z += (dz / d) * (1.3 - d) * 0.5; }
      }
      // ball in the air near me: jump for it and head it
      if (!R && !this.held && !p.gk && p !== this.koTaker) this.aerial(p, ball, time, user);
      // on the ball: decide what to do
      if (p.pk) this.windStep(p, ball, dt, time);   // (0.9) winding up a kick
      if (this.callT > 0 && p.team === 0 && !p.pk) p.cool = Math.min(p.cool, 0.05);
      if (!R && !this.held && !p.gk && p.cool <= 0 && p !== this.koTaker && !p.pk) {
        const d = Math.hypot(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z);
        if (d < 0.9 && ball.pos.y < 0.9) {
          // tackling: if an opponent is dribbling it, it's a 50/50-ish challenge, not a free steal
          const lt = this.lastTouch;
          const carrier = lt.team !== p.team && time - lt.t < 0.8 ? (lt.user ? user : lt.p) : null;
          if (carrier && Math.hypot(carrier.pos.x - ball.pos.x, carrier.pos.z - ball.pos.z) < 1.6) {
            // FOUL: sometimes the tackle is mistimed and takes the player instead of the ball
            const foulP = 0.22 * this.style[p.team].tackleMul * (lt.user ? 0.8 : 1) * (this.fightPlan && !this.fightDone && this.gameMin > this.fightPlan.min + 8 ? 3 : 1);
            if (Math.random() < foulP) { this.foul(p, carrier, !!lt.user, ball); this.animate(p, ball, dt); continue; }
            const chance = clamp(lt.user ? 0.3 : 0.4 + (p.skill - carrier.skill) * 0.02, 0.15, 0.7) * p.ai.tackle * this.style[p.team].tackleMul;
            if (Math.random() > chance) { p.cool = 0.7; this.animate(p, ball, dt); continue; }
            if (this.o.onTurf) this.o.onTurf(ball.pos, 0.6);   // (5.0) a tackle: a few bits of grass fly up
          }
          this.deferKick = true; this.decide(p, ball, time, user); this.deferKick = false;
          p.cool = Math.max(-0.1, p.cool + p.ai.think + this.style[p.team].tempo); // weaker AI hesitates; expert AI reacts faster
        }
      }
      this.animate(p, ball, dt);
    }
    // kick-off: everyone stays in their own half (after moving, so nobody sneaks over)
    if (R && R.kind === 'kickoff') { this.holdKickoffLines(); for (const p of this.players) p.mesh.position.set(p.pos.x, 0, p.pos.z); }
    if (R && (R.kind === 'free' || R.kind === 'penalty')) { if (!this.fight) this.holdSetPieceLines(); for (const p of this.players) if (!(p.fallT > 0)) p.mesh.position.set(p.pos.x, p.jumpY || 0, p.pos.z); }
    this.holdBoxClear();   // (0.8) goal kick / keeper's ball: the other team stays out of the 6-yard box
    if (!this.flood && this.flood !== false) { this.makeFloodShadows(); if (!this.flood) this.flood = false; }
    this.floodStep();
    // keep everyone on the pitch
    for (const p of this.players) { p.pos.x = clamp(p.pos.x, -L / 2 - 1, L / 2 + 1); p.pos.z = clamp(p.pos.z, -W / 2 - 1, W / 2 + 1); }
    // body colliders follow the players
    for (const c of this.colliders) { const jy = c.p.jumpY || 0; c.a.set(c.p.pos.x, 0.3 + jy, c.p.pos.z); c.b.set(c.p.pos.x, 1.5 + jy, c.p.pos.z); }
    if (!R && !this.held) this.checkBall(ball, time);
    this.ref.update(dt, ball, user);
    if (this.leaving.length) this.walkOff(dt, ball);
    this.updateManagers(dt, ball);
    this.applyMoods(dt);
  }

  steer(p, target, maxSp, dt) {
    // STAMINA: outfield players can only go flat out for 10 s, then they're tired and have to
    // slow to a jog until they get their breath back (about 6 s of not sprinting)
    if (!p.gk) {
      p.sprint = p.sprint || 0;
      if (p.tired) maxSp = Math.min(maxSp, p.speed * 0.62);
      const sp = Math.hypot(p.vel.x, p.vel.z);
      const max = p.ai.sprint || SPRINT_MAX;   // (Beginner/Intermediate opponents tire sooner)
      if (!p.tired && sp > p.speed * 0.85) { p.sprint += dt; if (p.sprint >= max) { p.tired = true; p.sprint = max; } }
      else { p.sprint = Math.max(0, p.sprint - dt); if (p.tired && p.sprint <= max - 6) p.tired = false; }
    }
    const dx = target.x - p.pos.x, dz = target.z - p.pos.z, d = Math.hypot(dx, dz);
    const want = d < 0.3 ? 0 : Math.min(maxSp, d * 2.2);
    const tx = d > 0 ? (dx / d) * want : 0, tz = d > 0 ? (dz / d) * want : 0;
    const acc = 9 * dt;
    const ex = tx - p.vel.x, ez = tz - p.vel.z, el = Math.hypot(ex, ez);
    if (el <= acc) p.vel.set(tx, 0, tz); else { p.vel.x += (ex / el) * acc; p.vel.z += (ez / el) * acc; }
    p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt;
  }

  // ---------- PENALTY SHOOTOUT (cup ties level after 90 minutes) ----------
  // Everyone shoots at the +x goal. YOU take all of our kicks; their best players take theirs.
  // 5 each, then sudden death. If you are our goalkeeper you also go in goal for their kicks.
  startShootout(ball) {
    this.restart = null; this.frozen = false; this.held = null; this.pendingKickoff = null; this.offside = null;
    if (this.celeb) { this.celeb = null; this.resetPoses(); }
    for (const p of this.players) { p.fallT = 0; p.fooledT = 0; p.dive = false; p.diving = null; p.jumpT = 0; p.jumpY = 0; p.vel.set(0, 0, 0); p.tired = false; p.sprint = 0; }
    const order = this.players.filter((p) => p.team === 1 && !p.gk).sort((a, b) => b.skill - a.skill);
    const order0 = this.youOff ? this.players.filter((p) => p.team === 0 && !p.gk).sort((a, b) => b.skill - a.skill) : null;   // (2.0) you're off: our players take ours
    const pk = this.chosenTaker(0, 'pen'); if (order0 && pk && order0.includes(pk)) { order0.splice(order0.indexOf(pk), 1); order0.unshift(pk); }   // (4.0) your penalty taker goes first
    this.so = { score: [0, 0], kicks: [[], []], turn: 0, phase: 'setup', t: 3, order, order0, next: 0, spot: new THREE.Vector3(L / 2 - 11, ball.r, 0) };
    this.say(this.youOff ? 'PENALTY SHOOTOUT!' : 'PENALTY SHOOTOUT! You take our penalties');
    this.o.onShootout?.('start', this.so);
  }
  shootout(dt, ball, user, time) {
    const S = this.so, spot = S.spot;
    S.t -= dt;
    const kicking = S.turn, defending = 1 - kicking;
    const keeperOf = (team) => this.players.find((p) => p.team === team && p.gk);
    // where everybody stands: a line outside the D, keepers by the goal
    const waitSpot = (p) => new THREE.Vector3(L / 2 - 30, 0, (p.team === 0 ? -1 : 1) * (2 + p.slot * 1.1));
    if (S.phase === 'setup') {
      if (!S.placed) {
        S.placed = true; this.held = null; this.shot = null;
        ball.place(spot.x, spot.z);
        S.kicker = kicking === 1 ? S.order[S.next % S.order.length] : S.order0 && S.order0.length ? S.order0[S.next % S.order0.length] : null;
        for (const p of this.players) {
          let at = waitSpot(p);
          if (p === S.kicker) at = new THREE.Vector3(spot.x - 2.4, 0, spot.z + 0.6);
          if (p.gk) at = p.team === defending ? new THREE.Vector3(L / 2 - 0.5, 0, 0) : new THREE.Vector3(L / 2 - 17, 0, 15);
          p.pos.copy(at); p.vel.set(0, 0, 0); p.dive = false; p.diving = null; p.guess = 0;
        }
        this.o.onShootout?.(kicking === 0 ? 'you' : 'them', S);
        this.say(kicking === 0 ? `Your penalty! (${S.score[0]}–${S.score[1]})` : `Their penalty… (${S.score[0]}–${S.score[1]})`);
      }
      if (S.t <= 0) { S.phase = 'ready'; S.t = kicking === 1 || S.order0 ? 1.6 : 0; S.readyAt = time; S.placed = false; }
    } else if (S.phase === 'ready') {
      if ((kicking === 1 || S.order0) && S.t <= 0 && S.kicker) {
        // their taker: picks a corner; better players miss less
        const p = S.kicker, side = Math.random() < 0.5 ? -1 : 1;
        let tz = side * rnd(1.0, GW / 2 - 0.45), ty = rnd(0.25, 1.9);
        if (Math.random() > clamp(0.62 + (p.skill - 60) * 0.009, 0.6, 0.9)) {   // a miss: wide or over
          if (Math.random() < 0.6) tz = side * rnd(GW / 2 + 0.3, GW / 2 + 1.3); else ty = rnd(GH + 0.25, GH + 1.1);
        }
        const speed = rnd(19, 25), d = Math.hypot(L / 2 - spot.x, tz), t = d / speed;
        this.kickTo(p, ball, new THREE.Vector3(L / 2 + 1, 0, tz), speed, (ty - ball.pos.y) / t + 0.5 * G * t * 0.85, time);
        this.kicked(S, time);
      } else if (kicking === 0 && this.lastTouch.user && this.lastTouch.t >= S.readyAt) this.kicked(S, time);
    } else if (S.phase === 'flight') {
      const tk = time - S.kickT, sp = ball.vel.length();
      let res = null;
      if (ball.goalSide() === 1) res = 'goal';
      else if (this.held || (this.lastTouch.team === defending && !this.lastTouch.user && tk > 0.05 && this.lastTouch.t > S.kickT)) res = 'saved';
      else if (kicking === 1 && this.lastTouch.user && this.lastTouch.t > S.kickT && tk > 1.6) res = 'saved';   // you got a glove/boot to it
      else if (ball.pos.x > L / 2 + ball.r || Math.abs(ball.pos.z) > W / 2) res = 'miss';
      else if ((tk > 1 && sp < 0.6) || tk > 4.5) res = this.lastTouch.team === defending || (kicking === 1 && this.lastTouch.user) ? 'saved' : 'miss';
      if (res && !(res === 'saved' && tk < 1.6 && !this.held && ball.vel.x > 2 && ball.pos.x > L / 2 - 4)) {   // a parry can still roll in
        S.kicks[kicking].push(res === 'goal');
        if (res === 'goal') S.score[kicking]++;
        const mine = kicking === 0;
        this.say(res === 'goal' ? (mine ? 'GOAL! ' : 'They score… ') + `${S.score[0]}–${S.score[1]}` : res === 'saved' ? (mine ? 'SAVED! ' : 'SAVED!! ') + `${S.score[0]}–${S.score[1]}` : (mine ? 'MISSED! ' : 'They miss! ') + `${S.score[0]}–${S.score[1]}`);
        this.o.onShootout?.(res, S, kicking);
        S.phase = 'result'; S.t = 2.6; if (kicking === 1) S.next++;
      }
    } else if (S.phase === 'result') {
      if (S.t <= 0) {
        const [a, b] = S.score, na = S.kicks[0].length, nb = S.kicks[1].length;
        let over = false;
        if (na <= 5 && nb <= 5) over = a + (5 - na) < b || b + (5 - nb) < a;   // can't catch up any more
        if (!over && na === nb && na >= 5 && a !== b) over = true;            // sudden death
        if (over) {
          S.done = true; S.winner = a > b ? 0 : 1; S.phase = 'end'; S.t = 3.5;
          this.say(S.winner === 0 ? `WE WIN ON PENALTIES ${a}–${b}!` : `Out on penalties ${a}–${b}`);
          this.whistle('full'); this.o.onShootout?.('end', S);
          if (S.winner === 0) this.startCelebration(0, null, true, true, 1, user);
        } else { S.turn = 1 - S.turn; S.phase = 'setup'; S.t = 2.2; }
      }
    } else if (S.phase === 'end') {
      if (this.celeb) this.celeb.t += dt;
      if (S.t <= 0) { this.finished = true; this.frozen = true; return; }
    }
    // move + animate everyone
    for (const p of this.players) {
      if (S.phase === 'end' && this.celeb) { this.celebrate(p, dt, user, ball); continue; }
      if (p.gk && p.team === defending && S.phase !== 'setup') this.keeper(p, ball, dt, time);
      else if (S.phase !== 'setup') {
        const at = p === S.kicker ? (S.phase === 'ready' ? spot.clone().setY(0).add(new THREE.Vector3(-0.35, 0, 0.12)) : null)
          : p.gk ? new THREE.Vector3(L / 2 - 17, 0, 15) : waitSpot(p);
        if (at) this.steer(p, at, p === S.kicker ? 3.2 : 2, dt); else p.vel.multiplyScalar(0.9);
      }
      this.animate(p, ball, dt);
    }
    for (const c of this.colliders) { const jy = c.p.jumpY || 0; c.a.set(c.p.pos.x, 0.3 + jy, c.p.pos.z); c.b.set(c.p.pos.x, 1.5 + jy, c.p.pos.z); }
    this.ref.update(dt, ball, user);
    if (this.leaving.length) this.walkOff(dt, ball);
  }
  kicked(S, time) {
    S.phase = 'flight'; S.kickT = time;
    this.shot = { team: S.turn, decided: false };
    // the keeper guesses: left, right or stay — guess right and he can get there
    const k = this.players.find((p) => p.team === 1 - S.turn && p.gk);
    if (k) { k.guess = [-1, 0, 1][(Math.random() * 3) | 0]; k.vel.set(0, 0, k.guess * 6); }
  }

  // goalkeeper brain: returns where to stand; handles diving/catching
  // (0.8) REAL DIVES: the keeper used to slide along the floor and could grab anything up to 2.3 m high
  // wherever he was — even top-corner shots. Now: he reads the shot, reacts (better keepers react
  // faster), then DIVES — launches sideways, stretches out (flat for low shots, up for high ones), lands
  // and gets back up. A save only counts if his hands (or body) actually reach the ball, so a shot right
  // in the top corner is really hard to stop. Strong shots he can't hold get tipped over the bar or
  // pushed round the post (corners!), or parried back out.
  keeper(p, ball, dt, time) {
    const d = this.so ? -1 : this.dir(p.team), lineX = -d * (L / 2 - 1.1);   // in a shootout both keepers use the +x goal
    let tz = clamp(ball.pos.z * 0.25, -2.6, 2.6), tx = lineX;
    const GK = p.ai.gk;   // (0.9) sharper keepers (Expert)
    if (GK && !this.so) {
      // NARROW THE ANGLE: stand on the line from the middle of the goal to the ball (a little toward the near
      // post), and come further off the line the closer the ball gets — so a chip over him can still go in
      const gl = -d * L / 2, bx = (ball.pos.x - gl) * d;
      if (bx > 0 && bx < 45) {
        const out = bx < 5 ? 0.8 : 1.1 + clamp((30 - bx) / 20, 0, 1) * 1.2;
        const k = out / Math.max(bx, out + 0.5);
        tz = clamp(ball.pos.z * k * 1.2, -2.8, 2.8); tx = gl + d * out;
      }
    }
    const v = ball.vel, toward = -v.x * d;
    // a shot coming at my goal? read where it crosses (where HE is standing), and plan a dive if it isn't at him
    if (toward > 7 && !p.diving) {
      const t = ((GK ? p.pos.x : lineX) - ball.pos.x) / v.x;
      if (t > 0 && t < 1.8) {
        const zc = ball.pos.z + v.z * t, yc = ball.pos.y + v.y * t - 0.5 * G * t * t;
        if (Math.abs(zc) < GW / 2 + 1 && yc < GH + 0.6) {
          tz = clamp(zc, -GW / 2, GW / 2); p.dive = true;
          const off = zc - p.pos.z;
          if (Math.abs(off) > (GK ? 0.62 : 0.75)) {   // (a high ball near him: he jumps for it standing, below)
            const react = clamp(0.3 - (p.skill - 60) * 0.004, 0.13, 0.3) * (GK ? GK.react : 1);
            // (0.9, Expert) he TIMES the dive: waits (shuffling across) until ~0.4 s before the ball gets to him,
            // instead of going straight away and lying on the grass when it arrives
            p.diving = { t: -(GK ? Math.max(react, t - 0.4) : react), z0: p.pos.z, x0: p.pos.x, ...this.divePlan(p, off, yc, GK) };
          }
        }
      }
    } else if (!p.diving && toward <= 7) p.dive = false;
    // in a dive: the body flies sideways, then he lands and gets up (no steering, no sliding)
    if (p.diving) {
      const D = p.diving; D.t += dt;
      if (D.t < 0 && GK) {
        // waiting to dive: keep reading the ball (it dips and swerves) and shuffle toward it
        const tt = (p.pos.x - ball.pos.x) / (v.x || 1e-3);
        if (toward < 3 || tt <= 0) { p.diving = null; p.dive = false; }
        else {
          const zc = ball.pos.z + v.z * tt, yc = ball.pos.y + v.y * tt - 0.5 * G * tt * tt, off = zc - p.pos.z;
          if (Math.abs(off) <= 0.5) { p.diving = null; }                        // it's coming at him after all: stay up
          else { Object.assign(D, this.divePlan(p, off, yc, GK)); D.t = Math.max(D.t, -(tt - 0.4)); }
          this.steer(p, new THREE.Vector3(tx, 0, clamp(zc, -GW / 2, GW / 2)), 3, dt); D.z0 = p.pos.z; D.x0 = p.pos.x;
        }
      } else if (D.t < 0) { this.steer(p, new THREE.Vector3(tx, 0, p.pos.z), 2, dt); }   // reacting: set, weight forward
      else {
        const k = clamp(D.t / 0.42, 0, 1), e = 1 - (1 - k) * (1 - k);
        const nz = D.z0 + D.side * D.dist * e;
        p.vel.set(0, 0, (nz - p.pos.z) / Math.max(dt, 1e-3)); p.pos.z = nz;
        if (D.t < 0.75) { p.jumpY = D.lift * Math.sin(Math.PI * clamp(D.t / 0.75, 0, 1)); D.roll = D.ang * clamp(D.t / 0.3, 0, 1); }
        else { p.jumpY = 0; D.roll = THREE.MathUtils.lerp(D.roll, D.t < 1.45 ? 1.5 : 0, Math.min(1, dt * (D.t < 1.45 ? 8 : 5))); }   // lands, lies there, gets up
        if (D.t > 1.9) { p.diving = null; p.dive = false; p.diving = null; D.roll = 0; p.vel.set(0, 0, 0); }
      }
    } else {
      // loose ball in my box and I'm closest: come and get it
      const inBox = Math.abs(ball.pos.z) < 18 && (ball.pos.x * -d) > L / 2 - 16;
      if (inBox && ball.vel.length() < 9 && !p.dive && !this.so) {   // (not in a shootout: the ball on the spot is the taker's)
        const closer = this.players.some((o) => o !== p && o.pos.distanceTo(ball.pos) < p.pos.distanceTo(ball.pos) - 1);
        if (!closer) { tx = ball.pos.x; tz = ball.pos.z; }
      }
      this.steer(p, new THREE.Vector3(tx, 0, tz), p.dive ? 4.5 : 6, dt);   // (a quick shuffle, not a 7.5 m/s glide)
      // a high ball over his head while standing: jump for it
      if (!(p.jumpT > 0) && ball.pos.y > 1.9 && ball.pos.y < 3.2 && Math.hypot(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 1.4) { p.jumpT = 0.55; p.jumpMax = 0.4; }
      if (p.jumpT > 0) { const k = 1 - p.jumpT / 0.55; p.jumpY = 4 * p.jumpMax * k * (1 - k); }
    }
    // can his HANDS (or body) actually reach the ball? along his body line: feet → hands (arms up ≈ 2.25 m)
    const D = p.diving, roll = D && D.t >= 0 ? D.roll || 0 : 0, side = D ? D.side : 0, jy = p.jumpY || 0;
    const ux = 0, uy = Math.cos(roll), uz = side * Math.sin(roll);
    // (0.9, Expert) check along the ball's path this frame too — a 28 m/s shot moves ~0.5 m a frame and
    // could otherwise slip past his hands between two frames
    let bx = 0, by = 0, bz = 0, along = 0, off = 1e9;
    const reachMax = 2.25 + (p.skill - 70) * 0.004;
    for (const f of (GK ? [0, 0.5, 1] : [0])) {
      const x = ball.pos.x + ball.vel.x * dt * f - p.pos.x, y = ball.pos.y + ball.vel.y * dt * f - jy, z = ball.pos.z + ball.vel.z * dt * f - p.pos.z;
      const a = clamp(x * ux + y * uy + z * uz, 0, reachMax), o = Math.hypot(x - ux * a, y - uy * a, z - uz * a);
      if (o < off) { off = o; along = a; bx = x; by = y; bz = z; }
    }
    const handR = D ? 0.3 : GK ? (along > 1.1 ? 0.72 : 0.62) : along > 1.1 ? 0.6 : 0.45;   // standing: arms can reach out to the side
    const tips = D && along > 1.95;                      // only fingertips: he can't hold it
    if (off < handR + (p.skill - 70) * 0.003 && p.cool <= 0 && !this.held && (along > 0.15 || ball.pos.y < 0.4)) {
      const sp = ball.vel.length();
      let save = true;
      if (sp > 10 && this.shot && !this.shot.decided) {
        this.shot.decided = true;
        if (GK) {
          // (0.9) a clean ball into his hands (or chest) is nearly always saved; a stretch, a fingertip or a
          // rocket is where he gets beaten
          const comfort = clamp(1 - off / (handR + 0.1), 0, 1);
          save = Math.random() < clamp(0.42 + 0.4 * comfort + (p.skill - 75) * 0.01 - Math.max(0, sp - 20) * 0.03 - (tips ? 0.25 : 0) - (D ? 0.1 + 0.09 * Math.max(0, (D.lat || 0) - 1.2) + (D.h > 1.7 ? 0.08 : 0) : 0) + p.ai.save, 0.08, 0.92);   // (a long dive into the top corner is the hardest)
        } else save = Math.random() < clamp(0.62 + (p.skill - 75) * 0.015 - (sp - 18) * 0.03 + p.ai.save - (tips ? 0.15 : 0), 0.08, 0.88);
      } else if (this.shot && this.shot.decided && sp > 10) save = false; // already beaten
      if (save) {
        // (0.8) diving at a hard shot he usually can't hold it — he pushes it away instead
        const hold = !tips && along > 0.5 && (D ? (sp < (GK ? 16 : 14) || (sp < (GK ? 21 : 19) && Math.random() < (GK ? 0.45 : 0.4))) : sp < (GK ? 23 : 21));
        const slip = this.o.wet && sp > 12 && Math.random() < 0.3;   // (0.9) rain: a wet ball squirms out of his gloves
        if (hold && !slip) { this.held = p; p.holdT = 1.3; this.say(sp > 10 ? 'Great save!' : ''); }
        else this.parry(p, ball, d, sp);
        if (sp > 10) this.o.onSave?.(p.team);   // (0.9) for the commentator
        this.shot = null; p.cool = 0.8;
        this.registerTouch(p.team, false, p, time);
      }
    }
    return null;
  }
  // how to dive so his HANDS meet the ball: lean (flat for low shots, upright for high ones), and push his
  // feet only as far as he needs to
  divePlan(p, off, yc, GK) {
    const maxDist = 1.5 + clamp((p.skill - 60) * 0.012, 0, 0.5) + (GK ? GK.reach : 0);   // how far his feet can push off
    const h = clamp(yc, 0.15, 2.6), lift = h < 0.7 ? 0.08 : h < 1.5 ? 0.3 : 0.55;
    const pref = h < 0.7 ? 1.35 : h < 1.5 ? 1.1 : 0.75, lat = Math.abs(off);
    const dist = clamp(lat - (h - lift) * Math.tan(pref), 0, maxDist);
    const ang = clamp(Math.atan2(lat - dist, Math.max(0.05, h - lift)), 0.35, 1.5);
    return { side: Math.sign(off) || 1, dist, h, ang, lift, lat };
  }
  // a save he can't hold: tip it over the bar (high), push it round the post, or parry it back out
  parry(p, ball, d, sp) {
    const z = ball.pos.z, sideOut = Math.sign(z || (Math.random() - 0.5)), toLine = Math.abs(ball.pos.x - (-d * L / 2)) + 0.2;
    const r = Math.random();
    if (ball.pos.y > 1.7 && r < 0.75) {                 // over the bar → corner
      ball.vel.set(-d * rnd(2.5, 4.5), rnd(4, 5.5), ball.vel.z * 0.25);
      this.say('Tipped over!');
    } else if (ball.pos.y <= 1.7 && r < 0.55) {         // round the post → corner
      const vx = rnd(2.2, 4), tl = toLine / vx;
      const need = (GW / 2 + 0.6 - Math.abs(z)) / Math.max(tl, 0.05);   // wide enough to miss the post
      ball.vel.set(-d * vx, rnd(0.6, 2.2), sideOut * Math.max(rnd(3.5, 6.5), need));
      this.say('Round the post!');
    } else {                                            // back out into play
      ball.vel.set(d * rnd(3, 7), rnd(2, 5), sideOut * rnd(5, 9));
      this.say('Saved!');
    }
    ball.spin.set(0, 0, 0);
  }

  animate(p, ball, dt) {
    const sp = Math.hypot(p.vel.x, p.vel.z);
    p.phase += sp * dt * 2;
    const swing = Math.min(1, sp / 6) * 0.75;
    const { legs, arms } = p.mesh.userData;
    legs[0].hip.rotation.x = Math.sin(p.phase) * swing; legs[1].hip.rotation.x = -Math.sin(p.phase) * swing;
    // (0.9) the trailing leg's heel kicks up more as he speeds up; the swinging leg's knee leads
    legs[0].knee.rotation.x = Math.max(0, Math.sin(p.phase)) * swing * 1.5 + 0.08 * Math.min(1, sp / 3); legs[1].knee.rotation.x = Math.max(0, -Math.sin(p.phase)) * swing * 1.5 + 0.08 * Math.min(1, sp / 3);
    arms[0].rotation.x = -Math.sin(p.phase) * swing * 0.8; arms[1].rotation.x = Math.sin(p.phase) * swing * 0.8;
    arms[0].rotation.z = -0.1; arms[1].rotation.z = 0.1;   // (0.9) back to his sides (kicks / jumps push them out)
    // (5.0) THE SHIRT FLAPS: the faster he runs, the more the bottom of his shirt billows out and flutters
    const hem = p.mesh.userData.hem;
    if (hem) {
      const k = Math.min(1, sp / 6.5); p.flapT = (p.flapT || 0) + dt * (7 + 6 * k);
      const f1 = Math.sin(p.flapT * 1.7), f2 = Math.sin(p.flapT * 2.9 + 1.3);
      hem.rotation.x = k * (0.03 + 0.03 * f1); hem.rotation.z = k * 0.025 * f2;
      hem.scale.set(1 + k * (0.035 + 0.02 * f2), 1, 1 + k * (0.06 + 0.03 * f1));
    }
    let plant = 0, plantLeg = -1;                          // (0.9) how much a pose needs the standing foot kept on the grass
    // (0.9) KICKING: wind-up (leg back, heel up, arms out) → strike → follow-through, on the kicking foot
    let kw = 0, kf = 0, hipK = 0, kneeK = 0, hipP = 0, kneeP = 0, armK = 0;
    if (p.pk) {
      const k = clamp(1 - p.pk.t / p.pk.dur, 0, 1), e = k * k * (3 - 2 * k), P = p.pk.power;
      kf = p.pk.foot; kw = Math.min(1, k * 4);
      hipK = 0.25 + 0.6 * P * e; kneeK = 0.5 + (0.6 + 0.5 * P) * e; hipP = -0.12 * e; kneeP = 0.28 * e; armK = e;
    } else if (p.kick) {
      const K = p.kick; K.t += dt;
      const dur = K.touch ? 0.22 : 0.26 + 0.22 * K.power;
      if (K.t >= dur) p.kick = null;
      else {
        const s2 = K.t / dur, up = Math.sin(Math.min(1, s2 / 0.42) * Math.PI / 2), back = s2 > 0.42 ? (s2 - 0.42) / 0.58 : 0;
        kf = K.foot; kw = 1 - back * back;
        hipK = THREE.MathUtils.lerp(K.touch ? 0 : -0.15, -(0.35 + 1.05 * K.power), up) * (1 - back);   // the leg swings through, up in front
        kneeK = THREE.MathUtils.lerp(K.touch ? 0.35 : 0.45, 0.08, up) * (1 - back) + 0.25 * back * (1 - back);
        hipP = (K.touch ? 0 : -0.1) * (1 - back); kneeP = (K.touch ? 0.12 : 0.3) * (1 - back); armK = (K.touch ? 0.2 : 1) * (1 - back);
      }
    }
    if (kw > 0) {
      const L2 = legs[kf], P2 = legs[1 - kf], lerp = THREE.MathUtils.lerp;
      L2.hip.rotation.x = lerp(L2.hip.rotation.x, hipK, kw); L2.knee.rotation.x = lerp(L2.knee.rotation.x, kneeK, kw);
      P2.hip.rotation.x = lerp(P2.hip.rotation.x, hipP, kw); P2.knee.rotation.x = lerp(P2.knee.rotation.x, kneeP, kw);
      // arms out for balance; the arm opposite the kicking leg swings forward and across
      const sx = kf === 0 ? -1 : 1;   // the kicking leg's side (right = -x)
      arms[1 - kf].rotation.x = lerp(arms[1 - kf].rotation.x, -0.75, kw * armK); arms[kf].rotation.x = lerp(arms[kf].rotation.x, 0.35, kw * armK);
      arms[kf].rotation.z = lerp(arms[kf].rotation.z, sx * 0.55, kw * armK); arms[1 - kf].rotation.z = lerp(arms[1 - kf].rotation.z, -sx * 0.7, kw * armK);
      plant = kw; plantLeg = 1 - kf;
    }
    // face where you're running, or the ball when standing
    const fx = sp > 0.6 ? p.vel.x : ball.pos.x - p.pos.x, fz = sp > 0.6 ? p.vel.z : ball.pos.z - p.pos.z;
    const want = Math.atan2(fx, fz);
    let dr = want - p.mesh.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    p.mesh.rotation.y += dr * Math.min(1, dt * 8);
    // keepers: a real dive (body thrown sideways, arms up over the head), then back up (0.8)
    if (p.gk && p.diving && p.diving.t >= 0) {
      const D = p.diving, dk = this.so ? -1 : this.dir(p.team);
      p.mesh.rotation.y = dk > 0 ? Math.PI / 2 : -Math.PI / 2;          // facing out of his goal
      p.mesh.rotation.z = (D.roll || 0) * D.side * dk;
      const up = D.t < 1.45 ? 1 : Math.max(0, 1 - (D.t - 1.45) / 0.3);
      arms[0].rotation.x = arms[1].rotation.x = THREE.MathUtils.lerp(0, -2.95, up);
      legs[0].hip.rotation.x = legs[1].hip.rotation.x = 0; legs[0].knee.rotation.x = 0.15 * up; legs[1].knee.rotation.x = 0.35 * up;
    } else if (p.gk && p.diving) {                                       // getting set before the dive
      legs[0].knee.rotation.x = legs[1].knee.rotation.x = 0.35; arms[0].rotation.x = arms[1].rotation.x = -0.5;
      p.mesh.rotation.z = THREE.MathUtils.lerp(p.mesh.rotation.z, 0, dt * 6);
    } else p.mesh.rotation.z = THREE.MathUtils.lerp(p.mesh.rotation.z, 0, dt * 6);
    p.mesh.position.set(p.pos.x, p.jumpY || 0, p.pos.z);
    if (p.fallT > 0) {   // fouled: on the floor (falls over, then gets back up)
      const k = Math.min(1, (1.9 - p.fallT) / 0.25) * Math.min(1, p.fallT / 0.35);
      p.mesh.rotation.x = THREE.MathUtils.lerp(0, 1.45 * (p.fallDir || 1), k);
      p.mesh.position.y = 0.12 * k;
      legs[0].hip.rotation.x = legs[1].hip.rotation.x = 0; legs[0].knee.rotation.x = 0.3 * k; legs[1].knee.rotation.x = 0.6 * k;
      arms[0].rotation.x = arms[1].rotation.x = -1.2 * k;
      return;
    } else if (p.mesh.rotation.x !== 0 && !this.celeb) p.mesh.rotation.x = 0;
    const lerp = THREE.MathUtils.lerp;
    if (!this.celeb && !(p.gk && p.diving)) {
      // (0.9) leaning into the run (more when sprinting), and a little bounce in his stride
      p.mesh.rotation.x = 0.11 * Math.min(1, sp / 7);
      if (!(p.jumpY > 0.02)) p.mesh.position.y = 0.035 * Math.abs(Math.sin(p.phase)) * Math.min(1, sp / 5) * (1 - plant);
      // heading: a nod forward as he meets it
      if (p.nodT > 0) { p.nodT -= dt; p.mesh.rotation.x += 0.4 * Math.sin(Math.PI * clamp(1 - p.nodT / 0.28, 0, 1)); }
    }
    // (0.9) JUMPS: crouch (knees bend, arms back) → spring up (arms swing up and out, one knee drives) → land soft
    const cr = p.crouch || 0;
    if (cr > 0.01 && !(p.jumpY > 0.02)) {
      for (const l of legs) { l.hip.rotation.x = lerp(l.hip.rotation.x, -0.5, cr); l.knee.rotation.x = lerp(l.knee.rotation.x, 1.0, cr); }
      arms[0].rotation.x = lerp(arms[0].rotation.x, 0.55, cr); arms[1].rotation.x = lerp(arms[1].rotation.x, 0.55, cr);
      p.mesh.rotation.x = lerp(p.mesh.rotation.x, 0.25, cr);
      plant = Math.max(plant, cr); plantLeg = -1;
    }
    if (p.jumpY > 0.02) {   // in the air
      const k = Math.min(1, p.jumpY / 0.25);
      if (p.gk) {           // keeper: both arms up for the ball
        legs[0].knee.rotation.x = legs[1].knee.rotation.x = 0.6 * k; legs[0].hip.rotation.x = legs[1].hip.rotation.x = -0.25 * k;
        arms[0].rotation.x = arms[1].rotation.x = -2.6 * k;
      } else {              // header: lead knee up, other leg hangs, arms up and out for balance
        legs[1].hip.rotation.x = -0.75 * k; legs[1].knee.rotation.x = 1.15 * k;
        legs[0].hip.rotation.x = 0.12 * k; legs[0].knee.rotation.x = 0.55 * k;
        arms[0].rotation.x = arms[1].rotation.x = -1.45 * k; arms[0].rotation.z = -0.1 - 0.5 * k; arms[1].rotation.z = 0.1 + 0.5 * k;
      }
    }
    // (0.9) keep the standing foot ON the grass when a pose bends the legs (kicks, crouching, landing)
    if (plant > 0.01 && !(p.jumpY > 0.02) && !(p.fallT > 0) && !this.celeb) {
      const footY = (l) => 0.44 * Math.cos(l.hip.rotation.x) + 0.42 * Math.cos(l.hip.rotation.x + l.knee.rotation.x);
      const reach = plantLeg >= 0 ? footY(legs[plantLeg]) : Math.max(footY(legs[0]), footY(legs[1]));
      p.mesh.position.y = lerp(p.mesh.position.y, -(0.86 - reach), plant);
    }
  }

  // ---------- headers: jump for high balls ----------
  // (0.9) a real jump: a quick crouch (0.08 s), up (0.56 s), and a soft landing (0.14 s)
  aerial(p, ball, time, user) {
    const hd = Math.hypot(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z), by = ball.pos.y;
    const early = Math.hypot(ball.vel.x, ball.vel.z) * 0.08;   // (go a touch earlier, for the crouch)
    if (!(p.jumpT > 0) && p.cool <= 0 && hd < 1.6 + early && by > 1.3 && by < 3.0 && ball.vel.y < 2) {
      p.jumpT = JUMP_T; p.jumpMax = 0.4 + this.style[p.team].jump + (p.skill - 70) * 0.004; p.headed = false;
    }
    if (p.jumpT > 0) {
      const e = JUMP_T - p.jumpT;
      if (e < 0.08) { p.jumpY = 0; p.crouch = Math.sin((e / 0.08) * Math.PI / 2); }
      else if (e < 0.64) { const k = (e - 0.08) / 0.56; p.jumpY = Math.max(0, 4 * p.jumpMax * k * (1 - k)); p.crouch = 0; }
      else { p.jumpY = 0; p.crouch = 0.75 * Math.sin(((e - 0.64) / 0.14) * Math.PI); }
      const dd = Math.hypot(ball.pos.x - p.pos.x, ball.pos.y - (1.74 + p.jumpY), ball.pos.z - p.pos.z);
      if (dd < 0.45 && p.cool <= 0 && !p.headed) { p.headed = true; p.nodT = 0.28; this.header(p, ball, time, user); }
    } else p.crouch = 0;
  }
  header(p, ball, time, user) {
    const d = this.dir(p.team), toGoal = Math.hypot(d * L / 2 - p.pos.x, p.pos.z);
    let sp;
    if (toGoal < 20 && (p.line !== 'DEF' || toGoal < 12)) {          // header at goal: down into a corner
      // (3.0) a defender right on him: it's a hard header — half the time it goes wide or over
      const contested = this.players.some((o) => o.team !== p.team && !o.gk && Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 1.6) && Math.random() < 0.62;
      const gx = d * (L / 2 + 0.5), tz = contested ? (Math.random() < 0.5 ? -1 : 1) * (GW / 2 + rnd(0.3, 2.5)) : rnd(-GW / 2 + 0.5, GW / 2 - 0.5);
      const dx = gx - ball.pos.x, dz = tz - ball.pos.z, dl = Math.hypot(dx, dz) || 1;
      sp = clamp(11 + (p.skill - 60) * 0.12, 10, 16);
      const err = (1 - clamp(p.skill, 40, 99) / 100) * 0.15 * p.ai.error * this.style[p.team].errMul, a = Math.atan2(dz, dx) + rnd(-err, err);
      ball.vel.set(Math.cos(a) * sp, contested && Math.random() < 0.4 ? rnd(2.5, 4) : rnd(-2, 1), Math.sin(a) * sp);
      this.shot = { team: p.team, decided: false };
    } else if (p.line === 'DEF' && ball.pos.x * d < -(L / 2 - 16) && Math.abs(ball.pos.z) < 20 && Math.random() < 0.4) {
      // (0.8) a defender in his own box under a cross: often just gets his head to it and it goes behind → corner
      const out = Math.sign(ball.pos.z || (Math.random() - 0.5)), tz = out * rnd(GW / 2 + 2, 16), tx = -d * (L / 2 + 3);
      const dx = tx - ball.pos.x, dz = tz - ball.pos.z, dl = Math.hypot(dx, dz) || 1;
      sp = rnd(6, 9); ball.vel.set((dx / dl) * sp, rnd(3, 5.5), (dz / dl) * sp);
    } else if (p.line === 'DEF' && ball.pos.x * d < 0) {               // defender in his own half: clear it, high and far
      sp = rnd(11, 14); ball.vel.set(d * sp, rnd(5, 8), rnd(-4, 4));
    } else {                                                           // flick it on / knock it down to a team-mate
      const mates = this.mates(p.team, user).filter((m) => m !== p && !m.gk);
      let best = null, bs = -1e9;
      for (const m of mates) {
        const dist = Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z);
        if (dist < 3 || dist > 16) continue;
        const sc = (m.pos.x - p.pos.x) * d * 0.5 - dist * 0.2 + rnd(0, 2);
        if (sc > bs) { bs = sc; best = m; }
      }
      const tx = best ? best.pos.x : p.pos.x + d * 8, tz = best ? best.pos.z : p.pos.z;
      const dx = tx - ball.pos.x, dz = tz - ball.pos.z, dl = Math.hypot(dx, dz) || 1;
      sp = clamp(dl * 0.9, 6, 11); ball.vel.set((dx / dl) * sp, rnd(1.5, 3), (dz / dl) * sp);
      if (best && best !== user) best.receiveT = 1.5;
    }
    ball.spin.set(0, 0, 0);
    p.cool = 0.6;
    this.registerTouch(p.team, false, p, time);
    this.o.onKick?.(sp * 0.6);
  }

  // ---------- goal celebrations ----------
  // the scorer runs off to the corner flag (arms out); team-mates chase him and jump on him.
  // LATE goals (75'+): the whole team goes wild — knee slide, everyone jumping, even the keeper.
  // If YOU scored, your team-mates run to you. The other team trudges back, heads down.
  startCelebration(team, scorer, userScored, late, side, user) {
    const zs = scorer ? (Math.sign(scorer.pos.z) || 1) : (Math.random() < 0.5 ? -1 : 1);
    const corner = new THREE.Vector3(side * (L / 2 - 3), 0, zs * (W / 2 - 4));
    this.celeb = { team, scorer, user: userScored, late, t: 0, corner, side };
    const hub = scorer ? scorer.pos : userScored && user ? user.pos : new THREE.Vector3(side * (L / 2 - 12), 0, 0);
    let ring = 0;
    // who runs over: everyone within 45 m, and always the 4 nearest (late goal: the whole team)
    const nearest = this.players.filter((p) => p.team === team && !p.gk && p !== scorer)
      .sort((a, b) => a.pos.distanceTo(hub) - b.pos.distanceTo(hub)).slice(0, 4);
    for (const p of this.players) {
      p.slideT = 0; p.jumpT = 0; p.jumpY = 0; p.slid = false;
      if (p.team === team) {
        p.joins = p === scorer || (!p.gk && (late || p.pos.distanceTo(hub) < 45 || nearest.includes(p))) || (p.gk && late);
        p.ringA = (ring++ / 10) * Math.PI * 2 + Math.random() * 0.4;
      } else p.joins = false;
    }
  }
  celebrate(p, dt, user, ball) {
    const C = this.celeb, mine = p.team === C.team, t = C.t;
    const { legs, arms, head } = p.mesh.userData;
    let target = null, speed = 2.2, poseArms = 'down', bounce = 0;
    if (mine && p === C.scorer) {
      // the scorer: sprint to the corner flag with arms out, then celebrate there
      const dc = p.pos.distanceTo(C.corner);
      if (C.late && !p.slid && dc < 7 && dc > 2) { p.slid = true; p.slideT = 1.1; p.slideV = p.vel.clone(); }
      if (p.slideT > 0) {                       // knee slide!
        p.slideT -= dt; p.slideV.multiplyScalar(Math.max(0, 1 - dt * 2.2));
        p.pos.addScaledVector(p.slideV, dt); p.vel.copy(p.slideV);
      } else {
        target = dc > 1.5 ? C.corner : null; speed = p.speed * 1.05;
        poseArms = dc > 4 ? 'plane' : 'up'; bounce = dc < 4 ? 0.3 : 0;
      }
    } else if (mine && p.joins) {
      // team-mates: run to the scorer (or to YOU) and jump about around him
      const hub = C.scorer ? C.scorer.pos : C.user && user ? user.pos : C.corner;
      const r = p.gk && C.late ? 0 : 1.3 + (p.slot % 3) * 0.35;
      const tgt = p.gk && !C.late ? null
        : p.gk ? new THREE.Vector3(this.dir(p.team) * -(L / 2 - 16), 0, 0)
        : new THREE.Vector3(hub.x + Math.cos(p.ringA) * r, 0, hub.z + Math.sin(p.ringA) * r);
      if (tgt) { target = tgt; speed = p.speed * (C.late ? 1.05 : 0.95); }
      const close = !tgt || p.pos.distanceTo(tgt) < 2.5;
      poseArms = close ? 'up' : C.late ? 'up' : 'fist';
      bounce = close ? (C.late ? 0.42 : 0.25) : 0;
    } else if (mine) {
      // too far away to join in: jog back, one fist up
      target = this.homePos(p.team, p.slot, new THREE.Vector3(), new THREE.Vector3(), false).clone(); speed = 3; poseArms = 'fist';
    } else {
      // the other team: walk back slowly, heads down
      if (!p.gk) { target = this.homePos(p.team, p.slot, new THREE.Vector3(), new THREE.Vector3(), false).clone(); speed = 1.8; }
      poseArms = 'sad';
    }
    if (target) this.steer(p, target, speed, dt); else { p.vel.multiplyScalar(Math.max(0, 1 - dt * 4)); }
    // separation so they don't merge into one blob
    for (const q of this.players) if (q !== p && q.team === p.team) {
      const dx = p.pos.x - q.pos.x, dz = p.pos.z - q.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.9 && d > 0.01) { p.pos.x += (dx / d) * (0.9 - d) * 0.5; p.pos.z += (dz / d) * (0.9 - d) * 0.5; }
    }
    // running legs + facing, then the celebration pose on top
    this.animate(p, ball, dt);
    const ph = t * 7 + p.slot * 1.7;
    p.jumpY = bounce ? Math.abs(Math.sin(ph)) * bounce : 0;
    p.mesh.position.y = p.jumpY;
    head.rotation.x = poseArms === 'sad' ? 0.45 : 0;
    p.mesh.rotation.x = 0;
    if (poseArms === 'up') { arms[0].rotation.set(-2.75, 0, -0.35); arms[1].rotation.set(-2.75, 0, 0.35); }
    else if (poseArms === 'plane') { arms[0].rotation.set(0, 0, -1.45 + Math.sin(t * 3) * 0.15); arms[1].rotation.set(0, 0, 1.45 + Math.sin(t * 3) * 0.15); }
    else if (poseArms === 'fist') { arms[1].rotation.set(-2.6 + Math.sin(ph) * 0.3, 0, 0.2); }
    else if (poseArms === 'sad') { arms[0].rotation.set(0.05, 0, -0.2); arms[1].rotation.set(0.05, 0, 0.2); }
    if (p.slideT > 0) {                          // kneeling, leaning back, arms up
      legs[0].hip.rotation.x = legs[1].hip.rotation.x = 0.05;
      legs[0].knee.rotation.x = legs[1].knee.rotation.x = 1.55;
      p.mesh.position.y = -0.45; p.mesh.rotation.x = -0.35;
      arms[0].rotation.set(-2.9, 0, -0.5); arms[1].rotation.set(-2.9, 0, 0.5);
    } else if (p.slid && mine && p === C.scorer) {   // after the slide: stay on his knees, arms up, team-mates arrive
      legs[0].hip.rotation.x = legs[1].hip.rotation.x = 0.05;
      legs[0].knee.rotation.x = legs[1].knee.rotation.x = 1.55;
      p.mesh.position.y = -0.45; p.mesh.rotation.x = -0.25;
      arms[0].rotation.set(-2.9, 0, -0.5); arms[1].rotation.set(-2.9, 0, 0.5);
      p.vel.set(0, 0, 0);
    }
  }
  // back to normal poses (called at every kick-off)
  resetPoses() {
    for (const p of this.players) p.diving = null;   // (0.8) no half-finished dives after a reset
    for (const p of this.players) {
      const { arms, head } = p.mesh.userData;
      arms[0].rotation.set(0, 0, -0.1); arms[1].rotation.set(0, 0, 0.1); head.rotation.x = 0;
      p.mesh.rotation.x = 0; p.jumpY = 0; p.jumpT = 0; p.slideT = 0; p.slid = false; p.joins = false;
    }
  }

  // KICK-OFF RULES: nobody crosses the halfway line until the ball is kicked,
  // and the other team stays out of the centre circle
  holdKickoffLines() {
    const R = this.restart;
    if (!R || R.kind !== 'kickoff') return;
    for (const p of this.players) {
      if (p === R.taker) continue;
      const d = this.dir(p.team);
      if (p.pos.x * d > -0.6) p.pos.x = -0.6 * d;
      if (p.team !== R.team) {
        const r = Math.hypot(p.pos.x, p.pos.z);
        if (r < 9.4) { const k = 9.4 / (r || 1); p.pos.x *= k; p.pos.z *= k; if (p.pos.x * d > -0.6) p.pos.x = -9.4 * d; }
      }
    }
  }

  takeRestart(R, ball, user, time) {
    const p = R.taker, d = this.dir(R.team);
    this.restart = null; this.frozen = false;
    if (!p) return;
    const mates = this.mates(R.team, user).filter((m) => m !== p && !m.gk);
    const nearest = mates.sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos));
    if (R.kind === 'kickoff') {
      // pass it BACK to a teammate in our own half (midfielders first); never forwards
      const behind = nearest.filter((m) => (m.pos.x - p.pos.x) * d < -3);
      const back = behind.find((m) => m.line === 'MID') || behind[0];
      const target = back ? back.pos.clone() : new THREE.Vector3(-d * 12, 0, rnd(-6, 6));
      if (back) back.receiveT = 1.5;
      this.kickTo(p, ball, target, 10, 0.2, time);
      this.koTaker = p; p.cool = 1.2;
    } else if (R.kind === 'penalty') {
      // a penalty: low or high, into a corner
      const gx = d * (L / 2 + 0.5), side = Math.random() < 0.5 ? -1 : 1, tz = side * rnd(1.6, GW / 2 - 0.45), ty = rnd(0.3, 2.0);
      const sp = clamp(20 + (p.skill - 60) * 0.15, 19, 27), dist = Math.hypot(gx - ball.pos.x, tz - ball.pos.z), t = dist / sp;
      this.kickTo(p, ball, new THREE.Vector3(gx, 0, tz), sp, (ty - ball.pos.y) / t + 0.5 * G * t * 0.85, time);
      this.shot = { team: p.team, decided: false };
    } else if (R.kind === 'free') {
      const st = this.style[R.team];
      if (R.toGoal < 30 && Math.random() < Math.min(0.9, 0.6 * st.shootMul)) {
        // free kick at goal: up over the wall, curling into the top corner
        const gx = d * (L / 2 + 0.5), tz = (Math.random() < 0.5 ? -1 : 1) * rnd(1.4, GW / 2 - 0.5);
        const sp = clamp(19 + (p.skill - 60) * 0.12, 18, 25), dist = Math.hypot(gx - ball.pos.x, tz - ball.pos.z), t = dist / sp;
        this.kickTo(p, ball, new THREE.Vector3(gx, 0, tz), sp, (rnd(1.5, 2.2) - ball.pos.y) / t + 0.5 * G * t * 0.9, time);
        ball.spin.set(0, -Math.sign(tz) * d * rnd(5.6, 9.8), 0);   // curl it round the wall (5.0: ×0.7 — the ball curls more now, so the same bend)
        this.shot = { team: p.team, decided: false };
      } else {
        const m = nearest.find((q) => !this.isOffside(R.team, q) && q.pos.distanceTo(p.pos) > 6) || nearest[0];
        if (m) this.pass(p, ball, m, time, user); else this.lob(p, ball, new THREE.Vector3(p.pos.x + d * 25, 0, p.pos.z), time, 18);
      }
    } else if (R.kind === 'throw') {
      this.noOffsideTouch = true;   // no offside from a throw-in, corner or goal kick
      // (3.0) to a team-mate, but never right on the line (a throw that lands on the line rolls straight out)
      // …and not to someone standing right by the ball (it hits him and bounces straight back out)
      const to = nearest.find((m) => m.pos.distanceTo(R.spot) > 5) || nearest[0] || p;
      const tg = to.pos.clone(); tg.z = clamp(tg.z, -W / 2 + 3, W / 2 - 3); tg.x = clamp(tg.x, -L / 2 + 3, L / 2 - 3);
      this.lastThrowAim = tg.clone();
      const dt0 = Math.hypot(tg.x - ball.pos.x, tg.z - ball.pos.z);
      this.lob(p, ball, tg, time, clamp(4 + dt0 * 0.5, 6, 12)); ball.spin.set(0, 0, 0);   // (softer when it's short; a throw doesn't swerve)
    } else if (R.kind === 'corner') {
      this.noOffsideTouch = true;
      // (3.0) BETTER CORNERS: whipped into the box — to where his runners are GOING (near post, penalty spot,
      // far post), or to YOU if you're in there; a proper lofted cross that carries, not one that drops short
      const P = R.plan || this.cornerPlan(R, user), zs = Math.sign(R.spot.z) || 1, gx = d * L / 2;
      const aims = P ? [...P.runs.entries()].filter(([q]) => q !== p).map(([q, spot]) => q.pos.distanceTo(spot) < 4 ? spot.clone().lerp(q.pos, 0.5) : spot.clone()) : [];
      // to YOU only if you're really in the box (3.0: it used to be wherever you were — even the halfway line — and flew out)
      const userHere = R.team === 0 && user && this.o.userSlot !== 0 && Math.abs(user.pos.x - gx) < 17 && Math.abs(user.pos.z) < 21;
      if (userHere) aims.push(user.pos.clone(), user.pos.clone());   // (you're a bit more likely to get it)
      if (!aims.length) aims.push(new THREE.Vector3(gx - d * rnd(5.5, 11), 0, rnd(-4, 4) * zs));
      const aim = aims[(Math.random() * aims.length) | 0];
      aim.x = clamp(aim.x + rnd(-1, 1), -L / 2 + 2.5, L / 2 - 2.5); aim.z = clamp(aim.z + rnd(-1.2, 1.2), -9, 9);
      if (Math.abs(aim.x - gx) < 2.5) aim.x = gx - d * 2.5;   // (not right on the keeper's line)
      this.cornerKick(p, ball, aim, time);
      // the runner it's meant for attacks it where it comes down to head height; the rest hold their jobs
      const meant = this.players.filter((q) => q.team === R.team && q !== p && !q.gk).sort((a, b) => a.pos.distanceTo(aim) - b.pos.distanceTo(aim))[0];
      this.cornerBall = { plan: P, taker: p, meant: meant && meant.pos.distanceTo(aim) < 7 ? meant : null, head: aim.clone(), until: time + 2.6, t0: time };
    } else { // goal kick: depends on the style (long to the striker, short to a defender, or a long ball forward)
      this.noOffsideTouch = true;
      const st = this.style[R.team];
      if (st.target >= 0 || st.short > 2) this.distribute(p, ball, time, user, 22);
      else { const fw = mates.filter((m) => m.line !== 'DEF'); this.lob(p, ball, (fw[(Math.random() * fw.length) | 0] || p).pos, time, 22); }
    }
  }

  // goals and out of play
  checkBall(ball, time) {
    const p = ball.pos, r = ball.r;
    // a goal only if the ball crossed the line BETWEEN the posts (into the side netting = out)
    const side = ball.goalSide ? ball.goalSide() : (Math.abs(p.x) > L / 2 + r && Math.abs(p.z) < GW / 2 && p.y < GH ? Math.sign(p.x) : 0);
    if (side) {
      const team = side > 0 ? 0 : 1;
      this.score[team]++; this.halfEvents.goals++;
      // credit: who scored / assisted (for your stats)
      const last = this.touches[this.touches.length - 1];
      let scorer = '', assist = false;
      if (last && last.team === team && last.user) { this.userStats.goals++; scorer = 'you'; }
      else if (last && last.team === team) {
        const prev = this.touches[this.touches.length - 2];
        if (prev && prev.user && prev.team === team && time - prev.t < 12) { this.userStats.assists++; assist = true; }
      }
      const late = (this.minute || 0) >= 75;
      this.say((late && team === 0 ? 'LATE ' : '') + (team === 0 ? (scorer === 'you' ? 'GOAL! You scored!' : assist ? 'GOAL! Your assist!' : 'GOAL!') : 'Goal conceded'));
      this.o.onGoal?.(team, this.score, late, { you: scorer === 'you', assist });   // (0.9: + who scored, for the commentator)
      this.ref.onGoal();
      const aiScorer = last && last.team === team && !last.user && last.p && !last.p.gk ? last.p : null;
      this.startCelebration(team, aiScorer, scorer === 'you', late, side, this.lastUser);
      this.goalMoods(team, aiScorer, scorer === 'you', time);
      this.frozen = true;
      this.restart = { kind: 'wait', team: 1 - team, spot: new THREE.Vector3(0, r, 0), t: 99, taker: null };
      // kick-off after the celebration (game time, so it also works when paused / in tests)
      this.pendingKickoff = { team: 1 - team, t: late ? 6.5 : 4 };   // late goals: a much longer party
      return;
    }
    if (Math.abs(p.z) > W / 2 + r) {
      const team = 1 - this.lastTouch.team;
      if (team === 1 && this.lastTouch.user) this.mateMad('arms', ['What was that?!', 'Come on!', 'Keep it in!', 'Row Z!', 'Calm down!'], 0.4);
      this.setRestart('throw', team, new THREE.Vector3(clamp(p.x, -L / 2 + 1, L / 2 - 1), r, Math.sign(p.z) * (W / 2 + 0.2)));
      return;
    }
    if (Math.abs(p.x) > L / 2 + r) {
      const defending = p.x > 0 ? 1 : 0;
      if (this.lastTouch.team === defending) {
        this.setRestart('corner', 1 - defending, new THREE.Vector3(Math.sign(p.x) * (L / 2 - 0.3), r, Math.sign(p.z || 1) * (W / 2 - 0.3)));
      } else {
        // a shot that missed the target (near the goal): someone is not happy
        const LT = this.lastTouch, near = Math.abs(p.z) < 16;
        if (near) this.o.onMiss?.(LT.team, !!LT.user, p.y > GH ? 'over' : 'wide');   // (0.9) for the commentator
        if (near && LT.user && defending === 1) {
          if (Math.random() < 0.5) this.mateGood('clap', ['Unlucky!', 'So close!', 'Next one!', 'Keep going!', 'Nearly!', 'Inches!'], 0.8, 2);
          else this.mateMad(Math.random() < 0.5 ? 'head' : 'arms', ['I was open!', 'Pass it!', 'Hit the target!', 'Square it!', 'Look up!', 'I was free!'], 0.7, 2);
        }
        else if (near && LT.p && !LT.p.gk && LT.p.team !== defending) {
          const shooter = LT.p;
          if (this.mood(shooter, 'head', null, '', 1.3) && Math.random() < 0.45) setTimeout(() => this.mood(shooter, 'wave', 'fans', pick(['Be quiet!', 'Leave it!', 'Calm down!']), 2), 1400);
        }
        this.setRestart('goalkick', defending, new THREE.Vector3(Math.sign(p.x) * (L / 2 - 5.5), r, Math.sign(p.z || 1) * 3));
      }
    }
  }

  // match rating for you, out of 10
  userRating(won, lost, cleanSheet, line) {
    const s = this.userStats;
    return clamp(6 + s.goals + s.assists * 0.7 + Math.min(0.8, s.touches * 0.03) + (won ? 0.5 : lost ? -0.4 : 0) + (cleanSheet && (line === 'GK' || line === 'DEF') ? 0.6 : 0), 3, 10);
  }
}
