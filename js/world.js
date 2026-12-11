// ============================================================
// world.js — builds the stadium: grass, pitch lines, goals,
// advertising boards, stands with crowd, floodlights and lights.
// Kept deliberately low-poly so the Quest 3 holds its frame rate.
// ============================================================
import * as THREE from 'three';
import { CONFIG } from './config.js';

const L = CONFIG.pitch.length, W = CONFIG.pitch.width;

export function buildWorld(scene) {
  scene.background = new THREE.Color(0x8fb8de);
  scene.fog = new THREE.Fog(0x8fb8de, 120, 260);

  // ---- Lights ----
  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x35502a, 1.1));
  const sun = new THREE.DirectionalLight(0xfff3dd, 1.6);
  sun.position.set(-40, 80, 30);
  scene.add(sun);

  // ---- Grass + pitch markings painted onto one canvas texture ----
  const margin = 6; // grass beyond the touchlines
  const GL = L + margin * 2, GW = W + margin * 2;
  const ppm = 18; // pixels per metre
  const cv = document.createElement('canvas');
  cv.width = Math.round(GL * ppm); cv.height = Math.round(GW * ppm);
  const g = cv.getContext('2d');
  // mowing stripes
  const stripes = 18;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 ? '#3f8a3a' : '#4a9a43';
    g.fillRect((cv.width / stripes) * i, 0, cv.width / stripes + 1, cv.height);
  }
  // fine grass noise
  const img = g.getImageData(0, 0, cv.width, cv.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 22;
    d[i] += n * 0.6; d[i + 1] += n; d[i + 2] += n * 0.4;
  }
  g.putImageData(img, 0, 0);
  // lines
  const P = (m) => m * ppm; // metres → px
  const ox = P(margin), oy = P(margin);
  g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = P(0.12);
  g.strokeRect(ox, oy, P(L), P(W));
  g.beginPath(); g.moveTo(ox + P(L / 2), oy); g.lineTo(ox + P(L / 2), oy + P(W)); g.stroke();
  g.beginPath(); g.arc(ox + P(L / 2), oy + P(W / 2), P(9.15), 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'white';
  const spot = (x, y) => { g.beginPath(); g.arc(ox + P(x), oy + P(y), P(0.18), 0, Math.PI * 2); g.fill(); };
  spot(L / 2, W / 2);
  for (const side of [0, 1]) {
    const x0 = side ? L : 0, dir = side ? -1 : 1;
    const box = (depth, width) => {
      const xa = side ? x0 - depth : x0;
      g.strokeRect(ox + P(xa), oy + P(W / 2 - width / 2), P(depth), P(width));
    };
    box(16.5, 40.32); box(5.5, 18.32);
    spot(x0 + dir * 11, W / 2);
    // penalty arc (outside the box only)
    g.save(); g.beginPath();
    g.rect(ox + P(side ? x0 - 16.5 - 10 : x0 + 16.5), 0, P(10), cv.height); g.clip();
    g.beginPath(); g.arc(ox + P(x0 + dir * 11), oy + P(W / 2), P(9.15), 0, Math.PI * 2); g.stroke();
    g.restore();
    // corner arcs
    for (const y0 of [0, W]) {
      g.beginPath(); g.arc(ox + P(x0), oy + P(y0), P(1), 0, Math.PI * 2); g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(GL, GW),
    new THREE.MeshLambertMaterial({ map: tex })
  );
  grass.rotation.x = -Math.PI / 2;
  scene.add(grass);

  // surrounding apron (darker)
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(GL + 40, GW + 40),
    new THREE.MeshLambertMaterial({ color: 0x2f5e2b })
  );
  apron.rotation.x = -Math.PI / 2; apron.position.y = -0.02;
  scene.add(apron);

  // ---- Advertising boards ----
  const boardMat = makeBoardMaterial();
  const bh = 0.9, gap = 4;
  const addBoard = (len, x, z, rotY) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, bh, 0.15), boardMat);
    m.position.set(x, bh / 2, z); m.rotation.y = rotY; scene.add(m);
  };
  addBoard(L + 6, 0, -(W / 2 + gap), 0);
  addBoard(L + 6, 0, W / 2 + gap, Math.PI);
  addBoard(W + 6, -(L / 2 + gap), 0, Math.PI / 2);
  addBoard(W + 6, L / 2 + gap, 0, -Math.PI / 2);

  // ---- Stands with crowd ----
  const crowdMat = makeCrowdMaterial();
  const standMat = new THREE.MeshLambertMaterial({ color: 0x5a6270 });
  const addStand = (len, x, z, rotY) => {
    const grp = new THREE.Group();
    const tiers = 14, step = 0.9, rise = 0.6;
    const seating = new THREE.Mesh(new THREE.PlaneGeometry(len, Math.hypot(tiers * step, tiers * rise)), crowdMat);
    seating.rotation.x = -Math.atan2(rise, step);
    seating.position.set(0, 1.2 + (tiers * rise) / 2, -(tiers * step) / 2);
    grp.add(seating);
    const back = new THREE.Mesh(new THREE.BoxGeometry(len, 4, 0.5), standMat);
    back.position.set(0, 1.2 + tiers * rise + 2, -tiers * step - 0.25);
    grp.add(back);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(len, 0.3, tiers * step + 3), standMat);
    roof.position.set(0, 1.2 + tiers * rise + 4, -(tiers * step) / 2 + 1);
    grp.add(roof);
    const front = new THREE.Mesh(new THREE.BoxGeometry(len, 1.2, 0.3), standMat);
    front.position.set(0, 0.6, 0.1);
    grp.add(front);
    grp.position.set(x, 0, z); grp.rotation.y = rotY;
    scene.add(grp);
  };
  const sb = 8;
  addStand(L + 10, 0, -(W / 2 + sb), 0);
  addStand(L + 10, 0, W / 2 + sb, Math.PI);
  addStand(W + 10, -(L / 2 + sb), 0, Math.PI / 2);
  addStand(W + 10, L / 2 + sb, 0, -Math.PI / 2);

  // ---- Floodlights ----
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x9aa3ad });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfffbe6 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 38, 6), poleMat);
    pole.position.set(sx * (L / 2 + 14), 19, sz * (W / 2 + 14)); scene.add(pole);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 0.6), lampMat);
    lamp.position.set(sx * (L / 2 + 13), 38, sz * (W / 2 + 13));
    lamp.lookAt(0, 0, 0); scene.add(lamp);
  }

  // ---- Goals ----
  const colliders = [];
  for (const side of [-1, 1]) colliders.push(...buildGoal(scene, side));

  return { colliders };
}

