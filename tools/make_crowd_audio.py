#!/usr/bin/env python3
"""
make_crowd_audio.py — builds VRCM's crowd sounds (run once; the results go in /audio).

Every sound is made here from scratch with the free espeak-ng speech synthesiser:
dozens of different "people" (voices, pitches, speeds, a few whispered/shouty) say the
same words slightly out of time, spread left/right, then a big stadium echo is added.
Lots of voices together hide the robotic sound of any single one.

  audio/crowd_loop.mp3     — background chatter (seamless 14 s loop)
  audio/cheer.mp3          — goal roar ("Yeah!" / "Goal!")
  audio/lads.mp3           — "Come on lads!" chant
  audio/chant_<club>.mp3   — each club's name chanted twice
"""
import os, random, subprocess, sys, tempfile, wave
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt

SR = 44100
OUT = sys.argv[1] if len(sys.argv) > 1 else 'audio'
os.makedirs(OUT, exist_ok=True)
VOICES = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'Alex', 'Andy', 'Denis', 'Gene', 'Hugo', 'Lee', 'Mike',
          'adam', 'benjamin', 'caleb', 'david', 'ed', 'edward', 'john', 'max', 'norbert', 'paul', 'rob', 'robert',
          'travis', 'victor', 'zac', 'f1', 'f2', 'f3', 'f4', 'linda', 'steph']
ACCENTS = ['en-gb', 'en-gb-x-gbclan', 'en-gb-x-gbcwmd', 'en-gb-scotland', 'en-gb-x-rp', 'en-us']
TMP = tempfile.mkdtemp()


def say(text, voice, accent, pitch, speed, amp=180, gap=0):
    f = os.path.join(TMP, f'{random.random():.12f}.wav')
    subprocess.run(['espeak-ng', '-v', f'{accent}+{voice}', '-p', str(pitch), '-s', str(speed), '-a', str(amp),
                    '-g', str(gap), '-w', f, text], check=True, capture_output=True)
    with wave.open(f) as w:
        sr, x = w.getframerate(), np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    os.remove(f)
    n = int(len(x) * SR / sr)
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)


def shout_voice(text, shout=True):
    """one fan: random voice/accent; chanting = higher pitch, a bit slow, loud"""
    v, a = random.choice(VOICES), random.choice(ACCENTS)
    if shout:
        return say(text, v, a, random.randint(55, 90), random.randint(115, 150), amp=200)
    return say(text, v, a, random.randint(25, 70), random.randint(150, 200), amp=random.randint(60, 140))


def place(buf_l, buf_r, x, start, gain, pan):
    n = len(buf_l)
    gl, gr = np.cos(pan * np.pi / 2) * gain, np.sin(pan * np.pi / 2) * gain
    idx = (np.arange(len(x)) + start) % n            # wraps round (for loops)
    np.add.at(buf_l, idx, x * gl)
    np.add.at(buf_r, idx, x * gr)


def stadium(l, r, decay=1.8, wet=0.45, lp=3800, hp=120):
    """big open stadium: bright early echoes + long soft tail; tame espeak's buzz"""
    n = int(SR * decay)
    t = np.arange(n) / SR
    rng = np.random.default_rng(7)
    irl = rng.standard_normal(n) * np.exp(-t * 6.9 / decay)
    irr = rng.standard_normal(n) * np.exp(-t * 6.9 / decay)
    for d, g in [(0.031, 0.7), (0.057, 0.5), (0.089, 0.4), (0.143, 0.3)]:
        k = int(d * SR); irl[k] += g; irr[k + 7] += g
    irl[:int(0.012 * SR)] = 0; irr[:int(0.012 * SR)] = 0
    irl /= np.abs(irl).sum() ** 0.5; irr /= np.abs(irr).sum() ** 0.5
    sos = butter(2, [hp, lp], btype='band', fs=SR, output='sos')
    l, r = sosfilt(sos, l), sosfilt(sos, r)
    wl = fftconvolve(l, irl)[:len(l) + n]
    wr = fftconvolve(r, irr)[:len(r) + n]
    L = np.zeros(len(wl)); R = np.zeros(len(wr))
    L[:len(l)] += l * (1 - wet); R[:len(r)] += r * (1 - wet)
    L += wl * wet * 0.35; R += wr * wet * 0.35
    return L, R


def noise_bed(n, lo=250, hi=2500, level=0.15, seed=1):
    """the 'hhhhh' of thousands of far-away people under the voices"""
    rng = np.random.default_rng(seed)
    sos = butter(2, [lo, hi], btype='band', fs=SR, output='sos')
    return sosfilt(sos, rng.standard_normal(n)) * level, sosfilt(sos, rng.standard_normal(n)) * level


