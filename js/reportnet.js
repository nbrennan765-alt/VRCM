// ============================================================
// reportnet.js — (1.0) PLAYER REPORTS that reach the HELPER DASHBOARD.
//   VRCM has no server, so a report goes the same way as gifts: a small message on free
//   public Nostr relays (see giftnet.js). But reports are PRIVATE, so it is LOCKED:
//   • the game makes a one-time key for each report and locks a copy for every helper
//     in HELPERS (gifts.js) — only that helper's dashboard key can open it.
//   • anyone can see that "a report" exists on the relays, but not what is in it.
//   • the one-time key also signs the message, so it doesn't show who sent it.
//   If no relay answers (no internet), the report waits on the headset and is sent later.
//   Reports can't prove who sent them — helpers should treat them as "someone says…".
// ============================================================
import { schnorr, sha256, bytesToHex, hexToBytes, utf8ToBytes } from './vendor/nostr-sign.js';
import { HELPERS } from './gifts.js';
import { GIFT_KIND, signEvent, newSecret, publish, query } from './giftnet.js';

export const REPORT_TAG = 'vrcm-report';
export const REPORT_DAYS = 30;           // the dashboard looks back this far
const N = BigInt('0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141');
const PENDING = 'vrcm-reports-pending';
const LEN = { name: 24, pid: 12, reason: 40, room: 40, mode: 12, by: 24, byId: 12, ver: 8, note: 160 };

// ---------- the lock ----------
// both sides get the same secret: (my secret) × (their public key) = (their secret) × (my public key)
function shared(skHex, pubHex) {
  const P = schnorr.utils.lift_x(BigInt('0x' + pubHex));
  const d = BigInt('0x' + skHex) % N;
  const x = P.multiply(d).toAffine().x;
  return hexToBytes(x.toString(16).padStart(64, '0'));
}
async function aesKey(skHex, pubHex) {
  const s = shared(skHex, pubHex), salt = utf8ToBytes('vrcm-report-v1');
  const m = new Uint8Array(s.length + salt.length); m.set(s); m.set(salt, s.length);
  return crypto.subtle.importKey('raw', sha256(m), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
const b64 = (u) => { let s = ''; for (const c of u) s += String.fromCharCode(c); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function clean(r) {
  const out = {};
  for (const k of Object.keys(LEN)) out[k] = String(r[k] ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, LEN[k]);
  out.at = Number.isFinite(+r.at) ? Math.floor(+r.at) : Math.floor(Date.now() / 1000);
  out.rid = /^[a-z0-9]{6,24}$/.test(r.rid) ? r.rid : '';
  return out;
}

// ---------- the game: send a report ----------
// rep: { name, pid, reason, room, mode, by, byId, ver, note }
export async function makeReportEvent(rep) {
  const helpers = Object.keys(HELPERS);
  const body = clean({ ...rep, rid: rep.rid || Math.random().toString(36).slice(2, 12), at: rep.at || Math.floor(Date.now() / 1000) });
  const sk = newSecret(), plain = utf8ToBytes(JSON.stringify({ v: 1, ...body }));
  const box = {};
  for (const h of helpers) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(sk, h), plain));
    const both = new Uint8Array(12 + ct.length); both.set(iv); both.set(ct, 12);
    box[h.slice(0, 16)] = b64(both);
  }
  return { body, ev: signEvent({ kind: GIFT_KIND, created_at: body.at, tags: [['d', 'vrcm-report:' + body.rid], ['t', REPORT_TAG]], content: JSON.stringify({ v: 1, box }) }, sk) };
}
function pendingList() { try { const a = JSON.parse(localStorage.getItem(PENDING) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function savePending(a) { try { localStorage.setItem(PENDING, JSON.stringify(a.slice(-10))); } catch (e) { /* private mode */ } }
// → true if at least one relay took it (if not, it's kept and sent next time)
export async function sendReport(rep, opts = {}) {
  let made;
  try { made = await makeReportEvent(rep); } catch (e) { return false; }
  let ok = 0;
  try { ok = (await publish(made.ev, opts)).ok; } catch (e) { ok = 0; }
  if (!ok) savePending([...pendingList(), made.ev]);
  return ok > 0;
}
// reports that couldn't go yet (no internet): try again (on start-up and now and then)
export async function sendPending(opts = {}) {
  const list = pendingList();
  if (!list.length) return 0;
  const left = [];
  for (const ev of list) {
    if (Date.now() / 1000 - (ev.created_at || 0) > REPORT_DAYS * 86400) continue;   // too old now
    let ok = 0;
    try { ok = (await publish(ev, opts)).ok; } catch (e) { ok = 0; }
    if (!ok) left.push(ev);
  }
  savePending(left);
  return list.length - left.length;
}

// ---------- the dashboard: open the reports ----------
// one report message → the report (if this helper's key can open it), or null
export async function openReport(e, skHex, pubHex) {
  try {
    if (!e || e.kind !== GIFT_KIND || !(e.tags || []).some((t) => t[0] === 't' && t[1] === REPORT_TAG)) return null;
    const c = JSON.parse(e.content), box = c && c.box && c.box[pubHex.slice(0, 16)];
    if (typeof box !== 'string' || box.length > 4000) return null;
    const all = unb64(box), iv = all.slice(0, 12), ct = all.slice(12);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await aesKey(skHex, e.pubkey), ct);
    const r = JSON.parse(new TextDecoder().decode(plain));
    if (!r || r.v !== 1) return null;
    const out = clean(r);
    if (!out.rid) return null;
    out.sent = e.created_at;
    return out;
  } catch (err) { return null; }
}
export async function fetchReports(skHex, pubHex, opts = {}) {
  const since = Math.floor(Date.now() / 1000) - REPORT_DAYS * 86400;
  const { events, answered } = await query({ kinds: [GIFT_KIND], '#t': [REPORT_TAG], since, limit: 500 }, opts);
  const seen = new Map();
  for (const e of events) {
    const r = await openReport(e, skHex, pubHex);
    if (r && !seen.has(r.rid)) seen.set(r.rid, r);
  }
  return { reports: [...seen.values()].sort((a, b) => b.at - a.at), answered, total: events.length };
}
