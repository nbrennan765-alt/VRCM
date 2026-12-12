#!/usr/bin/env python3
"""
make_crowd_audio.py — builds VRCM's crowd sounds (run once; results go in /audio).

No speech synthesiser and no recordings: tools/crowd.c makes hundreds of separate
"people" (each a voice buzz + breath shaped into vowels, with its own pitch, loudness,
distance and timing). This script adds crowd clapping, a drum, a stadium echo, and
saves MP3s:

  audio/crowd_loop.mp3  — background murmur (seamless 20 s loop)
  audio/cheer.mp3       — goal roar
  audio/chant_1.mp3     — wordless sung chant ("oh-oh-oh"), with claps
  audio/chant_2.mp3     — a second sung chant, with claps
  audio/chant_3.mp3     — clap-clap-clapclapclap rhythm with a drum

Build crowd.c first:  gcc -O3 -march=native -ffast-math -o /tmp/crowd tools/crowd.c -lm
"""
import os, subprocess, sys
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt

SR = 44100
OUT = sys.argv[1] if len(sys.argv) > 1 else 'audio'
CROWD = os.environ.get('CROWD_BIN', '/tmp/crowd')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)


def voices(mode, secs, seed=1):
    raw = subprocess.run([CROWD, mode, str(secs), str(seed)], check=True, capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()
    return sosfilt(butter(2, 110, 'high', fs=SR, output='sos'), x, axis=0)   # no rumble


def stadium_ir(secs=1.8, t60=1.5):
    n = int(secs * SR)
    t = np.arange(n) / SR
    env = np.exp(-6.9 * t / t60)
    ir = rng.standard_normal((n, 2)) * env[:, None]
    ir = sosfilt(butter(2, 6000, 'low', fs=SR, output='sos'), ir, axis=0)       # air soaks up the highs
    for d, g in [(0.023, 0.5), (0.041, 0.35), (0.067, 0.3), (0.093, 0.22)]:      # early echoes off the stands
        k = int(d * SR); ir[k, 0] += g; ir[k + 37, 1] += g
    ir[0] = [1.0, 1.0]
    return ir / np.abs(ir).sum(axis=0).max() * 6


IR = stadium_ir()


def reverb(x, wet=0.55):
    y = np.stack([fftconvolve(x[:, c], IR[:, c])[:len(x)] for c in range(2)], axis=1)
    y *= np.abs(x).max() / (np.abs(y).max() + 1e-9)
    return x * (1 - wet) + y * wet


def claps(times, n_people=260, secs=None, loud=1.0):
    """crowd clapping: each beat = hundreds of people clapping slightly out of time"""
    secs = secs or (max(times) + 1)
    out = np.zeros((int(secs * SR), 2), np.float32)
    burst_len = int(0.03 * SR)
    for t in times:
        for _ in range(n_people):
            s = int((t + rng.normal(0, 0.022)) * SR)
            if s < 0 or s + burst_len >= len(out): continue
            b = rng.standard_normal(burst_len) * np.exp(-np.arange(burst_len) / (SR * rng.uniform(0.004, 0.012)))
            pan, g = rng.random(), rng.uniform(0.2, 1) * loud
            out[s:s + burst_len, 0] += b * g * (1 - pan); out[s:s + burst_len, 1] += b * g * pan
    return sosfilt(butter(2, [700, 5000], 'band', fs=SR, output='sos'), out, axis=0)


def drum(times, secs):
    out = np.zeros((int(secs * SR), 2), np.float32)
    n = int(0.45 * SR); t = np.arange(n) / SR
    hit = np.sin(2 * np.pi * (55 + 60 * np.exp(-t * 30)) * t) * np.exp(-t * 7)
    for tt in times:
        s = int(tt * SR)
        if s + n < len(out): out[s:s + n] += hit[:, None] * 0.9
    return out


def presence(x, amount=2.0, f=700):
    """lift the voice range (vowels and consonants) above the low hum, so it sounds like people, not wind"""
    return x + amount * sosfilt(butter(1, f, 'high', fs=SR, output='sos'), x, axis=0)


def norm(x, peak=0.7):
    x = x - x.mean(axis=0)
    return x * (peak / (np.abs(x).max() + 1e-9))


def fade(x, a=0.05, b=0.3):
    n = len(x); x = x.copy()
    x[:int(a * SR)] *= np.linspace(0, 1, int(a * SR))[:, None]
    x[n - int(b * SR):] *= np.linspace(1, 0, int(b * SR))[:, None]
    return x


def save(name, x):
    wav = f'/tmp/{name}.wav'
    import wave
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    with wave.open(wav, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '96k', os.path.join(OUT, name + '.mp3')], check=True)
    print('wrote', name, f'{len(x) / SR:.1f}s')


# 1) background murmur: 22 s rendered, the last 2 s cross-faded into the start → seamless 20 s loop
m = presence(voices('murmur', 22, 1), 3.0)
air = sosfilt(butter(2, [150, 1800], 'band', fs=SR, output='sos'), rng.standard_normal(m.shape), axis=0) * np.abs(m).mean() * 0.35
m = reverb(m + air, 0.45)
L, X = 20 * SR, 2 * SR
loop = m[:L].copy()
w = np.linspace(0, 1, X)[:, None]
loop[:X] = loop[:X] * w + m[L:L + X] * (1 - w)
save('crowd_loop', norm(loop, 0.6))

# 2) goal roar
c = presence(voices('cheer', 6.5, 2), 1.2)
c = c + claps(np.arange(1.2, 6.0, 0.11) + rng.normal(0, 0.03, 44), 60, 6.5, 0.6)  # applause joins in
save('cheer', fade(norm(reverb(c, 0.5), 0.85)))

# 3) two sung chants with claps on the beat
for k, (seed, beat) in enumerate([(2, 0.32), (1, 0.36)], 1):
    v = presence(voices('chant', 9, seed), 1.5)
    secs = len(v) / SR
    v = v + claps(list(np.arange(0.0, secs - 0.5, beat * 2)), 220, secs, 0.9)
    save(f'chant_{k}', fade(norm(reverb(v, 0.55), 0.75), 0.05, 0.8))

# 4) clap rhythm: clap clap · clap clap clap · (x4), with a drum, building up
secs = 9.0
pattern = [0, 0.5, 1.25, 1.5, 1.75]
times = [bar * 2.2 + p for bar in range(4) for p in pattern]
x = claps(times, 300, secs, 1.0) + drum([t for t in times], secs) * 0.6
x = x + voices('murmur', secs, 5) * 0.4
save('chant_3', fade(norm(reverb(x, 0.45), 0.75), 0.05, 0.8))
