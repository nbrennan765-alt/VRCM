// ============================================================
// main.js — starts everything and runs the game loop.
//   • builds the stadium, ball and boots
//   • Enter VR (Quest 3) or Test mode (phone / laptop)
//   • every frame: read controllers → run → move boots →
//     physics in small substeps → goals / out of play → HUD
// ============================================================
import * as THREE from 'three';
import { CONFIG, inOwnBox, r01 } from './config.js';
import { buildWorld } from './world.js';
import { Ball } from './ball.js';
import { Foot, footTarget } from './feet.js';
import { XRInput, BTN } from './input.js';
import { Locomotion } from './locomotion.js';
import { Calibration } from './calibration.js';
import { HUD } from './hud.js';
import { DesktopControls } from './desktop.js';

const L = CONFIG.pitch.length, W = CONFIG.pitch.width;

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.getElementById('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.03, 400);
const rig = new THREE.Group(); // your play space; moving it = running
rig.add(camera);
scene.add(rig);

const { colliders } = buildWorld(scene);
const ball = new Ball(scene);
const feet = { left: new Foot(scene, 'left'), right: new Foot(scene, 'right') };
const input = new XRInput(renderer, rig);
const loco = new Locomotion();
const calib = new Calibration();
const hud = new HUD(camera);
const desk = new DesktopControls(renderer.domElement);
const sound = makeSound();

// ---------- game state ----------
const G = {
  mode: 'menu',        // 'menu' | 'vr' | 'desktop'
  time: 0,
  lastKick: 0,
  msg: '', msgT: 0, msgColor: '#fff',
  goalLock: 0,         // seconds until ball resets after a goal / out
  pendingReset: null,
  bodyYaw: -Math.PI / 2,
  powerLatch: { left: false, right: false },
  snapReady: true,
  dashMsgT: 0,
};
const flash = (t, col = '#fff', secs = 2.2) => { G.msg = t; G.msgT = secs; G.msgColor = col; };

const v = new THREE.Vector3(), headWorld = new THREE.Vector3(), headLocal = new THREE.Vector3(),
  fwd = new THREE.Vector3(), tgt = new THREE.Vector3(), rigVel = new THREE.Vector3();

// ---------- kick-off positions ----------
function placeForRole() {
  loco.stop();
  if (CONFIG.role === 'keeper') {
    setPlayer(-L / 2 + 1.2, 0, -Math.PI / 2);          // on your goal line, facing up the pitch
    ball.place(-L / 2 + 11, 0);                         // penalty spot
  } else {
    setPlayer(-1.5, 0, -Math.PI / 2);                    // just behind the centre spot
    ball.place(0, 0);
  }
}
// Put the player's HEAD at (x,z) facing yaw, whatever their spot in the room.
function setPlayer(x, z, yaw) {
  rig.rotation.y = yaw;
  desk.yaw = yaw;
  rig.position.set(0, 0, 0);
  rig.updateMatrixWorld(true);
  camera.getWorldPosition(headWorld);
  rig.position.x += x - headWorld.x;
  rig.position.z += z - headWorld.z;
  G.bodyYaw = yaw;
}

// ---------- menu ----------
const ui = {
  menu: document.getElementById('menu'),
  vrBtn: document.getElementById('enter-vr'),
  testBtn: document.getElementById('enter-test'),
  status: document.getElementById('vr-status'),
  pad: document.getElementById('pad'),
  menuBtn: document.getElementById('to-menu'),
};
document.querySelectorAll('input[name=role]').forEach((r) =>
  r.addEventListener('change', () => { CONFIG.role = r.value; }));

let xrSupported = false;
if (navigator.xr && navigator.xr.isSessionSupported) {
  navigator.xr.isSessionSupported('immersive-vr').then((ok) => {
    xrSupported = ok;
    ui.vrBtn.disabled = !ok;
    ui.status.textContent = ok
      ? 'Headset found. Press Enter VR.'
      : 'VR isn’t available on this device. Use Test mode here, and open this page in the Meta Quest Browser to play in VR.';
  }).catch(() => { ui.status.textContent = 'VR check failed. Test mode still works.'; });
} else {
  ui.vrBtn.disabled = true;
  ui.status.textContent = 'This browser has no WebXR (iPhone Safari doesn’t). Use Test mode here; open the page in the Meta Quest Browser for VR.';
}

ui.vrBtn.addEventListener('click', async () => {
  sound.unlock();
  try {
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
    await renderer.xr.setSession(session);
    renderer.xr.setFoveation(1);
    G.mode = 'vr';
    ui.menu.hidden = true; ui.pad.hidden = true;
    placeForRole();
    flash(calib.data.done ? 'Welcome back — hold A + X to recalibrate' : 'Stand straight, arms down, hold A + X', '#93c5fd', 5);
    session.addEventListener('end', toMenu);
  } catch (e) {
    ui.status.textContent = 'Couldn’t start VR here (' + (e.name || 'error') + '). If this page is inside a preview window, open the hosted link directly in the Meta Quest Browser.';
  }
});
ui.testBtn.addEventListener('click', () => {
  sound.unlock();
  G.mode = 'desktop'; desk.active = true;
  ui.menu.hidden = true; ui.pad.hidden = false;
  placeForRole();
  flash('Drag to look · KICK near the ball', '#93c5fd', 4);
});
ui.menuBtn.addEventListener('click', () => toMenu());
function toMenu(e) {
  const s = renderer.xr.getSession();
  if (s && !(e && e.type === 'end')) { s.removeEventListener('end', toMenu); s.end().catch(() => {}); }
  G.mode = 'menu'; desk.active = false;
  ui.menu.hidden = false; ui.pad.hidden = true;
  camera.position.set(0, 1.7, 0); camera.rotation.set(0, 0, 0);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

camera.position.set(0, 1.7, 0);
placeForRole();

// ---------- main loop ----------
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 1 / 30);
  G.time += dt;
  if (G.mode === 'vr') stepVR(dt);
  else if (G.mode === 'desktop') stepDesktop(dt);
  else { // menu: slow orbit camera
    const a = G.time * 0.05;
    rig.rotation.y = 0;
    rig.position.set(Math.sin(a) * 40, 0, Math.cos(a) * 30);
    camera.position.set(0, 14, 0);
    camera.lookAt(0, 0, 0);
    camera.position.set(0, 14, 0);
    physics(dt, false);
  }
  hud.mesh.visible = G.mode !== 'menu';
  ball.spinMesh(dt);
  ball.sync();
  feet.left.sync(); feet.right.sync();
  renderer.render(scene, camera);
});

