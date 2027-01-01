// ============================================================
// ball.js — the football and its physics.
// Momentum, gravity, quadratic air drag, Magnus curve from spin,
// bouncing, grass friction, rolling resistance, and spin that
// converts into roll on the ground. Nothing ever teleports the
// ball toward a player — only contacts move it.
// ============================================================
import * as THREE from 'three';
import { camoCanvas, drawOG } from './hats.js';
import { CONFIG } from './config.js';
import { SHOP_BALLS } from './shop.js';
const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };   // (0.8)

const B = CONFIG.ball;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export class Ball {
  // opts.material: (1.0) share one look between several balls (players' own balls in public practice)
  constructor(scene, opts = {}) {
    this.r = B.radius;
    this.pos = new THREE.Vector3(0, this.r, 0);
    this.vel = new THREE.Vector3();
    this.spin = new THREE.Vector3(); // angular velocity, rad/s (world axes)
    this.lastTouch = -99;            // time of last contact by the player
    this.onGround = true;
    this.prevPos = this.pos.clone(); // where it was one physics step ago (nets are solid from both sides)
    // GOAL LINE: how the ball last crossed a goal line. ±1 = between the posts and under the bar
    // (a goal if it goes all the way over), 9 = it went out wide / over (side netting is NOT a goal), 0 = in play
    this.lineState = 0;

    this.sharedMat = !!opts.material;
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(this.r, opts.material ? 24 : 32, opts.material ? 16 : 24),
      opts.material || new THREE.MeshStandardMaterial({ map: makeBallTexture(), roughness: 0.42, metalness: 0, envMapIntensity: 1.1 })
    );
    scene.add(this.mesh);

    // soft shadows — vital for judging height and distance in VR.
    // Under floodlights the ball casts one shadow per light tower.
    this.scene = scene;
    this.shadowTex = softShadow();
    this.shadows = [];
    this.lights = [{ dir: new THREE.Vector3(0, 1, 0) }];
    this.setLights(this.lights);
    this.sync();
  }

  // lights: list of { pos: Vector3 } (floodlight towers) or { dir: Vector3 } (the sun)
  setLights(lights) {
    // one soft shadow straight under the ball (like VRFS), not one per floodlight
    lights = [{ dir: new THREE.Vector3(0, 1, 0) }];
    this.lights = lights;
    while (this.shadows.length < lights.length) {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(this.r * 3.2, this.r * 3.2),
        new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, opacity: 0.55, depthWrite: false }));
      sh.rotation.x = -Math.PI / 2; sh.renderOrder = 1;
      this.scene.add(sh); this.shadows.push(sh);
    }
    this.shadows.forEach((sh, i) => { sh.visible = i < lights.length; });
  }

  // 'classic' white ball, or 'orange' for snow
  // style: a ball id from BALLS (the Locker), or 'orange' for the snow map
  setStyle(style) {
    if (style === this.styleId) return;
    this.styleId = style;
    const old = this.mesh.material.map;
    const b = style === 'orange' ? { base: '#f97316', panel: '#1c1c1c', seam: '#7c2d12' } : ballById(style);
    this.mesh.material.map = makeBallTexture(b.base, b.panel, b.seam, b.accent, b.pattern, b.blades);
    this.mesh.material.needsUpdate = true;
    if (old) old.dispose();
  }

  place(x, z, y = this.r) {
    this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.spin.set(0, 0, 0);
    this.prevPos.copy(this.pos); this.lineState = 0; this.rollT = 0; this.lastHs = 0;
  }

  // ±1 if the ball is fully over a goal line AND it crossed between the posts, else 0
  goalSide() {
    const hx = CONFIG.pitch.length / 2, ax = Math.abs(this.pos.x), sx = Math.sign(this.pos.x);
    if (ax <= hx + this.r) return 0;
    if (this.lineState === sx) return sx;
    if (this.lineState === 0) {   // (carried over by hand / teleported: fall back to where it is)
      return Math.abs(this.pos.z) < CONFIG.goal.width / 2 && this.pos.y < CONFIG.goal.height ? sx : 0;
    }
    return 0;
  }
  // which way it crossed the goal-line plane this step
  trackLine(px, py, pz) {
    const hx = CONFIG.pitch.length / 2, x = this.pos.x;
    if (Math.abs(x) < hx - 0.3) { this.lineState = 0; return; }           // back in play
    if (Math.abs(px) <= hx && Math.abs(x) > hx) {
      const t = (Math.sign(x) * hx - px) / (x - px || 1e-9);
      const zc = pz + (this.pos.z - pz) * t, yc = py + (this.pos.y - py) * t;
      this.lineState = Math.abs(zc) < CONFIG.goal.width / 2 && yc < CONFIG.goal.height ? Math.sign(x) : 9;
    }
  }

  step(dt) {
    if (this.lastSpeed === undefined) { this.lastSpeed = 0; this.knuckle = 0; this.knuckleT = 0; }
    const v = this.vel, w = this.spin, r = this.r;
    this.prevPos.copy(this.pos);
    if (this.dribbleT > 0) this.dribbleT -= dt;
    if (this.flickT > 0) this.flickT -= dt;   // (1.0) just flicked up (feet.js)
    const speed = v.length();

    // --- forces in the air ---
    v.y -= B.gravity * dt;
    // (0.9) WIND (match weather): the air itself moves, so drag pushes a ball in the air along with it
    const airborne = this.pos.y > r + 0.05, WD = CONFIG.wind;
    const wx = airborne && WD ? WD.x : 0, wz = airborne && WD ? WD.z : 0;
    if (speed > 0.01 || wx || wz) {
      // drag: a football's drag drops sharply above ~12 m/s ("drag crisis"), so slow lobs
      // and floated passes die in the air while hard shots keep their pace
      const rx = v.x - wx, rz = v.z - wz, rs = Math.hypot(rx, v.y, rz);   // speed through the air
      const cd = B.cdFast + (B.cdSlow - B.cdFast) / (1 + Math.exp((rs - 11) / 1.5));
      const kd = B.airK * cd * rs * dt;
      v.x -= rx * kd; v.y -= v.y * kd; v.z -= rz * kd;
      // Magnus: lift coefficient grows with spin rate / speed, then levels off
      tmp.crossVectors(w, v);
      const wp = speed > 0.01 ? tmp.length() / speed : 0;      // spin across the flight path
      if (wp > 1e-3) {
        const S = (r * wp) / speed, cl = Math.min(B.liftMax, B.liftSlope * S);
        tmp.multiplyScalar((B.airK * cl * speed * speed) / (wp * speed) * dt);
        v.add(tmp);
      }
    }
    // (0.8) KNUCKLEBALL: a hard shot with almost no spin wobbles in the air, like a real ball near its
    // "drag crisis" — the air leaves the ball unevenly and pushes it a little left/right/up/down, changing
    // direction a few times a second (up to ~0.5 m off line over 25 m). Spin keeps a ball steady, so
    // curled and driven shots are unchanged. The wobble pattern comes from the kick itself, so it's the
    // same for everyone in an online game.
    if (speed > this.lastSpeed + 3) this.knuckle = ((Math.abs(Math.round(this.pos.x * 97 + this.pos.z * 57 + speed * 13)) % 997) / 997) * 6.283;
    this.lastSpeed = speed;
    if (this.pos.y > r + 0.05 && speed > 14) {
      const calm = 1 - smooth(w.length(), 4, 14), fast = smooth(speed, 14, 20) * (1 - smooth(speed, 32, 38));
      const k = calm * fast;
      if (k > 0.01) {
        this.knuckleT = (this.knuckleT || 0) + dt;
        const t = this.knuckleT, ph = this.knuckle || 0;
        const ang = ph + t * 3.6 + Math.sin(t * 2.3 + ph * 2) * 1.2;   // the push keeps turning, not quite regularly
        const mag = B.airK * 0.11 * speed * speed * k * (0.6 + 0.4 * Math.sin(t * 3.7 + ph));
        // two directions across the flight: sideways (flat) and up/down
        const ix = -v.z / speed, iz = v.x / speed;                     // sideways, flat
        const ux = -v.x * v.y, uy = v.x * v.x + v.z * v.z, uz = -v.z * v.y, ul = Math.hypot(ux, uy, uz) || 1;   // "up" across the flight
        const cs = Math.cos(ang) * mag * dt, sn = Math.sin(ang) * mag * dt * 0.6;
        v.x += ix * cs + (ux / ul) * sn; v.y += (uy / ul) * sn; v.z += iz * cs + (uz / ul) * sn;
      }
    } else this.knuckleT = 0;
    w.multiplyScalar(Math.exp(-B.spinDecay * dt));               // spin slowly decays in the air

    this.pos.addScaledVector(v, dt);

    // --- ground contact ---
    this.onGround = false;
    if (this.pos.y > r + 0.02) { this.rollT = 0; this.lastHs = 0; }   // in the air: the roll starts when it lands
    if (this.pos.y <= r) {
      this.pos.y = r;
      if (v.y < -0.6) {
        // bounce: softer balls-on-grass lose more on hard landings
        const vin = -v.y, e = Math.max(B.bounceMin, Math.min(B.bounce, B.bounce - B.bounceLoss * (vin - 3)));
        v.y = vin * e;
        this.thud = Math.max(this.thud || 0, vin);                     // (0.8) for the bounce sound (main.js plays it, then clears it)
        // grass grips the ball during the bounce (Coulomb friction): backspin checks up,
        // topspin skips on; the grip is limited by how hard the ball hits the ground
        this.bounceFriction(B.grassMu * (1 + e) * vin);
      } else {
        v.y = 0;
        this.onGround = true;
        this.groundFriction(Math.min(1, 14 * dt));
        // rolling resistance + grass drag
        const hs = Math.hypot(v.x, v.z);
        // how long it has been rolling: a kick (speed jumps up) starts a fresh roll
        if (hs > (this.lastHs || 0) + 0.4) this.rollT = 0;
        this.rollT = (this.rollT || 0) + dt;
        // after 3 s of rolling the grass slows it more (2.0: clearly — comes in over half a second)
        const late = Math.min(1, Math.max(0, (this.rollT - (B.rollSlowAfter ?? 3)) / (B.rollSlowFade || 1)));
        // (0.8) and a SLOW ball (under ~7 m/s) gets extra grass resistance, like real grass (FIFA roll test:
        // a ball at ~4 m/s stops in 4–10 m) — firm passes are nearly the same as before
        const slow = 0.55 * (1 - smooth(hs, 1.5, 7));
        const rr = B.rollingResistance + slow + late * (B.rollSlowResist ?? 0.5), gd = B.grassDrag + late * (B.rollSlowDrag ?? 0.45);
        if (hs > 0) {
          // just after a dribble touch the ball "sits down" a bit more, so it stays near your feet
          const grip = this.dribbleT > 0 ? 0.45 : 0;   // (5.0) was 1.1: the ball stopped dead by your feet (felt stuck to your boot)
          const ns = Math.max(0, hs - rr * dt) * Math.exp(-(gd + grip) * dt);
          v.x *= ns / hs; v.z *= ns / hs;
        }
        this.lastHs = Math.hypot(v.x, v.z);
        if (hs < 0.03) { v.x = v.z = 0; w.multiplyScalar(Math.exp(-6 * dt)); }
      }
    }

    // cap speed
    const s2 = v.length();
    if (s2 > B.maxSpeed) v.multiplyScalar(B.maxSpeed / s2);
    const q = this.prevPos; this.trackLine(q.x, q.y, q.z);
  }

  // Friction at the contact patch: removes slip between ball surface and grass.
  // Hollow sphere (I = 2/3 m r²) → 2/5 of the slip goes into the ball's speed.
  groundFriction(amount) {
    const v = this.vel, w = this.spin, r = this.r;
    // contact point velocity = v + w × (0,-r,0)
    const cx = v.x + r * w.z, cz = v.z - r * w.x;
    const jx = -cx * 0.4 * amount, jz = -cz * 0.4 * amount;
    v.x += jx; v.z += jz;
    w.x += (1.5 / r) * -jz;
    w.z += (1.5 / r) * jx;
    w.y *= 1 - 0.5 * amount; // sidespin bleeds off on grass
  }

  // Friction impulse during a bounce, at most maxJ (m/s): pushes the contact patch toward rolling.
  bounceFriction(maxJ) {
    const v = this.vel, w = this.spin, r = this.r;
    const cx = v.x + r * w.z, cz = v.z - r * w.x;                 // slip of the contact patch
    const slip = Math.hypot(cx, cz);
    if (slip < 1e-4) return;
    const need = 0.4 * slip, j = Math.min(need, maxJ) / slip;   // 0.4 = hollow sphere → rolls
    const jx = -cx * j, jz = -cz * j;
    v.x += jx; v.z += jz;
    w.x += (1.5 / r) * -jz;
    w.z += (1.5 / r) * jx;
    w.y *= 0.7;
  }

  // Bounce off a capsule (goal posts / crossbar).
  collideCapsule(c, restitution = 0.6) {
    closestOnSegment(c.a, c.b, this.pos, tmp);
    tmp2.subVectors(this.pos, tmp);
    const d = tmp2.length(), min = this.r + c.r;
    if (d >= min || d < 1e-6) return false;
    tmp2.divideScalar(d);
    this.pos.copy(tmp).addScaledVector(tmp2, min + 0.001);
    const vn = this.vel.dot(tmp2);
    if (vn < 0) this.vel.addScaledVector(tmp2, -(1 + restitution) * vn);
    return Math.abs(vn) > 2;
  }

  // Goal nets: back, sides and roof are SOLID FROM BOTH SIDES. A ball inside stays inside
  // (and loses its pace); a ball hitting the OUTSIDE of the side netting bounces off and
  // stays out — it can never sneak in through the side or the back.
  collideNets() {
    const { width: gw, height: gh, depth: gd } = CONFIG.goal;
    const hx = CONFIG.pitch.length / 2, p = this.pos, v = this.vel, r = this.r, q = this.prevPos;
    const ax = Math.abs(p.x), sx = Math.sign(p.x);
    if (ax < hx - r || ax > hx + gd + r + 0.6) return;
    const qax = Math.abs(q.x);
    // side nets: the planes z = ±gw/2, from the goal line back to the back net, floor to bar
    if (ax > hx + 0.05 && ax < hx + gd + r && p.y < gh + r) {
      for (const sz of [-1, 1]) {
        const plane = sz * gw / 2, d = p.z - plane, dq = q.z - plane;
        if (Math.abs(d) >= r && Math.sign(d) === Math.sign(dq)) continue;    // not touching it, didn't pass through
        const side = Math.sign(dq) || Math.sign(d) || -sz;                    // keep it on the side it came from
        p.z = plane + side * r;
        if (v.z * side < 0) v.z *= -0.15;
        v.x *= 0.7;
      }
    }
    // back net: the plane |x| = hx + gd, between the posts, floor to bar
    if (Math.abs(p.z) < gw / 2 + r && p.y < gh + r) {
      const plane = hx + gd, d = ax - plane, dq = qax - plane;
      if (Math.abs(d) < r || Math.sign(d) !== Math.sign(dq)) {
        const side = dq < 0 || (dq === 0 && d < 0) ? -1 : 1;                   // -1 = inside the goal
        p.x = sx * (plane + side * r);
        if (v.x * sx * side < 0) v.x *= -0.15;
        v.z *= 0.6; v.y *= 0.6;
      }
    }
    // roof net: the plane y = gh over the goal
    if (ax > hx + 0.05 && ax < hx + gd + r && Math.abs(p.z) < gw / 2) {
      const d = p.y - gh, dq = q.y - gh;
      if (Math.abs(d) < r || Math.sign(d) !== Math.sign(dq)) {
        const side = dq < 0 ? -1 : 1;
        p.y = gh + side * r;
        if (v.y * side < 0) v.y *= side < 0 ? -0.15 : -0.25;
        if (side > 0) { v.x *= 0.85; v.z *= 0.85; }                            // lands on top: rolls off slowly
      }
    }
  }

  sync() {
    this.mesh.position.copy(this.pos);
    const h = this.pos.y - this.r, n = this.lights.length;
    const base = (n > 1 ? 0.6 / Math.sqrt(n) : 0.45) * Math.max(0.15, 1 - h / 5);
    this.lights.forEach((l, i) => {
      const sh = this.shadows[i];
      let x = this.pos.x, z = this.pos.z;
      if (l.pos) { // project away from the light tower onto the grass
        const k = this.pos.y / Math.max(0.5, l.pos.y - this.pos.y);
        x += (this.pos.x - l.pos.x) * k; z += (this.pos.z - l.pos.z) * k;
      } else { x -= (l.dir.x / l.dir.y) * this.pos.y; z -= (l.dir.z / l.dir.y) * this.pos.y; }
      sh.position.set(x, 0.012 + i * 0.0005, z);
      sh.material.opacity = base;
      sh.scale.setScalar(1 + h * 0.2);
    });
  }

  // (1.0) take the ball away for good (a player's own ball when they put it away or leave)
  dispose() {
    this.scene.remove(this.mesh); this.mesh.geometry.dispose();
    if (!this.sharedMat) { if (this.mesh.material.map) this.mesh.material.map.dispose(); this.mesh.material.dispose(); }
    for (const sh of this.shadows) { this.scene.remove(sh); sh.geometry.dispose(); sh.material.dispose(); }
    this.shadows = []; if (this.shadowTex) this.shadowTex.dispose();
  }

  // rotate the mesh by the spin (called once per frame with the frame dt)
  spinMesh(dt) {
    const wl = this.spin.length();
    if (wl > 1e-4) {
      tmp.copy(this.spin).divideScalar(wl);
      this.mesh.rotateOnWorldAxis(tmp, wl * dt);
    }
  }
}

