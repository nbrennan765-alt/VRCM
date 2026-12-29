// ============================================================
// remote.js — OTHER players online.
// (0.8) Each one uses the ONLINE player model (avatar.js): a dark mannequin
// head with VRCM goggles, a T-shirt with short sleeves and no arms, their
// name + number on the back — NOT the AI footballer model (AI players are
// unchanged). Head turns where they look, body follows where they face, and
// their BOOTS + LEGS move exactly like their controllers (boot position and
// rotation are sent ~20× a second and smoothed). The legs float like VRFS: a
// long sock up from each boot, not joined to the body (legrig.js). Name + player ID float above their head. Kit = team colours.
// The Hub mirror uses this too, so you see yourself the way others see you.
// ============================================================
import * as THREE from 'three';
import { buildOnlineAvatar, disposeAvatar, SKIN_DARK } from './avatar.js';
import { makeBoot, paintBoot, ANKLE } from './feet.js';
import { LegRig, legSizes } from './legrig.js';
import { makeHat } from './hats.js';
import { bootDesignById, exclusiveOK, hatById } from './shop.js';
import { teamById, homeKit } from './teams.js';
import { badgeOf, badgeFor, drawBadge } from './badges.js';
import { celebratePose, newScratch, clearCel, startOf, CEL_IDS, CEL_TOTAL } from './celebrations.js';

// online kits (original VRCM colours): team 0 blue, team 1 red, practice white
export const ONLINE_KITS = [
  { name: 'Blue', shirt: 0x1d4ed8, shorts: 0xf8fafc, socks: 0x1d4ed8, css: '#3b82f6', sponsor: 'VRCM' },
  { name: 'Red', shirt: 0xdc2626, shorts: 0x111827, socks: 0xdc2626, css: '#ef4444', sponsor: 'VRCM' },
];
// (2.0) in a public lobby you wear your CAREER CLUB's home kit (pattern, badge, sponsor) — others see it too
const clubKits = new Map();
export function clubKit(id) {
  if (typeof id !== 'string' || id.length > 24) return null;
  if (clubKits.has(id)) return clubKits.get(id);
  const t = teamById(id); if (!t) return null;
  const k = homeKit(t), kit = { ...k, name: 'club:' + id, css: k.shirt };
  clubKits.set(id, kit); return kit;
}
export const PRACTICE_KIT = { name: 'Practice', shirt: 0xf1f5f9, shorts: 0x1f2937, socks: 0xf1f5f9, css: '#e5e7eb', sponsor: 'VRCM' };

const BOOT_COLS = [0x19c6d0, 0xe11d48, 0x16181d, 0xf1f5f9, 0xf2b705, 0x22c55e, 0xf472b6];
const SOCK_COLS = [0x17181c, 0x5b2bb5, 0x2d2f34, 0xf1f5f9, 0xb91c1c, 0x1d4ed8, 0xfacc15];
const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const FLIP = new THREE.Quaternion().setFromAxisAngle(Y, Math.PI);
const t1 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const e1 = new THREE.Euler(), HIP_Y = 0.95;   // (2.0) celebrations lean the body round the hips
const SHORTS_BOTTOM = 0.5;   // (1.0) a standing player's floating leg stops here (just under their shorts)
const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

// name over their head, their player ID under it, and their BADGE (0.7: owner / content creator) in between
function nameTag(text, sub, col, hide = false, ovr = 0, pick = null) {
  const badge = hide ? null : badgeFor(sub, pick);
  if (ovr > 0) sub = `${sub ? sub + '  ·  ' : ''}${ovr} OVR`;   // (1.0) their player rating
  const c = document.createElement('canvas'); c.width = 512; c.height = badge ? 188 : 128;
  const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.font = 'bold 54px sans-serif'; g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,0.7)';
  g.strokeText(text, 256, 48); g.fillStyle = '#fff'; g.fillText(text, 256, 48);
  if (badge) drawBadge(g, badge, 256, 110, 50, 'center');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.font = 'bold 34px sans-serif'; g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,0.7)';
  const sy = badge ? 164 : 102;
  g.strokeText(sub, 256, sy); g.fillStyle = col; g.fillText(sub, 256, sy);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  // (1.0) depthWrite off: the see-through parts of the tag used to hide whatever was drawn after it
  // (the goal net behind a keeper looked like a box round their name)
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, depthWrite: false, transparent: true, alphaTest: 0.02 }));
  s.renderOrder = 20;   // (drawn after the nets and other see-through things, so they never cover it oddly)
  s.scale.set(0.8, 0.8 * c.height / 512, 1);
  s.userData.lift = badge ? 0.07 : 0;   // (a taller tag sits a little higher)
  return s;
}

