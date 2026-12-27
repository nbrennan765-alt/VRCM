// ============================================================
// presence.js — (0.9) "how many people are online" + FRIENDS
//   There is no VRCM server, so every open game puts one small signed
//   "I'm online" note on free public Nostr relays about once a minute
//   (the same relays used for gifts and for finding online rooms).
//   • ONLINE COUNT: count the different games that sent a note in the last
//     2½ minutes. The note says nothing about who you are.
//   • FRIENDS: every player has a 6-character FRIEND CODE. The note also
//     carries where you are (solo / practice / private room code / match)
//     LOCKED with your friend code (AES-GCM), so only people you gave your
//     code to can read it — strangers can't see your name, your ID or your
//     private room code. "New code" makes a fresh code, so old ones stop working.
//   Counting never checks signatures (that would be slow and drop FPS);
//   friend notes don't need it: only someone with the code can lock a note.
// ============================================================
import { signEvent, newSecret, RELAYS } from './giftnet.js';

const KIND = 30078;                         // app data, one per game (each new note replaces the last)
const D_TAG = 'vrcm-presence';
const ONLINE_TAG = 'vrcm-online-v1';
const WINDOW = 150;                         // seconds a note counts as "online"
export const BEAT_MS = 60000;               // one note a minute
const PRES_RELAYS = RELAYS.slice(0, 4);     // a few relays is plenty for this
export const FRIEND_LEN = 6;
const FRIEND_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ23456789';   // no vowels (no words), no 0/O or 1/I mix-ups
export const MAX_FRIENDS = 8;
export const makeFriendCode = () => Array.from(crypto.getRandomValues(new Uint8Array(FRIEND_LEN)), (b) => FRIEND_LETTERS[b % FRIEND_LETTERS.length]).join('');
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, FRIEND_LEN);

const enc = new TextEncoder(), dec = new TextDecoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const keyCache = new Map(), tagCache = new Map();
async function keyOf(code) {
  if (!keyCache.has(code)) keyCache.set(code, crypto.subtle.digest('SHA-256', enc.encode('vrcm-friend-key-v1:' + code))
    .then((raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])));
  return keyCache.get(code);
}
async function tagOf(code) {
  if (!tagCache.has(code)) tagCache.set(code, crypto.subtle.digest('SHA-256', enc.encode('vrcm-friend-tag-v1:' + code)).then((h) => 'vrcm-f-' + hex(h).slice(0, 24)));
  return tagCache.get(code);
}
async function lock(code, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(code), enc.encode(JSON.stringify(obj))));
  return b64(iv) + '.' + b64(ct);
}
async function unlock(code, s) {
  try {
    const [iv, ct] = String(s).split('.');
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await keyOf(code), unb64(ct));
    return JSON.parse(dec.decode(pt));
  } catch (e) { return null; }   // not locked with this code
}

// ask a relay for notes, WITHOUT checking signatures (fast); stops at "that's all" or after ms
function ask(url, filter, ms, out) {
  return new Promise((resolve) => {
    let ws, done = false;
    const sub = 'p' + Math.random().toString(36).slice(2, 8);
    const end = () => { if (done) return; done = true; clearTimeout(t); try { ws && ws.close(); } catch (e) { /* closed */ } resolve(); };
    const t = setTimeout(end, ms);
    try { ws = new WebSocket(url); } catch (e) { end(); return; }
    ws.onopen = () => { try { ws.send(JSON.stringify(['REQ', sub, filter])); } catch (e) { end(); } };
    ws.onerror = end; ws.onclose = end;
    ws.onmessage = (m) => {
      let d; try { d = JSON.parse(m.data); } catch (e) { return; }
      if (d[0] === 'EVENT' && d[1] === sub && d[2] && typeof d[2].pubkey === 'string') out.push(d[2]);
      else if ((d[0] === 'EOSE' || d[0] === 'CLOSED') && d[1] === sub) end();
    };
  });
}
async function askAll(filter, ms = 5000) {
  const out = [];
  await Promise.all(PRES_RELAYS.map((u) => ask(u, filter, ms, out)));
  return out;
}
function send(url, ev, ms = 6000) {
  return new Promise((resolve) => {
    let ws, done = false;
    const end = (v) => { if (done) return; done = true; clearTimeout(t); try { ws && ws.close(); } catch (e) { /* closed */ } resolve(v); };
    const t = setTimeout(() => end(false), ms);
    try { ws = new WebSocket(url); } catch (e) { end(false); return; }
    ws.onopen = () => { try { ws.send(JSON.stringify(['EVENT', ev])); } catch (e) { end(false); } };
    ws.onerror = () => end(false); ws.onclose = () => end(false);
    ws.onmessage = (m) => { let d; try { d = JSON.parse(m.data); } catch (e) { return; } if (d[0] === 'OK' && d[1] === ev.id) end(!!d[2]); };
  });
}