export function closestOnSegment(a, b, p, out) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / (abx * abx + aby * aby + abz * abz || 1)));
  return out.set(a.x + abx * t, a.y + aby * t, a.z + abz * t);
}

// Real football pattern (truncated icosahedron): 12 dark pentagons, 20 hexagons,
// thin seams — painted pixel by pixel onto an equirectangular texture.
// The Locker: 5 starter balls (original VRCM designs)
export const BALLS = [
  { id: 'classic', name: 'Classic', desc: 'White & black', base: '#f7f7f7', panel: '#1c1c1c', seam: '#9ca3af' },
  { id: 'nightstar', name: 'Night Star', desc: 'Navy & cyan', base: '#f8fafc', panel: '#1e3a8a', seam: '#94a3b8', accent: '#22d3ee' },
  { id: 'volt', name: 'Volt', desc: 'Neon yellow', base: '#e6ff2e', panel: '#111111', seam: '#4d5a10' },
  { id: 'street', name: 'Street', desc: 'Red & white', base: '#ffffff', panel: '#dc2626', seam: '#9ca3af', accent: '#fca5a5' },
  { id: 'retro', name: 'Retro', desc: 'Old leather', base: '#c8955a', panel: '#5b3a1e', seam: '#3b2410' },
];
export const ALL_BALLS = [...BALLS, ...SHOP_BALLS];
export const ballById = (id) => ALL_BALLS.find((b) => b.id === id) || BALLS[0];

