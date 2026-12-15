// ============================================================
// ceremony.js — TITLE CELEBRATIONS (0.5)
// After you win the league, the FC Cup final or promotion, the stadium throws a party:
//   · the trophy on a table in the centre circle, a CHAMPIONS arch behind it
//   · your team-mates in a half-circle, clapping you in
//   · walk up and press A to pick the trophy up; lift it over your head (in VR: raise both
//     hands) and the whole place goes off: confetti cannons, fireworks over the stands,
//     team-mates jumping with their arms up
// Promotion (no trophy) goes straight to the party.
// The ceremony owns its props (this.group) and moves the team-mates it is given;
// main.js loads the stadium, plays the sounds and puts the player in place.
// ============================================================
import * as THREE from 'three';
import { buildTrophy, buildPlinth } from './trophy.js';

const CONFETTI = 900, SPARKS = 1800;
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();
const ONE = new THREE.Vector3(1, 1, 1);

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function signTexture(title, sub, colour, badge) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 384;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 384); gr.addColorStop(0, colour); gr.addColorStop(1, '#05070d');
  g.fillStyle = gr; g.fillRect(0, 0, 2048, 384);
  g.strokeStyle = '#f2c53d'; g.lineWidth = 14; g.strokeRect(10, 10, 2028, 364);
  if (badge) for (const x of [70, 2048 - 70 - 250]) g.drawImage(badge, x, 67, 250, 250);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 18;
  g.fillStyle = '#f2c53d'; g.font = `900 ${title.length > 12 ? 140 : 170}px sans-serif`; g.fillText(title, 1024, 160);
  g.fillStyle = '#ffffff'; g.font = '800 64px sans-serif'; g.fillText(sub, 1024, 300);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export class Ceremony {
  // opts: { kind: 'prem'|'champ'|'cup'|'promoted', title, sub, plinthText, colours: [main, second, third],
  //         badge (canvas), mates: [player meshes from buildPlayer] }
  constructor(scene, opts) {
    this.scene = scene; this.opts = opts; this.kind = opts.kind;
    this.group = new THREE.Group(); scene.add(this.group);
    this.t = 0; this.holdT = 0; this.liftedT = 0; this.nextFw = 1.5; this.nextRain = 0;
    this.hasTrophy = opts.kind !== 'promoted';
    this.state = this.hasTrophy ? 'walk' : 'party';     // walk → held → lifted   (promotion: party)
    this.cols = opts.colours.map((c) => new THREE.Color(c));
    this.gold = new THREE.Color(0xf2c53d);
    this.trophyHome = new THREE.Vector3(0, 0.95, 0);
    if (this.hasTrophy) {
      this.plinth = buildPlinth(opts.plinthText || opts.title, opts.colours[0]); this.group.add(this.plinth);
      this.trophy = buildTrophy(opts.kind, [opts.colours[0], opts.colours[1]]);
      this.trophy.position.copy(this.trophyHome); this.group.add(this.trophy);
      // a soft gold glow on the table so you can see where to go
      this.halo = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.25, 48), new THREE.MeshBasicMaterial({ color: 0xf2c53d, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
      this.halo.rotation.x = -Math.PI / 2; this.halo.position.y = 0.02; this.group.add(this.halo);
    }
    this.buildArch(opts);
    this.placeMates(opts.mates || []);
    this.buildConfetti();
    this.buildFireworks();
    this.hands = [0, 1].map(() => {
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), new THREE.MeshStandardMaterial({ color: 0xc58c64, roughness: 0.7 }));
      h.scale.set(1, 0.75, 1.5); h.visible = false; this.group.add(h); return h;
    });
    if (!this.hasTrophy) this.party(true);
    else this.rain(160);
  }

  // the CHAMPIONS arch behind the trophy
  buildArch(opts) {
    const post = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.6, roughness: 0.35 });
    for (const x of [-5.6, 5.6]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 5.6, 14), post); p.position.set(x, 2.8, -7); this.group.add(p);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 2.0), new THREE.MeshBasicMaterial({ map: signTexture(opts.title, opts.sub || '', opts.colours[0], opts.badge) }));
    sign.position.set(0, 4.5, -6.95); this.group.add(sign);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 2.0), new THREE.MeshBasicMaterial({ color: 0x0b0f1a }));
    back.position.set(0, 4.5, -7.0); back.rotation.y = Math.PI; this.group.add(back);
  }

  // team-mates in two rows of a half-circle behind the table
  placeMates(mates) {
    this.mates = mates.map((m, i) => {
      const row = i % 2, k = Math.floor(i / 2), n = Math.ceil(mates.length / 2);
      const a = (n > 1 ? k / (n - 1) - 0.5 : 0) * (row ? 2.3 : 2.0);
      const r = row ? 4.6 : 3.3;
      const pos = new THREE.Vector3(Math.sin(a) * r, 0, -Math.cos(a) * r - 0.4);
      m.position.copy(pos); this.scene.add(m);
      return { mesh: m, pos, ph: Math.random() * 6.28, hop: 0.25 + Math.random() * 0.2 };
    });
  }

  // ---------- confetti: little paper squares in the club colours + gold + white ----------
  buildConfetti() {
    const geo = new THREE.PlaneGeometry(0.07, 0.045);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONFETTI);
    mesh.frustumCulled = false;
    const pal = [...this.cols, this.gold, new THREE.Color(0xffffff)];
    this.bits = [];
    for (let i = 0; i < CONFETTI; i++) {
      mesh.setColorAt(i, pal[i % pal.length]);
      this.bits.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
        s: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9), ph: Math.random() * 6.28, on: false, age: 0, rest: 0 });
      mesh.setMatrixAt(i, tmpM.makeScale(0, 0, 0));
    }
    mesh.instanceColor.needsUpdate = true;
    this.confetti = mesh; this.group.add(mesh);
    this.bitNext = 0;
  }
  freeBit() {
    // the next piece to use (the oldest one if they are all in use)
    const b = this.bits[this.bitNext]; this.bitNext = (this.bitNext + 1) % CONFETTI;
    b.on = true; b.age = 0; b.rest = 0; return b;
  }
  // gentle confetti falling from the sky over the centre circle
  rain(n) {
    for (let i = 0; i < n; i++) {
      const b = this.freeBit(), a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 13;
      b.p.set(Math.cos(a) * r, 9 + Math.random() * 12, Math.sin(a) * r);
      b.v.set(0, -1.2, 0); b.drag = 7;
    }
  }
  // a confetti cannon blast from (x, z)
  cannon(x, z, n = 140) {
    for (let i = 0; i < n; i++) {
      const b = this.freeBit();
      b.p.set(x + (Math.random() - 0.5) * 0.3, 0.6, z + (Math.random() - 0.5) * 0.3);
      b.v.set((Math.random() - 0.5) * 4 - x * 0.12, 13 + Math.random() * 6, (Math.random() - 0.5) * 4 - z * 0.12); b.drag = 0;
    }
  }
  updateConfetti(dt) {
    const t = this.t;
    for (let i = 0; i < CONFETTI; i++) {
      const b = this.bits[i];
      if (!b.on) continue;
      b.age += dt;
      if (b.p.y <= 0.01) {
        // on the grass: lie flat for a while, then disappear
        b.rest += dt;
        if (b.rest > 14) { b.on = false; this.confetti.setMatrixAt(i, tmpM.makeScale(0, 0, 0)); continue; }
        tmpQ.setFromEuler(tmpE.set(-Math.PI / 2, 0, b.r.y));
        tmpM.compose(tmpS.set(b.p.x, 0.012, b.p.z), tmpQ, ONE);
        this.confetti.setMatrixAt(i, tmpM);
        continue;
      }
      // fired up fast, then the air catches it and it flutters down
      const k = Math.min(7, (b.drag || 0) + b.age * 5);
      b.v.y -= 9.8 * dt;
      b.v.multiplyScalar(Math.exp(-k * dt));
      b.p.addScaledVector(b.v, dt);
      b.p.x += Math.sin(t * 2.3 + b.ph) * 0.5 * dt; b.p.z += Math.cos(t * 1.9 + b.ph) * 0.5 * dt;
      if (b.p.y < 0) b.p.y = 0;
      b.r.addScaledVector(b.s, dt);
      tmpQ.setFromEuler(tmpE.set(b.r.x, b.r.y, b.r.z));
      tmpM.compose(b.p, tmpQ, ONE);
      this.confetti.setMatrixAt(i, tmpM);
    }
    this.confetti.instanceMatrix.needsUpdate = true;
  }

  // ---------- fireworks over the stands ----------
  buildFireworks() {
    const geo = new THREE.BufferGeometry();
    this.fpos = new Float32Array(SPARKS * 3); this.fcol = new Float32Array(SPARKS * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.fpos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.fcol, 3));
    const mat = new THREE.PointsMaterial({ size: 2.4, map: glowTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this.fw = new THREE.Points(geo, mat); this.fw.frustumCulled = false; this.group.add(this.fw);
    this.sparks = []; for (let i = 0; i < SPARKS; i++) this.sparks.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), c: new THREE.Color(), life: 0, age: 1, on: false, rocket: false });
    this.sparkNext = 0;
  }
  spark() { const s = this.sparks[this.sparkNext]; this.sparkNext = (this.sparkNext + 1) % SPARKS; s.on = true; s.age = 0; s.rocket = false; return s; }
  // a rocket goes up from the stand roof and bursts in the sky
  rocket() {
    const a = Math.random() * 6.28, side = Math.abs(Math.cos(a)) > 0.7;
    const x = side ? Math.sign(Math.cos(a)) * (82 + Math.random() * 10) : (Math.random() - 0.5) * 140;
    const z = side ? (Math.random() - 0.5) * 70 : Math.sign(Math.sin(a) || 1) * (58 + Math.random() * 12);
    const s = this.spark(); s.rocket = true;
    s.p.set(x, 22, z); s.v.set(0, 26 + Math.random() * 6, 0); s.life = 0.9 + Math.random() * 0.4;
    s.c.set(0xffe9a8);
    const pal = [...this.cols, this.gold, new THREE.Color(0xffffff)];
    s.burstCol = pal[Math.floor(Math.random() * pal.length)].clone();
    if (s.burstCol.r + s.burstCol.g + s.burstCol.b < 0.6) s.burstCol.copy(this.gold);   // dark club colours: gold instead
  }
  burst(at, col) {
    const n = 150;
    for (let i = 0; i < n; i++) {
      const s = this.spark();
      const u = Math.random() * 2 - 1, a = Math.random() * 6.28, r = Math.sqrt(1 - u * u), sp = 9 + Math.random() * 4;
      s.p.copy(at); s.v.set(r * Math.cos(a) * sp, u * sp, r * Math.sin(a) * sp);
      s.life = 1.5 + Math.random() * 0.8; s.c.copy(col).lerp(tmpC.set(0xffffff), Math.random() * 0.3);
    }
  }
  updateFireworks(dt) {
    for (let i = 0; i < SPARKS; i++) {
      const s = this.sparks[i], o = i * 3;
      if (!s.on) { this.fcol[o] = this.fcol[o + 1] = this.fcol[o + 2] = 0; continue; }
      s.age += dt;
      if (s.age > s.life) {
        s.on = false; this.fcol[o] = this.fcol[o + 1] = this.fcol[o + 2] = 0;
        if (s.rocket) this.burst(s.p.clone(), s.burstCol);
        continue;
      }
      if (!s.rocket) { s.v.y -= 3.2 * dt; s.v.multiplyScalar(Math.exp(-1.3 * dt)); }
      s.p.addScaledVector(s.v, dt);
      const f = s.rocket ? 1 : Math.pow(1 - s.age / s.life, 1.3) * (0.75 + Math.random() * 0.25);
      this.fpos[o] = s.p.x; this.fpos[o + 1] = s.p.y; this.fpos[o + 2] = s.p.z;
      this.fcol[o] = s.c.r * f; this.fcol[o + 1] = s.c.g * f; this.fcol[o + 2] = s.c.b * f;
    }
    this.fw.geometry.attributes.position.needsUpdate = true;
    this.fw.geometry.attributes.color.needsUpdate = true;
  }

  // the big moment: confetti cannons round the table, a salvo of fireworks
  party(first = false) {
    for (const [x, z] of [[-3.2, 1.5], [3.2, 1.5], [-4.5, -3], [4.5, -3]]) this.cannon(x, z, first ? 150 : 110);
    for (let i = 0; i < 6; i++) setTimeout(() => this.rocket(), i * 160);
    this.rain(200);
  }

  // can you reach the trophy from here?
  near(head) { return this.hasTrophy && Math.hypot(head.x - this.trophyHome.x, head.z - this.trophyHome.z) < 1.9; }
  grab() {
    if (this.state !== 'walk') return false;
    this.state = 'held'; this.holdT = 0;
    if (this.halo) this.halo.visible = false;
    return true;
  }

  // info: { head, yaw, hands: [Vector3, Vector3] or null (test mode) }
  // returns 'lifted' the moment the trophy goes over your head
  update(dt, info) {
    this.t += dt;
    let event = null;
    const T = this.trophy;
    if (this.state === 'held' || this.state === 'lifted') {
      this.holdT += dt;
      if (info.hands) {
        // VR: the trophy is in your hands (the handles between your two controllers)
        const mid = tmpS.copy(info.hands[0]).add(info.hands[1]).multiplyScalar(0.5);
        T.position.set(mid.x, mid.y - 0.47, mid.z);
        T.rotation.set(0, info.yaw, 0);
        this.hands.forEach((h, i) => { h.visible = true; h.position.copy(info.hands[i]); h.rotation.y = info.yaw; });
        if (this.state === 'held' && mid.y > info.head.y + 0.05) event = 'lifted';
      } else {
        // test mode: you pick it up in front of you and raise it over your head
        const k = THREE.MathUtils.smoothstep(this.holdT, 0.2, 1.6);
        const fx = -Math.sin(info.yaw), fz = -Math.cos(info.yaw);
        T.position.set(info.head.x + fx * (0.6 - k * 0.15), info.head.y - 0.75 + k * 1.15, info.head.z + fz * (0.6 - k * 0.15));
        T.rotation.set(0, info.yaw, 0);
        if (this.state === 'held' && k >= 1) event = 'lifted';
      }
    } else if (T) {
      T.rotation.y = Math.sin(this.t * 0.6) * 0.25;   // turning slowly on the table, catching the lights
      if (this.halo) this.halo.material.opacity = 0.22 + Math.abs(Math.sin(this.t * 2.5)) * 0.25;
    }
    if (event === 'lifted') { this.state = 'lifted'; this.liftedT = 0; this.party(true); }
    const partying = this.state === 'lifted' || this.state === 'party';
    if (partying) {
      this.liftedT += dt;
      this.nextFw -= dt;
      if (this.nextFw <= 0) { this.nextFw = 0.5 + Math.random() * 0.9; this.rocket(); if (Math.random() < 0.4) this.rocket(); }
      this.nextRain -= dt;
      if (this.nextRain <= 0) { this.nextRain = 0.5; this.rain(14); }
    }
    // team-mates: clap you in, then jump about with their arms up
    for (const m of this.mates) {
      const { arms, legs, head } = m.mesh.userData;
      const dx = info.head.x - m.pos.x, dz = info.head.z - m.pos.z;
      m.mesh.rotation.y = Math.atan2(dx, dz);
      if (partying) {
        const ph = this.t * 7 + m.ph, y = Math.abs(Math.sin(ph)) * m.hop;
        m.mesh.position.set(m.pos.x, y, m.pos.z);
        arms[0].rotation.set(-2.75 + Math.sin(ph) * 0.15, 0, -0.4); arms[1].rotation.set(-2.75 - Math.sin(ph) * 0.15, 0, 0.4);
        legs[0].knee.rotation.x = legs[1].knee.rotation.x = y > 0.05 ? 0.5 : 0.1;
        head.rotation.x = -0.25;
      } else {
        const c = Math.sin(this.t * 13 + m.ph) * 0.12;      // clapping
        m.mesh.position.set(m.pos.x, 0, m.pos.z);
        arms[0].rotation.set(-1.3, 0, 0.22 + c); arms[1].rotation.set(-1.3, 0, -0.22 - c);
        legs[0].knee.rotation.x = legs[1].knee.rotation.x = 0;
        head.rotation.x = 0;
      }
    }
    this.updateConfetti(dt);
    this.updateFireworks(dt);
    return event;
  }

  dispose() {
    for (const m of this.mates) this.scene.remove(m.mesh);
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); }
    });
  }
}
