// crowd.c — VRCM crowd voices, synthesised from scratch (no speech, no recordings).
// Hundreds of "people": each one is a glottal buzz + breath, shaped into vowels by
// three formant resonators, with their own pitch, loudness, distance and timing.
// Modes:  murmur <secs> | cheer <secs> | chant <secs> <seed>     → float32 stereo raw on stdout
// Build:  gcc -O3 -march=native -ffast-math -o crowd crowd.c -lm
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define SR 44100
#define TAU 6.283185307f
static unsigned long long rs = 88172645463325252ULL;
static inline float frand(void) { rs ^= rs << 13; rs ^= rs >> 7; rs ^= rs << 17; return (rs >> 11) * (1.0 / 9007199254740992.0); }
static inline float nrand(void) { return frand() * 2.f - 1.f; }
// vowel formants (adult male): a e i o u ae uh  (F1 F2 F3)
static const float VF[7][3] = {{730,1090,2440},{530,1840,2480},{300,2250,3000},{570,840,2410},{320,870,2240},{660,1720,2410},{520,1190,2390}};
typedef struct { float b0, a1, a2, z1, z2; } Reso;           // 2-pole resonator
static inline void reso_set(Reso *r, float f, float bw) { float R = expf(-M_PI * bw / SR); r->a1 = 2 * R * cosf(TAU * f / SR); r->a2 = -R * R; r->b0 = 1 - R; }
static inline float reso_run(Reso *r, float x) { float y = r->b0 * x + r->a1 * r->z1 + r->a2 * r->z2; r->z2 = r->z1; r->z1 = y; return y; }
typedef struct {
  float f0, fs, phase, lp, lp2, gain, pan, cut, breath, prev, cons, consG, consLen, nprev, clp;
  float F[3], Ft[3];                // current / target formants
  Reso R[3];
  float env, envT, att, rel;        // amplitude envelope
  float t, next, pitchMul, pitchT;  // syllable clock
  int vowel, female;
} Voice;

static void vowel_target(Voice *v, int k) { float s = v->female ? 1.17f : 1.f; for (int i = 0; i < 3; i++) v->Ft[i] = VF[k][i] * s * (0.94f + 0.12f * frand()); v->vowel = k; }

static void voice_init(Voice *v, float shout) {
  memset(v, 0, sizeof *v);
  v->female = frand() < 0.22f;
  float base = v->female ? 190 + 70 * frand() : 92 + 60 * frand();
  v->f0 = base * (1 + shout * (0.9f + 0.6f * frand()));      // shouting raises pitch a lot
  v->fs = v->f0;
  float dist = 0.15f + frand();                                // near … far
  v->gain = 1.f / (dist * dist + 0.3f) * 0.5f;
  v->cut = 3000 + 6000 / (1 + dist * 2);                        // far voices sound duller
  v->pan = frand();
  v->breath = 0.06f + 0.12f * frand() + shout * 0.15f;
  vowel_target(v, (int)(frand() * 7)); for (int i = 0; i < 3; i++) v->F[i] = v->Ft[i];
  v->att = 0.02f; v->rel = 0.08f; v->pitchMul = 1; v->pitchT = 1;
  v->next = frand() * 0.8f;
}

// one sample of a voice (buzz + breath → formants → lowpass)
static inline float voice_tick(Voice *v, float jitter) {
  float f = v->fs * v->pitchMul * (1 + 0.006f * nrand() * jitter);
  v->phase += f / SR; if (v->phase >= 1) v->phase -= 1;
  float p = v->phase;
  float glot = p < 0.6f ? 0.5f * (1 - cosf(TAU * p / 1.2f)) : 1 - (p - 0.6f) / 0.4f;   // Rosenberg-ish pulse
  // the vocal tract is driven by the CHANGE in airflow (glottal derivative): brighter, more voice-like
  float d = (glot - v->prev) * 8.f; v->prev = glot;
  float src = d + v->breath * 2.5f * nrand() * (0.6f + 0.4f * (p < 0.5f));
  float y = reso_run(&v->R[0], src) + 0.8f * reso_run(&v->R[1], src) + 0.5f * reso_run(&v->R[2], src);
  float a = expf(-TAU * v->cut / SR);
  v->lp = v->lp * a + y * (1 - a); v->lp2 = v->lp2 * a + v->lp * (1 - a);
  float out = v->lp2 * v->env;
  if (v->cons > 0) {                                        // consonant: a short hiss / click (s, t, k, ch…)
    float nz = nrand(), hp = nz - v->nprev; v->nprev = nz;
    v->clp = v->clp * 0.55f + hp * 0.45f;
    out += v->clp * v->consG * (v->cons / v->consLen);
    v->cons -= 1;
  }
  return out * v->gain;
}
static inline void voice_glide(Voice *v, float k) {           // every 32 samples: formants glide, filters retuned
  for (int i = 0; i < 3; i++) v->F[i] += (v->Ft[i] - v->F[i]) * k;
  reso_set(&v->R[0], v->F[0], 90); reso_set(&v->R[1], v->F[1], 110); reso_set(&v->R[2], v->F[2], 160);
}

