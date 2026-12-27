// ============================================================
// rainsound.js — (2.0) a real-sounding rain loop, made once in code (no sound file to download).
// The old rain was a short burst of plain hiss played round and round, which sounded harsh and
// "buzzy". This is 6 seconds of stereo rain that loops with no seam:
//   • a soft, deep wash (rain falling all round the stadium), slowly swelling and easing off
//   • thousands of tiny drops pattering near you, left and right
//   • now and then a bigger, closer drop
// ============================================================

export function makeRainBuffer(ac, secs = 6) {
  const sr = ac.sampleRate, len = Math.floor(sr * secs), fade = Math.floor(sr * 0.6);
  const buf = ac.createBuffer(2, len, sr);
  const L = buf.getChannelData(0), R = buf.getChannelData(1);
  const TAU = Math.PI * 2;
  // 1) the wash: noise shaped into a soft band (deep rumble + gentle "shhh"), a little different in each ear
  const a1 = 1 - Math.exp(-TAU * 500 / sr), a2 = 1 - Math.exp(-TAU * 3200 / sr), a3 = 1 - Math.exp(-TAU * 160 / sr);
  [L, R].forEach((ch, c) => {
    const raw = new Float32Array(len + fade);
    let lo = 0, mid = 0, sub = 0;
    for (let i = 0; i < raw.length; i++) {
      const w = Math.random() * 2 - 1;
      lo += a1 * (w - lo); mid += a2 * (w - mid); sub += a3 * (w - sub);
      raw[i] = 0.55 * (lo - sub) + 0.16 * (mid - lo);   // 160 Hz–500 Hz body + a quieter 500 Hz–3 kHz hiss (nothing sharp)
    }
    for (let i = 0; i < len; i++) ch[i] = raw[i];
    for (let i = 0; i < fade; i++) { const k = i / fade; ch[i] = raw[i] * k + raw[len + i] * (1 - k); }   // seamless loop
    // slow swell (whole cycles, so it loops)
    const p1 = Math.random() * TAU, p2 = Math.random() * TAU;
    for (let i = 0; i < len; i++) { const x = i / len; ch[i] *= 0.82 + 0.12 * Math.sin(TAU * 2 * x + p1 + c) + 0.06 * Math.sin(TAU * 5 * x + p2); }
  });
  // 2) drops: a tiny "tip" — a soft click of noise ringing for a few ms at its own pitch
  const drop = (t0, amp, f, dec, pan) => {
    const n = Math.floor(dec * 5 * sr), gl = amp * Math.sqrt(0.5 * (1 - pan)), gr = amp * Math.sqrt(0.5 * (1 + pan));
    const r = Math.exp(-1 / (dec * sr)), w = TAU * f / sr, c2 = 2 * r * Math.cos(w), r2 = r * r;
    let y1 = 0, y2 = 0, nz = 0;
    const burst = Math.max(2, Math.floor(sr * 0.0006)), an = 1 - Math.exp(-TAU * 2500 / sr);
    for (let j = 0; j < n; j++) {
      const x = j < burst ? (Math.random() * 2 - 1) * (1 - j / burst) : 0;
      const y = x + c2 * y1 - r2 * y2; y2 = y1; y1 = y;
      nz += an * ((j < burst * 3 ? (Math.random() * 2 - 1) * (1 - j / (burst * 3)) : 0) - nz);   // a soft (not crackly) tap
      const s = y * (1 - r) * 2.2 + nz * 0.5;
      const idx = (t0 + j) % len;
      L[idx] += s * gl; R[idx] += s * gr;
    }
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  for (let i = 0, n = Math.floor(secs * 420); i < n; i++)   // far-off patter
    drop(Math.floor(Math.random() * len), 0.04 * Math.pow(Math.random(), 2.2), rnd(1200, 3400), rnd(0.0012, 0.0028), rnd(-0.9, 0.9));
  for (let i = 0, n = Math.floor(secs * 26); i < n; i++)    // closer drops
    drop(Math.floor(Math.random() * len), rnd(0.05, 0.14) * Math.pow(Math.random(), 1.5), rnd(700, 1800), rnd(0.003, 0.007), rnd(-0.8, 0.8));
  // take the sharp top off (a gentle 5 kHz roll-off, run round twice so the loop stays seamless) and the deep rumble under 90 Hz
  const al = 1 - Math.exp(-TAU * 5000 / sr), ah = 1 - Math.exp(-TAU * 90 / sr);
  for (const ch of [L, R]) {
    let y = 0, lo = 0;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < len; i++) {
      y += al * (ch[i] - y); lo += ah * (y - lo);
      if (pass) ch[i] = y - lo; else if (i === len - 1) { /* state carries into the real pass */ }
    }
  }
  // even it out: a steady level, and no spikes
  let e = 0; for (let i = 0; i < len; i++) e += L[i] * L[i] + R[i] * R[i];
  const k = 0.12 / Math.sqrt(e / (2 * len) || 1);
  for (let i = 0; i < len; i++) { L[i] = Math.tanh(L[i] * k * 1.3) / 1.3; R[i] = Math.tanh(R[i] * k * 1.3) / 1.3; }
  return buf;
}
