// ============================================================
// leaderboard.js — (2.0) the ONLINE LEADERBOARD.
//   VRCM has no server, so the leaderboard works like gifts and reports (giftnet.js): every player's
//   game posts ONE small signed message to free public Nostr relays — their name, ID, overall rating,
//   online goals and career goals. Each player has their own key (made once, kept on the headset), so
//   a new message REPLACES their old one. The menu reads everyone's latest message and ranks them.
//   Honest limits: the numbers come from each player's own game, so a cheater could fake theirs —
//   numbers are capped to sensible ranges, bad names are hidden, and the owner can hide a player ID
//   (LB_HIDE below).
// ============================================================
import { GIFT_KIND, signEvent, pubOf, publish, query } from './giftnet.js';
import { checkName } from './names.js';

export const LB_TAG = 'vrcm-lb';
export const LB_DAYS = 60;                 // players who haven't played for 60 days drop off
export const LB_HIDE = new Set([]);        // player IDs the owner has hidden from the leaderboard (cheating)
const CAP = { ovr: 100000, goals: 3000, cgoals: 5000 };
const num = (v, max) => { v = Math.floor(+v); return Number.isFinite(v) && v >= 0 ? Math.min(v, max) : 0; };

// what this player posts: { name, pid, ovr, goals (online), cgoals (career), bd (badge pick), ver }
export function lbEvent(skHex, s, nowSec = Math.floor(Date.now() / 1000)) {
  const body = { v: 1, name: String(s.name || '').slice(0, 16), pid: String(s.pid || '').slice(0, 12), ovr: num(s.ovr, CAP.ovr),
    goals: num(s.goals, CAP.goals), cgoals: num(s.cgoals, CAP.cgoals), bd: s.bd ? String(s.bd).slice(0, 12) : undefined, ver: String(s.ver || '').slice(0, 8) };
  return signEvent({ kind: GIFT_KIND, created_at: nowSec, tags: [['d', LB_TAG], ['t', LB_TAG]], content: JSON.stringify(body) }, skHex);
}

// one message → a row (or null if it isn't a good one)
export function readEntry(e) {
  if (!e || e.kind !== GIFT_KIND || !Array.isArray(e.tags)) return null;
  if (!e.tags.some((t) => t[0] === 'd' && t[1] === LB_TAG) || !e.tags.some((t) => t[0] === 't' && t[1] === LB_TAG)) return null;
  let b; try { b = JSON.parse(e.content); } catch { return null; }
  if (!b || b.v !== 1) return null;
  const nm = checkName(b.name), pid = /^[A-Z]-[0-9]{1,9}$/.test(String(b.pid || '')) ? b.pid : '';
  return { key: e.pubkey, at: e.created_at, name: nm.ok ? nm.name : 'Player', pid, ovr: num(b.ovr, CAP.ovr), goals: num(b.goals, CAP.goals),
    cgoals: num(b.cgoals, CAP.cgoals), bd: typeof b.bd === 'string' ? b.bd.slice(0, 12) : undefined };
}

// everyone's newest row: one per player key, one per player ID (the newest wins), hidden IDs left out
export function boardFrom(events, nowSec = Math.floor(Date.now() / 1000)) {
  const byKey = new Map();
  for (const e of events) {
    const r = readEntry(e);
    if (!r || r.at > nowSec + 600 || r.at < nowSec - LB_DAYS * 86400) continue;
    const old = byKey.get(r.key); if (!old || r.at > old.at) byKey.set(r.key, r);
  }
  const byPid = new Map(), out = [];
  for (const r of byKey.values()) {
    if (r.pid && LB_HIDE.has(r.pid)) continue;
    if (!r.pid) { out.push(r); continue; }
    const old = byPid.get(r.pid); if (!old || r.at > old.at) byPid.set(r.pid, r);
  }
  return [...out, ...byPid.values()];
}
export const SORTS = { ovr: 'Overall', goals: 'Online goals', cgoals: 'Career goals' };
export function ranked(rows, by = 'ovr') { return [...rows].sort((a, b) => b[by] - a[by] || a.at - b.at); }

export async function fetchBoard(opts = {}) {
  const nowSec = Math.floor(Date.now() / 1000);
  const { events, answered } = await query({ kinds: [GIFT_KIND], '#t': [LB_TAG], since: nowSec - LB_DAYS * 86400, limit: 1000 }, opts);
  return { rows: boardFrom(events, nowSec), answered };
}
export async function postEntry(skHex, s, opts = {}) { return publish(lbEvent(skHex, s), opts); }
export const lbPub = (skHex) => pubOf(skHex);
