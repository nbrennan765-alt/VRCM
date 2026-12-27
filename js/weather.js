// ============================================================
// weather.js — (0.9) MATCH WEATHER
//   Some career matches are played in the RAIN or the WIND.
//   • RAIN: rain falls around you, the sky is darker, you hear it, the wet ball skids and keeps
//     its pace on the grass, and keepers spill hard shots more often.
//   • WIND: the air moves (see ball.js), so long balls, crosses and shots drift with it.
//   The rain is ~900 short lines in a box that follows your head (cheap: one draw call).
// ============================================================
import * as THREE from 'three';

// which weather a match gets (the same match always gets the same weather)
export function weatherFor(seed, noRain = false) {
  let h = 2166136261;
  for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const r = ((h >>> 0) % 1000) / 1000, r2 = ((Math.imul(h, 2654435761) >>> 0) % 1000) / 1000;
  if (!noRain && r < 0.24) return { kind: 'rain', name: 'Rain', icon: '🌧' };
  if (r < 0.4) {
    const ang = r2 * Math.PI * 2, sp = 3.5 + ((h >>> 8) % 100) / 100 * 3.5;   // 3.5 – 7 m/s
    return { kind: 'wind', name: 'Windy', icon: '💨', x: Math.cos(ang) * sp, z: Math.sin(ang) * sp, speed: sp };
  }
  return { kind: 'clear', name: 'Clear', icon: '' };
}
// what the ball does on wet grass (multiplies the normal settings)
export const WET = { rollingResistance: 0.7, grassDrag: 0.6, grassMu: 0.7, bounce: 0.93 };

export class Rain {
  constructor() {
    const N = this.N = 900, SX = 24, SY = 14, SZ = 24;
    this.box = [SX, SY, SZ];
    this.drops = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { this.drops[i * 3] = (Math.random() - 0.5) * SX; this.drops[i * 3 + 1] = Math.random() * SY; this.drops[i * 3 + 2] = (Math.random() - 0.5) * SZ; }
    this.pos = new Float32Array(N * 6);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mesh = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xb8c4d8, transparent: true, opacity: 0.38, depthWrite: false, fog: false }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 5;
    this.on = false;
  }
  show(scene, on) {
    this.on = on;
    if (on && this.mesh.parent !== scene) scene.add(this.mesh);
    this.mesh.visible = on;
  }
  // each frame: drops fall (slanted by the wind) and wrap around the box around your head
  update(dt, head, wind) {
    if (!this.on) return;
    const [SX, SY, SZ] = this.box, d = this.drops, p = this.pos, N = this.N;
    const wx = wind ? wind.x : 0, wz = wind ? wind.z : 0;
    this.mesh.position.set(head.x, 0, head.z);
    for (let i = 0; i < N; i++) {
      const k = i * 3, fall = (8.5 + (i % 5) * 0.6) * dt;
      let x = d[k] + wx * dt * 0.6, y = d[k + 1] - fall, z = d[k + 2] + wz * dt * 0.6;
      if (y < 0) { y += SY; x = (Math.random() - 0.5) * SX; z = (Math.random() - 0.5) * SZ; }
      if (x > SX / 2) x -= SX; else if (x < -SX / 2) x += SX;
      if (z > SZ / 2) z -= SZ; else if (z < -SZ / 2) z += SZ;
      d[k] = x; d[k + 1] = y; d[k + 2] = z;
      const o = i * 6;
      p[o] = x; p[o + 1] = y; p[o + 2] = z;
      p[o + 3] = x - wx * 0.04; p[o + 4] = y - 0.42; p[o + 5] = z - wz * 0.04;   // a short streak
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}