// little green speaker shown above someone's name while they talk (voice chat)
function talkIcon() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.arc(32, 32, 30, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#4ade80'; g.beginPath(); g.moveTo(14, 26); g.lineTo(22, 26); g.lineTo(32, 16); g.lineTo(32, 48); g.lineTo(22, 38); g.lineTo(14, 38); g.closePath(); g.fill();
  g.strokeStyle = '#4ade80'; g.lineWidth = 4; g.lineCap = 'round';
  g.beginPath(); g.arc(34, 32, 9, -0.9, 0.9); g.stroke();
  g.beginPath(); g.arc(34, 32, 17, -0.9, 0.9); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, depthWrite: false, transparent: true, alphaTest: 0.02 }));
  sp.scale.set(0.16, 0.16, 1); sp.visible = false; sp.renderOrder = 20;
  return sp;
}

export class RemotePlayer {
  constructor(scene, id) {
    this.scene = scene; this.id = id;
    this.group = new THREE.Group(); scene.add(this.group);
    this.buf = [];                       // [{ t, pose }]
    this.reach = 0; this.reachLR = { left: 0.6, right: 0.6 };   // (1.0) how long their floating legs are
    this.lookKey = '';
    this.body = null; this.boots = null; this.legs = null; this.tag = null;
    this.pose = { h: new THREE.Vector3(0, 1.6, 0), q: new THREE.Quaternion(), y: 0,
      l: { p: new THREE.Vector3(-0.15, 0.06, 0), q: new THREE.Quaternion() }, r: { p: new THREE.Vector3(0.15, 0.06, 0), q: new THREE.Quaternion() }, s: 1.6 };
    this.visible = false;
    this.cel = null; this.celS = newScratch();   // (2.0) a goal celebration that's playing
  }

  // (2.0) they scored: play their celebration for ~3 s (then back to their real movement)
  celebrate(id, m = 1) {
    if (!CEL_IDS.includes(id)) return false;
    this.cel = { id, t0: performance.now(), t: 0, a: null, m };
    return true;
  }

  // look: { name, pid, boot, bootDesign, sock, hat }, kit: ONLINE_KITS[n] / PRACTICE_KIT
  setLook(look = {}, kit = PRACTICE_KIT) {
    this.lookArgs = [look, kit];   // (2.0) full replays rebuild this player from it
    this.reach = Number.isFinite(+look.reach) ? +look.reach : 0;
    const key = JSON.stringify([look.name, look.pid, look.nb, look.boot, look.bootDesign, look.bootShape, look.sock, look.hat, kit.name, look.ovr, look.bd]);
    if (key === this.lookKey) return;
    this.lookKey = key;
    this.clear();
    const h = hash(this.id);
    const sockHex = SOCK_COLS[look.sock ?? 0] ?? SOCK_COLS[0];
    this.body = buildOnlineAvatar(kit, { name: look.name || '', num: look.num ?? [7, 8, 9, 10, 11][h % 5], hat: look.hat && (look.self || exclusiveOK(hatById(look.hat), look.pid)) ? makeHat(look.hat) : null });   // (2.0: owner-only hats only show on their owners)
    this.group.add(this.body);
    // boots: same model as yours, in their colour / Store design
    let design = look.bootDesign ? bootDesignById(look.bootDesign) : null;
    if (design && design.exclusive && !look.self && !exclusiveOK(design, look.pid)) design = null;   // (2.0) a special boot on someone it isn't for: plain boots
    const shape = design && design.shape ? design.shape : look.bootShape;                          // (2.0) a boot with its own shape
    this.boots = { left: makeBoot('left', shape), right: makeBoot('right', shape) };   // (1.0) their boot shape
    for (const b of Object.values(this.boots)) {
      paintBoot(b, design ? design.upper : BOOT_COLS[look.boot ?? 0] ?? BOOT_COLS[0], design || {});
      b.userData.glow.visible = false; this.group.add(b);
    }
    // (2.0) other players' socks are as short as your own (they used to reach all the way up to their hands)
    this.legs = new LegRig({ sock: sockHex, shorts: kit.shorts, skin: SKIN_DARK, firstPerson: true, natural: true });   // (2.0 natural: an instep doesn't throw their leg out sideways)   // (0.8: floating legs like VRFS — boot + sock only, NOT joined to the body)
    this.group.add(this.legs.group);
    this.tag = nameTag(look.name || 'Player', look.pid || '', kit.css || '#93c5fd', !!look.nb, look.ovr, look.bd);   // (nb: they turned their badge off; 1.0: + their overall rating)
    this.group.add(this.tag);
    this.talk = talkIcon(); this.group.add(this.talk);
  }
  setTalking(on) { if (this.talk) this.talk.visible = !!on; }

