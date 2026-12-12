// ============================================================
// ids.js — VRCM player IDs (like VRFS).
//   A-0 is the owner. Then A-1 … A-9, B-0 … B-9, … Z-9 (260 IDs),
//   then A-10 … Z-99, then A-100 … and so on.
//   Player 0 = A-0, player 1 = A-1, player 10 = B-0, player 101 = K-1.
// Real IDs are handed out in order (0.2): the first time you go online or open the
// Store, the game asks a shared counter for the next number (claimPlayerId).
// The counter is a free public counting service (abacus.jasoncameron.dev); if it
// can't be reached, your ID stays "pending" and it tries again next time.
// The owner proves it's them with the owner code (only its scrambled
// SHA-256 fingerprint is stored here — the code itself is never in the game files).
// ============================================================
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function idFromIndex(n) {
  let start = 0, lo = 0, hi = 9;              // numbers 0-9, then 10-99, then 100-999 ...
  for (;;) {
    const per = hi - lo + 1, block = per * 26;
    if (n < start + block) { const k = n - start; return LETTERS[Math.floor(k / per)] + '-' + (lo + (k % per)); }
    start += block; lo = hi + 1; hi = hi * 10 + 9;
  }
}
export function indexFromId(id) {
  const m = /^([A-Z])-(\d+)$/.exec(String(id || '').toUpperCase());
  if (!m) return -1;
  const L = LETTERS.indexOf(m[1]), num = +m[2];
  let start = 0, lo = 0, hi = 9;
  while (num > hi) { start += (hi - lo + 1) * 26; lo = hi + 1; hi = hi * 10 + 9; }
  return start + L * (hi - lo + 1) + (num - lo);
}

export const OWNER_ID = 'A-0';
const OWNER_HASH = '985b840b25fc83cf750bbbb074b0f0115d6cade85e002ea00999d777372a323c';
export async function checkOwnerCode(code) {
  try {
    const data = new TextEncoder().encode('vrcm-owner:' + String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''));
    const buf = await crypto.subtle.digest('SHA-256', data);
    const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    return hex === OWNER_HASH;
  } catch (e) { return false; }
}

// limited items: only for players whose ID comes before a cut-off (owner always qualifies)
export function canGetLimited(item, playerId, owner) {
  if (owner || !item.until) return true;
  if (!playerId) return true;                  // IDs aren't handed out yet (before multiplayer): early player
  return indexFromId(playerId) < indexFromId(item.until);
}

// ask the shared counter for the next player number → your ID (A-1, A-2, …)
const COUNTER = 'https://abacus.jasoncameron.dev/hit/vrcm-nbrennan765/player-ids';
export async function claimPlayerId(timeoutMs = 6000) {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : 0;
  try {
    const r = await fetch(COUNTER, { cache: 'no-store', signal: ctl ? ctl.signal : undefined });
    if (!r.ok) return null;
    const j = await r.json();
    const n = Math.floor(Number(j && j.value));
    if (!Number.isFinite(n) || n < 1) return null;  // 0 is A-0 (the owner) — never handed out
    return idFromIndex(n);
  } catch (e) { return null; } finally { clearTimeout(timer); }
}
