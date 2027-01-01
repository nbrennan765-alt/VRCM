// ============================================================
// names.js — checking player names (ready for multiplayer).
//   checkName('Nathan 10') → { ok: true, name: 'Nathan 10' }
//   checkName('...')       → { ok: false, reason: 'That name isn\'t allowed' }
// Rules: 2–16 characters, letters / numbers / space . _ -
// No swear words, slurs or hate words — also caught when they're
// disguised with numbers or symbols (sh1t, f.u.c.k), spaces, or
// stretched letters (fuuuck).
// The word lists are stored ROT13-scrambled so they aren't sitting
// in the code as plain text.
// ============================================================

const rot13 = (s) => s.replace(/[a-z]/g, (c) => String.fromCharCode((c.charCodeAt(0) - 97 + 13) % 26 + 97));
// blocked ANYWHERE inside the name
const ANYWHERE = ['shpx', 'spx', 'fuvg', 'phag', 'ovgpu', 'onfgneq', 'chffl', 'juber', 'fyhg', 'jnax', 'gjng', 'obyybpx',
  'cvff', 'nffubyr', 'nefrubyr', 'qvpxurnq', 'pbpxfhpx', 'zbgures', 'cbea', 'cravf', 'intvan', 'qvyqb', 'wvmm', 'obbo',
  'gvgf', 'ergneq', 'avttre', 'avttn', 'avtte', 'avtt', 'snttbg', 'sntbg', 'genaal', 'puvax', 'xvxr', 'jrgonpx',
  'enturnq', 'gbjryurnq', 'ornare', 'tbyyvjbt', 'uvgyre', 'zbyrfg', 'xxx', 'xvyylbhefrys'].map(rot13);
// blocked only as a WHOLE WORD (so real names like Hancock, Cassandra, Dickson, Nazir, Montenegro are fine)
const WORDS = ['nff', 'nefr', 'qvpx', 'pbpx', 'snt', 'qlxr', 'fcvp', 'cnxv', 'pbba', 'fnzob', 'tbbx', 'tlcb', 'tlccb',
  'cvxrl', 'zbat', 'fcnm', 'phz', 'frk', 'nany', 'encr', 'encrq', 'encvfg', 'gvg', 'ubzb', 'jbt', 'wnc', 'abapr',
  'cevpx', 'xabo', 'oryyraq', 'zvatr', 'fynt', 'fxnax', 'ubr', 'ub', 'shx', 'arteb', 'anmv', 'anmvf', 'crqb', 'cnrqb',
  'urvy', 'xlf'].map(rot13);
const NUMBERS = ['1488', '14 88', '88 14'];

// undo 1337-speak: 0→o 1→i 3→e 4→a 5→s 7→t 8→b @→a $→s ! and | → i/l
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '!': 'i', '|': 'l', '€': 'e' };
const unleet = (s) => s.toLowerCase().replace(/[0-9@$!|€]/g, (c) => LEET[c] || c);
const collapse = (s) => s.replace(/(.)\1+/g, '$1'); // fuuuuck → fuck
const ANYWHERE_SQUASHED = ANYWHERE.map(collapse).filter((w) => w.length >= 4);

function blocked(raw) {
  const lower = raw.toLowerCase();
  if (NUMBERS.some((n) => lower.includes(n))) return true;
  const plain = unleet(raw);
  const letters = plain.replace(/[^a-z]/g, '');            // "f . u c k" → "fuck"
  if (ANYWHERE.some((w) => letters.includes(w))) return true;
  // stretched letters (fuuuck): compare squashed versions, but only for words that stay
  // 4+ letters long when squashed (so short ones don't catch normal names)
  const squashed = collapse(letters);
  if (ANYWHERE_SQUASHED.some((w) => squashed.includes(w))) return true;
  // whole words (and the whole name with spaces/symbols removed: "a s s")
  const tokens = plain.split(/[^a-z]+/).filter(Boolean);
  const all = [...tokens, ...tokens.map(collapse), letters, collapse(letters)];
  return all.some((t) => WORDS.some((w) => t === w || t === w + 's' || t === w + 'es'));
}

export function checkName(input) {
  const name = String(input || '').replace(/\s+/g, ' ').trim();
  if (name.length < 2) return { ok: false, reason: 'Name needs at least 2 characters' };
  if (name.length > 16) return { ok: false, reason: 'Name can be 16 characters at most' };
  if (!/^[A-Za-z0-9 ._-]+$/.test(name)) return { ok: false, reason: 'Only letters, numbers, space . _ -' };
  if (!/[A-Za-z]/.test(name)) return { ok: false, reason: 'Name needs at least one letter' };
  if (blocked(name)) return { ok: false, reason: 'That name isn\'t allowed. Try another one' };
  return { ok: true, name };
}

// (5.0) YOUR OWN CLUB's name (and its 3-letter short name)
export function checkClubName(input) {
  const name = String(input || '').replace(/\s+/g, ' ').trim();
  if (name.length < 3) return { ok: false, reason: 'Club name needs at least 3 characters' };
  if (name.length > 22) return { ok: false, reason: 'Club name can be 22 characters at most' };
  if (!/^[A-Za-z0-9 .-]+$/.test(name)) return { ok: false, reason: 'Only letters, numbers, space . -' };
  if (!/[A-Za-z]/.test(name)) return { ok: false, reason: 'Club name needs at least one letter' };
  if (blocked(name) || name.split(' ').some((w) => blocked(w))) return { ok: false, reason: 'That name isn\'t allowed. Try another one' };
  return { ok: true, name };
}
export function checkShort(input) {
  const s = String(input || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (s.length !== 3) return { ok: false, reason: 'Short name = 3 letters' };
  if (blocked(s)) return { ok: false, reason: 'That isn\'t allowed' };
  return { ok: true, short: s };
}

// (0.8) gift messages: every word is checked (not the letters joined together,
// so "hit the post" isn't caught by accident)
export function checkMessage(input) {
  const msg = String(input || '').replace(/\s+/g, ' ').trim();
  if (!msg) return { ok: true, text: '' };
  if (NUMBERS.some((n) => msg.toLowerCase().includes(n))) return { ok: false, reason: 'That message isn\'t allowed' };
  for (const w of msg.split(' ')) if (blocked(w)) return { ok: false, reason: 'That message has a word that isn\'t allowed' };
  return { ok: true, text: msg };
}
