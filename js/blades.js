// ============================================================
// blades.js — (5.0) 3D GRASS BLADES ROUND YOUR FEET
// Little real grass blades stand up out of the pitch in a small circle round you (so you see
// them when you look down at the ball and your boots). Each blade takes its colour from the
// pitch picture right under it — so it matches the stripes, and blades on a white line are
// white. The blades are fixed to the ground (they don't slide with you): as you move, the ones
// behind you are reused in front. They shrink away at the edge of the circle, so you never see
// where it ends. One draw call, ~2,600 blades, all placed in the shader (nothing per frame but
// where you are).
// ============================================================
import * as THREE from 'three';

const N = 2600, R = 2.1;

export class Blades {
  constructor(scene) {
    // one blade: 5 points (2 at the bottom, 2 halfway, 1 tip) = 3 triangles, x across (−0.5…0.5), y up (0…1)
    const base = new THREE.BufferGeometry();
    base.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.34, 0.5, 0, 0.34, 0.5, 0, 0, 1, 0], 3));
    base.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    base.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 4]);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.normal = base.attributes.normal;
    const off = new Float32Array(N * 2), rnd = new Float32Array(N * 3);
    let seed = 12345; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < N; i++) { off[i * 2] = (r() * 2 - 1) * R; off[i * 2 + 1] = (r() * 2 - 1) * R; rnd[i * 3] = r(); rnd[i * 3 + 1] = r() * 6.2832; rnd[i * 3 + 2] = r(); }
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2));
    geo.setAttribute('aRnd', new THREE.InstancedBufferAttribute(rnd, 3));
    geo.instanceCount = N;
    this.u = { uCenter: { value: new THREE.Vector2() }, uPitch: { value: null }, uSize: { value: new THREE.Vector2(1, 1) }, uT: { value: 0 } };
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });   // lit like the pitch under it
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec2 aOff; attribute vec3 aRnd; uniform vec2 uCenter; uniform vec2 uSize; uniform float uT;
        varying vec2 vUvP; varying float vTip;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', `
        vec2 o = uCenter + mod(aOff - uCenter + ${R.toFixed(2)}, ${(2 * R).toFixed(2)}) - ${R.toFixed(2)};   // fixed to the ground, wrapped round you
        vUvP = vec2(o.x / uSize.x + 0.5, 0.5 - o.y / uSize.y);
        float inside = step(0.0, vUvP.x) * step(vUvP.x, 1.0) * step(0.0, vUvP.y) * step(vUvP.y, 1.0);
        float fade = 1.0 - smoothstep(${(R * 0.5).toFixed(2)}, ${(R * 0.97).toFixed(2)}, length(o - uCenter));
        float h = (0.03 + 0.038 * aRnd.x) * fade * inside, w = 0.0075 * (0.7 + 0.6 * aRnd.z);
        float c = cos(aRnd.y), s = sin(aRnd.y), yy = position.y;
        float bend = (0.25 + 0.5 * aRnd.z) * h * yy * yy + 0.0035 * yy * yy * sin(uT * 1.7 + o.x * 0.9 + o.y * 0.6);
        vec3 transformed = vec3(o.x + position.x * w * c + bend * s, yy * h, o.y - position.x * w * s + bend * c);
        vTip = yy;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uPitch; varying vec2 vUvP; varying float vTip;`)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n        normal = normalize(vNormal);')   // (lit from above on both sides, like the grass)
        .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb = texture2D(uPitch, vUvP).rgb * (0.8 + 0.55 * vTip);   // darker at the roots, lighter at the tips`);
    };
    mat.customProgramCacheKey = () => 'vrcm-blades';
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.visible = false;
    scene.add(this.mesh);
    this.pitch = null;
  }
  // the map's pitch ({ tex, GL, GW } from world.js) or null (no pitch / snow / a room)
  setPitch(p) {
    this.pitch = p || null;
    if (p) { this.u.uPitch.value = p.tex; this.u.uSize.value.set(p.GL, p.GW); }
    this.mesh.visible = false;
  }
  update(dt, x, z, on = true) {
    const P = this.pitch;
    this.mesh.visible = !!(on && P && Math.abs(x) < P.GL / 2 + R && Math.abs(z) < P.GW / 2 + R);
    if (!this.mesh.visible) return;
    this.u.uCenter.value.set(x, z); this.u.uT.value += dt;
  }
}
