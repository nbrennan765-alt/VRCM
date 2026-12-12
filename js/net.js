// ============================================================
// net.js — how VRCM headsets talk to each other online.
// Peer-to-peer: players connect DIRECTLY to each other (WebRTC).
// To find each other they use free public "signalling" relays
// (Nostr, via the Trystero library in js/vendor/trystero.js). There is no VRCM
// game server: in a match, one player's headset (the host) runs
// the score and the clock.
//   openRoom(id) → { self, peers(), send(type, data, to?), on(type, fn),
//                    onJoin(fn), onLeave(fn), leave(),
//                    addStream(stream, to?), removeStream(stream, to?), onStream(fn) }   ← voice chat
// (the local test network has no voice: the stream calls do nothing there)
// Add ?net=local to the page address to use a same-browser test
// network (BroadcastChannel) instead — that's how it's tested offline.
// ============================================================
const APP_ID = 'vrcm.nbrennan765.github.io/v0.2';

export function netKind() {
  try { return new URLSearchParams(location.search).get('net') === 'local' ? 'local' : 'p2p'; } catch (e) { return 'p2p'; }
}

export async function openRoom(roomId, opts = {}) {
  return netKind() === 'local' ? localRoom(roomId, opts) : p2pRoom(roomId, opts);
}

// ---------- real internet: Trystero (WebRTC + Nostr signalling) ----------
let trystero = null;
async function p2pRoom(roomId, opts) {
  trystero = trystero || await import('./vendor/trystero.js');
  const room = trystero.joinRoom({ appId: APP_ID, maxUsers: opts.maxUsers || 12 }, roomId);
  let self = null;
  try { self = (await Promise.race([room.getSelf(), new Promise((r) => setTimeout(() => r(null), 8000))]))?.peerId; } catch (e) { self = null; }
  if (!self) self = 'p' + Math.random().toString(36).slice(2, 10);
  const actions = new Map();
  const act = (type) => { if (!actions.has(type)) actions.set(type, room.makeAction(type)); return actions.get(type); };
  return {
    kind: 'p2p', id: roomId, self,
    peers: () => Object.keys(room.getPeers() || {}),
    send: (type, data, to) => { try { act(type).send(data, to ? { target: to } : undefined).catch(() => {}); } catch (e) { /* peer gone */ } },
    on: (type, fn) => act(type).onMessage((d, ctx) => fn(d, ctx.peerId)),
    onJoin: (fn) => room.onPeerJoin((c) => fn(c.peerId)),
    onLeave: (fn) => room.onPeerLeave((c) => fn(c.peerId)),
    onError: (fn) => { try { room.onError(fn); } catch (e) { /* older API */ } },
    leave: () => { try { room.leave(); } catch (e) { /* already gone */ } },
    // voice chat: audio streams go straight to the other players
    addStream: (stream, to) => { try { const r = room.addStream(stream, to ? { target: to } : {}); if (r && r.catch) r.catch(() => {}); } catch (e) { /* peer gone */ } },
    removeStream: (stream, to) => { try { room.removeStream(stream, to ? { target: to } : {}); } catch (e) { /* peer gone */ } },
    onStream: (fn) => { try { room.onPeerStream((stream, ctx) => fn(stream, ctx && ctx.peerId)); } catch (e) { /* no media support */ } },
  };
}

// ---------- test network: tabs in the same browser (BroadcastChannel) ----------
function localRoom(roomId, opts) {
  const self = 'L' + Math.random().toString(36).slice(2, 9);
  const bc = new BroadcastChannel('vrcm-net-' + roomId);
  const lag = opts.lag ?? 25;                 // pretend network delay (ms)
  const peers = new Map(), handlers = new Map(), joins = [], leaves = [];
  const post = (m) => setTimeout(() => { try { bc.postMessage(m); } catch (e) { /* closed */ } }, lag);
  const seen = (id) => {
    const isNew = !peers.has(id);
    peers.set(id, performance.now());
    if (isNew) joins.forEach((f) => f(id));
    return isNew;
  };
  bc.onmessage = ({ data: m }) => {
    if (!m || m.from === self) return;
    if (m.to && m.to !== self && !(Array.isArray(m.to) && m.to.includes(self))) return;
    if (m.k === 'hello') { seen(m.from); post({ k: 'here', from: self, to: m.from }); }
    else if (m.k === 'here') seen(m.from);
    else if (m.k === 'bye') { if (peers.delete(m.from)) leaves.forEach((f) => f(m.from)); }
    else if (m.k === 'msg') { seen(m.from); (handlers.get(m.t) || []).forEach((f) => f(m.d, m.from)); }
  };
  post({ k: 'hello', from: self });
  const beat = setInterval(() => {
    post({ k: 'here', from: self });
    const now = performance.now();
    for (const [id, t] of peers) if (now - t > 4000) { peers.delete(id); leaves.forEach((f) => f(id)); }
  }, 1000);
  return {
    kind: 'local', id: roomId, self,
    peers: () => [...peers.keys()],
    send: (type, data, to) => post({ k: 'msg', from: self, to, t: type, d: JSON.parse(JSON.stringify(data)) }),
    on: (type, fn) => { if (!handlers.has(type)) handlers.set(type, []); handlers.get(type).push(fn); },
    onJoin: (fn) => joins.push(fn),
    onLeave: (fn) => leaves.push(fn),
    onError: () => {},
    addStream: () => {}, removeStream: () => {}, onStream: () => {},
    leave: () => { clearInterval(beat); try { bc.postMessage({ k: 'bye', from: self }); bc.close(); } catch (e) { /* closed */ } },
  };
}