// A goal: two posts + crossbar (white cylinders) and a net.
// Returns capsule colliders {a, b, r} the ball bounces off.
function buildGoal(scene, side) {
  const { width: gw, height: gh, depth: gd, postRadius: pr } = CONFIG.goal;
  const x = side * (L / 2);
  const white = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const grp = new THREE.Group();
  const post = (z) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, gh + pr, 12), white);
    m.position.set(x, (gh + pr) / 2, z); grp.add(m);
  };
  post(-gw / 2); post(gw / 2);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, gw + pr * 2, 12), white);
  bar.rotation.x = Math.PI / 2; bar.position.set(x, gh, 0); grp.add(bar);

  // net: grid lines on back, top and sides
  const pts = [], xb = x + side * gd, step = 0.25;
  const seg = (a, b) => pts.push(a[0], a[1], a[2], b[0], b[1], b[2]);
  for (let z = -gw / 2; z <= gw / 2 + 1e-6; z += step) { seg([xb, 0, z], [xb, gh, z]); seg([x, gh, z], [xb, gh, z]); }
  for (let y = 0; y <= gh + 1e-6; y += step) seg([xb, y, -gw / 2], [xb, y, gw / 2]);
  for (const zs of [-gw / 2, gw / 2]) {
    for (let y = 0; y <= gh + 1e-6; y += step) seg([x, y, zs], [xb, y, zs]);
    for (let t = 0; t <= gd + 1e-6; t += step) seg([x + side * t, 0, zs], [x + side * t, gh, zs]);
  }
  for (let t = 0; t <= gd + 1e-6; t += step) seg([x + side * t, gh, -gw / 2], [x + side * t, gh, gw / 2]);
  const ng = new THREE.BufferGeometry();
  ng.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  grp.add(new THREE.LineSegments(ng, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 })));
  scene.add(grp);

  const V = (a, b, c) => new THREE.Vector3(a, b, c);
  return [
    { a: V(x, 0, -gw / 2), b: V(x, gh, -gw / 2), r: pr },
    { a: V(x, 0, gw / 2), b: V(x, gh, gw / 2), r: pr },
    { a: V(x, gh, -gw / 2), b: V(x, gh, gw / 2), r: pr },
  ];
}

function makeBoardMaterial() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 64;
  const g = c.getContext('2d');
  const ads = [['#0b5cad', 'KICKSTART BOOTS'], ['#c8102e', 'NORTHFIELD ENERGY'], ['#111111', 'PITCHSIDE SPORTS'], ['#f2a900', 'GOLDEN GOAL CAFE']];
  ads.forEach(([col, txt], i) => {
    g.fillStyle = col; g.fillRect(i * 256, 0, 256, 64);
    g.fillStyle = col === '#f2a900' ? '#111' : '#fff';
    g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(txt, i * 256 + 128, 33);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.repeat.set(6, 1);
  return new THREE.MeshLambertMaterial({ map: t });
}

function makeCrowdMaterial() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#3a3f4a'; g.fillRect(0, 0, 512, 256);
  const cols = ['#d62828', '#f1f1f1', '#1d4ed8', '#222', '#e9c46a', '#e76f51', '#7a7a7a', '#9b2226'];
  for (let y = 4; y < 256; y += 9) for (let x = 3; x < 512; x += 7) {
    if (Math.random() < 0.12) continue; // empty seats
    g.fillStyle = cols[(Math.random() * cols.length) | 0];
    g.fillRect(x + Math.random() * 2, y, 4, 5);
    g.fillStyle = '#e0b48c'; g.fillRect(x + 0.5, y - 2.5, 3, 2.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 2);
  return new THREE.MeshLambertMaterial({ map: t });
}
