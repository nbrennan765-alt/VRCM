#!/usr/bin/env python3
"""
make_boo.py — the AWAY FANS' groan / "boooo" when the home team scores (run once; goes in /audio).

No recordings: ~60 voices (mostly low male voices, some higher) each make an "ooo" — a glottal
pulse train with its own pitch, wobble and start time, sliding down in pitch like a real groan —
all shaped by the "oo" vowel formants, then the same stadium echo as the crowd sounds.

  audio/boo.mp3
"""
import os, subprocess, sys, wave
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt

SR = 44100
OUT = sys.argv[1] if len(sys.argv) > 1 else 'audio'
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(23)
DUR = 3.6
n = int(DUR * SR)
t = np.arange(n) / SR


def stadium_ir(secs=2.2, t60=1.9):
    m = int(secs * SR)
    tt = np.arange(m) / SR
    ir = rng.standard_normal((m, 2)) * np.exp(-6.9 * tt / t60)[:, None]
    ir = sosfilt(butter(2, 5000, 'low', fs=SR, output='sos'), ir, axis=0)
    for d, g in [(0.031, 0.5), (0.057, 0.4), (0.089, 0.3), (0.14, 0.25), (0.21, 0.2)]:
        k = int(d * SR); ir[k, 0] += g; ir[k + 53, 1] += g
    ir[0] = [1.0, 1.0]
    return ir / np.abs(ir).sum(axis=0).max() * 6


src = np.zeros((n, 2))
for v in range(60):
    female = rng.random() < 0.2
    f0 = rng.uniform(175, 240) if female else rng.uniform(88, 150)
    start = rng.uniform(0.0, 0.55)
    length = rng.uniform(2.0, 3.0)
    # the groan: a little rise at the start, then sliding down ~15 %
    u = np.clip((t - start) / length, 0, 1)
    glide = 1 + 0.04 * np.sin(np.pi * np.minimum(u * 3, 1)) - 0.16 * u
    wob = 1 + 0.012 * np.sin(2 * np.pi * rng.uniform(4.5, 6.5) * t + rng.uniform(0, 6)) + 0.006 * rng.standard_normal(n).cumsum() / np.sqrt(SR) * 3
    f = f0 * glide * wob
    ph = np.cumsum(f) / SR + rng.uniform(0, 1)
    frac = ph % 1.0
    pulse = (frac < 0.4) * np.sin(np.pi * frac / 0.4) ** 2 - 0.4 * (frac >= 0.4) * np.exp(-(frac - 0.4) * 12)   # glottal-ish pulse
    pulse -= pulse.mean()
    breath = rng.standard_normal(n) * 0.08
    env = np.clip((t - start) / 0.35, 0, 1) * np.clip((start + length - t) / 0.7, 0, 1)
    env *= rng.uniform(0.5, 1.0)
    pan = rng.uniform(0.25, 0.75)
    sig = (pulse + breath) * env
    src[:, 0] += sig * (1 - pan); src[:, 1] += sig * pan

# "oo" vowel: strong low formant, weaker upper ones
out = np.zeros_like(src)
for lo, hi, g in [(250, 420, 1.0), (650, 950, 0.45), (2100, 2500, 0.12)]:
    out += g * sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), src, axis=0)
out = sosfilt(butter(2, 70, 'high', fs=SR, output='sos'), out, axis=0)
IR = stadium_ir()
wet = np.stack([fftconvolve(out[:, c], IR[:, c])[:n] for c in range(2)], axis=1)
wet *= np.abs(out).max() / (np.abs(wet).max() + 1e-9)
x = out * 0.55 + wet * 0.6
x -= x.mean(axis=0)
x *= 0.7 / np.abs(x).max()
fade = int(0.5 * SR); x[-fade:] *= np.linspace(1, 0, fade)[:, None]

wav = '/tmp/boo.wav'
with wave.open(wav, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '96k', os.path.join(OUT, 'boo.mp3')], check=True)
print('wrote boo', f'{DUR:.1f}s')
