// ============================================================
// turf.js — (5.0) BITS OF GRASS FLY UP
// A hard kick off the grass, a tackle or a foul kicks up little bits of grass (and mud in the
// rain). They fly, land, sit on the grass for a moment and fade. All of them are ONE draw call
// (small camera-facing quads), at most 90 at a time.
// ============================================================
import * as THREE from 'three';

const MAX = 90, G = 9.81;
let _tex = null;
function bitTex() {   // a ragged little clump (the colour comes from each bit)
  if (_tex) return _tex;
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'); g.fillStyle = '#fff';
  let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(16 + (rnd() - 0.5) * 12, 16 + (rnd() - 0.5) * 12, 2 + rnd() * 5, 1 + rnd() * 3, rnd() * 3, 0, Math.PI * 2); g.fill(); }
  _tex = new THREE.CanvasTexture(c);
  return _tex;
}

export class Turf {
  constructor(scene) {
    const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.uv = base.attributes.uv;
    this.iPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    this.iSize = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
    this.iCol = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    for (const [k, v] of [['iPos', this.iPos], ['iSize', this.iSize], ['iCol', this.iCol]]) { v.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, v); }
    geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: bitTex() } },
      vertexShader: `
        attribute vec3 iPos; attribute float iSize; attribute vec4 iCol;
        varying vec2 vUv; varying vec4 vCol;
        void main() {
          vUv = uv; vCol = iCol;
          vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
          mv.xy += position.xy * iSize;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D map; varying vec2 vUv; varying vec4 vCol;
        void main() {
          float a = texture2D(map, vUv).a * vCol.a;
          if (a < 0.35) discard;
          gl_FragColor = vec4(vCol.rgb, 1.0);
        }`,
    });
    this.geo = geo;
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.bits = [];
  }
  // at (x, z), flying off along (dx, dz) · k = how hard (0.5 = a tackle, 1 = a big kick) · wet = muddy bits
  burst(x, z, dx, dz, k = 1, wet = false) {
    const dl = Math.hypot(dx, dz) || 1, n = Math.round(5 + 9 * k);
    dx /= dl; dz /= dl;
    for (let i = 0; i < n; i++) {
      if (this.bits.length >= MAX) this.bits.shift();
      const sp = (1.2 + Math.random() * 2.6) * (0.6 + 0.5 * k), sx = (Math.random() - 0.5) * 1.6, up = 1.2 + Math.random() * 2.4 * k;
      const mud = wet ? Math.random() < 0.55 : Math.random() < 0.18;
      const g = 0.75 + Math.random() * 0.35;
      this.bits.push({ x: x + (Math.random() - 0.5) * 0.15, y: 0.03, z: z + (Math.random() - 0.5) * 0.15,
        vx: dx * sp - dz * sx, vy: up, vz: dz * sp + dx * sx, t: 0, life: 1.6 + Math.random() * 1.2, s: 0.04 + Math.random() * 0.04,
        c: mud ? [0.45 * g, 0.33 * g, 0.2 * g] : [0.3 * g, 0.58 * g, 0.2 * g] });
    }
  }
  update(dt) {
    let k = 0;
    const P = this.iPos.array, S = this.iSize.array, C = this.iCol.array;
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i]; b.t += dt;
      if (b.t >= b.life) { this.bits.splice(i, 1); continue; }
      if (b.y > 0.006 || b.vy > 0) {
        b.vy -= G * dt; const drag = Math.exp(-1.6 * dt); b.vx *= drag; b.vz *= drag;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        if (b.y <= 0.006) { b.y = 0.006; b.vy = 0; b.vx = b.vz = 0; }   // landed: it sits on the grass
      }
      P[k * 3] = b.x; P[k * 3 + 1] = b.y + b.s * 0.5; P[k * 3 + 2] = b.z;
      S[k] = b.s;
      C[k * 4] = b.c[0]; C[k * 4 + 1] = b.c[1]; C[k * 4 + 2] = b.c[2]; C[k * 4 + 3] = Math.min(1, (b.life - b.t) / 0.5);   // fades away at the end
      k++;
    }
    this.geo.instanceCount = k;
    if (k) { this.iPos.needsUpdate = true; this.iSize.needsUpdate = true; this.iCol.needsUpdate = true; }
  }
}
