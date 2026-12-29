// ============================================================
// celebrations.js — (2.0) GOAL CELEBRATIONS that other players see.
//   You pick one in the Locker. When you score online, your game tells the others, and for about
//   3 seconds YOUR avatar on their screens does the celebration — then it blends back to following
//   your real head and boots. It is made the same way the avatar is always drawn (a head, two boots,
//   the body under the head), plus the sleeves and a lean of the body. Your own view never changes:
//   it's only how OTHER people see you (and how you see yourself in full replays / the mirror).
//   Generic football celebrations, made up for VRCM (no real player's trademark moves).
// ============================================================
import * as THREE from 'three';

export const CELEBRATIONS = [['none', 'None'], ['slide', 'Knee slide'], ['plane', 'Aeroplane'], ['spin', 'Jump spin'], ['bow', 'Bow']];
export const CEL_IDS = CELEBRATIONS.map((c) => c[0]).filter((id) => id !== 'none');
export const celName = (id) => (CELEBRATIONS.find((c) => c[0] === id) || CELEBRATIONS[0])[1];
export const CEL_LEN = 3.0, CEL_BLEND = 0.45;   // seconds of celebration, then seconds blending back
export const CEL_TOTAL = CEL_LEN + CEL_BLEND;
const SLEEVE = 0.36;                              // how the sleeves normally hang

const E = new THREE.Euler(0, 0, 0, 'YXZ');
const clamp01 = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x);
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const outQ = (x) => 1 - (1 - clamp01(x)) ** 2;
const lerp = (a, b, k) => a + (b - a) * k;

// the pose the celebration wants at time t (seconds since it started) → C
// a = where it started: { x, z, yaw, hy (head height), m (how far it travels: 1 = full, 0 = on the spot) }
function target(id, t, a, C) {
  const m = a.m ?? 1;
  let fwd = 0, side = 0, hy = a.hy, pitch = -0.12, roll = 0, yaw = a.yaw, sl = SLEEVE, sx = 0, bp = 0, br = 0;
  let step = 0, kneel = 0, up = 0;   // running steps (0..1), kneeling (0..1), feet off the ground (m)
  if (id === 'slide') {
    // a short run, drop onto the knees and slide, leaning back with both arms up
    step = t < 0.6 ? 1 : 0;
    const run = Math.min(t, 0.6) / 0.6;
    fwd = 2.0 * run * run;
    if (t > 0.6) {
      fwd = 2.0 + 3.0 * outQ((t - 0.6) / 1.6);
      kneel = ease((t - 0.6) / 0.25);
      hy = a.hy - 0.42 * kneel; pitch = lerp(-0.12, 0.5, kneel); bp = -0.3 * kneel;
      sl = lerp(SLEEVE, 2.6, ease((t - 0.7) / 0.3));
    }
  } else if (id === 'plane') {
    // arms out like wings, banking round a curve
    const ang = t * 1.15, R = 3.2;
    fwd = R * Math.sin(ang); side = -R * (1 - Math.cos(ang)); yaw = a.yaw + ang * Math.max(m, 0.35);
    step = 1; pitch = -0.05;
    br = (0.22 + 0.2 * Math.sin(t * 3.2)) * ease(t / 0.4); roll = br;
    sl = lerp(SLEEVE, 1.5, ease(t / 0.3));
  } else if (id === 'spin') {
    // a little run, jump and turn all the way round in the air, land with arms up
    step = t < 0.45 ? 1 : 0;
    fwd = 1.0 * ease(t / 0.45);
    if (t > 0.45 && t < 1.15) {
      const j = (t - 0.45) / 0.7; up = 0.5 * Math.sin(Math.PI * j);
      yaw = a.yaw + Math.PI * 2 * ease(j);
    } else if (t >= 1.15) { yaw = a.yaw + Math.PI * 2; up = -0.22 * Math.sin(Math.PI * clamp01((t - 1.15) / 0.35)); }
    hy = a.hy + up;
    sl = t > 1.2 ? lerp(SLEEVE + 0.5, 2.7, ease((t - 1.2) / 0.3)) : SLEEVE + Math.max(0, up);
    pitch = t > 1.3 ? 0.25 : -0.1;
  } else if (id === 'bow') {
    // two slow bows to the crowd
    const b = Math.max(Math.sin(Math.PI * clamp01((t - 0.25) / 1.1)), Math.sin(Math.PI * clamp01((t - 1.65) / 1.1)));
    bp = 0.75 * b; pitch = -0.12 - 1.0 * b; sl = SLEEVE - 0.2 * b; sx = 0.55 * b;   // (the body bends at the hips: the hips stay put)
  }
  fwd *= m; side *= m;
  const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), rx = Math.cos(a.yaw), rz = -Math.sin(a.yaw);
  C.h.set(a.x + fx * fwd + rx * side, hy, a.z + fz * fwd + rz * side);
  C.y = yaw;
  E.set(pitch, yaw, roll, 'YXZ'); C.q.setFromEuler(E);
  // boots: under the body, stepping when running; kneeling → behind you, toes tucked down
  const bfx = -Math.sin(yaw), bfz = -Math.cos(yaw), brx = Math.cos(yaw), brz = -Math.sin(yaw);
  const ox = C.h.x - bfx * 0.05, oz = C.h.z - bfz * 0.05;
  for (const [s, k] of [['l', -1], ['r', 1]]) {
    const ph = t * 9 + (k > 0 ? Math.PI : 0), st = step * Math.sin(ph);
    const f = 0.25 * st - 0.42 * kneel, w = 0.13 + 0.03 * kneel;
    C[s].p.set(ox + brx * k * w + bfx * f, 0.06 + Math.max(0, up) + step * Math.max(0, Math.cos(ph)) * 0.12 + kneel * 0.1, oz + brz * k * w + bfz * f);
    E.set(-0.35 * st - 1.25 * kneel, yaw, 0, 'YXZ'); C[s].q.setFromEuler(E);
  }
  C.sl = sl; C.sx = sx; C.bp = bp; C.br = br;
}

// change P (a player's pose) into the celebration pose. cel: { id, t (seconds), a (start) }
// also sets P.c (0..1: how much it is celebrating), P.sl / P.sx (sleeves), P.bp / P.br (body lean / bank)
export function celebratePose(cel, P, C) {
  target(cel.id, Math.min(cel.t, CEL_LEN), cel.a, C);
  const k = cel.t <= CEL_LEN ? ease(cel.t / 0.12) : 1 - ease((cel.t - CEL_LEN) / CEL_BLEND);
  P.h.lerp(C.h, k);
  P.q.slerp(C.q, k);
  let dy = C.y - P.y; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
  P.y += dy * k;
  for (const s of ['l', 'r']) { P[s].p.lerp(C[s].p, k); P[s].q.slerp(C[s].q, k); }
  P.c = k; P.sl = lerp(SLEEVE, C.sl, k); P.sx = C.sx * k; P.bp = C.bp * k; P.br = C.br * k;
}
export function startOf(P, m = 1) { return { x: P.h.x, z: P.h.z, yaw: P.y, hy: P.h.y, m }; }
export function newScratch() {
  return { h: new THREE.Vector3(), q: new THREE.Quaternion(), y: 0, sl: SLEEVE, sx: 0, bp: 0, br: 0,
    l: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, r: { p: new THREE.Vector3(), q: new THREE.Quaternion() } };
}
export function clearCel(P) { P.c = 0; P.sl = SLEEVE; P.sx = 0; P.bp = 0; P.br = 0; }
