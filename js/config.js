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
  pitch: { length: 105, width: 68 },
  goal: { width: 7.32, height: 2.44, depth: 2.0, postRadius: 0.06 },

  // ---- Ball (size 5 football) ----
  ball: {
    radius: 0.11,
    gravity: 9.81,
    airDrag: 0.013,          // quadratic air drag coefficient
    magnus: 0.0016,          // how much spin curves the ball
    bounce: 0.62,            // bounciness on grass
    rollingResistance: 0.45, // m/s² slowing a rolling ball
    grassDrag: 0.22,         // extra slowing per second on grass
    maxSpeed: 36,            // hard cap (≈130 km/h)
  },

  // ---- Virtual feet ----
  feet: {
    radius: 0.055,          // thickness of the boot collider
    length: 0.27,           // heel-to-toe length
    touchGain: 1.45,        // controller speed × this = foot speed on normal touches
    powerGain: 2.3,         // controller speed × this in power-kick mode (scaled by shooting)
    touchBounce: 0.55,      // how bouncy normal contact is
    softTouchSpeed: 2.0,    // foot speeds under this count as a "soft touch" (dribbling control)
    heightScale: 1.0,       // controller height above rest → foot lift
    powerKickRange: 1.1,    // trigger within this many metres of the ball = power-kick stance
  },

  // ---- Arm-swing running ----
  move: {
    swingDeadzone: 0.35,  // m/s of arm swing ignored (stops drifting while standing)
    swingForJog: 1.25,    // arm-swing speed that gives full jogging speed
    swingForSprint: 2.4,  // arm-swing speed that gives full sprint
    jogSpeed: 4.2,        // m/s
    baseSprint: 6.4,      // m/s top speed at 0 pace; pace adds on top
    paceBonus: 0.03,      // m/s per pace point (60 pace → 8.2 m/s)
    accel: 7,             // m/s² speeding up
    decel: 10,            // m/s² slowing down
    ballSprintSeconds: 10,// sprinting while dribbling is allowed for this long
    carryDistance: 2.2,   // you "have the ball" if you touched it recently and it's this close
    carryMemory: 1.6,     // seconds a touch counts as carrying
    // Dash = GOALKEEPERS ONLY, and only inside their own penalty box.
    dashBoost: 4.5,       // m/s added by a dash
    dashTime: 0.28,       // seconds the dash lasts
    dashCooldown: 5.0,    // seconds before the next dash
    snapTurnDegrees: 45,
    stickMove: false,     // left-stick walking (off by default — swing your arms!)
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