static void write_out(float *L, float *R, int n) {
  float *buf = malloc(sizeof(float) * 2 * n);
  for (int i = 0; i < n; i++) { buf[2 * i] = L[i]; buf[2 * i + 1] = R[i]; }
  fwrite(buf, sizeof(float), 2 * n, stdout); free(buf);
}

// --- background murmur: lots of people chatting, cheering a bit, shouting now and then ---
static void murmur(float secs) {
  int n = secs * SR, NV = 420;
  float *L = calloc(n, 4), *R = calloc(n, 4);
  Voice *V = malloc(sizeof(Voice) * NV);
  for (int k = 0; k < NV; k++) voice_init(&V[k], frand() < 0.08f ? 0.4f : 0.f);
  for (int k = 0; k < NV; k++) {
    Voice *v = &V[k]; int talking = frand() < 0.6f; float envTarget = 0;
    for (int i = 0; i < n; i++) {
      if ((i & 31) == 0) {
        float dt = 32.f / SR; v->t += dt;
        if (v->t >= v->next) {                                 // next syllable (or a pause)
          v->t = 0;
          if (talking) {
            if (frand() < 0.12f) { talking = 0; v->next = 0.4f + 1.6f * frand(); envTarget = 0; }
            else {
              v->next = 0.11f + 0.2f * frand(); vowel_target(v, (int)(frand() * 7)); envTarget = 0.5f + 0.5f * frand(); v->pitchT = 0.9f + 0.25f * frand();
              if (frand() < 0.6f) { v->consLen = v->cons = SR * (0.02f + 0.05f * frand()); v->consG = 0.25f + 0.35f * frand(); }
            }
          } else { talking = 1; v->next = 0.05f; }
        }
        // syllable shape: up quickly, fade toward the end
        float ph = v->next > 0 ? v->t / v->next : 1, shape = talking ? (ph < 0.25f ? ph / 0.25f : 1 - 0.6f * (ph - 0.25f) / 0.75f) : 0;
        float tgt = envTarget * shape;
        v->env += (tgt - v->env) * (tgt > v->env ? 0.35f : 0.12f);
        v->pitchMul += (v->pitchT - v->pitchMul) * 0.05f;
        voice_glide(v, 0.25f);
      }
      float s = voice_tick(v, 1);
      L[i] += s * (1 - v->pan); R[i] += s * v->pan;
    }
  }
  write_out(L, R, n);
}

// --- goal roar: everyone shouts "YEAAH" at once, then it slowly settles ---
static void cheer(float secs) {
  int n = secs * SR, NV = 380;
  float *L = calloc(n, 4), *R = calloc(n, 4);
  Voice *V = malloc(sizeof(Voice) * NV);
  for (int k = 0; k < NV; k++) {
    Voice *v = &V[k]; voice_init(v, 0.7f + 0.6f * frand());
    float start = 0.05f + 0.45f * frand() * frand(), dur = 1.6f + 2.8f * frand();
    int vw = frand() < 0.5f ? 0 : (frand() < 0.5f ? 5 : 1);  // aah / yeah / eh
    vowel_target(v, vw); for (int i = 0; i < 3; i++) v->F[i] = VF[2][i];   // "y" glide from ee → ah
    float breathT = 0.5f + 1.2f * frand(), pitchDrift = -0.12f - 0.15f * frand();
    for (int i = 0; i < n; i++) {
      float t = (float)i / SR - start;
      if ((i & 31) == 0) {
        float e = 0;
        if (t > 0) {
          e = t < 0.12f ? t / 0.12f : 1;
          if (t > dur) e *= expf(-(t - dur) * 2.2f);
          float bt = fmodf(t, dur * 0.5f + breathT);          // breaths: some people shout twice
          if (t > 0.6f && bt < 0.18f) e *= bt / 0.18f;
        }
        v->env += (e - v->env) * 0.3f;
        v->pitchMul = 1 + pitchDrift * fminf(1, fmaxf(0, t) / (dur + 1)) + 0.03f * sinf(t * (5 + k % 3));
        voice_glide(v, 0.12f);
      }
      float s = voice_tick(v, 2.5f) * 1.2f;
      L[i] += s * (1 - v->pan); R[i] += s * v->pan;
    }
  }
  write_out(L, R, n);
}