function headInfo() {
  rig.updateMatrixWorld(true);
  camera.getWorldPosition(headWorld);
  camera.getWorldDirection(fwd);
  fwd.y = 0;
  if (fwd.lengthSq() < 1e-4) fwd.set(-Math.sin(G.bodyYaw), 0, -Math.cos(G.bodyYaw));
  fwd.normalize();
  const yaw = Math.atan2(-fwd.x, -fwd.z);
  // smooth body yaw toward head yaw (shortest way round)
  let d = yaw - G.bodyYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
  G.bodyYaw += d * 0.15;
}

function carrying() {
  return G.time - ball.lastTouch < CONFIG.move.carryMemory &&
    Math.hypot(ball.pos.x - headWorld.x, ball.pos.z - headWorld.z) < CONFIG.move.carryDistance;
}

// ===================== VR =====================
function stepVR(dt) {
  input.update(dt);
  const Lh = input.left, Rh = input.right;
  headInfo();
  headLocal.copy(camera.position);

  // --- calibration / trims / recentre ---
  if (calib.update(dt, input, headLocal, headWorld, G.bodyYaw)) placeForRole();

  // --- snap turn (right stick), not while trimming ---
  if (!Lh.down(BTN.A)) {
    const sx = Rh.stick.x;
    if (Math.abs(sx) > 0.7 && G.snapReady) { snapTurn(-Math.sign(sx) * THREE.MathUtils.degToRad(CONFIG.move.snapTurnDegrees)); G.snapReady = false; }
    if (Math.abs(sx) < 0.3) G.snapReady = true;
  }

  // --- buttons: B = ball to my feet, left-stick click = keeper practice shot ---
  if (Rh.pressed(BTN.B)) ballToFeet();
  if (Lh.pressed(BTN.STICK) && CONFIG.role === 'keeper') practiceShot();

  // --- trigger: power-kick stance if that boot is near the ball, otherwise dash (keepers) ---
  let dashPressed = false;
  for (const side of ['left', 'right']) {
    const h = input[side], f = feet[side];
    if (h.pressed(BTN.TRIGGER)) {
      const near = Math.hypot(f.pos.x - ball.pos.x, f.pos.z - ball.pos.z) < CONFIG.feet.powerKickRange;
      if (near) G.powerLatch[side] = true; else dashPressed = true;
    }
    if (!h.down(BTN.TRIGGER)) G.powerLatch[side] = false;
  }

  // --- running ---
  const isKeeper = CONFIG.role === 'keeper';
  const inBox = inOwnBox(headWorld.x, headWorld.z);
  const carry = carrying();
  const mv = loco.update(dt, {
    left: Lh.connected ? Lh : null, right: Rh.connected ? Rh : null,
    headLocal, fwd, carrying: carry,
    grip: Lh.down(BTN.GRIP) || Rh.down(BTN.GRIP),
    dashPressed, isKeeper, inBox, stick: Lh.down(BTN.A) ? null : Lh.stick,
  });
  if (loco.dashBlocked) flash(loco.dashBlocked, '#fca5a5', 1.4);
  if (dashPressed && !loco.dashBlocked) sound.whoosh();
  rig.position.x += mv.x; rig.position.z += mv.z;
  keepOnPitch();
  rigVel.set(mv.vx, 0, mv.vz);

  // --- boots follow the controllers ---
  headInfo();
  for (const side of ['left', 'right']) {
    const h = input[side], f = feet[side];
    f.visible = h.connected;
    if (!h.connected) continue;
    h.grip.getWorldPosition(v);
    const power = G.powerLatch[side];
    footTarget(tgt, v, G.bodyYaw, calib.data, side, power);
    f.setTarget(tgt, footYaw(h), dt, power);
  }

  physics(dt, true);
  hudUpdate(dt, { carry, isKeeper, inBox });
}