export class Presence {
  // h: { prefs, savePrefs(), status() → { pid, name, where: 'solo'|'searching'|'practice'|'private'|'match', code?, room?, map?, mode? },
  //      wants() → [want the online count?, want friends?] (what the menu is showing), redraw() }
  constructor(h) {
    this.h = h;
    this.count = null;            // players online (null = don't know yet)
    this.friends = new Map();     // friend code → { name, pid, where, code, room, map, mode, at }
    this.lastBeat = 0; this.lastSent = ''; this.busy = false; this.countAt = 0; this.friendsAt = 0;
    const p = h.prefs;
    if (!p.presenceSk || !/^[0-9a-f]{64}$/.test(p.presenceSk)) { p.presenceSk = newSecret(); h.savePrefs(); }
    if (!p.friendCode || cleanCode(p.friendCode).length !== FRIEND_LEN) { p.friendCode = makeFriendCode(); h.savePrefs(); }
    if (!Array.isArray(p.friends)) { p.friends = []; h.savePrefs(); }
  }
  get myCode() { return this.h.prefs.friendCode; }
  start() {
    if (this.timer) return;
    setTimeout(() => this.beat(), 4000);
    this.timer = setInterval(() => this.tick(), 1000);
  }
  // every second: send a note when it's due (or soon after you move room), and keep counts fresh
  tick() {
    if (navigator.onLine === false) return;
    if (this.h.wants) { const [c, f] = this.h.wants(); this.want(c, f); }
    const now = Date.now(), s = JSON.stringify(this.h.status());
    if (now - this.lastBeat > BEAT_MS || (s !== this.lastSent && now - this.lastBeat > 8000)) this.beat();
    if (this.wanted && now - this.countAt > 30000) this.refresh();
    if (this.wantFriends && now - this.friendsAt > 20000) this.refreshFriends();
  }
  async beat() {
    if (this.beating) return;
    this.beating = true; this.lastBeat = Date.now();
    try {
      const st = this.h.status(), now = Math.floor(Date.now() / 1000);
      this.lastSent = JSON.stringify(st);
      const ev = signEvent({ kind: KIND, created_at: now, content: await lock(this.myCode, st),
        tags: [['d', D_TAG], ['t', ONLINE_TAG], ['t', await tagOf(this.myCode)], ['expiration', String(now + WINDOW + 30)]] }, this.h.prefs.presenceSk);
      const first = !this.me;
      this.me = ev.pubkey;
      await Promise.all(PRES_RELAYS.map((u) => send(u, ev)));
      if (first && this.wanted) { this.countAt = 0; this.refresh(); }   // first note sent: count again (now with you in it)
    } catch (e) { /* offline: try again next time */ }
    this.beating = false;
  }
  // the menu says when it wants the numbers (main menu / online / friends screens)
  want(count, friends) {
    const was = this.wanted, wasF = this.wantFriends;
    this.wanted = !!count; this.wantFriends = !!friends;
    if (this.wanted && !was && Date.now() - this.countAt > 15000) this.refresh();
    if (this.wantFriends && !wasF && Date.now() - this.friendsAt > 5000) this.refreshFriends();
  }
  async refresh() {
    if (this.counting) return;
    this.counting = true; this.countAt = Date.now();
    try {
      const since = Math.floor(Date.now() / 1000) - WINDOW;
      const evs = await askAll({ kinds: [KIND], '#t': [ONLINE_TAG], since, limit: 500 });
      const keys = new Set();
      for (const e of evs) if (e.created_at >= since && (e.tags || []).some((t) => t[0] === 'd' && t[1] === D_TAG)) keys.add(e.pubkey);
      if (this.me) keys.add(this.me);      // you're online too
      this.count = Math.max(1, keys.size);
      this.h.redraw();
    } catch (e) { /* keep the old number */ }
    this.counting = false;
  }
  async refreshFriends() {
    const list = this.h.prefs.friends;
    if (this.fetching || !list.length) { this.friendsAt = Date.now(); return; }
    this.fetching = true; this.friendsAt = Date.now();
    try {
      const since = Math.floor(Date.now() / 1000) - WINDOW;
      const byTag = new Map();
      for (const f of list) byTag.set(await tagOf(f.code), f);
      const evs = await askAll({ kinds: [KIND], '#t': [...byTag.keys()], since, limit: 100 });
      const seen = new Map();
      for (const e of evs.sort((a, b) => b.created_at - a.created_at)) {
        if (e.created_at < since) continue;
        const tag = (e.tags || []).find((t) => t[0] === 't' && byTag.has(t[1]));
        if (!tag) continue;
        const f = byTag.get(tag[1]);
        if (seen.has(f.code)) continue;
        const st = await unlock(f.code, e.content);
        if (!st) continue;
        seen.set(f.code, { name: String(st.name || '').slice(0, 16), pid: String(st.pid || '').slice(0, 8), where: String(st.where || 'solo'),
          code: /^[A-Z]{4}$/.test(st.code || '') ? st.code : null, room: typeof st.room === 'string' && st.room.length < 48 ? st.room : null,
          map: String(st.map || '').slice(0, 24), mode: String(st.mode || '').slice(0, 4), at: e.created_at });
      }
      this.friends = seen;
      // remember their names, so they show even when they're offline
      let changed = false;
      for (const f of list) { const s = seen.get(f.code); if (s && s.name && (s.name !== f.name || s.pid !== f.pid)) { f.name = s.name; f.pid = s.pid; changed = true; } }
      if (changed) this.h.savePrefs();
      this.h.redraw();
    } catch (e) { /* try again soon */ }
    this.fetching = false;
  }
  addFriend(code, name = '', pid = '') {
    code = cleanCode(code);
    const list = this.h.prefs.friends;
    if (code.length !== FRIEND_LEN) return { ok: false, reason: `Friend codes are ${FRIEND_LEN} letters/numbers` };
    if (code === this.myCode) return { ok: false, reason: 'That\'s your own code!' };
    if (list.some((f) => f.code === code)) return { ok: false, reason: 'Already your friend' };
    if (list.length >= MAX_FRIENDS) return { ok: false, reason: `You can have ${MAX_FRIENDS} friends` };
    list.push({ code, name: String(name || '').slice(0, 16), pid: String(pid || '').slice(0, 12) });   // (1.0: a friend added in a lobby comes with their name)
    this.h.savePrefs();
    this.friendsAt = 0; this.refreshFriends();
    return { ok: true };
  }
  removeFriend(code) {
    const p = this.h.prefs;
    p.friends = p.friends.filter((f) => f.code !== code);
    this.friends.delete(code);
    this.h.savePrefs(); this.h.redraw();
  }
  newCode() {                              // old code stops working: friends need the new one
    this.h.prefs.friendCode = makeFriendCode();
    this.h.savePrefs();
    this.lastBeat = 0;                     // send a note with the new code straight away
  }
  rows() {
    return this.h.prefs.friends.map((f) => ({ code: f.code, name: f.name, pid: f.pid, live: this.friends.get(f.code) || null }));
  }
}
