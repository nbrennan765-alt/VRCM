// ============================================================
// invites.js — (2.0) PUBLIC INVITES from AJayy and Doxyy
//   In a public lobby, AJayy (A-0) or Doxyy (B-3) taps "Invite everyone": every player's game gets a
//   message with a JOIN button that takes them straight to that lobby.
//   It goes over the same free Nostr relays as gifts. To stop anyone faking it:
//     1. their game makes its own invite key and ASKS for permission (once);
//     2. AJayy approves that key on the Helper Dashboard (signed with the owner key);
//     3. a game only shows an invite that was signed by an APPROVED key of A-0 or B-3.
//   An invite lasts 10 minutes. Each sender's newest invite replaces their last one.
// ============================================================
import { signEvent, query, publish, verifyEvent } from './giftnet.js';
import { HELPERS } from './gifts.js';

export const INVITE_PIDS = ['A-0', 'B-3'];          // only AJayy and Doxyy can send invites
export const INVITE_LIFE = 10 * 60;                 // seconds an invite can be joined
export const INVITE_TEXTS = ['Come and play with us!', 'Join our lobby!', 'Who wants to play?', '1v1 me in my lobby!', 'Big lobby now, join!'];
const KIND = 30078, T_REQ = 'vrcm-invkey', T_OK = 'vrcm-invok', T_INV = 'vrcm-invite';
const OWNER_KEYS = Object.entries(HELPERS).filter(([, h]) => h.badge === 'owner').map(([k]) => k);
const ROOM_RE = /^vrcm-[a-z]{2,4}-practice-[a-z0-9]{1,12}$/;
const now = () => Math.floor(Date.now() / 1000);
const read = (e) => { try { const b = JSON.parse(e.content); return b && typeof b === 'object' ? b : null; } catch (err) { return null; } };
export const shortCode = (pub) => String(pub || '').slice(0, 4).toUpperCase();   // so AJayy can check it's the right key

// 1. the game asks for permission (signed with its own invite key)
export function requestEvent(sk, pid, name) {
  return signEvent({ kind: KIND, tags: [['d', 'vrcm-invkey:' + pid], ['t', T_REQ]], content: JSON.stringify({ v: 1, pid, name: String(name || '').slice(0, 16) }) }, sk);
}
// the newest request from each of A-0 / B-3 (the Helper Dashboard shows these to AJayy)
export async function fetchRequests(opts = {}) {
  const { events } = await query({ kinds: [KIND], '#t': [T_REQ], since: now() - 30 * 86400, limit: 50 }, opts);
  const best = new Map();
  for (const e of events) {
    const b = read(e); if (!b || !INVITE_PIDS.includes(b.pid)) continue;
    const o = best.get(b.pid); if (!o || e.created_at > o.at) best.set(b.pid, { pid: b.pid, name: String(b.name || '').slice(0, 16), key: e.pubkey, at: e.created_at });
  }
  return [...best.values()];
}
// 2. AJayy's yes (signed with the owner key, on the Helper Dashboard)
export function approveEvent(ownerSk, pid, key) {
  return signEvent({ kind: KIND, tags: [['d', 'vrcm-invok:' + pid], ['t', T_OK]], content: JSON.stringify({ v: 1, pid, key }) }, ownerSk);
}
let approvals = null, approvalsAt = 0;
// pid → approved key (only ones signed by the owner key count)
export async function fetchApprovals(opts = {}, fresh = false) {
  if (approvals && !fresh && Date.now() - approvalsAt < 5 * 60000) return approvals;
  const { events } = await query({ kinds: [KIND], authors: OWNER_KEYS, '#t': [T_OK], limit: 20 }, opts);
  const best = new Map();
  for (const e of events) {
    if (!OWNER_KEYS.includes(e.pubkey)) continue;
    const b = read(e); if (!b || !INVITE_PIDS.includes(b.pid) || !/^[0-9a-f]{64}$/.test(b.key)) continue;
    const o = best.get(b.pid); if (!o || e.created_at > o.at) best.set(b.pid, { key: b.key, at: e.created_at });
  }
  approvals = best; approvalsAt = Date.now();
  return best;
}
// 3. the invite itself (signed with the sender's approved invite key)
export function inviteEvent(sk, inv) {
  const t = now();
  return signEvent({ kind: KIND, created_at: t, tags: [['d', 'vrcm-invite:' + inv.pid], ['t', T_INV], ['expiration', String(t + INVITE_LIFE)]],
    content: JSON.stringify({ v: 1, pid: inv.pid, name: String(inv.name || '').slice(0, 16), room: inv.room, map: String(inv.map || 'practice').slice(0, 24), text: inv.text }) }, sk);
}
// a good invite, or null
export function readInvite(e, ok, nowSec = now()) {
  if (!e || !verifyEvent(e)) return null;
  const b = read(e); if (!b || !INVITE_PIDS.includes(b.pid)) return null;
  const A = ok.get(b.pid); if (!A || A.key !== e.pubkey) return null;          // not signed by their approved key: ignore
  if (typeof b.room !== 'string' || !ROOM_RE.test(b.room)) return null;
  if (e.created_at > nowSec + 120 || nowSec - e.created_at > INVITE_LIFE) return null;
  return { id: e.id, pid: b.pid, name: String(b.name || b.pid).slice(0, 16), room: b.room, map: String(b.map || 'practice').slice(0, 24),
    text: INVITE_TEXTS.includes(b.text) ? b.text : INVITE_TEXTS[0], at: e.created_at };
}
// the newest good invites (newest first)
export async function fetchInvites(opts = {}) {
  const { events } = await query({ kinds: [KIND], '#t': [T_INV], since: now() - INVITE_LIFE, limit: 20 }, opts);
  if (!events.length) return [];
  let ok = await fetchApprovals(opts);
  let list = events.map((e) => readInvite(e, ok)).filter(Boolean);
  if (list.length < events.length) { ok = await fetchApprovals(opts, true); list = events.map((e) => readInvite(e, ok)).filter(Boolean); }   // (a key that was only just approved)
  return list.sort((a, b) => b.at - a.at);
}
export { publish };
