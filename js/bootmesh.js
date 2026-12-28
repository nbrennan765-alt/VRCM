// ============================================================
// bootmesh.js — (1.0) SMOOTH BOOTS. The boot upper AND its sock collar are one smooth shape:
//   a "field" says for any point whether it's inside the boot (the foot shape from feet.js, blended
//   smoothly into a collar tube with an opening for the leg), and a surface-nets mesher turns that into
//   a mesh with soft, rounded normals. Made once per shape and side, then shared by every boot.
//   The picture on the boot is projected from 3 sides (no stretched or broken stripes anywhere),
//   and the Flow shape fades from its colour to a frosted white heel, like a real two-tone boot.
// Only the LOOK — the boot's hitbox stays the Classic one in feet.js.
// ============================================================
import * as THREE from 'three';

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);   // (rounded edges: the collar's lip is soft, not jagged)

// field(x, y, z) < 0 inside. P = { w(t), h(t), len, mirror, curl(t), collar: { y0, y1, z, rb, rt, sx, sz, tilt, wall, depth, k } }
export function bootField(P) {
  const L = P.len, C = P.collar, n = 3.64, m = 2.67;    // (same curve as the boot outline in feet.js)
  const cT = Math.cos(C.tilt), sT = Math.sin(C.tilt);
  return (x, y, z) => {
    // the foot
    const t = (z + L / 2) / L, tc = Math.min(0.9995, Math.max(0.0005, t));
    const xs = x - 0.004 * Math.sin(tc * Math.PI) * P.mirror;
    const W = Math.max(0.0006, P.w(tc) - (xs * P.mirror < 0 ? P.curl(tc) : 0)), H = Math.max(0.001, P.h(tc));
    const u = Math.abs(xs) / W, v = Math.max(y, 0) / H;
    let d = (Math.pow(Math.pow(u, n) + Math.pow(v, m), 1 / n) - 1) * Math.min(W, H);
    d = Math.max(d, -y, -z - L / 2, z - L / 2);
    // the collar: a tube leaning back a little, from inside the boot up to its top
    const py = y - C.y0, pz = z - C.z;
    const ly = py * cT + pz * sT, lz = -py * sT + pz * cT;        // into the collar's own (tilted) frame
    const hgt = C.y1 - C.y0, f = Math.min(1, Math.max(0, ly / hgt));
    const r = C.rb + (C.rt - C.rb) * f;
    const rr = Math.hypot(x / C.sx, lz / C.sz);
    const dc = smax(Math.max(rr - r, -ly), ly - hgt, C.lipO ?? 0.007);   // (2.0: lipO/lipI = a softer, ROUNDED top)
    d = smin(d, dc, C.k);
    // the opening the leg goes into (a rounded lip)
    const di = smax(rr - (C.rt - C.wall), hgt - C.depth - ly, 0.006);
    return smax(d, -di, C.lipI ?? 0.005);
  };
}

