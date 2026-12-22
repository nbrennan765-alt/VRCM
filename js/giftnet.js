// ============================================================
// giftnet.js — gifts sent from the HELPER DASHBOARD (0.8)
//   There is no VRCM server, so a gift is a small SIGNED message put on free
//   public Nostr relays (the same kind of relays multiplayer uses to find rooms).
//   • The dashboard (helpers.html) signs it with the helper's secret key.
//   • The game asks the relays "any gifts for my player ID?", checks the
//     signature, and only accepts gifts signed by a key in HELPERS (gifts.js).
//   So nobody else can make fake gifts, even though the relays are public.
//   Gift messages CAN be read by anyone who looks, so never put private info in them.
//   A gift to EVERYONE (owner only) lasts 30 days. A newer version of the same
//   gift replaces the old one, so "Cancel" works if the player hasn't opened it yet.
// ============================================================
import { schnorr, sha256, bytesToHex, hexToBytes, utf8ToBytes } from './vendor/nostr-sign.js';
import { HELPERS } from './gifts.js';
import { SHOP_BOOTS, SHOP_BALLS, SHOP_HATS, SHOP_GLOVES } from './shop.js';
import { checkMessage } from './names.js';

export const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.net',
  'wss://nostr.mom', 'wss://relay.snort.social', 'wss://offchain.pub', 'wss://nostr-pub.wellorder.net'];
export const GIFT_KIND = 30078;            // "app data" messages (one per gift, can be replaced)
export const ALL_DAYS = 30;                // gifts to everyone last this long
export const MAX_ITEMS = 3;
export const MSG_MAX = 80;
export const OWNER_SALT = 'vrcm-gift-owner-v1';
const KINDS = { boots: SHOP_BOOTS, balls: SHOP_BALLS, hats: SHOP_HATS, gloves: SHOP_GLOVES };
const idRe = /^[A-Z]-\d{1,4}$/;
export const tagFor = (pid) => 'vrcm-to-' + String(pid).toLowerCase();

// ---------- keys + signing ----------
export const newSecret = () => bytesToHex(schnorr.utils.randomPrivateKey());
export const pubOf = (skHex) => bytesToHex(schnorr.getPublicKey(hexToBytes(skHex)));
export async function ownerSecret(code) {       // the owner's key comes from the owner code (slow on purpose)
  const pw = utf8ToBytes(String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''));
  const k = await crypto.subtle.importKey('raw', pw, 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf8ToBytes(OWNER_SALT), iterations: 150000 }, k, 256);
  return bytesToHex(new Uint8Array(bits));
}
const evId = (e) => bytesToHex(sha256(utf8ToBytes(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content]))));
export function signEvent(tpl, skHex) {
  const e = { pubkey: pubOf(skHex), created_at: tpl.created_at ?? Math.floor(Date.now() / 1000), kind: tpl.kind, tags: tpl.tags, content: tpl.content };
  e.id = evId(e); e.sig = bytesToHex(schnorr.sign(e.id, hexToBytes(skHex)));
  return e;
}
export function verifyEvent(e) {
  try {
    if (!e || typeof e.content !== 'string' || !/^[0-9a-f]{64}$/.test(e.pubkey) || !Array.isArray(e.tags)) return false;
    if (evId(e) !== e.id) return false;
    return schnorr.verify(e.sig, e.id, e.pubkey);
  } catch (err) { return false; }
}