function footYaw(h) {
  // point the boot where the controller points (flattened); fall back to body direction
  v.set(0, 0, -1).applyQuaternion(h.quat);
  const flat = Math.hypot(v.x, v.z);
  const cy = Math.atan2(-v.x, -v.z);
  if (flat < 0.35) return G.bodyYaw;
  let d = cy - G.bodyYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
  return G.bodyYaw + THREE.MathUtils.clamp(d, -1.3, 1.3);
}

function snapTurn(a) {
  rig.updateMatrixWorld(true);
  camera.getWorldPosition(headWorld);
  const before = headWorld.clone();
  rig.rotation.y += a;
  rig.updateMatrixWorld(true);
  camera.getWorldPosition(headWorld);
  rig.position.x += before.x - headWorld.x;
  rig.position.z += before.z - headWorld.z;
  G.bodyYaw += a;
}

function keepOnPitch() {
  rig.updateMatrixWorld(true);
  camera.getWorldPosition(headWorld);
  const mx = L / 2 + 3.5, mz = W / 2 + 3.5;
  const cx = THREE.MathUtils.clamp(headWorld.x, -mx, mx), cz = THREE.MathUtils.clamp(headWorld.z, -mz, mz);
  rig.position.x += cx - headWorld.x; rig.position.z += cz - headWorld.z;
}

// ===================== Test mode (no headset) =====================
function stepDesktop(dt) {
  const want = desk.update(dt);
  const ev = desk.consume();
  rig.rotation.y = desk.yaw;
  camera.position.set(0, 1.7, 0);
  camera.rotation.set(desk.pitch, 0, 0);
  headInfo();
  G.bodyYaw = desk.yaw;

  const isKeeper = CONFIG.role === 'keeper';
  const inBox = inOwnBox(headWorld.x, headWorld.z);
  const carry = carrying();
  // same rules as VR: jog with the ball unless sprinting, 10 s sprint-with-ball meter
  loco.update(dt, { left: null, right: null, headLocal: camera.position, fwd, carrying: carry,
    grip: want.sprint, dashPressed: ev.dash, isKeeper, inBox, stick: null });
  if (loco.dashBlocked) flash(loco.dashBlocked, '#fca5a5', 1.4);
  let cap = want.sprint ? (carry && loco.ballSprint <= 0 ? CONFIG.move.jogSpeed : 99) : CONFIG.move.jogSpeed;
  let vx = want.vx, vz = want.vz;
  const s = Math.hypot(vx, vz);
  if (s > cap) { vx *= cap / s; vz *= cap / s; }
  if (want.sprint && carry && s > CONFIG.move.jogSpeed) loco.ballSprint = Math.max(0, loco.ballSprint - dt * (1.5 + r01(CONFIG.ratings.stamina))); // cancels the refill locomotion just added
  // dash boost from locomotion
  if (loco.dashT > 0) { const f = loco.dashT / CONFIG.move.dashTime; vx += loco.dashDir.x * CONFIG.move.dashBoost * f; vz += loco.dashDir.z * CONFIG.move.dashBoost * f; }
  if (ev.dash && !loco.dashBlocked) sound.whoosh();
  rig.position.x += vx * dt; rig.position.z += vz * dt;
  keepOnPitch();
  rigVel.set(vx, 0, vz);
  loco.vel.set(vx, 0, vz);
  loco.state = loco.dashT > 0 ? 'dash' : s < 0.3 ? 'standing' : s <= CONFIG.move.jogSpeed + 0.1 ? 'jogging' : 'sprinting';

  // boots: fixed stance just ahead of you
  headInfo();
  const rx = Math.cos(desk.yaw), rz = -Math.sin(desk.yaw);
  for (const side of ['left', 'right']) {
    const sgn = side === 'left' ? -1 : 1;
    tgt.set(headWorld.x + rx * 0.13 * sgn + fwd.x * 0.3, CONFIG.feet.radius, headWorld.z + rz * 0.13 * sgn + fwd.z * 0.3);
    feet[side].visible = true;
    feet[side].setTarget(tgt, desk.yaw, dt, false);
  }

  if (ev.reset) ballToFeet();
  if (ev.kick !== null) desktopKick(ev.kick);
  physics(dt, true);
  hudUpdate(dt, { carry, isKeeper, inBox });
}

