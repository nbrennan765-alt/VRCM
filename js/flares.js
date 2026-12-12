// ============================================================
// flares.js — fans' FLARES behind the goals (after a goal, and
// before kick-off in career matches). Bright burning flares held
// up in the front rows, with thick coloured smoke rolling up and
// drifting away. All smoke is one draw call (instanced quads that
// always face you), so it stays smooth on the Quest.
//   flares.burst(side, spot)  side = +1 / -1 goal end, spot = world.flare { x, y }
//   flares.update(dt, camera) every frame
// ============================================================
import * as THREE from 'three';
import { CONFIG } from './config.js';

const W = CONFIG.pitch.width;
const MAX_SMOKE = 260, MAX_GLOW = 48;
const COLS = [0xff2a1a, 0xff3b1f, 0xff2a1a, 0xff5a1f, 0xff2a1a];   // mostly red, a few orange

function puffTexture() {
  // wispy smoke: lots of faint soft blobs scattered inside a round falloff (no hard shape)
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI * 2, r = Math.pow(rnd(), 0.7) * 40, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r;
    const s = 10 + rnd() * 18, al = 0.09 * (1 - r / 52);
    const gr = g.createRadialGradient(x, y, 0, x, y, s);
    gr.addColorStop(0, `rgba(255,255,255,${al})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fill();
  }
  return new THREE.CanvasTexture(c);
}
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,240,220,0.95)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// instanced, camera-facing quads: per instance position, size, rotation, colour, alpha
function quadLayer(max, tex, additive) {
  const base = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.uv = base.attributes.uv;
  const a = {
    iPos: new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3),
    iSize: new THREE.InstancedBufferAttribute(new Float32Array(max), 1),
    iRot: new THREE.InstancedBufferAttribute(new Float32Array(max), 1),
    iCol: new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3),
    iAlpha: new THREE.InstancedBufferAttribute(new Float32Array(max), 1),
  };
  for (const [k, v] of Object.entries(a)) { v.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, v); }
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex } },
    vertexShader: `
      attribute vec3 iPos; attribute float iSize; attribute float iRot; attribute vec3 iCol; attribute float iAlpha;
      varying vec2 vUv; varying vec3 vCol; varying float vAlpha;
      void main() {
        vUv = uv; vCol = iCol; vAlpha = iAlpha;
        vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
        float c = cos(iRot), s = sin(iRot);
        mv.xy += vec2(position.x * c - position.y * s, position.x * s + position.y * c) * iSize;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D map; varying vec2 vUv; varying vec3 vCol; varying float vAlpha;
      void main() {
        vec4 t = texture2D(map, vUv);
        gl_FragColor = vec4(vCol * t.rgb, t.a * vAlpha);
        if (gl_FragColor.a < 0.004) discard;
      }`,
    transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = additive ? 11 : 10;
  return { mesh, geo, a, max };
}

export class Flares {
  constructor(scene) {
    this.smoke = quadLayer(MAX_SMOKE, puffTexture(), false);
    this.glow = quadLayer(MAX_GLOW, glowTexture(), true);
    scene.add(this.smoke.mesh, this.glow.mesh);
    this.flares = [];   // { pos, col, life, age, emit }
    this.puffs = [];    // { pos, vel, size, grow, life, age, col, rot, spin }
    this.t = 0;
    this.c = new THREE.Color();
  }

  // light a row of flares in the front rows behind one goal
  burst(side, spot, n = 7, life = 9) {
    if (!spot) return;
    this.burstAt(new THREE.Vector3(side * spot.x, spot.y, 0), new THREE.Vector3(0, 0, 1), Math.min(W * 0.62, 44), n, life);
  }
  // a row of flares centred on 'center', spread 'width' metres along 'along' (e.g. the away end)
  burstAt(center, along, width, n = 6, life = 9, cols = COLS) {
    const out = new THREE.Vector3(center.x, 0, center.z).normalize();   // away from the pitch
    for (let i = 0; i < n; i++) {
      if (this.flares.length >= MAX_GLOW / 2) this.flares.shift();
      const k = (n > 1 ? i / (n - 1) - 0.5 : 0) * width + (Math.random() - 0.5) * 3;
      const pos = center.clone().addScaledVector(along, k).addScaledVector(out, Math.random() * 1.6);
      pos.y = center.y + 0.9 + Math.random() * 0.9;
      this.flares.push({ pos, base: pos.clone(), col: cols[(Math.random() * cols.length) | 0], life: life * (0.8 + Math.random() * 0.4), age: -Math.random() * 0.6, emit: 0, side: Math.sign(center.x) || 1, out });
    }
  }
  clear() { this.flares.length = 0; this.puffs.length = 0; this.write(); }
  get active() { return this.flares.length > 0 || this.puffs.length > 0; }

  update(dt) {
    if (!this.active) return;
    this.t += dt;
    // flares: burn, wave about a bit (held up by fans), puff out smoke
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.age += dt;
      if (f.age > f.life) { this.flares.splice(i, 1); continue; }
      if (f.age < 0) continue;
      f.pos.set(f.base.x + Math.sin(this.t * 1.7 + f.base.z) * 0.25, f.base.y + Math.sin(this.t * 2.3 + f.base.z * 2) * 0.18, f.base.z + Math.cos(this.t * 1.3 + f.base.z) * 0.2);
      f.emit += dt * 6;
      while (f.emit >= 1 && this.puffs.length < MAX_SMOKE) {
        f.emit -= 1;
        const c = this.c.set(f.col).lerp(new THREE.Color(0xc9c3c6), 0.35 + Math.random() * 0.2);
        const dr = 0.2 + Math.random() * 0.5;   // smoke drifts out over the pitch a little
        this.puffs.push({ pos: f.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), vel: new THREE.Vector3(-f.out.x * dr + (Math.random() - 0.5) * 0.4, 1.3 + Math.random() * 0.9, -f.out.z * dr + (Math.random() - 0.5) * 0.4),
          size: 1.0 + Math.random() * 0.5, grow: 1.5 + Math.random() * 0.9, life: 5 + Math.random() * 2.5, age: 0, col: c.clone(), rot: Math.random() * 6.3, spin: (Math.random() - 0.5) * 0.4 });
      }
      if (f.emit >= 1) f.emit = 0;
    }
    // smoke: rises, slows, spreads, drifts, fades
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.age += dt;
      if (p.age > p.life) { this.puffs.splice(i, 1); continue; }
      p.pos.addScaledVector(p.vel, dt);
      p.vel.y *= 1 - 0.25 * dt; p.vel.x += 0.08 * dt;            // a light breeze
      p.size += p.grow * dt; p.rot += p.spin * dt;
    }
    this.write();
  }

  write() {
    // smoke
    const S = this.smoke, a = S.a;
    let n = 0;
    for (const p of this.puffs) {
      const k = p.age / p.life;
      const alpha = Math.min(1, p.age / 0.5) * Math.pow(1 - k, 1.4) * 0.95;
      a.iPos.array.set([p.pos.x, p.pos.y, p.pos.z], n * 3);
      a.iSize.array[n] = p.size; a.iRot.array[n] = p.rot; a.iAlpha.array[n] = alpha;
      a.iCol.array.set([p.col.r, p.col.g, p.col.b], n * 3);
      n++;
    }
    S.geo.instanceCount = n;
    for (const k of Object.keys(a)) a[k].needsUpdate = true;
    // burning cores + a wide glow round each one
    const G = this.glow, b = G.a;
    let m = 0;
    for (const f of this.flares) {
      if (f.age < 0) continue;
      const fade = Math.min(1, f.age / 0.3) * Math.min(1, (f.life - f.age) / 0.8);
      const flick = 0.75 + 0.25 * Math.sin(this.t * 37 + f.base.z * 13) * Math.sin(this.t * 23 + f.base.z);
      const col = this.c.set(f.col);
      for (const [size, al, white] of [[0.7, 1.0 * flick, 0.7], [3.6, 0.45 * flick, 0.1]]) {
        if (m >= G.max) break;
        b.iPos.array.set([f.pos.x, f.pos.y, f.pos.z], m * 3);
        b.iSize.array[m] = size; b.iRot.array[m] = 0; b.iAlpha.array[m] = al * fade;
        b.iCol.array.set([col.r + (1 - col.r) * white, col.g + (1 - col.g) * white, col.b + (1 - col.b) * white], m * 3);
        m++;
      }
    }
    G.geo.instanceCount = m;
    for (const k of Object.keys(b)) b[k].needsUpdate = true;
  }
}
