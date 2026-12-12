// ============================================================
// config.js — every tunable number in one place.
// Change values here to adjust how the game feels.
// ============================================================

export const CONFIG = {
  // ---- Player ratings (Stage 1: fixed; career mode will change these later) ----
  ratings: {
    pace: 60,       // top running speed
    dribbling: 60,  // how softly the ball comes off your foot on small touches
    shooting: 60,   // how much power a swing puts into the ball in power-kick mode
    passing: 60,    // (used in a later stage)
    stamina: 60,    // how fast the 10 s "sprint with ball" meter refills
  },

  // ---- Pitch (metres, real-world size) ----
  pitch: { length: 115, width: 74 }, // a bit bigger than a real pitch (105 x 68)
  goal: { width: 7.32, height: 2.44, depth: 2.0, postRadius: 0.06 },

  // ---- Ball (size 5 football) ----
  ball: {
    radius: 0.11,
    gravity: 9.81,
    airDrag: 0.0095,         // quadratic air drag (VRFS-like: hard shots carry)
    magnus: 0.0024,          // how much spin curves the ball (strong curl, like VRFS)
    bounce: 0.68,            // bounciness on grass (lively)
    rollingResistance: 0.3,  // m/s² slowing a rolling ball (passes roll further)
    grassDrag: 0.16,         // extra slowing per second on grass
    maxSpeed: 36,            // hard cap (≈130 km/h)
  },

  // ---- Virtual feet ----
  feet: {
    radius: 0.06,          // thickness of the boot collider
    length: 0.39,           // heel-to-toe length (boot is scaled 1.45)
    touchGain: 1.0,         // controller speed × this = foot speed on normal touches
    powerGain: 1.7,         // controller speed × this in power-kick mode (scaled by shooting)
    touchBounce: 0.55,      // how bouncy normal contact is
    softTouchSpeed: 2.6,    // boot speeds under this count as a "soft touch" (dribbling control)
    heightScale: 1.6,       // raise a controller → boot rises 1.6× as much, so boots can go over your head
    reachGain: 1.8,         // reach your hand forward/back → the boot goes this many times further (VRFS-style)
    sideGain: 1.4,          // same for sideways
    shinRadius: 0.048,      // the sock/shin can touch the ball too (like VRFS)
    headRadius: 0.11,       // your head can head the ball
    powerKickRange: 1.1,    // trigger within this many metres of the ball = power-kick stance
  },

  // ---- Movement (VRFS-style: left stick to run, controllers are your feet) ----
  move: {
    jogSpeed: 4.2,        // m/s with the stick pushed fully
    baseSprint: 6.4,      // m/s sprint at 0 pace; pace adds on top
    paceBonus: 0.03,      // m/s per pace point (60 pace → 8.2 m/s)
    accel: 14,            // m/s² speeding up (snappy, like VRFS)
    decel: 24,            // m/s² slowing down / changing direction
    ballSprintSeconds: 10,// sprinting lasts this long at most (with or without the ball)
    carryDistance: 2.2,   // you "have the ball" if you touched it recently and it's this close
    carryMemory: 1.6,     // seconds a touch counts as carrying
    // Dash = GOALKEEPERS ONLY, and only inside their own penalty box.
    dashBoost: 4.5,       // m/s added by a dash
    dashTime: 0.28,       // seconds the dash lasts
    dashCooldown: 5.0,    // seconds before the next dash
    snapTurnDegrees: 45,
  },

  // ---- Your role: 'outfield' or 'keeper' (switch on the start screen) ----
  // A goalkeeper defends the goal at the WEST end (negative x).
  role: 'outfield',

  // ---- Physics substeps per frame (more = fewer missed fast kicks) ----
  substeps: 6,
};

// Derived helpers -------------------------------------------------
export const r01 = (v) => Math.min(1, Math.max(0, (v - 40) / 59)); // rating → 0..1
export function topSpeed() {
  const m = CONFIG.move;
  return m.baseSprint + CONFIG.ratings.pace * m.paceBonus;
}

// Is a point inside the goalkeeper's own penalty box (west end)?
export function inOwnBox(x, z) {
  const hx = CONFIG.pitch.length / 2;
  return x < -hx + 16.5 && x > -hx - 1 && Math.abs(z) < 40.32 / 2;
}