// ---------- the gift itself ----------
// gift: { gid, to: ['B-12'] or 'ALL', message, items: {boots, balls, hats, gloves}, coins, cancel }
export function giftTemplate(g) {
  const to = g.to === 'ALL' ? 'ALL' : [...new Set(g.to.map((x) => String(x).toUpperCase()))];
  const tags = [['d', 'vrcm-gift:' + g.gid], ['t', 'vrcm-gift']];
  for (const p of to === 'ALL' ? ['all'] : to) tags.push(['t', tagFor(p)]);
  const body = g.cancel ? { v: 1, gid: g.gid, to, cancel: true } : { v: 1, gid: g.gid, to, message: g.message || '', items: g.items || {}, coins: g.coins || 0 };
  return { kind: GIFT_KIND, tags, content: JSON.stringify(body) };
}
// check one message from the relays → a gift the game can give, or null
export function readGift(e, nowSec = Math.floor(Date.now() / 1000)) {
  const h = HELPERS[e.pubkey];
  if (!h || e.kind !== GIFT_KIND || !verifyEvent(e)) return null;
  let b; try { b = JSON.parse(e.content); } catch (err) { return null; }
  if (!b || b.v !== 1 || typeof b.gid !== 'string' || !/^[a-z0-9-]{4,40}$/.test(b.gid)) return null;
  const dtag = (e.tags.find((t) => t[0] === 'd') || [])[1];
  if (dtag !== 'vrcm-gift:' + b.gid) return null;
  const all = b.to === 'ALL';
  if (all && !h.all) return null;                                         // only the owner can gift everyone
  if (all && nowSec - e.created_at > ALL_DAYS * 86400) return null;
  if (!all && (!Array.isArray(b.to) || !b.to.length || b.to.length > 20 || !b.to.every((x) => idRe.test(x)))) return null;
  const out = { id: 'n:' + e.pubkey.slice(0, 12) + ':' + b.gid, to: b.to, from: h.name, fromBadge: h.badge || null, at: e.created_at, cancel: !!b.cancel, items: {}, coins: 0, message: '' };
  if (out.cancel) return out;
  let n = 0;
  for (const k of Object.keys(KINDS)) {
    const list = Array.isArray(b.items && b.items[k]) ? b.items[k] : [];
    out.items[k] = list.filter((id) => KINDS[k].some((it) => it.id === id) && n++ < MAX_ITEMS);
  }
  out.coins = Math.max(0, Math.min(h.maxCoins ?? 1000, Math.floor(Number(b.coins) || 0)));
  const msg = String(b.message || '').replace(/\s+/g, ' ').trim().slice(0, MSG_MAX);
  out.message = msg && checkMessage(msg).ok ? msg : 'Enjoy your gift!';
  if (!n && !out.coins) return null;
  return out;
}

// ---------- talking to the relays ----------
function relayCall(url, send, onMsg, ms) {
  return new Promise((resolve) => {
    let ws, done = false;
    const end = (v) => { if (done) return; done = true; clearTimeout(timer); try { ws && ws.close(); } catch (e) { /* closed */ } resolve(v); };
    const timer = setTimeout(() => end(null), ms);
    try { ws = new WebSocket(url); } catch (e) { end(null); return; }
    ws.onopen = () => { try { ws.send(JSON.stringify(send)); } catch (e) { end(null); } };
    ws.onerror = () => end(null);
    ws.onclose = () => end(null);
    ws.onmessage = (m) => { let d; try { d = JSON.parse(m.data); } catch (e) { return; } const r = onMsg(d); if (r !== undefined) end(r); };
  });
}
// all matching messages from all relays (each relay: until it says "that's all", or the time runs out)
export async function query(filter, { relays = RELAYS, ms = 6000 } = {}) {
  const seen = new Map(), sub = 'g' + Math.random().toString(36).slice(2, 8);
  let answered = 0;
  await Promise.all(relays.map((url) => relayCall(url, ['REQ', sub, filter], (d) => {
    // only keep messages with a good signature (so a bad relay can't hide a real gift behind a fake copy)
    if (d[0] === 'EVENT' && d[1] === sub && d[2] && d[2].id) { if (!seen.has(d[2].id) && verifyEvent(d[2])) seen.set(d[2].id, d[2]); }
    else if (d[0] === 'EOSE' && d[1] === sub) { answered++; return true; }
    else if (d[0] === 'CLOSED' && d[1] === sub) return false;
    return undefined;
  }, ms)));
  return { events: [...seen.values()], answered };
}
// send one signed message to every relay → how many said OK
export async function publish(ev, { relays = RELAYS, ms = 7000 } = {}) {
  const res = await Promise.all(relays.map((url) => relayCall(url, ['EVENT', ev], (d) => {
    if (d[0] === 'OK' && d[1] === ev.id) return d[2] ? 'ok' : 'no: ' + (d[3] || '');
    return undefined;
  }, ms).then((r) => ({ url, r: r || 'no answer' }))));
  return { ok: res.filter((x) => x.r === 'ok').length, total: relays.length, res };
}

// ---------- the game: my gifts ----------
// newest version of each gift wins (so a "cancel" replaces the gift)
export function newestGifts(events, nowSec) {
  const best = new Map();
  for (const e of events) {
    const d = (e.tags || []).find((t) => t[0] === 'd');
    if (!d) continue;
    const key = e.pubkey + '|' + d[1], old = best.get(key);
    if (!old || e.created_at > old.created_at) best.set(key, e);
  }
  return [...best.values()].map((e) => readGift(e, nowSec)).filter(Boolean);
}
export async function fetchMyGifts(pid, opts = {}) {
  const authors = Object.keys(HELPERS);
  if (!pid || !authors.length) return [];
  const { events } = await query({ kinds: [GIFT_KIND], authors, '#t': [tagFor(pid), 'vrcm-to-all'], limit: 200 }, opts);
  const me = String(pid).toUpperCase();
  return newestGifts(events).filter((g) => !g.cancel && (g.to === 'ALL' || g.to.includes(me)));
}
