// ============================================================
// breath.js — (5.0) BREATH ON COLD NIGHTS
// On a cold night you can see the players' breath: a soft little white puff in front of each
// player's mouth every couple of seconds (quicker and bigger when he's sprinting), drifting
// forward and fading away. All the puffs are ONE draw call (camera-facing quads, like the
// flare smoke), and far-away players are skipped, so it doesn't cost frame rate.
// ============================================================
import * as THREE from 'three';

const MAX = 80;
let _tex = null;
function puffTex() {
  if (_tex) return _tex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {   // a few faint soft blobs = a wispy cloud, no hard edge
    const a = rnd() * Math.PI * 2, r = Math.pow(rnd(), 0.7) * 16, x = 32 + Math.cos(a) * r, y = 32 + Math.sin(a) * r, s = 7 + rnd() * 9;
    const gr = g.createRadialGradient(x, y, 0, x, y, s);
    gr.addColorStop(0, 'rgba(255,255,255,0.24)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fill();
  }
  _tex = new THREE.CanvasTexture(c);
  return _tex;
}

export class Breath {
  constructor(group) {
    const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.uv = base.attributes.uv;
    this.iPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    this.iSize = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
    this.iAlpha = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
    for (const [k, v] of [['iPos', this.iPos], ['iSize', this.iSize], ['iAlpha', this.iAlpha]]) { v.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, v); }
    geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: puffTex() } },
      vertexShader: `
        attribute vec3 iPos; attribute float iSize; attribute float iAlpha;
        varying vec2 vUv; varying float vAlpha;
        void main() {
          vUv = uv; vAlpha = iAlpha;
          vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
          mv.xy += position.xy * iSize;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D map; varying vec2 vUv; varying float vAlpha;
        void main() {
          vec4 t = texture2D(map, vUv);
          gl_FragColor = vec4(vec3(0.93, 0.96, 1.0), t.a * vAlpha);
          if (gl_FragColor.a < 0.004) discard;
        }`,
      transparent: true, depthWrite: false,
    });
    this.geo = geo;
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9;
    group.add(this.mesh);
    this.puffs = [];   // { x, y, z, vx, vy, vz, age, life, size }
  }
  // players: [{ mesh, vel, breathT }] · cam: where you are (puffs only near you)
  update(dt, players, cam) {
    for (const p of players) {
      const m = p.mesh; if (!m || !m.visible) continue;
      p.breathT = (p.breathT ?? Math.random() * 2.5) - dt;
      if (p.breathT > 0) continue;
      const sp = p.vel ? Math.hypot(p.vel.x, p.vel.z) : 0, hard = Math.min(1, sp / 6);
      p.breathT = (2.6 - 1.5 * hard) * (0.8 + Math.random() * 0.4);
      if (cam && (m.position.x - cam.x) ** 2 + (m.position.z - cam.z) ** 2 > 40 * 40) continue;   // too far away to see
      if (this.puffs.length >= MAX) this.puffs.shift();
      const yaw = m.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw);
      const h = 1.72 * (m.scale.y || 1) + (m.position.y || 0);
      this.puffs.push({ x: m.position.x + fx * 0.15, y: h, z: m.position.z + fz * 0.15,
        vx: fx * (0.35 + 0.3 * hard) + (p.vel ? p.vel.x * 0.6 : 0), vy: 0.08, vz: fz * (0.35 + 0.3 * hard) + (p.vel ? p.vel.z * 0.6 : 0),
        age: 0, life: 1.2 + 0.5 * hard, size: 0.14 + 0.1 * hard });
    }
    let k = 0;
    const P = this.iPos.array, S = this.iSize.array, A = this.iAlpha.array;
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const q = this.puffs[i]; q.age += dt;
      if (q.age >= q.life) { this.puffs.splice(i, 1); continue; }
      const damp = Math.exp(-2.2 * dt); q.vx *= damp; q.vz *= damp;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      const t = q.age / q.life;
      P[k * 3] = q.x; P[k * 3 + 1] = q.y; P[k * 3 + 2] = q.z;
      S[k] = q.size * (0.6 + 1.9 * t);
      A[k] = 0.95 * Math.min(1, t * 6) * (1 - t) * (1 - t);
      k++;
    }
    this.geo.instanceCount = k;
    if (k) { this.iPos.needsUpdate = true; this.iSize.needsUpdate = true; this.iAlpha.needsUpdate = true; }
  }
  dispose() {
    this.mesh.parent?.remove(this.mesh);
    this.geo.dispose(); this.mesh.material.dispose();
  }
}