// Simulated swing of the right boot through the ball, using the same contact physics as VR.
function desktopKick(charge) {
  const f = feet.right;
  const dx = ball.pos.x - f.pos.x, dz = ball.pos.z - f.pos.z;
  if (Math.hypot(dx, dz) > 1.6 || ball.pos.y > 0.6) { flash('Get closer to the ball to kick', '#fca5a5'); return; }
  const dir = new THREE.Vector3(fwd.x, 0, fwd.z).normalize();
  const lift = THREE.MathUtils.clamp(desk.pitch + 0.45, 0, 0.9); // look up = more lift
  const swing = 2 + charge * 6.5;                                   // like a controller swing, m/s
  const footY = ball.pos.y - 0.015 - lift * 0.1;                     // strike below centre to lift it
  f.yaw = desk.yaw; f.power = charge > 0.35; f.cool = 0;
  f.prev.set(ball.pos.x - dir.x * 0.4, footY, ball.pos.z - dir.z * 0.4);
  f.pos.set(ball.pos.x + dir.x * 0.15, footY, ball.pos.z + dir.z * 0.15);
  f.vel.copy(dir).multiplyScalar(swing).setY(lift * swing * 0.25);
  for (let i = 1; i <= 12; i++) {
    const sp = f.collide(ball, i / 12, rigVel);
    if (sp > 0) { onTouch(sp, f.power); break; }
  }
}

// ===================== shared =====================
function physics(dt, withFeet) {
  const n = CONFIG.substeps, h = dt / n;
  for (let i = 1; i <= n; i++) {
    ball.step(h);
    if (withFeet) {
      for (const side of ['left', 'right']) {
        const f = feet[side];
        if (!f.visible) continue;
        const sp = f.collide(ball, i / n, rigVel);
        if (sp > 0) onTouch(sp, f.power);
      }
      bodyCollide();
    }
    for (const c of colliders) if (ball.collideCapsule(c)) sound.post();
    ball.collideNets();
    boards();
  }
  rules(dt);
}

function onTouch(speed, power) {
  ball.lastTouch = G.time;
  if (speed > 3) { G.lastKick = ball.vel.length(); sound.kick(Math.min(1, speed / 20)); }
}

// your legs/body: running into the ball nudges it (it never sticks to you)
function bodyCollide() {
  if (G.mode === 'menu' || ball.pos.y > 1.3) return;
  const dx = ball.pos.x - headWorld.x, dz = ball.pos.z - headWorld.z, d = Math.hypot(dx, dz), min = 0.2 + ball.r;
  if (d >= min || d < 1e-5) return;
  const nx = dx / d, nz = dz / d;
  ball.pos.x = headWorld.x + nx * (min + 0.001); ball.pos.z = headWorld.z + nz * (min + 0.001);
  const vn = (ball.vel.x - rigVel.x) * nx + (ball.vel.z - rigVel.z) * nz;
  if (vn < 0) { ball.vel.x -= 1.35 * vn * nx; ball.vel.z -= 1.35 * vn * nz; ball.lastTouch = G.time; }
}