  clear() {
    this.group.traverse((o) => { if (o.material && o.material.map && o.isSprite) o.material.map.dispose(); });
    disposeAvatar(this.body);
    this.group.clear();
    this.body = this.boots = this.legs = this.tag = this.talk = null;
  }

  // pose from the network: { h:[x,y,z], q:[x,y,z,w], y, l:[x,y,z,qx,qy,qz,qw], r:[…], s }
  push(d, now = performance.now()) {
    if (!d || !Array.isArray(d.h) || !Array.isArray(d.l) || !Array.isArray(d.r)) return;
    const B = this.buf;
    if (B.length && now < B[B.length - 1].t) now = B[B.length - 1].t;   // (keep them in order)
    B.push({ t: now, d });
    if (B.length > 30) B.shift();
  }

  update(now = performance.now(), delay = 110) {
    if (!this.body || !this.buf.length) { this.group.visible = false; return; }
    this.group.visible = true;
    // draw a little in the past (1.0: 80 ms, the same as a ball they kicked) and blend between the two
    // poses around that time (smooth motion)
    const rt = now - delay, B = this.buf;
    let a = B[0], b = B[B.length - 1], k = 1;
    for (let i = B.length - 1; i > 0; i--) if (B[i - 1].t <= rt) { a = B[i - 1]; b = B[i]; k = Math.min(1, Math.max(0, (rt - a.t) / Math.max(1, b.t - a.t))); break; }
    if (rt < B[0].t) { a = b = B[0]; k = 0; }
    const P = this.pose, A = a.d, Bd = b.d;
    P.h.set(lerp(A.h[0], Bd.h[0], k), lerp(A.h[1], Bd.h[1], k), lerp(A.h[2], Bd.h[2], k));
    P.q.fromArray(A.q).slerp(q1.fromArray(Bd.q), k);
    P.y = lerpAngle(A.y, Bd.y, k);
    P.s = Bd.s || 1.6;
    for (const side of ['l', 'r']) {
      const x = A[side], y = Bd[side];
      P[side].p.set(lerp(x[0], y[0], k), lerp(x[1], y[1], k), lerp(x[2], y[2], k));
      P[side].q.set(x[3], x[4], x[5], x[6]).slerp(q1.set(y[3], y[4], y[5], y[6]), k);
    }
    clearCel(P);
    if (this.cel) {   // (2.0) celebrating
      const c = this.cel; c.t = (now - c.t0) / 1000;
      if (c.t > CEL_TOTAL) this.cel = null;
      else { if (!c.a) c.a = startOf(P, c.m); celebratePose(c, P, this.celS); }
    }
    this.apply();
  }

