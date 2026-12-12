// ============================================================
// crowd.js — a stadium crowd made from scratch (no audio files).
// Lots of "voices": each one is a buzzing vocal tone shaped by
// vowel resonances, switching on and off in syllables, so the
// result sounds like thousands of people talking and chanting
// in a big echoey stadium (not wind).
//   makeCrowdBuffer(ac)  → looping murmur (stereo)
//   makeCheerBuffer(ac)  → a big "YEAAAH" roar for goals
// ============================================================

// vowel formants (Hz): a, e, i, o, u, and a relaxed "uh"
const VOWELS = [[730, 1090], [530, 1840], [300, 2250], [570, 840], [320, 920], [600, 1200]];

// tiny 2-pole band-pass filter
function bandpass(sr, f, q) {
  const w = 2 * Math.PI * f / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al;
  return { b0: al / a0, b2: -al / a0, a1: -2 * Math.cos(w) / a0, a2: (1 - al) / a0, x1: 0, x2: 0, y1: 0, y2: 0 };
}
function run(bp, x) {
  const y = bp.b0 * x + bp.b2 * bp.x2 - bp.a1 * bp.y1 - bp.a2 * bp.y2;
  bp.x2 = bp.x1; bp.x1 = x; bp.y2 = bp.y1; bp.y1 = y;
  return y;
}

// One voice added into the stereo buffers L/R.
function addVoice(L, R, sr, { loud = 1, f0Lo = 95, f0Hi = 240, sylLo = 0.1, sylHi = 0.32, gapLo = 0.04, gapHi = 0.5, sustain = false, rise = 0 }) {
  const n = L.length;
  let f0 = f0Lo + Math.random() * (f0Hi - f0Lo), ph = Math.random();
  const pan = Math.random(), gl = Math.cos(pan * Math.PI / 2), gr = Math.sin(pan * Math.PI / 2);
  const amp = loud * (0.35 + Math.random() * 0.65);
  let i = Math.floor(Math.random() * sr * 0.4);
  while (i < n) {
    const syl = Math.floor(sr * (sustain ? 0.8 + Math.random() * 1.6 : sylLo + Math.random() * (sylHi - sylLo)));
    const [F1, F2] = VOWELS[Math.floor(Math.random() * VOWELS.length)];
    const bp1 = bandpass(sr, F1 * (0.9 + Math.random() * 0.2), 5), bp2 = bandpass(sr, F2 * (0.9 + Math.random() * 0.2), 7);
    const fStart = f0 * (0.9 + Math.random() * 0.2), fEnd = fStart * (1 + rise + (Math.random() - 0.5) * 0.15);
    const a = amp * (0.5 + Math.random() * 0.5);
    for (let k = 0; k < syl && i + k < n; k++) {
      const t = k / syl;
      const env = Math.min(1, t * 12) * Math.min(1, (1 - t) * 6) * a; // quick attack, soft release
      const f = fStart + (fEnd - fStart) * t;
      ph += f / sr; if (ph > 1) ph -= 1;
      const src = (ph * 2 - 1) * 0.7 + (Math.random() * 2 - 1) * 0.35; // buzzy vocal tone + breath
      const v = (run(bp1, src) + 0.6 * run(bp2, src)) * env;
      // wrap round so the loop is seamless
      const j = (i + k) % n;
      L[j] += v * gl; R[j] += v * gr;
    }
    i += syl + Math.floor(sr * (gapLo + Math.random() * (gapHi - gapLo)));
    f0 *= 0.97 + Math.random() * 0.06;
  }
}

// a stadium echo: a few delayed, softened copies
function echo(L, R, sr) {
  const taps = [[0.043, 0.35], [0.079, 0.28], [0.131, 0.22], [0.197, 0.16], [0.29, 0.1]];
  const n = L.length, oL = Float32Array.from(L), oR = Float32Array.from(R);
  for (const [d, g] of taps) {
    const s = Math.floor(d * sr);
    for (let i = 0; i < n; i++) { const j = (i + s) % n; L[j] += oR[i] * g; R[j] += oL[i] * g; }
  }
}

function normalise(L, R, peak) {
  let m = 1e-6;
  for (let i = 0; i < L.length; i++) m = Math.max(m, Math.abs(L[i]), Math.abs(R[i]));
  const k = peak / m;
  for (let i = 0; i < L.length; i++) { L[i] *= k; R[i] *= k; }
}

export function makeCrowdBuffer(ac, seconds = 6, voices = 70) {
  const sr = ac.sampleRate, n = Math.floor(sr * seconds);
  const buf = ac.createBuffer(2, n, sr), L = buf.getChannelData(0), R = buf.getChannelData(1);
  for (let v = 0; v < voices; v++) addVoice(L, R, sr, { loud: v < 8 ? 1.3 : 1 });
  // a few long "ooooh" / chant-like notes from groups of fans
  for (let v = 0; v < 10; v++) addVoice(L, R, sr, { loud: 0.6, sustain: true, f0Lo: 110, f0Hi: 180, gapLo: 0.5, gapHi: 2.5 });
  echo(L, R, sr);
  normalise(L, R, 0.9);
  return buf;
}

export function makeCheerBuffer(ac, seconds = 3.5, voices = 90) {
  const sr = ac.sampleRate, n = Math.floor(sr * seconds);
  const buf = ac.createBuffer(2, n, sr), L = buf.getChannelData(0), R = buf.getChannelData(1);
  for (let v = 0; v < voices; v++) addVoice(L, R, sr, { loud: 1, sustain: true, f0Lo: 160, f0Hi: 320, gapLo: 0, gapHi: 0.3, rise: 0.12 });
  // fade the whole roar in fast and out slowly (no wrap-round for a one-shot)
  for (let i = 0; i < n; i++) { const t = i / n, e = Math.min(1, t * 10) * Math.pow(1 - t, 1.3); L[i] *= e; R[i] *= e; }
  echo(L, R, sr);
  normalise(L, R, 0.95);
  return buf;
}