def save(name, L, R, peak=0.9, fade_in=0.0, fade_out=0.0):
    m = max(np.abs(L).max(), np.abs(R).max(), 1e-6)
    L, R = L / m * peak, R / m * peak
    if fade_in:
        k = int(fade_in * SR); L[:k] *= np.linspace(0, 1, k); R[:k] *= np.linspace(0, 1, k)
    if fade_out:
        k = int(fade_out * SR); L[-k:] *= np.linspace(1, 0, k); R[-k:] *= np.linspace(1, 0, k)
    pcm = (np.stack([L, R], 1) * 32767).astype(np.int16)
    wav = os.path.join(TMP, name + '.wav')
    with wave.open(wav, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    out = os.path.join(OUT, name + '.mp3')   # MP3 plays in every browser (Quest, iPhone, PC)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-c:a', 'libmp3lame', '-b:a', '96k', out], check=True)
    print('wrote', out, f'{os.path.getsize(out) // 1024} KB')


def chant(name, text, voices=34, reps=2, beat=None):
    """a section of fans chanting 'text' together, slightly out of sync"""
    parts = [shout_voice(text) for _ in range(voices)]
    length = max(len(p) for p in parts)
    beat = beat or length / SR + 0.35
    n = int(SR * (beat * reps + 2.2))
    L = np.zeros(n); R = np.zeros(n)
    for k in range(reps):
        for p in parts:
            start = int((0.15 + k * beat + random.gauss(0, 0.045)) * SR)
            place(L, R, p, max(0, start), random.uniform(0.5, 1.0), random.random())
    nl, nr = noise_bed(n, level=0.02)
    L += nl; R += nr
    L, R = stadium(L, R)
    save(name, L, R, fade_out=0.6)


CLUBS = CLUBS_LATE = {
    'mred': 'Manchester Red', 'mblue': 'Manchester Blue', 'mersa': 'Mersey Athletic', 'nlon': 'North London',
    'wlon': 'West London', 'lhot': 'London Hotspur', 'newc': 'Newcastle', 'bvil': 'Villa',
    'meru': 'Mersey United', 'elon': 'East London', 'brig': 'Brighton', 'slon': 'South London',
    'nott': 'Nottingham', 'leic': 'Leicester', 'wolv': 'Wolves', 'bour': 'Bournemouth',
    'fulh': 'Fulham', 'bren': 'Brentford', 'sund': 'Sunderland', 'burn': 'Burnley',
    # Championship
    'leed': 'Leeds City', 'shef': 'Sheffield', 'midd': 'Middlesbrough', 'norw': 'Norwich', 'cove': 'Coventry',
    'wbro': 'West Brom', 'blac': 'Blackburn', 'watf': 'Watford', 'mill': 'Millwall', 'derb': 'Derby',
    'swan': 'Swansea', 'stok': 'Stoke', 'port': 'Portsmouth', 'hull': 'Hull', 'qpar': 'Queens Park',
    'pres': 'Preston', 'bris': 'Bristol', 'oxfo': 'Oxford', 'wrex': 'Wrexham', 'char': 'Charlton',
}
ONLY = sys.argv[3:] if len(sys.argv) > 2 and sys.argv[2] == 'chants-only' else None
random.seed(11)
if ONLY:
    for cid in ONLY:
        chant('chant_' + cid, CLUBS_LATE[cid] + '!', voices=30, reps=2)
    sys.exit(0)
# ---- background chatter: lots of people talking at once (seamless loop) ----
PHRASES = ['come on', 'pass it', 'get forward', 'what was that', 'unbelievable', 'he has to score that', 'shoot',
           'come on ref', 'offside', 'go on son', 'brilliant', 'keep it', 'man on', 'that is a foul', 'hold it up',
           'great ball', 'oh no', 'push up', 'get in there', 'close him down', 'cross it', 'well played', 'nearly',
           'what a save', 'square it', 'run', 'get it wide', 'switch it', 'have a go', 'lovely']
LOOP = 14.0
n = int(SR * LOOP)
L = np.zeros(n); R = np.zeros(n)
for i in range(150):
    x = shout_voice(random.choice(PHRASES), shout=random.random() < 0.15)
    place(L, R, x, random.randint(0, n - 1), random.uniform(0.15, 0.6) * (0.5 if i % 3 else 1), random.random())
nl, nr = noise_bed(n, level=0.06)
L += nl; R += nr
L2, R2 = stadium(L, R, wet=0.6, lp=2600)
# fold the echo tail back to the start so the loop is seamless
tail = len(L2) - n
L2[:tail] += L2[n:]; R2[:tail] += R2[n:]
save('crowd_loop', L2[:n], R2[:n], peak=0.8)

# ---- goal roar ----
n = int(SR * 5.0)
L = np.zeros(n); R = np.zeros(n)
for i in range(70):
    word = random.choice(['yeah', 'yes', 'goal', 'yeeeah', 'get in'])
    x = say(word, random.choice(VOICES), random.choice(ACCENTS), random.randint(65, 99), random.randint(70, 110), amp=200)
    place(L, R, x, int(random.uniform(0.02, 0.5) * SR), random.uniform(0.4, 1.0), random.random())
    if random.random() < 0.5:   # many keep shouting
        place(L, R, x, int(random.uniform(0.7, 2.2) * SR), random.uniform(0.3, 0.7), random.random())
t = np.arange(n) / SR
env = np.minimum(1, t * 6) * np.exp(-np.maximum(0, t - 1.2) * 0.9)
nl, nr = noise_bed(n, lo=300, hi=3200, level=0.5, seed=3)
L += nl * env; R += nr * env
L, R = stadium(L, R, wet=0.5)
save('cheer', L, R, fade_out=1.0)

# ---- "come on lads" ----
chant('lads', 'come on lads', voices=36, reps=2)

# ---- every club's name ----
for cid, name in CLUBS.items():
    chant('chant_' + cid, name + '!', voices=30, reps=2)
print('done')