// naive surface nets: one vertex per cell the surface passes through, quads across sign changes
export function surfaceNets(f, min, max, cell) {
  const nx = Math.ceil((max[0] - min[0]) / cell) + 1, ny = Math.ceil((max[1] - min[1]) / cell) + 1, nz = Math.ceil((max[2] - min[2]) / cell) + 1;
  const V = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[i + nx * (j + ny * k)] = f(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
  const cx = nx - 1, cy = ny - 1, cz = nz - 1, vid = new Int32Array(cx * cy * cz).fill(-1), pos = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const co = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const g = new Float32Array(8);
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { const o = co[c]; g[c] = V[(i + o[0]) + nx * ((j + o[1]) + ny * (k + o[2]))]; if (g[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, cnt = 0;
    for (const [a, b] of E) {
      if ((g[a] < 0) === (g[b] < 0)) continue;
      const tt = g[a] / (g[a] - g[b]), A = co[a], B = co[b];
      sx += A[0] + (B[0] - A[0]) * tt; sy += A[1] + (B[1] - A[1]) * tt; sz += A[2] + (B[2] - A[2]) * tt; cnt++;
    }
    vid[i + cx * (j + cy * k)] = pos.length / 3;
    pos.push(min[0] + (i + sx / cnt) * cell, min[1] + (j + sy / cnt) * cell, min[2] + (k + sz / cnt) * cell);
  }
  const idx = [], C = (i, j, k) => vid[i + cx * (j + cy * k)];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, b, c, a, c, d); else idx.push(a, d, c, a, c, b); };
  for (let k = 1; k < cz; k++) for (let j = 1; j < cy; j++) for (let i = 0; i < cx; i++) {   // edges along x
    const a = V[i + nx * (j + ny * k)], b = V[(i + 1) + nx * (j + ny * k)];
    if ((a < 0) === (b < 0)) continue;
    quad(C(i, j - 1, k - 1), C(i, j, k - 1), C(i, j, k), C(i, j - 1, k), a < 0);
  }
  for (let k = 1; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 1; i < cx; i++) {   // edges along y
    const a = V[i + nx * (j + ny * k)], b = V[i + nx * ((j + 1) + ny * k)];
    if ((a < 0) === (b < 0)) continue;
    quad(C(i - 1, j, k - 1), C(i - 1, j, k), C(i, j, k), C(i, j, k - 1), a < 0);
  }
  for (let k = 0; k < cz; k++) for (let j = 1; j < cy; j++) for (let i = 1; i < cx; i++) {   // edges along z
    const a = V[i + nx * (j + ny * k)], b = V[i + nx * (j + ny * (k + 1))];
    if ((a < 0) === (b < 0)) continue;
    quad(C(i - 1, j - 1, k), C(i, j - 1, k), C(i, j, k), C(i - 1, j, k), a < 0);
  }
  return { pos, idx };
}

// the boot upper as a shared mesh (cached by key)
const CACHE = new Map();
export function bootUpperMesh(key, P) {
  if (CACHE.has(key)) return CACHE.get(key);
  const f = bootField(P), C = P.collar, cell = 0.005;
  const top = Math.max(0.1, C.y1 + 0.02);
  const { pos, idx } = surfaceNets(f, [-0.062, -0.004, -P.len / 2 - 0.006], [0.062, top, P.len / 2 + 0.006], cell);
  // smooth normals straight from the field, and shading: darker toward the sole, dark inside the opening
  const N = new Float32Array(pos.length), col = new Float32Array(pos.length), uv = new Float32Array(pos.length / 3 * 2), e = 0.0012;
  const cT = Math.cos(C.tilt), sT = Math.sin(C.tilt);
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
    N[i] = gx; N[i + 1] = gy; N[i + 2] = gz;
    const py = y - C.y0, pz = z - C.z, ly = py * cT + pz * sT, lz = -py * sT + pz * cT;
    const rrv = Math.hypot(x / C.sx, lz / C.sz), down = (C.y1 - C.y0) - ly;
    let v;
    if (C.lipI) {   // (2.0) rounded tops: the inside gets darker smoothly as it goes down (the rounded edge stays lit)
      const inside = rrv < C.rt - C.wall * 0.7 && down < C.depth + 0.004;
      v = inside ? 0.12 + 0.88 * (1 - Math.min(1, Math.max(0, (down - 0.004) / 0.018))) : 0.6 + 0.4 * Math.min(1, Math.max(0, y / 0.04));
    } else {
      const inside = rrv < C.rt - C.wall * 0.4 && ly > (C.y1 - C.y0) - C.depth - 0.004;
      v = inside ? 0.12 : 0.6 + 0.4 * Math.min(1, Math.max(0, y / 0.04));
    }
    col[i] = col[i + 1] = col[i + 2] = v;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));   // (the picture is projected in the shader)
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  geo.userData.shared = true;
  CACHE.set(key, geo);
  return geo;
}

// the boot's material: the picture projected from 3 sides, plus an optional fade to a frosted heel
export function upperMaterial(opts = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.0, envMapIntensity: 0.5 });
  const U = m.userData.u = {
    uTri: { value: opts.scale || 6 },
    uFrost: { value: new THREE.Color(0xf8fafc) }, uFrostOn: { value: opts.frost ? 1 : 0 },
    uF0: { value: opts.f0 ?? 0.0 }, uF1: { value: opts.f1 ?? 0.06 }, uFSlope: { value: opts.slope ?? 0.9 },
    // (2.0) a knitted SOCK collar in its own colour (Blaze): everything above uSockY, with fine knit ribs
    uSock: { value: new THREE.Color(0xd6d8dd) }, uSockOn: { value: opts.sock ? 1 : 0 }, uSockY: { value: opts.sockY ?? 0.086 },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBP; varying vec3 vBN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP = position; vBN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBP; varying vec3 vBN; uniform float uTri; uniform vec3 uFrost; uniform float uFrostOn; uniform float uF0; uniform float uF1; uniform float uFSlope; uniform vec3 uSock; uniform float uSockOn; uniform float uSockY;')
      .replace('#include <map_fragment>', `
#ifdef USE_MAP
  vec3 bw = pow(abs(normalize(vBN)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z + 1e-5);
  vec4 tX = texture2D(map, vBP.zy * uTri);
  vec4 tY = texture2D(map, vBP.xz * uTri);
  vec4 tZ = texture2D(map, vBP.xy * uTri);
  diffuseColor *= tX * bw.x + tY * bw.y + tZ * bw.z;
#endif
  diffuseColor.rgb = mix(diffuseColor.rgb, uFrost, uFrostOn * smoothstep(uF0, uF1, vBP.z + vBP.y * uFSlope));
  diffuseColor.rgb = mix(diffuseColor.rgb, uSock * (0.9 + 0.1 * sin(vBP.y * 2600.0)), uSockOn * smoothstep(uSockY, uSockY + 0.006, vBP.y));
`);
  };
  m.customProgramCacheKey = () => 'vrcm-boot-upper';
  return m;
}