  apply() {
    const P = this.pose, body = this.body;
    // body stands under the head, facing where they face; crouching lowers it
    const fx = -Math.sin(P.y), fz = -Math.cos(P.y);
    const yOff = THREE.MathUtils.clamp(P.h.y - 1.74, -0.8, P.c > 0 ? 0.8 : 0.15);   // (2.0: a celebration can jump higher)
    body.position.set(P.h.x - fx * 0.06, yOff, P.h.z - fz * 0.06);
    body.rotation.set(0, P.y + Math.PI, 0);
    // (2.0) celebrations: the body leans (bow / knee slide) and banks (aeroplane) round the hips, and the sleeves move
    const bp = P.bp || 0, br = P.br || 0, U = body.userData;
    if (bp || br) {
      body.rotation.set(bp, P.y + Math.PI, br, 'YXZ');
      t1.set(0, HIP_Y, 0).applyEuler(e1.set(bp, 0, br, 'YXZ'));
      t1.set(-t1.x, HIP_Y - t1.y, -t1.z).applyAxisAngle(Y, P.y + Math.PI);   // keep the hips where they were
      body.position.add(t1);
    } else body.rotation.order = 'XYZ';
    if (U.sleeves) {
      const z = P.sl ?? 0.36, x = P.sx || 0;
      U.sleeves[0].rotation.set(x, 0, z); U.sleeves[1].rotation.set(x, 0, -z);
    }
    body.updateMatrixWorld(true);
    // head turns where they look (relative to the body)
    const head = body.userData.head;
    q2.copy(body.quaternion).invert().multiply(q1.copy(P.q).multiply(FLIP));
    head.quaternion.copy(q2);
    // boots exactly where their controllers put them
    for (const [side, s] of [['left', 'l'], ['right', 'r']]) {
      const b = this.boots[side]; b.position.copy(P[s].p); b.quaternion.copy(P[s].q);
    }
    // legs: hips from the body, ankles from the boots
    const S = legSizes(P.s);
    // (in the player's own space, not the world's — so it also works inside the Hub mirror's flipped world)
    const hips = { left: new THREE.Vector3(0.1, 0.95, 0).applyMatrix4(body.matrix), right: new THREE.Vector3(-0.1, 0.95, 0).applyMatrix4(body.matrix) }; // (the model faces +z, so its left is +x)
    const ankles = {}, ups = {};
    for (const [side, s] of [['left', 'l'], ['right', 'r']]) {
      ankles[side] = t1.copy(ANKLE).applyQuaternion(P[s].q).add(P[s].p).clone();
      ups[side] = new THREE.Vector3(0, 1, 0).applyQuaternion(P[s].q);   // (1.0) straight up the boot to their hand
    }
    // (1.0) their legs reach up to where their controllers are (sent in their look; else from their height)
    const rc = this.reach > 0.3 && this.reach < 0.95 ? this.reach : 0.4 * (P.s || 1.6);
    // …but a leg that would poke up into their shorts/shirt (standing still) stops at the bottom of the shorts
    for (const side of ['left', 'right']) {
      const a = ankles[side], u = ups[side];
      let L = rc;
      const tx = a.x + u.x * L, ty = a.y + u.y * L, tz = a.z + u.z * L;
      if (ty > SHORTS_BOTTOM && u.y > 0.3 && Math.hypot(tx - P.h.x, tz - P.h.z) < 0.26) L = Math.max(0.2, (SHORTS_BOTTOM - a.y) / u.y);
      this.reachLR[side] = L;   // (their rig draws the same part of it as yours does)
    }
    this.legs.update(hips, ankles, ups, new THREE.Vector3(fx, 0, fz), S, this.reachLR);
    const lift = this.tag.userData.lift || 0;
    this.tag.position.set(P.h.x, P.h.y + 0.42 + lift, P.h.z);
    if (this.talk) this.talk.position.set(P.h.x, P.h.y + 0.6 + lift * 2, P.h.z);
  }

  dispose() { this.clear(); this.scene.remove(this.group); }
}

const lerp = (a, b, k) => a + (b - a) * k;
function lerpAngle(a, b, k) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; }