// --- a wordless sung chant ("oh-oh-oh"): an original little tune, everyone a bit out of time ---
static void chant(float secs, int seed) {
  int n = secs * SR, NV = 340;
  float *L = calloc(n, 4), *R = calloc(n, 4);
  // two original tunes: semitones from the key note, and beats
  static const float T1[][2] = {{0,1},{0,1},{4,1},{7,2},{4,1},{5,1},{4,1},{2,1},{0,3},{-1,1},{0,1},{0,1},{4,1},{7,2},{9,1},{7,1},{5,1},{4,1},{2,4}};
  static const float T2[][2] = {{7,1.5},{7,0.5},{5,1},{4,1},{2,2},{4,1},{5,1},{7,2},{7,1.5},{7,0.5},{9,1},{7,1},{5,2},{4,2},{2,4}};
  const float (*T)[2] = seed % 2 ? T2 : T1; int TN = seed % 2 ? 15 : 19;
  float beat = seed % 2 ? 0.36f : 0.32f, key = 125 * powf(2, (seed % 3 - 1) / 12.f);
  Voice *V = malloc(sizeof(Voice) * NV);
  for (int k = 0; k < NV; k++) {
    Voice *v = &V[k]; voice_init(v, 0.25f);
    float lag = 0.07f * nrand() + 0.04f, cents = 1 + 0.018f * nrand();
    float oct = v->female ? 2.f : (frand() < 0.15f ? 0.5f : 1.f);
    float join = frand() < 0.75f ? 0 : beat * 8 * frand();     // some people join in late
    for (int i = 0; i < n; i++) {
      if ((i & 31) == 0) {
        float t = (float)i / SR - lag, e = 0, tt = 0; int note = -1;
        float total = 0; for (int q = 0; q < TN; q++) total += T[q][1] * beat;
        float tm = fmodf(fmaxf(t, 0), total + beat * 2);
        for (int q = 0; q < TN; q++) { float d = T[q][1] * beat; if (tm < tt + d) { note = q; break; } tt += d; }
        if (note >= 0 && t > join) {
          float d = T[note][1] * beat, ph = (tm - tt) / d;
          e = ph < 0.08f ? ph / 0.08f : ph > 0.85f ? (1 - ph) / 0.15f * 0.7f + 0.3f : 1;
          v->fs = key * oct * cents * powf(2, T[note][0] / 12.f);
          vowel_target(v, note % 3 == 2 ? 6 : 3);                // "oh … uh … oh"
        }
        v->env += (e * 0.9f - v->env) * 0.25f;
        v->pitchMul = 1 + 0.012f * sinf(t * 5.5f + k);         // a bit of vibrato
        voice_glide(v, 0.15f);
      }
      float s = voice_tick(v, 1.5f);
      L[i] += s * (1 - v->pan); R[i] += s * v->pan;
    }
  }
  write_out(L, R, n);
}

int main(int argc, char **argv) {
  if (argc < 3) { fprintf(stderr, "usage: crowd murmur|cheer|chant secs [seed]\n"); return 1; }
  float secs = atof(argv[2]); int seed = argc > 3 ? atoi(argv[3]) : 1;
  rs ^= (unsigned long long)(seed * 2654435761u + 12345);
  if (!strcmp(argv[1], "murmur")) murmur(secs);
  else if (!strcmp(argv[1], "cheer")) cheer(secs);
  else chant(secs, seed);
  return 0;
}
