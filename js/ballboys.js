// ============================================================
// ballboys.js — (5.0) BALL BOYS
// Ball boys in bright bibs stand round the pitch (along both touchlines and behind each goal).
// They watch the ball, and when it goes out for a throw-in, corner or goal kick the nearest one
// throws the ball back to the spot (you see it fly from his hands). It's only how it LOOKS:
// the real ball is already on the spot (the restart works exactly as before), it just stays
// hidden for the moment the thrown ball is in the air. Far-away ball boys use the light model.
// ============================================================
import * as THREE from 'three';

export class BallBoys {
  // H = { buildPlayer, kitMats }, L/W = pitch size
  constructor(group, scene, H, L, W) {
    this.scene = scene;
    const mats = H.kitMats({ shirt: '#d9f99d', shorts: '#111827', socks: '#111827', trim: '#4d7c0f', second: '#bef264', pattern: 'plain', badge: null });   // neon bibs
    const zs = W / 2 + 2.8, xs = L / 2 + 3;
    const spots = [[-46, zs], [-16, zs], [16, zs], [46, zs], [-42, -zs], [42, -zs], [-xs, -9.5], [-xs, 9.5], [xs, -9.5], [xs, 9.5]];
    this.boys = spots.map(([x, z]) => {
      const mesh = H.buildPlayer(mats, 5, false, { noNumber: true, noShadow: true });
      mesh.scale.setScalar(0.84);
      const yaw = Math.abs(x) > L / 2 ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : (z > 0 ? Math.PI : 0);   // facing the pitch
      mesh.position.set(x, 0, z); mesh.rotation.order = 'YXZ'; mesh.rotation.y = yaw;
      const { arms, legs } = mesh.userData;
      arms[0].rotation.set(0.12, 0, -0.18); arms[1].rotation.set(0.12, 0, 0.18);   // hands loosely in front
      legs[0].hip.rotation.x = legs[1].hip.rotation.x = 0;
      group.add(mesh);
      return { mesh, yaw, throwT: 0 };
    });
    this.fly = null; this.decoy = null;
  }
  // the ball went out: the nearest ball boy throws it back to the spot
  trigger(spot, ball) {
    if (!ball || !ball.mesh) return;
    let best = null, bd = 38;
    for (const b of this.boys) { const d = Math.hypot(b.mesh.position.x - spot.x, b.mesh.position.z - spot.z); if (d < bd) { bd = d; best = b; } }
    if (!best) return;
    if (!this.decoy) { this.decoy = new THREE.Mesh(ball.mesh.geometry, ball.mesh.material); this.decoy.scale.copy(ball.mesh.scale); this.scene.add(this.decoy); }
    const from = best.mesh.position.clone(); from.y = 1.95 * 0.84;
    const to = new THREE.Vector3(spot.x, ball.r || 0.11, spot.z);
    this.fly = { from, to, t: 0, dur: Math.min(1.0, Math.max(0.45, bd / 15)), h: 0.5 + bd * 0.05, ball };
    best.throwT = 0.55;
    best.mesh.rotation.y = Math.atan2(spot.x - best.mesh.position.x, spot.z - best.mesh.position.z);
    ball.mesh.visible = false; this.decoy.visible = true;
    this.decoy.position.copy(from);
  }
  land() {
    const F = this.fly; if (!F) return;
    if (F.ball && F.ball.mesh) F.ball.mesh.visible = true;
    if (this.decoy) this.decoy.visible = false;
    this.fly = null;
  }
  update(dt, ball, match) {
    const F = this.fly;
    if (F) {
      F.t += dt;
      const k = Math.min(1, F.t / F.dur);
      // the restart was taken (or the ball moved): show the real ball straight away
      if (k >= 1 || !match.restart || ball.vel.lengthSq() > 0.25) this.land();
      else {
        this.decoy.position.lerpVectors(F.from, F.to, k); this.decoy.position.y += 4 * F.h * k * (1 - k);
        this.decoy.rotation.x += dt * 9; this.decoy.rotation.z += dt * 4;
      }
    }
    for (const b of this.boys) {
      const m = b.mesh, { arms, head } = m.userData;
      if (b.throwT > 0) {   // a two-handed throw: arms up over his head, then through
        b.throwT -= dt;
        const k = Math.max(0, b.throwT / 0.55), a = k > 0.5 ? -2.7 : -2.7 * (k / 0.5) - 0.6 * (1 - k / 0.5);
        arms[0].rotation.set(a, 0, -0.15); arms[1].rotation.set(a, 0, 0.15);
        if (b.throwT <= 0) { arms[0].rotation.set(0.12, 0, -0.18); arms[1].rotation.set(0.12, 0, 0.18); }
      } else {
        m.rotation.y += (b.yaw - m.rotation.y) * Math.min(1, dt * 1.5);   // back to facing the pitch
      }
      // he watches the ball
      let d = Math.atan2(ball.pos.x - m.position.x, ball.pos.z - m.position.z) - m.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      head.rotation.y += (Math.max(-1, Math.min(1, d)) - head.rotation.y) * Math.min(1, dt * 3);
    }
  }
  dispose() {
    this.land();
    if (this.decoy) { this.scene.remove(this.decoy); this.decoy = null; }   // (shares the real ball's shape + look: nothing to free)
  }
}
