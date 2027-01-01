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
  // 0.3: a "14 v 14" size pitch — much bigger than a real 11 v 11 pitch (105 x 68).
  // Everything (stands, lines, AI positions, flares…) is built from these two numbers.
  pitch: { length: 130, width: 84 },
  goal: { width: 7.32, height: 2.44, depth: 2.0, postRadius: 0.06 },

  // ---- Ball (size 5 football) ----
  ball: {
    radius: 0.11,
    gravity: 9.81,
    airK: 0.053,             // ½·air density·area / mass (size-5 ball, 430 g)
    cdSlow: 0.45,            // drag coefficient for slow balls (lobs, floated passes)
    cdFast: 0.18,            // drag coefficient for hard shots (above ~14 m/s)
    liftSlope: 0.95,         // Magnus lift per unit spin ratio (rω/v): how much spin curls the ball (5.0: more curl again — was 0.66)
    liftMax: 0.28,           // most lift spin can give (5.0: was 0.21)
    spinDecay: 0.12,         // spin lost per second in the air
    bounce: 0.68,            // bounciness on grass (gentle landings)
    bounceMin: 0.5,          // bounciness for very hard landings
    bounceLoss: 0.014,       // bounciness lost per m/s of landing speed above 3 m/s
    grassMu: 0.45,           // grass grip during a bounce
    rollingResistance: 0.3,  // m/s² slowing a rolling ball (passes roll further)
    grassDrag: 0.16,         // extra slowing per second on grass
    rollSlowAfter: 3,        // after rolling this many seconds the grass starts slowing it more…
    rollSlowFade: 0.5,       // (2.0) …coming in over half a second…
    rollSlowDrag: 0.85,      // …extra slowing per second (2.0: was 0.45)…
    rollSlowResist: 1.2,     // …and extra m/s² (2.0: was 0.5) — so long rolls die away instead of going forever
    maxSpeed: 36,            // hard cap (≈130 km/h)
  },

  // (0.9) the wind in a match (m/s, x and z); 0 = still air. Set by the match weather.
  wind: { x: 0, z: 0 },

  // ---- Virtual feet ----
  feet: {
    radius: 0.06,          // thickness of the boot collider
    length: 0.39,           // heel-to-toe length (boot is scaled 1.45)
    touchGain: 0.85,        // controller speed × this = foot speed on normal touches
    powerGain: 1.1,         // controller speed × this in power-kick mode (scaled by shooting)
    touchBounce: 0.55,      // how bouncy normal contact is
    softTouchSpeed: 2.9,    // (old, before 0.8: touches now blend smoothly into kicks between 1.6 and 5 m/s)
    curlWrap: 3.0,          // (0.8) extra spin from the boot wrapping round the ball (curl strength) (5.0: inside/outside of the boot only, was 2.0 everywhere)
    // 0.6: each boot is FIXED to its controller like the end of a leg (like VRFS), so swinging your arm
    // swings the boot out in a big arc, about 2× faster than your hand, like a real leg. swingGain tops
    // the kick up a little so a full swing hits as hard as before.
    swingGain: 1.25,
    heightScale: 2.2,       // (old, before 0.6: boots moved 2.2× your hand; kept for old settings only)
    reachGain: 2.2,         // (old, before 0.6; the desktop kick still uses it to match a VR swing)
    shinRadius: 0.048,      // the sock/shin can touch the ball too (like VRFS)
    headRadius: 0.11,       // your head can head the ball
    chestRadius: 0.15,      // (2.0) your chest, shoulders and neck can touch the ball too (chest control)
    powerKickRange: 1.1,    // trigger within this many metres of the ball = power-kick stance
  },

  // ---- Movement (VRFS-style: left stick to run, controllers are your feet) ----
  move: {
    // (2.0) THE SAME FOR EVERYONE: jog 13 km/h, sprint 28 km/h (no player — or setting — is faster than another)
    jogSpeed: 13 / 3.6,   // m/s with the stick pushed fully (13 km/h)
    sprintSpeed: 28 / 3.6,// m/s holding Grip (28 km/h)
    accel: 30,            // m/s² speeding up (instant feel, like VRFS)
    decel: 40,            // m/s² slowing down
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
  return CONFIG.move.sprintSpeed;   // (2.0) everyone sprints at 28 km/h (career Pace = how LONG your sprint lasts)
}

// Is a point inside the goalkeeper's own penalty box (west end)?
export function inOwnBox(x, z) {
  const hx = CONFIG.pitch.length / 2;
  return x < -hx + 16.5 && x > -hx - 1 && Math.abs(z) < 40.32 / 2;
}
