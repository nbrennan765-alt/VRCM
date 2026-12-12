#!/usr/bin/env python3
"""
make_goal_horn.py — builds VRCM's stadium GOAL HORN (run once; result goes in /audio).

No recordings: three brass-like reeds (a major chord, like a big air horn) are made by
adding up harmonics, shaped by a horn-bell filter, with a pneumatic "bwaah" onset,
a little wobble, and the same stadium echo as the crowd sounds.
Pattern: short – short – looong.

  audio/goal_horn.mp3
"""
import os, subprocess, sys, wave
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt

SR = 44100
OUT = sys.argv[1] if len(sys.argv) > 1 else 'audio'
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(11)


def stadium_ir(secs=2.2, t60=1.9):
    n = int(secs * SR)
    t = np.arange(n) / SR
    ir = rng.standard_normal((n, 2)) * np.exp(-6.9 * t / t60)[:, None]
    ir = sosfilt(butter(2, 5000, 'low', fs=SR, output='sos'), ir, axis=0)
    for d, g in [(0.031, 0.5), (0.057, 0.4), (0.089, 0.3), (0.14, 0.25), (0.21, 0.2)]:   # echoes off the stands
        k = int(d * SR); ir[k, 0] += g; ir[k + 53, 1] += g
    ir[0] = [1.0, 1.0]
    return ir / np.abs(ir).sum(axis=0).max() * 6


def reed(f0, n, start_bend=0.94, detune=1.0, seed=0):
    """One reed: band-limited sawtooth with a rising onset pitch and slight wobble."""
    r = np.random.default_rng(seed)
    t = np.arange(n) / SR
    bend = 1 - (1 - start_bend) * np.exp(-t / 0.05)                     # pitch rises into place
    wob = 1 + 0.004 * np.sin(2 * np.pi * 5.3 * t + r.uniform(0, 6)) + 0.002 * np.cumsum(r.standard_normal(n)) / np.sqrt(SR) * 4
    f = f0 * detune * bend * wob
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.zeros(n)
    for k in range(1, 40):
        if f0 * k > 7000: break
        y += np.sin(k * ph + r.uniform(0, 6)) / k ** 0.85
    return y


def blast(secs, chord=(196.0, 246.9, 293.7), seed=0):
    n = int(secs * SR)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    for i, f0 in enumerate(chord):
        for c, det in enumerate((0.998, 1.002)):
            out[:, c] += reed(f0, n, detune=det, seed=seed * 10 + i * 2 + c)
    # horn bell: brassy resonances, no fizz
    for lo, hi, g in [(380, 800, 1.6), (1100, 1900, 0.9)]:
        out += g * sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), out, axis=0)
    out = sosfilt(butter(4, 4200, 'low', fs=SR, output='sos'), out, axis=0)
    out = sosfilt(butter(2, 120, 'high', fs=SR, output='sos'), out, axis=0)
    env = np.minimum(1, t / 0.035) * np.minimum(1, (secs - t) / 0.12)    # fast attack, short release
    env *= 1 + 0.15 * np.exp(-t / 0.08)                                  # the first "bwah" is a touch louder
    out *= env[:, None]
    out = np.tanh(out / np.abs(out).max() * 1.6)                         # slightly overblown, like the real thing
    return out


pattern = [(0.42, 0.16), (0.42, 0.16), (1.7, 0.0)]                    # short – short – looong
parts = []
for i, (on, off) in enumerate(pattern):
    parts.append(blast(on, seed=i))
    parts.append(np.zeros((int(off * SR), 2)))
dry = np.concatenate(parts + [np.zeros((int(2.0 * SR), 2))])           # room for the echo tail
IR = stadium_ir()
wet = np.stack([fftconvolve(dry[:, c], IR[:, c])[:len(dry)] for c in range(2)], axis=1)
wet *= np.abs(dry).max() / (np.abs(wet).max() + 1e-9)
x = dry * 0.62 + wet * 0.5
x -= x.mean(axis=0)
x *= 0.8 / np.abs(x).max()
fade_n = int(0.4 * SR); x[-fade_n:] *= np.linspace(1, 0, fade_n)[:, None]

wav = '/tmp/goal_horn.wav'
pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
with wave.open(wav, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '112k', os.path.join(OUT, 'goal_horn.mp3')], check=True)
print('wrote goal_horn', f'{len(x) / SR:.1f}s')