// (0.8) BLADES: all-white panels with sharp painted blades swirling round the ball, in 4 groups
// (one round each corner of a pyramid, so they're spread evenly). cols = [dark, mid, light].
// Each group has 3 arms; each arm = a long dark blade, a mid-colour stroke beside it and a thin
// light sliver. Edges are a little rough, like paint, and the seams still cross over the blades.
// spec: [dark, mid, light] or { cols: [...], speckle: true (paint-splatter dots), crowns: true (white crowns) }
function bladePainter(spec) {
  const cols = Array.isArray(spec) ? spec : spec.cols, speckle = !!spec.speckle, crowns = !!spec.crowns;
  const rgb = cols.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const groups = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map((c, gi) => {
    c = norm(c); const e1 = norm(cross(c, Math.abs(c[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), e2 = cross(c, e1);
    return { c, e1, e2, off: gi * 0.7 };
  });
  // one arm, in arm space (u = out from the centre, w = across): [colour, triangle]
  // (each stroke is a 4-corner blade: a sharp point near the middle, cut at an angle at the outer end)
  const ARM = [[0, [0.08, 0.0, 1.44, -0.16, 1.3, 0.22, 0.85, 0.25]], [1, [0.3, 0.31, 1.42, 0.26, 1.26, 0.58, 0.92, 0.58]], [2, [0.58, 0.65, 1.38, 0.63, 1.22, 0.88, 1.0, 0.86]]];
  const inTri = (x, y, t) => {   // inside a convex shape (corners in order)
    let pos = false, neg = false;
    for (let i = 0; i < t.length; i += 2) {
      const ax = t[i], ay = t[i + 1], bx = t[(i + 2) % t.length], by = t[(i + 3) % t.length];
      const d = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
      if (d > 0) pos = true; else if (d < 0) neg = true;
      if (pos && neg) return false;
    }
    return true;
  };
  // crowns sit in the empty spaces between the blade groups (opposite each group)
  const CROWN = [-1, 0.45, -1.1, -0.55, -0.5, 0, 0, -0.95, 0.5, 0, 1.1, -0.55, 1, 0.45];
  const inPoly = (x, y, t) => {   // any shape (even-odd rule)
    let ins = false;
    for (let i = 0, j = t.length - 2; i < t.length; j = i, i += 2) {
      if ((t[i + 1] > y) !== (t[j + 1] > y) && x < (t[j] - t[i]) * (y - t[i + 1]) / (t[j + 1] - t[i + 1]) + t[i]) ins = !ins;
    }
    return ins;
  };
  const crownAt = (x, y) => inPoly(x, y, CROWN) || (x > -1.05 && x < 1.05 && y > 0.6 && y < 0.92) ||
    [[-1.1, -0.62], [0, -1.02], [1.1, -0.62]].some(([a, b]) => (x - a) ** 2 + (y - b) ** 2 < 0.0256);
  const WHITE = [242, 242, 245];
  return (vx, vy, vz) => {
    if (crowns) for (const G of groups) {
      const dc = -(vx * G.c[0] + vy * G.c[1] + vz * G.c[2]);
      if (dc < 0.9) continue;
      const S = 0.15, px = (vx * G.e1[0] + vy * G.e1[1] + vz * G.e1[2]) / dc / S, py = -(vx * G.e2[0] + vy * G.e2[1] + vz * G.e2[2]) / dc / S;
      if (crownAt(px, py)) return WHITE;
    }
    for (const G of groups) {
      const dc = vx * G.c[0] + vy * G.c[1] + vz * G.c[2];
      if (dc < 0.5) continue;
      let px = (vx * G.e1[0] + vy * G.e1[1] + vz * G.e1[2]) / dc, py = (vx * G.e2[0] + vy * G.e2[1] + vz * G.e2[2]) / dc;
      px += 0.005 * Math.sin(91 * vx + 37 * vy); py += 0.005 * Math.sin(87 * vz + 43 * vx);   // edges a tiny bit painted
      for (let a = 0; a < 3; a++) {
        const ang = G.off + a * Math.PI * 2 / 3, ca = Math.cos(ang), sa = Math.sin(ang);
        const u = px * ca + py * sa, w = -px * sa + py * ca;
        if (u < 0.05 || u > 1.45) continue;
        for (const [ci, t] of ARM) if (inTri(u, w, t)) {
          // brush marks: the outer end of the light stroke frays a little
          if (ci === 2 && u > 1.15 && Math.sin(w * 90 + u * 4) > 0.7 - (u - 1.15) * 2) return null;
          // paint splatter: dark dots through the colour, more of them toward the outer end
          if (speckle && ci !== 1 && Math.sin(173 * vx + 51 * vy) * Math.sin(149 * vz - 67 * vx) * Math.sin(131 * vy + 97 * vz) > 0.42 - Math.max(0, u - 0.85) * 1.1) return null;
          return rgb[ci];
        }
      }
    }
    return null;
  };
}

// (3.0) VIPER (the owner set): a black ball with fans of long, sharp neon green spikes (like claw marks or
// lightning) sweeping round it, sprayed at the edges — green splatter flies off the spikes, black splatter
// eats into them. spec = { cols: [neon, darker neon] }
function viperPainter(spec) {
  const cols = (Array.isArray(spec) ? spec : spec.cols).map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // a fan of spikes (sharp triangles: base centre, half-width, tip) in a group's own flat space
  const FAN = (flip) => [[-0.9, -0.05, 0.32, 1.35, 0.55], [-0.75, -0.42, 0.28, 1.2, -0.3], [-0.55, 0.38, 0.26, 0.95, 1.05], [-0.4, -0.75, 0.22, 0.75, -0.95], [-0.2, 0.1, 0.2, 0.62, 0.2],
    [0.6, 0.55, 0.22, -0.55, 1.05], [0.75, -0.55, 0.2, -0.35, -1.0]].map(([bx, by, w, tx, ty]) => {
    if (flip) { by = -by; ty = -ty; }
    const dx = tx - bx, dy = ty - by, l = Math.hypot(dx, dy), nx = -dy / l * w, ny = dx / l * w;
    return [bx + nx, by + ny, tx, ty, bx - nx, by - ny];
  });
  const groups = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1], [1, 1, -1], [1, -1, 1], [-1, 1, 1], [-1, -1, -1]].map((c, gi) => {
    c = norm(c); const e1 = norm(cross(c, Math.abs(c[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), e2 = cross(c, e1);
    return { c, e1, e2, rot: gi * 2.17 + 0.3, tris: FAN(gi % 2 === 1), S: 0.5 };
  });
  const triTest = (x, y, t) => {   // inside? + distance to its nearest edge
    let pos = false, neg = false, dmin = 1e9;
    for (let i = 0; i < 6; i += 2) {
      const ax = t[i], ay = t[i + 1], bx = t[(i + 2) % 6], by = t[(i + 3) % 6], ex = bx - ax, ey = by - ay;
      const cr = ex * (y - ay) - ey * (x - ax); if (cr > 0) pos = true; else if (cr < 0) neg = true;
      const k = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)));
      dmin = Math.min(dmin, Math.hypot(x - ax - ex * k, y - ay - ey * k));
    }
    return [!(pos && neg), dmin];
  };
  // splatter: random dots on a 3D grid (each cell: maybe a dot, at a random spot, a random size)
  const hash = (a, b, c) => { const h = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return h - Math.floor(h); };
  const splat = (vx, vy, vz, K) => {
    const X = vx * K, Y = vy * K, Z = vz * K, ix = Math.floor(X), iy = Math.floor(Y), iz = Math.floor(Z);
    const h = hash(ix, iy, iz), cx = ix + hash(ix + 7, iy, iz), cy = iy + hash(ix, iy + 7, iz), cz = iz + hash(ix, iy, iz + 7);
    return Math.hypot(X - cx, Y - cy, Z - cz) < 0.18 + 0.3 * hash(ix + 3, iy + 5, iz + 1) ? h : -1;   // the dot's own random number, or -1 (no dot here)
  };
  return (vx, vy, vz) => {
    let best = null, bd = 1e9;
    for (const G of groups) {
      const dc = vx * G.c[0] + vy * G.c[1] + vz * G.c[2];
      if (dc < 0.45) continue;
      const px0 = (vx * G.e1[0] + vy * G.e1[1] + vz * G.e1[2]) / dc / G.S, py0 = (vx * G.e2[0] + vy * G.e2[1] + vz * G.e2[2]) / dc / G.S;
      const ca = Math.cos(G.rot), sa = Math.sin(G.rot), px = px0 * ca + py0 * sa, py = -px0 * sa + py0 * ca;
      if (Math.abs(px) > 1.9 || Math.abs(py) > 1.9) continue;
      for (const t of G.tris) {
        const [ins, d] = triTest(px, py, t);
        if (ins) {
          const s = d < 0.1 ? splat(vx, vy, vz, 60) : -1;
          if (s >= 0 && s < 0.75 - d * 5) return null;                          // black splatter eating into the edge
          return (px * 0.7 + py) > 0.8 ? cols[1] : cols[0];                       // (a darker neon toward one side)
        }
        if (d < bd) bd = d;
      }
    }
    if (bd < 0.22) { const s = splat(vx, vy, vz, 55); if (s >= 0 && s > 0.3 + bd * 3.2) return cols[0]; }   // green splatter flying off
    return null;
  };
}

export function makeBallTexture(base = '#f7f7f7', panel = '#1c1c1c', seam = '#9ca3af', accent = null, pattern = null, blades = null) {
  const W = 1024, H = 512, c = document.createElement('canvas'); // 2K-class ball texture
  c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data;
  const phi = (1 + Math.sqrt(5)) / 2, ip = 1 / phi;
  const pent = [], hex = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) { pent.push([0, a, b * phi], [a, b * phi, 0], [a * phi, 0, b]); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    for (const cc of [-1, 1]) hex.push([a, b, cc]);
    hex.push([a * ip, 0, b * phi], [0, a * phi, b * ip], [a * phi, b * ip, 0]); // face centres of the icosahedron above
  }
  const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const P = pent.map(norm), Hx = hex.map(norm), all = [...P.map((v) => [v, 1]), ...Hx.map((v, i) => [v, accent && i % 3 === 0 ? 2 : 0])];
  const hexRGB = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const cB = hexRGB(base), cP = hexRGB(panel), cS = hexRGB(seam), cA = accent ? hexRGB(accent) : cB;
  // OG ball: the white panels become OG camo (same colours as the OG hat)
  const camo = pattern === 'ogcamo' ? camoCanvas(W, H, ['#141414', '#4b4b4b', '#e9e9e9', '#c8101b'], 23).g.getImageData(0, 0, W, H).data : null;
  const blade = pattern === 'blades' && blades ? bladePainter(blades) : pattern === 'viper' && blades ? viperPainter(blades) : null;
  for (let y = 0; y < H; y++) {
    const th = ((y + 0.5) / H) * Math.PI, st = Math.sin(th), ct = Math.cos(th);
    for (let x = 0; x < W; x++) {
      const ph = ((x + 0.5) / W) * Math.PI * 2;
      const vx = -Math.cos(ph) * st, vy = ct, vz = Math.sin(ph) * st;
      let b1 = -2, b2 = -2, isP = 0;
      for (const [v, p] of all) {
        const dt = v[0] * vx + v[1] * vy + v[2] * vz - (p === 1 ? 0.0 : 0);
        if (dt > b1) { b2 = b1; b1 = dt; isP = p; } else if (dt > b2) b2 = dt;
      }
      let col = isP === 1 ? cP : isP === 2 ? cA : cB;
      if (camo && isP !== 1) { const k = (y * W + x) * 4; col = [camo[k], camo[k + 1], camo[k + 2]]; }
      if (blade) { const bc = blade(vx, vy, vz); if (bc) col = bc; }
      if (b1 - b2 < (blade ? 0.007 : 0.012)) col = cS;   // seam between panels (thinner on the blade balls)
      let shade = 0.94 + 0.06 * Math.min(1, (b1 - b2) * 20); // slight puffiness in each panel
      if (blade) shade *= 0.965 + 0.035 * Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453 % 1);   // leather grain
      const i = (y * W + x) * 4;
      d[i] = col[0] * shade; d[i + 1] = col[1] * shade; d[i + 2] = col[2] * shade; d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  if (pattern === 'ogcamo') for (const fx of [0.25, 0.75]) drawOG(g, W * fx, H * 0.56, 0.42);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// soft round shadow (dark centre fading out)
function softShadow() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(0,0,0,0.9)'); rg.addColorStop(0.45, 'rgba(0,0,0,0.5)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