// advertising boards stop the ball
function boards() {
  const bx = L / 2 + 4, bz = W / 2 + 4, p = ball.pos, vl = ball.vel;
  if (p.y > 0.9) return;
  if (Math.abs(p.x) > bx - ball.r) { p.x = Math.sign(p.x) * (bx - ball.r); vl.x *= -0.35; }
  if (Math.abs(p.z) > bz - ball.r) { p.z = Math.sign(p.z) * (bz - ball.r); vl.z *= -0.35; }
}

function rules(dt) {
  if (G.goalLock > 0) {
    G.goalLock -= dt;
    if (G.goalLock <= 0 && G.pendingReset) { G.pendingReset(); G.pendingReset = null; }
    return;
  }
  if (G.mode === 'menu') return;
  const p = ball.pos, { width: gw, height: gh } = CONFIG.goal;
  if (Math.abs(p.x) > L / 2 + ball.r && Math.abs(p.z) < gw / 2 && p.y < gh) {
    const kmh = (G.lastKick * 3.6).toFixed(0);
    const own = CONFIG.role === 'keeper' && p.x < 0;
    flash(own ? 'Conceded!' : `GOAL! ${kmh} km/h`, own ? '#fca5a5' : '#fde047', 3);
    sound.cheer();
    G.goalLock = 3; G.pendingReset = placeForRole;
  } else if (Math.abs(p.x) > L / 2 + 0.6 || Math.abs(p.z) > W / 2 + 0.6) {
    flash('Out of play', '#e5e7eb', 1.5);
    G.goalLock = 1.5; G.pendingReset = ballToFeet;
  }
}

function ballToFeet() {
  rig.updateMatrixWorld(true);
  camera.getWorldPosition(headWorld);
  const fx = -Math.sin(G.bodyYaw), fz = -Math.cos(G.bodyYaw);
  ball.place(THREE.MathUtils.clamp(headWorld.x + fx * 0.8, -L / 2 + 0.5, L / 2 - 0.5),
    THREE.MathUtils.clamp(headWorld.z + fz * 0.8, -W / 2 + 0.5, W / 2 - 0.5));
}

// keeper training: a shot from the edge of the box at your goal
function practiceShot() {
  const sx = -L / 2 + 17 + Math.random() * 6, sz = (Math.random() - 0.5) * 20;
  ball.place(sx, sz);
  const tz = (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 2.2), ty = 0.3 + Math.random() * 1.8;
  const dir = new THREE.Vector3(-L / 2 - sx, 0, tz - sz).normalize();
  const sp = 17 + Math.random() * 8;
  ball.vel.copy(dir).multiplyScalar(sp);
  ball.vel.y = ty * 2.2 + Math.random();
  ball.spin.set(0, (Math.random() - 0.5) * 30, 0);
  sound.kick(0.8);
  flash('Shot incoming!', '#fde047', 1.2);
}

function hudUpdate(dt, { carry, isKeeper, inBox }) {
  G.msgT = Math.max(0, G.msgT - dt);
  let message = '', color = '#fff';
  if (calib.msgT > 0) { message = calib.message; color = '#93c5fd'; }
  else if (G.msgT > 0) { message = G.msg; color = G.msgColor; }
  hud.update(dt, {
    role: CONFIG.role, state: loco.state, speed: Math.hypot(rigVel.x, rigVel.z),
    carrying: carry, ballSprint: loco.ballSprint, inBox, dashCool: loco.dashCool,
    lastKick: G.lastKick, calibProgress: calib.progress || 0, message, messageColor: color,
    hint: G.mode === 'desktop'
      ? (isKeeper ? 'Q / DASH in your box · KICK near the ball' : 'Hold KICK near the ball · look up to lift it')
      : !calib.data.done ? 'Arms down, hold A + X to calibrate'
      : isKeeper ? 'Trigger: dash in box · click L-stick: practice shot' : 'Swing arms to run · trigger near ball = power kick',
  });
}

// ---------- tiny synthesized sounds (no audio files needed) ----------
function makeSound() {
  let ac = null;
  const noise = (dur, freq, q, gain) => {
    if (!ac) return;
    const len = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = ac.createBufferSource(); src.buffer = buf;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(ac.destination); src.start();
  };
  return {
    unlock() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) { ac = null; } },
    kick(p) { noise(0.09, 180 + p * 200, 1.2, 0.5 + p); },
    post() { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.3, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.5); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.5); },
    whoosh() { noise(0.25, 900, 0.7, 0.4); },
    cheer() { noise(2.5, 1200, 0.4, 0.6); },
  };
}

// expose for debugging in the browser console
window.VRCM = { G, ball, feet, CONFIG, calib, loco };
