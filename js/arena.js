// ============================================================
// arena.js — ball physics for the online cage pitches:
// boards + net fence all round (the ball bounces back in), small
// goals set into the ends with nets, and goal detection.
//   A = world.arena: { hx, hz, gw, gh, gd, top }
// ============================================================
const WALL_BOUNCE = 0.55, NET_SOAK = 0.15;

// keep the ball inside the cage; returns true if it hit a wall hard (for a thud sound)
export function arenaCollide(ball, A) {
  const p = ball.pos, v = ball.vel, r = ball.r;
  let hit = 0;
  // side walls (boards + fence) and the roof net
  if (p.z > A.hz - r) { p.z = A.hz - r; if (v.z > 0) { hit = Math.max(hit, v.z); v.z *= -WALL_BOUNCE; v.x *= 0.9; } }
  if (p.z < -A.hz + r) { p.z = -A.hz + r; if (v.z < 0) { hit = Math.max(hit, -v.z); v.z *= -WALL_BOUNCE; v.x *= 0.9; } }
  if (p.y > A.top + 1.5 - r) { p.y = A.top + 1.5 - r; if (v.y > 0) v.y *= -0.3; }
  const ax = Math.abs(p.x), sx = Math.sign(p.x) || 1;
  const inMouth = Math.abs(p.z) < A.gw / 2 - r * 0.2 && p.y < A.gh - r * 0.2;
  if (ax > A.hx - r && !inMouth && ax < A.hx + 0.3) {
    // end wall either side of / above the goal
    if (v.x * sx > 0) { hit = Math.max(hit, Math.abs(v.x)); v.x *= -WALL_BOUNCE; v.z *= 0.9; }
    p.x = sx * (A.hx - r);
  } else if (ax > A.hx - r) {
    // inside the goal: back net, side nets, roof net soak up the ball
    if (ax > A.hx + A.gd - r) { p.x = sx * (A.hx + A.gd - r); if (v.x * sx > 0) v.x *= -NET_SOAK; v.z *= 0.6; v.y *= 0.6; }
    if (Math.abs(p.z) > A.gw / 2 - r) { p.z = Math.sign(p.z) * (A.gw / 2 - r); v.z *= -NET_SOAK; v.x *= 0.7; }
    if (p.y > A.gh - r) { p.y = A.gh - r; if (v.y > 0) v.y *= -NET_SOAK; }
  }
  return hit > 3;
}

// which goal the ball is in: -1 (left goal, x < 0), 1 (right goal), or 0
export function arenaGoal(ball, A) {
  const p = ball.pos;
  if (Math.abs(p.x) > A.hx + ball.r && Math.abs(p.z) < A.gw / 2 && p.y < A.gh) return Math.sign(p.x);
  return 0;
}
