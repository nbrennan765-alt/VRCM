// ============================================================
// online.js — VRCM multiplayer (version 0.2).
//   • Matchmaking: 1v1, 2v2, 3v3 in your region (Europe or North
//     America). Everyone searching waits in a lobby room; the player
//     who has waited longest forms the match when enough are there.
//   • Public practice: drop into the always-open cage, or MAKE your own
//     on any map (Hub, stadiums, club grounds) — makers announce their
//     practice in a list room, and others pick it from the list.
//   • Private room: a 4-letter code to play with friends.
//   • Voice chat (voice.js) in every room: matches, practice, private.
//   • (1.0) YOUR OWN BALL in public practice: everyone can spawn one ball of
//     their own (right B). It works like the main ball (whoever touched it last
//     moves it and sends it), and it goes when its player puts it away or leaves.
// Peer-to-peer (see net.js): no game server. In a match the host
// (whoever joined first) runs the score and the clock; if they
// leave, the next player takes over.
// The BALL: whoever touched it last simulates it and sends it to
// everyone (~20×/s). Your own touches happen instantly on your
// headset, then everyone else's ball follows. If two players touch
// it at the same moment, a counter decides who wins.
// ============================================================
import * as THREE from 'three';
import { openRoom } from './net.js';
import { RemotePlayer, ONLINE_KITS, PRACTICE_KIT, clubKit } from './remote.js';
import { arenaGoal } from './arena.js';
import { badgeOf, badgeFor, badgeRank } from './badges.js';
import { SHOP_BALLS, exclusiveOK } from './shop.js';
// (3.0) a ball style someone says they have: an owner-only ball only shows if their player ID owns it
const ownBallStyle = (style, pid) => { const b = SHOP_BALLS.find((x) => x.id === style); return b && b.exclusive && !exclusiveOK(b, pid) ? 'classic' : style; };

export const MODES = { '1v1': 2, '2v2': 4, '3v3': 6 };
export const REGIONS = { eu: 'Europe', na: 'North America' };
export const HALF_SECONDS = 180;               // 3-minute halves, like career mode
const POSE_HZ = 20, BALL_HZ = 20, STATE_EVERY = 0.5;
// (1.0) SMOOTHER ONLINE: other players AND a ball someone else kicked are both drawn VIEW_DELAY ms in the
// past, on the same timeline — so the ball leaves their boot when you see their boot hit it (no more
// "the ball teleports and the player is late"). Poses and the moving ball are also sent more often.
export const VIEW_DELAY = 80;
const FAST_POSE_HZ = 30, FAST_BALL_HZ = 30, SLOW_BALL_HZ = 10;
// keep a ball state from the network on a timeline (H.buf); a new kick (owner changed) starts a new one
function tlPush(H, d, changed, at = performance.now()) {
  const e = { t: at, p: d.p.slice(0, 3), v: d.v.slice(0, 3), w: d.w.slice(0, 3), k: +d.k || 0, snd: (+d.k || 0) > 3, used: false, settled: false };
  if (changed || !H.buf) H.buf = [];
  const L = H.buf[H.buf.length - 1];
  if (L && e.t < L.t) e.t = L.t;   // (keep them in order)
  H.buf.push(e);
  if (H.buf.length > 40) H.buf.shift();
}
// draw the ball as it was at time rt, between the two states around then. Before a new kick reaches that
// time the ball keeps rolling as it was (towards their boot); after the newest state it carries on by
// itself (normal physics) until the next one comes.
function tlView(H, b, rt, sound) {
  const B = H.buf;
  if (!B || !B.length || rt < B[0].t) return;
  let i = B.length - 1;
  while (i > 0 && B[i].t > rt) i--;
  const a = B[i], c = B[i + 1];
  if (a.snd && !a.used && rt - a.t < 300) sound?.kick(Math.min(1, a.k / 20), b.pos);   // you hear their kick when you see it
  a.used = true;
  if (c) {
    const k = Math.min(1, Math.max(0, (rt - a.t) / Math.max(1, c.t - a.t)));
    b.pos.set(a.p[0] + (c.p[0] - a.p[0]) * k, a.p[1] + (c.p[1] - a.p[1]) * k, a.p[2] + (c.p[2] - a.p[2]) * k);
    b.vel.set(a.v[0] + (c.v[0] - a.v[0]) * k, a.v[1] + (c.v[1] - a.v[1]) * k, a.v[2] + (c.v[2] - a.v[2]) * k);
    b.spin.set(c.w[0], c.w[1], c.w[2]);
    if (b.pos.y < b.r) b.pos.y = b.r;
    b.prevPos.copy(b.pos);
    while (B.length > 2 && B[1].t < rt - 300) B.shift();
  } else if (!a.settled) {
    a.settled = true;
    const dt = (rt - a.t) / 1000;
    if (dt > 0.5) return;                  // an old state: don't pull the ball back to it
    b.pos.set(a.p[0] + a.v[0] * dt, Math.max(b.r, a.p[1] + a.v[1] * dt), a.p[2] + a.v[2] * dt);
    b.vel.set(a.v[0], a.v[1], a.v[2]); b.spin.set(a.w[0], a.w[1], a.w[2]); b.prevPos.copy(b.pos);
  }
}
const XB_HZ = 15, XB_IDLE_HZ = 2, XB_MAX = 12;   // (1.0) players' own balls: send rate moving / still, most balls
const KICKOFF_SECS = 3, GOAL_SECS = 3.5, HALF_SECS = 4, END_SECS = 10, WAIT_MAX = 25;

export function defaultRegion() {
  try { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; return /^America\//.test(tz) ? 'na' : 'eu'; } catch (e) { return 'eu'; }
}
// (2.0) TACKLES: when someone knocks the ball off you, your boot that's still resting on it (on your screen the
// ball is still there for a moment) must not snatch it straight back — for a short time only a real kick
// takes it back. Before this, a ball sitting at a player's feet could never be tackled.
const TACKLE_MS = 450, TACKLE_KICK = 6;
function tackled(B, speed) { return !!B.lostAt && performance.now() - B.lostAt < TACKLE_MS && speed < TACKLE_KICK; }
const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';   // no vowels: codes never spell words
export const makeCode = () => Array.from({ length: 4 }, () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]).join('');
const r3 = (x) => Math.round(x * 1000) / 1000;
const r4 = (x) => Math.round(x * 10000) / 10000;
const v3 = new THREE.Vector3(), qv = new THREE.Quaternion();

export class Online {
  // h (hooks from main.js): scene, ball, feet, me(), head(out), headQuat(out), bodyYaw(), eyeHeight(),
  //   loadArena(key), leaveArena(), arena(), setPlayer(x, z, yaw), shiftPlayer(dx, dz),
  //   flash(text, colour, secs), sound, redraw(), openMenu(screen)
  constructor(h) {
    this.h = h;
    this.phase = 'off';           // off | searching | match | practice | private
    this.region = defaultRegion();
    this.mode = null; this.msg = ''; this.code = null;
    this.lobby = null; this.room = null;
    this.remotes = new Map(); this.info = new Map();
    this.ball = { owner: null, epoch: 0, sendT: 0, goalSent: false, resetT: 0 };
    this.gs = null; this.gsSeq = 0; this.stateT = 0; this.poseT = 0;
    this.result = null;
    this.timers = [];
    this.voice = h.voice || null;  // voice chat (js/voice.js) — online rooms only
    this.ear = { pos: new THREE.Vector3(), fwd: new THREE.Vector3(), up: new THREE.Vector3() };
    this.heads = new Map();
    this.xb = new Map();          // (1.0) players' own balls in public practice: spawner's id → { ball, owner, epoch, … }
  }

  // ---------------- voice chat ----------------
  startVoice() {
    const V = this.voice, room = this.room;
    if (!V || !room || !V.enabled) return;
    V.startMic().then((mic) => {
      if (!mic && V.micError) this.h.flash(`Voice chat: ${V.micError}`, '#fca5a5', 6);   // (0.7) say why, so it can be fixed
      if (!mic || this.room !== room) return;
      room.addStream(mic);              // to everyone here now (newcomers get it when they join)
      this.h.redraw();
    });
  }

  get active() { return this.phase === 'match' || this.phase === 'practice' || this.phase === 'private'; }
  get self() { return this.room ? this.room.self : null; }
  myTeam() { return this.gs && this.gs.teams && this.self in this.gs.teams ? this.gs.teams[this.self] : -1; }

  setRegion(r) { if (REGIONS[r]) this.region = r; }

  // ---------------- matchmaking ----------------
  async findMatch(mode) {
    await this.leave(false);
    this.phase = 'searching'; this.mode = mode; this.since = Date.now(); this.msg = 'Connecting…';
    this.h.redraw();
    let lobby;
    try { lobby = await openRoom(`vrcm-${this.region}-lobby-${mode}`, { maxUsers: 40 }); }
    catch (e) { this.fail('Could not reach the online network'); return; }
    if (this.phase !== 'searching' || this.mode !== mode) { lobby.leave(); return; }
    this.lobby = lobby; this.queue = new Map();
    lobby.on('q', (d, from) => { if (d && Number.isFinite(d.since)) this.queue.set(from, { since: d.since, at: performance.now() }); });
    lobby.on('go', (d) => this.onGo(d));
    lobby.onLeave((id) => { this.queue.delete(id); });
    this.every(1000, () => this.lobbyTick());
    this.lobbyTick();
  }

  lobbyTick() {
    const L = this.lobby;
    if (!L || this.phase !== 'searching') return;
    L.send('q', { since: this.since });
    const now = performance.now();
    for (const [k, v] of this.queue) if (now - v.at > 4500) this.queue.delete(k);
    const all = [{ peer: L.self, since: this.since }, ...[...this.queue].map(([peer, v]) => ({ peer, since: v.since }))]
      .sort((a, b) => a.since - b.since || (a.peer < b.peer ? -1 : 1));
    const need = MODES[this.mode];
    this.msg = `Searching for a ${this.mode} match… ${Math.min(all.length, need)}/${need} players`;
    if (all.length >= need && all[0].peer === L.self) {
      // I've waited longest: make the match
      const group = all.slice(0, need), teams = {};
      group.forEach((g, i) => { teams[g.peer] = i % 2; });
      const go = { room: `vrcm-${this.region}-${this.mode}-${Math.random().toString(36).slice(2, 10)}`, mode: this.mode, players: group.map((g) => g.peer), teams };
      const others = go.players.filter((p) => p !== L.self);
      L.send('go', go, others);
      setTimeout(() => L.send('go', go, others), 700);      // say it twice, in case one gets lost
      this.onGo(go);
    }
    this.h.redraw();
  }

  onGo(go) {
    if (this.phase !== 'searching' || !this.lobby || !go || !Array.isArray(go.players) || !go.players.includes(this.lobby.self)) return;
    const myLobbyId = this.lobby.self, L = this.lobby;
    this.stopTimers(); this.lobby = null;
    setTimeout(() => L.leave(), 2000);                      // stay a moment so the 'go' messages get out
    // the match room uses new peer ids, so teams are matched up by lobby id (sent in 'hi')
    this.enterRoom(go.room, 'match', { ...go, lobbyId: myLobbyId });
  }

  joinPractice() { this.stopBrowse(); return this.leave(false).then(() => this.enterRoom(`vrcm-${this.region}-practice-1`, 'practice', { map: 'practice' })); }

  // ---------------- public practice: make your own on any map, or join someone's ----------------
  // Makers announce their practice in a "list" room every 2 s; the Practice screen listens there.
  async openList() {
    if (this.list || this.listOpening) return;
    this.listOpening = true;
    let L = null;
    try { L = await openRoom(`vrcm-${this.region}-practice-list`, { maxUsers: 60 }); } catch (e) { L = null; }
    this.listOpening = false;
    if (!L) return;
    if (!this.listWanted()) { L.leave(); return; }
    this.list = L;
    L.on('ad', (d) => this.onAd(d));
  }
  listWanted() { return this.browsing || (this.phase === 'practice' && !!(this.go && this.go.mine)); }
  closeList() { if (this.list) { this.list.leave(); this.list = null; } }
  browsePractice() {
    this.browsing = true;
    if (!this.practices) this.practices = new Map();
    this.openList();
    if (!this.browseTimer) this.browseTimer = setInterval(() => this.h.redraw(), 1000);
  }
  stopBrowse() {
    this.browsing = false;
    if (this.browseTimer) { clearInterval(this.browseTimer); this.browseTimer = null; }
    if (!this.listWanted()) this.closeList();
  }
  onAd(d) {
    if (!this.browsing || !d || typeof d.room !== 'string' || !d.room.startsWith(`vrcm-${this.region}-practice-`) || d.room.length > 40) return;
    this.practices.set(d.room, { room: d.room, map: String(d.map || 'practice').slice(0, 24), name: String(d.name || 'Player').slice(0, 16),
      n: Math.max(1, Math.min(12, Math.round(+d.n) || 1)), at: performance.now() });
    this.h.redraw();
  }
  practiceRows() {
    if (!this.practices) return [];
    const now = performance.now();
    for (const [k, p] of this.practices) if (now - p.at > 7000) this.practices.delete(k);
    return [...this.practices.values()].sort((a, b) => b.n - a.n || a.at - b.at).slice(0, 4);
  }
  async makePractice(map) {
    this.stopBrowse();
    await this.leave(false);
    const room = `vrcm-${this.region}-practice-${Math.random().toString(36).slice(2, 10)}`;
    await this.enterRoom(room, 'practice', { map, mine: true });
    if (this.phase !== 'practice') return;
    this.openList();
    this.every(2000, () => this.advertise());
    this.advertise();
  }
  advertise() {
    if (this.phase !== 'practice' || !this.go || !this.go.mine) return;
    if (!this.list) { this.openList(); return; }
    this.list.send('ad', { room: this.roomId, map: this.go.map, name: this.h.me().name, n: this.info.size + 1 });
  }
  joinPracticeRoom(room, map) { this.stopBrowse(); return this.leave(false).then(() => this.enterRoom(room, 'practice', { map })); }
  mapNow() { return this.go && this.go.map || 'practice'; }
  createPrivate() { const code = makeCode(); return this.leave(false).then(() => this.enterRoom(`vrcm-private-${code}`, 'private', { code, owner: true })); }
  joinPrivate(code) { code = String(code || '').toUpperCase().replace(/[^A-Z]/g, ''); if (code.length !== 4) return Promise.resolve(false); return this.leave(false).then(() => this.enterRoom(`vrcm-private-${code}`, 'private', { code })); }

  // ---------------- a room: match / practice / private ----------------
  async enterRoom(roomId, kind, go) {
    this.phase = kind; this.go = go; this.code = go && go.code || null; this.roomId = roomId;
    this.mode = kind === 'match' ? go.mode : null;
    this.since = Date.now(); this.joinedAt = performance.now();
    this.msg = 'Joining…'; this.result = null;
    this.gs = null; this.gsSeq = 0; this.seenPhase = null; this.seenTeams = '';
    this.ball.owner = null; this.ball.epoch = 0; this.ball.goalSent = false;
    if (kind === 'practice' && go && go.map && go.map !== 'practice') this.h.loadPracticeMap(go.map);
    else this.h.loadArena(kind === 'match' ? go.mode : kind === 'private' ? '3v3' : 'practice');
    this.spawnPractice();
    this.h.redraw();
    let room;
    try { room = await openRoom(roomId, { maxUsers: kind === 'practice' ? 12 : 8 }); }
    catch (e) { this.fail('Could not reach the online network'); return; }
    if (this.phase !== kind) { room.leave(); return; }
    this.room = room;
    room.on('hi', (d, from) => this.onHi(d, from));
    room.on('p', (d, from) => { const r = this.remotes.get(from); if (r) r.push(d, this.whenSent(d, from)); });
    room.on('b', (d, from) => this.onBall(d, from));
    room.on('gs', (d, from) => this.onState(d, from));
    room.on('goal', (d, from) => this.onGoalReport(d, from));
    room.on('pg', (d, from) => this.onPracticeGoal(d, from));
    room.on('xb', (d, from) => this.onXB(d, from));
    room.on('fq', (d, from) => this.onFriendReq(d, from));      // (1.0) friend requests in a lobby
    room.on('fa', (d, from) => this.onFriendYes(d, from));
    room.on('fd', (d, from) => this.onFriendNo(d, from));
    room.on('xbx', (d, from) => { if (d && d.id === from) this.dropXB(from); });
    room.on('cel', (d, from) => { const r = this.remotes.get(from); if (r && d && typeof d.id === 'string') r.celebrate(d.id); });   // (2.0) their goal celebration
    room.onJoin((id) => { room.send('hi', this.hello(), id); if (this.voice && this.voice.mic) room.addStream(this.voice.mic, id); });
    room.onLeave((id) => this.dropPeer(id));
    room.onStream((stream, from) => {
      if (this.room !== room || !this.voice || !from) return;
      const i = this.info.get(from);
      this.voice.addPeer(from, stream, i && i.pid ? i.pid : from);
    });
    this.startVoice();
    room.send('hi', this.hello());
    this.every(3000, () => this.room && this.room.send('hi', this.hello()));
    // nobody else here yet → I own the ball
    this.ball.owner = room.self; this.ball.epoch = 1;
    this.msg = kind === 'practice' ? 'Public practice' : kind === 'private' ? `Private room ${this.code}` : `${this.mode} match`;
    this.h.flash(kind === 'practice' ? (go && go.mine ? `Your practice is open · ${this.h.mapName(this.mapNow())} · tap B for your own ball` : 'Public practice · tap B for your own ball') : kind === 'private' ? `Room code: ${this.code}` : `${this.mode} match found!`, '#facc15', 3);
    this.h.redraw();
  }

  hello() {
    const me = this.h.me();
    return { name: me.name, pid: me.pid, nb: me.nb ? 1 : 0, ovr: me.ovr || 0, bd: me.bd, since: this.since, lobbyId: this.go && this.go.lobbyId || null, look: me.look,
      map: this.phase === 'practice' ? this.mapNow() : undefined };
  }

  onHi(d, from) {
    if (!d || typeof d !== 'object') return;
    const known = this.info.has(from);
    const prevFc = this.info.get(from) && this.info.get(from).fc;
    this.info.set(from, { name: String(d.name || 'Player').slice(0, 16), pid: String(d.pid || '').slice(0, 8), nb: !!d.nb, since: +d.since || 0, lobbyId: d.lobbyId || null, look: d.look || {},
      ovr: Math.max(0, Math.min(100000, Math.round(+d.ovr) || 0)), fc: prevFc, bd: typeof d.bd === 'string' ? d.bd.slice(0, 16) : undefined });   // (1.0) their overall rating (+ the owner's picked badge)
    if (!this.remotes.has(from)) this.remotes.set(from, new RemotePlayer(this.h.scene, from));
    this.refreshLook(from);
    if (this.voice) this.voice.setKey(from, this.info.get(from).pid || from);
    // a practice always uses its host's map (in case the list was out of date)
    if (this.phase === 'practice' && typeof d.map === 'string' && from === this.hostId() && d.map !== this.mapNow()) {
      this.go = { ...(this.go || {}), map: d.map, mine: false };
      if (d.map === 'practice') this.h.loadArena('practice'); else this.h.loadPracticeMap(d.map);
      this.spawnPractice();
    }
    if (!known) {
      this.h.flash(`${this.info.get(from).name} joined`, '#93c5fd', 2);
      // the newcomer needs the ball and the game state now, not in a second
      if (this.ball.owner === this.self) this.sendBall(0, from);
      for (const [id, X] of this.xb) if (X.owner === this.self) this.sendXB(id, X, 0, from);
      if (this.isHost() && this.gs) this.room.send('gs', this.gs, from);
    }
    this.h.redraw();
  }

  refreshLook(id) {
    const i = this.info.get(id), r = this.remotes.get(id);
    if (!i || !r) return;
    const team = this.teamOf(id);
    r.setLook({ ...i.look, name: i.name, pid: i.pid, nb: i.nb, ovr: i.ovr, bd: i.bd }, team >= 0 ? ONLINE_KITS[team] : (clubKit(i.look && i.look.club) || PRACTICE_KIT));   // (2.0) lobbies: their career club's kit
  }

  teamOf(id) { return this.gs && this.gs.teams && id in this.gs.teams ? this.gs.teams[id] : -1; }

  dropPeer(id) {
    const i = this.info.get(id);
    const r = this.remotes.get(id); if (r) r.dispose();
    this.remotes.delete(id); this.info.delete(id);
    if (this.voice) this.voice.removePeer(id);
    if (i) this.h.flash(`${i.name} left`, '#fca5a5', 2);
    if (this.ball.owner === id) { this.ball.owner = this.isHost() ? this.self : this.ball.owner; if (this.ball.owner === this.self) { this.ball.epoch++; this.sendBall(); } }
    // (1.0) their own ball goes with them; a ball of mine they were moving comes back to me
    this.dropXB(id);
    if (this.friendReqs) this.friendReqs.delete(id);
    const mine = this.xb.get(this.self);
    if (mine && mine.owner === id) { mine.owner = this.self; mine.epoch++; this.sendXB(this.self, mine); }
    // a match with a team left empty is over
    if (this.phase === 'match' && this.gs && this.isHost() && this.gs.phase !== 'end' && this.gs.phase !== 'wait') {
      const present = [this.self, ...this.info.keys()];
      const t0 = present.some((p) => this.gs.teams[p] === 0), t1 = present.some((p) => this.gs.teams[p] === 1);
      if (!t0 || !t1) this.setPhase('end', { reason: 'left' });
    }
    this.h.redraw();
  }

  // host = whoever joined the room first (everyone agrees, so no server is needed)
  isHost() {
    if (!this.room) return false;
    let best = { id: this.self, since: this.since };
    for (const [id, i] of this.info) if (i.since < best.since || (i.since === best.since && id < best.id)) best = { id, since: i.since };
    return best.id === this.self;
  }
  hostId() {
    let best = { id: this.self, since: this.since };
    for (const [id, i] of this.info) if (i.since < best.since || (i.since === best.since && id < best.id)) best = { id, since: i.since };
    return best.id;
  }

  // ---------------- the ball ----------------
  sendBall(kick = 0, to) {
    if (!this.room) return;
    const b = this.h.ball;
    this.room.send('b', { o: this.self, e: this.ball.epoch, p: [r3(b.pos.x), r3(b.pos.y), r3(b.pos.z)], v: [r3(b.vel.x), r3(b.vel.y), r3(b.vel.z)], w: [r3(b.spin.x), r3(b.spin.y), r3(b.spin.z)], k: r3(kick), t: Math.round(performance.now()) }, to);
    this.ball.sendT = 0;
  }
  // your boot / shin / head touched the ball: it's yours now
  localTouch(speed = 0) {
    if (!this.active || !this.room) return;
    if (this.gs && this.gs.phase === 'kickoff') return;
    if (this.ball.owner !== this.self && tackled(this.ball, speed)) return;   // (2.0) someone just took it off you
    if (this.ball.owner !== this.self) { this.ball.owner = this.self; this.ball.epoch++; this.ball.buf = []; }
    const prev = this.ball.lastToucher;
    if (prev && prev !== this.self && this.inPlay() && this.teamOf(prev) !== this.teamOf(this.self)) this.h.myDefend?.();   // (1.0) rating
    this.ball.lastToucher = this.self; this.myTouchAt = performance.now();
    this.sendBall(speed);
  }
  onBall(d, from) {
    if (!d || d.o !== from || !Array.isArray(d.p)) return;
    const B = this.ball;
    const newer = d.e > B.epoch || (d.e === B.epoch && (d.o === B.owner || d.o < B.owner));
    if (!newer) return;
    const changed = d.o !== B.owner;
    if (changed && B.owner === this.self) B.lostAt = performance.now();   // (2.0) it was taken off you
    B.epoch = d.e; B.owner = d.o;
    if (changed && B.lastToucher === this.self && performance.now() - (this.myTouchAt || 0) < 4000 && this.inPlay() && this.teamOf(d.o) === this.teamOf(this.self)) this.h.myPass?.();   // (1.0) rating
    if (changed) B.lastToucher = d.o;
    // (1.0) don't jump the ball: keep the state, and ballView() draws it VIEW_DELAY ms in the past,
    // the same as their body, so their boot and the ball line up
    if (!Array.isArray(d.v) || !Array.isArray(d.w) || ![...d.p, ...d.v, ...d.w].every(Number.isFinite)) return;
    tlPush(B, d, changed, this.whenSent(d, from));
  }
  // (1.0) every frame: balls other players are moving are drawn on their timeline (same as their body)
  ballView(now) {
    const rt = now - this.viewDelay();
    if (this.ball.owner !== this.self) tlView(this.ball, this.h.ball, rt, this.h.sound);
    for (const X of this.xb.values()) if (X.owner !== this.self) tlView(X, X.ball, rt, this.h.sound);
  }
  // (1.0) WHEN a message was made, on my clock: their clock + the smallest gap we've seen (the fastest
  // message). Using this instead of "when it arrived" means a message that was a bit slow on the
  // internet doesn't make their body or the ball stutter.
  whenSent(d, from) {
    const now = performance.now();
    if (!d || !Number.isFinite(d.t)) return now;
    const C = this.clk || (this.clk = new Map()), o = now - d.t;
    let off = C.get(from);
    if (off === undefined || o < off || Math.abs(o - off) > 5000) off = o;   // faster than before (or their clock jumped)
    else off += (o - off) * 0.002;                                              // creep up slowly (clocks drift)
    C.set(from, off);
    return Math.min(now, d.t + off);
  }
  viewDelay() { return this.info.size <= 5 ? VIEW_DELAY : VIEW_DELAY + 30; }
  fastNet() { return this.info.size <= 5; }

  // ---------------- game state (host) ----------------
  setPhase(phase, extra = {}) {
    const g = this.gs;
    g.phase = phase; g.t = 0; Object.assign(g, extra);
    if (phase === 'kickoff') { this.resetBallCentre(); }
    this.broadcastState();
  }
  broadcastState() { if (this.room && this.gs) { this.gs.n = ++this.gsSeq; this.gs.host = this.self; this.room.send('gs', this.gs); this.onState(this.gs, this.self); } }
  resetBallCentre() {
    const b = this.h.ball; b.place(0, 0);
    this.ball.owner = this.self; this.ball.epoch += 2; this.ball.goalSent = false;
    this.sendBall();
  }

  hostTick(dt) {
    if (!this.isHost()) return;
    const present = [this.self, ...this.info.keys()];
    if (this.phase === 'private') {
      if (!this.gs || this.gs.phase === 'lobby') return;   // practice until the host presses Start
    }
    if (this.phase === 'match' && !this.gs) {
      // build teams from the matchmaking ids (lobby id → room id)
      const teams = {};
      const byLobby = new Map([[this.go.lobbyId, this.self], ...[...this.info].map(([id, i]) => [i.lobbyId, id])]);
      for (const [lid, t] of Object.entries(this.go.teams || {})) if (byLobby.has(lid)) teams[byLobby.get(lid)] = t;
      this.gs = { phase: 'wait', t: 0, score: [0, 0], half: 1, clock: HALF_SECONDS, ko: 0, firstKo: 0, teams, arena: this.mode, mode: this.mode };
      this.broadcastState();
    }
    const g = this.gs;
    if (!g) return;
    g.t += dt;
    if (g.phase === 'wait') {
      // add anyone matched later, then start when everyone's here (or after a while)
      const byLobby = new Map([[this.go.lobbyId, this.self], ...[...this.info].map(([id, i]) => [i.lobbyId, id])]);
      for (const [lid, t] of Object.entries(this.go.teams || {})) if (byLobby.has(lid)) g.teams[byLobby.get(lid)] = t;
      const all = (this.go.players || []).every((lid) => byLobby.has(lid));
      const t0 = present.some((p) => g.teams[p] === 0), t1 = present.some((p) => g.teams[p] === 1);
      if ((all || g.t > WAIT_MAX) && t0 && t1) { g.firstKo = Math.random() < 0.5 ? 0 : 1; this.setPhase('kickoff', { ko: g.firstKo }); }
      else if (g.t > WAIT_MAX + 15) this.setPhase('end', { reason: 'nobody' });
    } else if (g.phase === 'kickoff') {
      if (g.t >= KICKOFF_SECS) this.setPhase('play');
    } else if (g.phase === 'play') {
      g.clock = Math.max(0, g.clock - dt);
      if (g.clock <= 0) {
        if (g.half === 1) this.setPhase('half');
        else this.setPhase('end', { reason: 'time' });
      }
    } else if (g.phase === 'goal') {
      if (g.t >= GOAL_SECS) this.setPhase('kickoff', { ko: g.lastConceded });
    } else if (g.phase === 'half') {
      if (g.t >= HALF_SECS) this.setPhase('kickoff', { half: 2, clock: HALF_SECONDS, ko: 1 - g.firstKo });
    }
    this.stateT += dt;
    if (this.stateT > STATE_EVERY) { this.stateT = 0; this.broadcastState(); }
  }

  // the ball owner saw a goal → tell the host
  onGoalReport(d, from) {
    if (!this.isHost() || !this.gs || this.gs.phase !== 'play' || !d) return;
    const side = Math.sign(d.side); if (!side) return;
    const scorerTeam = side < 0 ? 1 : 0;                 // team 0 defends the left goal (x < 0)
    const g = this.gs;
    g.score[scorerTeam]++;
    const scorer = d.by && (d.by === this.self ? this.h.me().name : this.info.get(d.by)?.name);
    const ownGoal = d.by && this.teamOf(d.by) === 1 - scorerTeam;
    this.setPhase('goal', { lastConceded: 1 - scorerTeam, lastScorer: scorer || '', lastTeam: scorerTeam, own: !!ownGoal });
  }

  onState(d, from) {
    if (!d || typeof d !== 'object' || !d.teams) return;
    if (from !== this.self && from !== this.hostId()) return;   // only the host's word counts
    const prev = this.seenPhase || null, prevTeams = this.seenTeams || '';
    if (from !== this.self) this.gs = d;
    const g = this.gs;
    if (g.arena && this.h.arena() !== g.arena && (this.phase === 'private' || this.phase === 'match')) this.h.loadArena(g.arena);
    const teamsNow = JSON.stringify(g.teams);
    if (teamsNow !== prevTeams) { this.seenTeams = teamsNow; for (const id of this.remotes.keys()) this.refreshLook(id); }
    if (g.phase !== prev) { this.seenPhase = g.phase; this.enterPhase(g, prev); }
    this.h.redraw();
  }

  enterPhase(g, prev) {
    const mine = this.myTeam(), S = this.h.sound;
    if (g.phase === 'kickoff') { this.toKickoffSpot(); this.h.flash(g.ko === mine ? 'Your kick-off' : 'Kick-off', '#fff', 2.5); if (S.whistle) S.whistle(); }
    else if (g.phase === 'play' && prev === 'kickoff') { if (S.whistle) S.whistle(true); }
    else if (g.phase === 'goal') {
      const us = g.lastTeam === mine;
      this.h.flash(g.own ? `Own goal${g.lastScorer ? ' · ' + g.lastScorer : ''}` : `GOAL! ${g.lastScorer || ''}`, us ? '#fde047' : '#fca5a5', 3.5);
      S.cheer(); S.roar(); if (S.goal) S.goal(false);
    } else if (g.phase === 'half') { this.h.flash(`Half-time · ${g.score[0]} - ${g.score[1]}`, '#fff', 4); if (S.whistle) S.whistle(true); }
    else if (g.phase === 'end') {
      const [a, b] = g.score, won = mine >= 0 && g.score[mine] > g.score[1 - mine], draw = a === b;
      this.result = { score: [a, b], mine, won, draw, reason: g.reason || 'time', mode: this.mode };
      this.h.flash(g.reason === 'left' ? 'The other team left' : g.reason === 'nobody' ? 'Not enough players turned up' : `Full time · ${a} - ${b}`, '#fde047', 5);
      if (S.whistle) S.whistle(true);
      this.endTimer = END_SECS;
    }
  }

  // kick-off spots: your team in your own half, kick-off taker next to the ball
  toKickoffSpot() {
    const A = this.h.arenaInfo(); if (!A) return;
    const mine = this.myTeam(); if (mine < 0) return;
    const team = [this.self, ...this.info.keys()].filter((id) => this.teamOf(id) === mine).sort();
    const idx = Math.max(0, team.indexOf(this.self)), n = team.length;
    const dir = mine === 0 ? -1 : 1;                                   // team 0 on the left
    const taker = this.gs.ko === mine && idx === 0;
    const x = taker ? dir * 1.0 : dir * (A.hx * (idx === 0 ? 0.35 : 0.55));
    const zs = n === 1 ? [0] : n === 2 ? [0, 3.5] : [0, -4, 4];
    const z = taker ? 0 : zs[idx] ?? 0;
    this.h.setPlayer(x, z, mine === 0 ? -Math.PI / 2 : Math.PI / 2);
  }

  // (1.0) is another player standing in that goal? (practice goals only count for your rating past a keeper)
  keeperIn(side) {
    const A = this.h.goalInfo(); if (!A || !side) return false;
    const gx = Math.sign(side) * A.hx;
    for (const r of this.remotes.values()) { const h = r.pose.h; if (Math.abs(h.x - gx) < 3.2 && Math.abs(h.z) < A.gw / 2 + 1.5) return true; }
    return false;
  }
  // (1.0) for the Dribbling rating in online matches: the other team's players, and which way we attack
  inPlay() { const g = this.gs; return !!(g && g.phase === 'play' && g.teams && (this.phase === 'match' || this.phase === 'private')); }
  attackDir() { return this.teamOf(this.self) === 1 ? -1 : 1; }
  opponents() {
    const me = this.teamOf(this.self), out = this._opps || (this._opps = []);
    out.length = 0;
    for (const [id, r] of this.remotes) if (this.teamOf(id) !== me && r.group.visible) out.push({ key: id, pos: r.pose.h });
    return out;
  }
  spawnPractice() {
    const a = Math.random() * Math.PI * 2;
    this.h.setPlayer(Math.cos(a) * 4, Math.sin(a) * 3, Math.random() * Math.PI * 2);
  }

  // (2.0) you scored: everyone else sees your avatar do your celebration
  celebrate(id) { if (this.room && id && id !== 'none') { this.room.send('cel', { id }); return true; } return false; }

  onPracticeGoal(d, from) {
    const name = from === this.self ? this.h.me().name : this.info.get(from)?.name || 'Someone';
    if (from === this.self && (!d || !d.xb || (this.xb.get(this.self) && this.xb.get(this.self).lastToucher === this.self))) this.h.myGoal?.(this.keeperIn(d && d.side) ? 'keeper' : 'empty');   // (1.0) rating: only past a keeper
    this.h.flash(`GOAL! ${name}`, '#fde047', 2.5);
    this.h.sound.cheer();
    if (this.h.goalFx && !(d && d.xb)) this.h.goalFx(name, d && d.side);   // (1.0) a goal with someone's own ball: no big show
  }

  // ---------------- (1.0) ADD FRIENDS IN A LOBBY ----------------
  // Tap "Add" next to someone in the room: they get a friend request and can say yes or no.
  // Your friend code is only sent to the person you ask; theirs comes back only if they say yes.
  friendState(id) {
    if (this.friendReqs && this.friendReqs.has(id)) return 'asked';          // they asked you
    const s = this.friendSent && this.friendSent.get(id);
    const i = this.info.get(id);
    if ((s && s.state === 'yes') || (i && i.fc && this.h.isFriend && this.h.isFriend(i.fc))) return 'friends';
    return s ? s.state : '';                                                // 'sent' / 'no' / ''
  }
  sendFriendReq(id) {
    if (!this.room || !this.info.has(id)) return false;
    if (!this.friendSent) this.friendSent = new Map();
    const s = this.friendSent.get(id), now = performance.now();
    if (s && (s.state === 'yes' || now - s.at < 15000)) return false;        // (no spamming)
    const code = this.h.friendCode && this.h.friendCode();
    if (!code) { this.h.flash('Friends need the internet for a moment · try again', '#fca5a5', 3); return false; }
    // they asked you already? then this is a yes
    if (this.friendReqs && this.friendReqs.has(id)) return this.answerFriend(id, true);
    this.friendSent.set(id, { state: 'sent', at: now });
    const me = this.h.me();
    this.room.send('fq', { code, name: me.name, pid: me.pid || '' }, id);
    this.h.flash(`Friend request sent to ${this.info.get(id).name}`, '#93c5fd', 2.5);
    this.h.redraw();
    return true;
  }
  onFriendReq(d, from) {
    const i = this.info.get(from);
    if (!i || !d || typeof d.code !== 'string' || !/^[A-Z0-9]{4,10}$/.test(d.code)) return;
    if (!this.friendReqs) this.friendReqs = new Map();
    if (this.h.isFriend && this.h.isFriend(d.code)) {        // already friends: just say yes again
      i.fc = d.code; const me = this.h.me(); const code = this.h.friendCode && this.h.friendCode();
      if (code) this.room.send('fa', { code, name: me.name, pid: me.pid || '' }, from);
      return;
    }
    const sent = this.friendSent && this.friendSent.get(from);
    this.friendReqs.set(from, { code: d.code, name: i.name, pid: String(d.pid || i.pid || '').slice(0, 12), at: performance.now() });
    if (sent && sent.state === 'sent') { this.answerFriend(from, true); return; }   // you both asked each other
    this.h.flash(`${i.name} wants to be friends · hold Y, then Accept`, '#facc15', 5);
    if (this.h.sound && this.h.sound.tick) this.h.sound.tick();
    this.h.redraw();
  }
  answerFriend(id, yes) {
    const r = this.friendReqs && this.friendReqs.get(id);
    if (!r || !this.room) return false;
    this.friendReqs.delete(id);
    if (yes) {
      const res = this.h.addFriend ? this.h.addFriend(r.code, r.name, r.pid) : { ok: false };
      if (!res.ok && res.reason !== 'Already your friend') { this.h.flash(res.reason || 'Could not add', '#fca5a5', 3); this.room.send('fd', {}, id); this.h.redraw(); return false; }
      const code = this.h.friendCode && this.h.friendCode(), me = this.h.me();
      if (code) this.room.send('fa', { code, name: me.name, pid: me.pid || '' }, id);
      if (!this.friendSent) this.friendSent = new Map();
      this.friendSent.set(id, { state: 'yes', at: performance.now() });
      const i = this.info.get(id); if (i) i.fc = r.code;
      this.h.flash(`You and ${r.name} are friends now!`, '#4ade80', 3);
    } else this.room.send('fd', {}, id);
    this.h.redraw();
    return true;
  }
  onFriendYes(d, from) {
    const s = this.friendSent && this.friendSent.get(from), i = this.info.get(from);
    if (!i || !s || !d || typeof d.code !== 'string' || !/^[A-Z0-9]{4,10}$/.test(d.code)) return;
    if (s.state === 'yes') return;
    const res = this.h.addFriend ? this.h.addFriend(d.code, i.name, String(d.pid || i.pid || '').slice(0, 12)) : { ok: false };
    if (!res.ok && res.reason !== 'Already your friend') { this.h.flash(res.reason || 'Could not add', '#fca5a5', 3); return; }
    s.state = 'yes'; i.fc = d.code;
    this.h.flash(`${i.name} said yes · you're friends now!`, '#4ade80', 3);
    this.h.redraw();
  }
  onFriendNo(d, from) {
    const s = this.friendSent && this.friendSent.get(from);
    if (s && s.state === 'sent') { s.state = 'no'; s.at = performance.now(); this.h.redraw(); }
  }
  friendRequests() { return this.friendReqs ? [...this.friendReqs].map(([id, r]) => ({ id, name: r.name, pid: r.pid })) : []; }

  // ---------------- (1.0) YOUR OWN BALL (public practice) ----------------
  xbAllowed() { return this.phase === 'practice' && !!this.room; }
  // tap B: your own ball to your feet (made the first time) — true if it's new
  spawnMyBall(x, z) {
    if (!this.xbAllowed()) return null;
    let X = this.xb.get(this.self), fresh = false;
    if (!X) { X = this.makeXB(this.self, this.h.myBallStyle ? this.h.myBallStyle() : 'classic'); fresh = true; }
    X.ball.place(x, z);
    X.owner = this.self; X.epoch += 2; X.goalSent = false; X.lastToucher = this.self;
    this.sendXB(this.self, X);
    return fresh;
  }
  // hold B: put your ball away
  removeMyBall() {
    if (!this.xb.has(this.self)) return false;
    this.dropXB(this.self);
    if (this.room) { this.room.send('xbx', { id: this.self }); setTimeout(() => this.room && !this.xb.has(this.self) && this.room.send('xbx', { id: this.self }), 600); }
    return true;
  }
  makeXB(id, style) {
    const X = { id, ball: this.h.newBall(style), style, owner: id, epoch: 0, sendT: 0, goalSent: false, lastToucher: id };
    this.xb.set(id, X);
    return X;
  }
  dropXB(id) { const X = this.xb.get(id); if (!X) return; X.ball.dispose(); this.xb.delete(id); }
  clearXB() { for (const X of this.xb.values()) X.ball.dispose(); this.xb.clear(); }
  sendXB(id, X, kick = 0, to) {
    if (!this.room) return;
    const b = X.ball;
    this.room.send('xb', { id, s: X.style, o: this.self, e: X.epoch, p: [r3(b.pos.x), r3(b.pos.y), r3(b.pos.z)], v: [r3(b.vel.x), r3(b.vel.y), r3(b.vel.z)], w: [r3(b.spin.x), r3(b.spin.y), r3(b.spin.z)], k: r3(kick), t: Math.round(performance.now()) }, to);
    X.sendT = 0;
  }
  // your boot / head touched someone's own ball: you move it now
  xbTouch(X, speed = 0) {
    if (!this.xbAllowed() || !this.xb.has(X.id)) return;
    if (X.owner !== this.self && tackled(X, speed)) return;   // (2.0) someone just took it off you
    if (X.owner !== this.self) { X.owner = this.self; X.epoch++; X.buf = []; }
    X.lastToucher = this.self;
    this.sendXB(X.id, X, speed);
  }
  onXB(d, from) {
    if (this.phase !== 'practice' || !d || d.o !== from || typeof d.id !== 'string' || d.id.length > 64 || !Array.isArray(d.p) || !Array.isArray(d.v) || !Array.isArray(d.w)) return;
    if (![...d.p, ...d.v, ...d.w, d.e].every(Number.isFinite)) return;
    let X = this.xb.get(d.id);
    if (!X) {
      // only a ball whose player is here (and never one of mine I just put away)
      if (d.id === this.self || !this.info.has(d.id) || this.xb.size >= XB_MAX) return;
      X = this.makeXB(d.id, ownBallStyle(typeof d.s === 'string' ? d.s.slice(0, 24) : 'classic', (this.info.get(d.id) || {}).pid));   // (3.0: owner balls only show for their owners)
      X.epoch = -1; X.fresh = true;
    }
    const newer = d.e > X.epoch || (d.e === X.epoch && (d.o === X.owner || d.o < X.owner));
    if (!newer) return;
    const changed = d.o !== X.owner;
    if (changed && X.owner === this.self) X.lostAt = performance.now();   // (2.0) it was taken off you
    X.epoch = d.e; X.owner = d.o;
    if (changed) X.lastToucher = d.o;
    if (X.fresh) { X.fresh = false; const b = X.ball; b.pos.set(d.p[0], Math.max(b.r, d.p[1]), d.p[2]); b.prevPos.copy(b.pos); b.vel.set(d.v[0], d.v[1], d.v[2]); }   // a ball we just met: start there
    tlPush(X, d, changed, this.whenSent(d, from));   // (1.0) drawn on their timeline by ballView (no teleport on their shots)
  }
  xbList() { return this.xb.size ? [...this.xb.values()] : []; }
  // every frame: send the balls I'm moving, and watch them for goals
  xbUpdate(dt, A) {
    for (const [id, X] of this.xb) {
      if (X.owner !== this.self) continue;
      const b = X.ball, moving = b.vel.lengthSq() > 0.0025 || b.pos.y > b.r + 0.01;
      X.sendT += dt;
      if (X.sendT >= 1 / (moving ? (this.fastNet() ? FAST_BALL_HZ : XB_HZ) : XB_IDLE_HZ)) this.sendXB(id, X);
      if (!A) continue;
      const side = A.full ? b.goalSide() : arenaGoal(b, A);
      if (side && !X.goalSent) { X.goalSent = true; this.room.send('pg', { side, xb: 1 }); this.onPracticeGoal({ side, xb: 1 }, this.self); }
      if (!side) X.goalSent = false;
    }
  }

  // ---------------- every frame ----------------
  update(dt) {
    if (!this.active || !this.room) return;
    const now = performance.now();
    // the match clock runs on real time (not frame time), so a slow frame never slows the game
    const real = Math.min(0.5, Math.max(0, (now - (this.lastNow || now)) / 1000)); this.lastNow = now;
    this.hostTick(real);
    // send my pose (head + both boots) ~20×/s
    this.poseT += dt;
    if (this.poseT >= 1 / (this.fastNet() ? FAST_POSE_HZ : POSE_HZ)) { this.poseT = 0; this.sendPose(); }
    for (const r of this.remotes.values()) r.update(now, this.viewDelay());
    this.ballView(now);   // (1.0) a ball someone else is moving: drawn on the same timeline as them
    // voice chat: voices come from each player's head; talking light over their name
    if (this.voice && this.voice.peers.size) {
      this.heads.clear();
      for (const [id, r] of this.remotes) this.heads.set(id, r.pose.h);
      const E = this.ear; this.h.head(E.pos); const q = this.h.headQuat(qv);
      E.fwd.set(0, 0, -1).applyQuaternion(q); E.up.set(0, 1, 0).applyQuaternion(q);
      this.voice.update(this.heads, E);
      for (const [id, r] of this.remotes) r.setTalking(this.voice.talking(id));
    }
    const g = this.gs, b = this.h.ball, A = this.h.goalInfo();   // cage, or the big pitch on a normal map
    // kick-off: ball held on the spot, everyone in their own half
    if (g && (g.phase === 'kickoff' || g.phase === 'wait' || g.phase === 'half')) {
      b.place(0, 0);
      this.keepInHalf(g.phase === 'kickoff' && g.ko !== this.myTeam());
    }
    // the ball's owner sends it ~20×/s and watches for goals
    if (this.ball.owner === this.self) {
      this.ball.sendT += dt;
      const bm = b.vel.lengthSq() > 0.04 || b.pos.y > b.r + 0.02;
      if (this.ball.sendT >= 1 / (bm ? (this.fastNet() ? FAST_BALL_HZ : BALL_HZ) : SLOW_BALL_HZ)) this.sendBall();
      if (A) {
        const side = A.full ? b.goalSide() : arenaGoal(b, A);   // big goals: side netting doesn't count
        if (side && !this.ball.goalSent) {
          this.ball.goalSent = true;
          if (this.phase === 'match' || (this.phase === 'private' && g && g.phase === 'play')) {
            if (g && g.phase === 'play') {
              const d = { side, by: this.ball.lastToucher || this.self };
              if (d.by === this.self && this.teamOf(this.self) === (side < 0 ? 1 : 0)) this.h.myGoal?.();   // (1.0) your goal: rating
              if (this.isHost()) this.onGoalReport(d, this.self); else this.room.send('goal', d, this.hostId());
            }
          } else if (!g || g.phase === 'lobby') {
            this.room.send('pg', { side }); this.onPracticeGoal({ side }, this.self);
            this.ball.resetT = 2.5;
          }
        }
        if (!side) this.ball.goalSent = false;
        // big maps have no cage: a ball that runs well off the pitch comes back to the centre spot
        if (A.full && !(this.ball.resetT > 0) && (Math.abs(b.pos.x) > A.hx + 2.5 || Math.abs(b.pos.z) > A.hz + 2.5)) this.ball.resetT = 1.5;
      }
      if (this.ball.resetT > 0) { this.ball.resetT -= dt; if (this.ball.resetT <= 0) { b.place(0, 0); this.ball.epoch++; this.sendBall(); } }
    }
    if (this.xb.size) this.xbUpdate(dt, A);
    if (g && g.phase === 'end') {
      this.endTimer = (this.endTimer || END_SECS) - dt;
      if (this.endTimer <= 0) { const res = this.result; this.leave(true).then(() => { this.result = res; this.h.openMenu('onlineEnd'); }); }
    }
  }

  keepInHalf(outsideCircle) {
    const mine = this.myTeam(); if (mine < 0) return;
    const head = this.h.head(v3), side = mine === 0 ? -1 : 1;
    let dx = 0, dz = 0;
    if (head.x * side < 0.3) dx = side * 0.3 - head.x;              // stay in your half
    if (outsideCircle) {
      const d = Math.hypot(head.x + dx, head.z);
      if (d < 2.6) { const k = 2.6 / Math.max(d, 1e-3); dx = (head.x + dx) * k - head.x; dz = head.z * k - head.z; if (d < 1e-3) dx = side * 2.6 - head.x; }
    }
    if (dx || dz) this.h.shiftPlayer(dx, dz);
  }

  sendPose() {
    const h = this.h, head = h.head(v3), q = h.headQuat(qv), F = h.feet;
    const boot = (f) => [r3(f.center.x), r3(f.center.y), r3(f.center.z), r4(f.bootQ.x), r4(f.bootQ.y), r4(f.bootQ.z), r4(f.bootQ.w)];
    this.room.send('p', { h: [r3(head.x), r3(head.y), r3(head.z)], q: [r4(q.x), r4(q.y), r4(q.z), r4(q.w)], y: r3(h.bodyYaw()), l: boot(F.left), r: boot(F.right), s: r3(h.eyeHeight()), t: Math.round(performance.now()) });
  }

  // private room: the host starts a match with everyone in the room (teams alternate by join order)
  startPrivate() {
    if (this.phase !== 'private' || !this.isHost()) return false;
    const ids = [this.self, ...this.info.keys()].sort((a, b) => (this.sinceOf(a) - this.sinceOf(b)) || (a < b ? -1 : 1));
    if (ids.length < 2) return false;
    const teams = {}; ids.forEach((id, i) => { teams[id] = i % 2; });
    const mode = ids.length <= 2 ? '1v1' : ids.length <= 4 ? '2v2' : '3v3';
    this.gs = { phase: 'kickoff', t: 0, score: [0, 0], half: 1, clock: HALF_SECONDS, ko: 0, firstKo: 0, teams, arena: mode, mode };
    this.mode = mode;
    this.h.loadArena(mode);
    this.setPhase('kickoff', { ko: 0 });
    return true;
  }
  sinceOf(id) { return id === this.self ? this.since : (this.info.get(id)?.since ?? Infinity); }

  // ---------------- leaving ----------------
  async leave(backToHub = true) {
    this.stopTimers();
    if (this.lobby) { this.lobby.leave(); this.lobby = null; }
    if (this.room) { this.room.leave(); this.room = null; }
    if (!this.browsing) this.closeList();
    for (const r of this.remotes.values()) r.dispose();
    this.remotes.clear(); this.info.clear();
    this.clearXB();
    this.friendReqs = new Map(); this.friendSent = new Map();
    if (this.voice) { this.voice.clear(); this.voice.stopMic(); }   // mic is only on while you're in a room
    const was = this.phase;
    this.phase = 'off'; this.gs = null; this.msg = ''; this.code = null; this.go = null; this.seenPhase = null; this.seenTeams = '';
    if (backToHub && (was === 'match' || was === 'practice' || was === 'private')) this.h.leaveArena();
    this.h.redraw();
  }
  fail(text) { this.leave(true); this.msg = text; this.h.flash(text, '#fca5a5', 4); this.h.redraw(); }
  every(ms, fn) { this.timers.push(setInterval(fn, ms)); }
  stopTimers() { this.timers.forEach(clearInterval); this.timers = []; }

  // ---------------- for the HUD and menus ----------------
  hudLine() {
    if (!this.active) return '';
    const g = this.gs, n = this.info.size + 1;
    if (this.phase === 'practice' || (this.phase === 'private' && (!g || g.phase === 'lobby'))) return `${this.phase === 'private' ? 'Room ' + this.code : 'Practice · ' + this.h.mapName(this.mapNow())} · ${n} player${n === 1 ? '' : 's'} · ${REGIONS[this.region]}`;
    if (!g) return 'Waiting for players…';
    const mm = Math.floor(g.clock / 60), ss = String(Math.floor(g.clock % 60)).padStart(2, '0');
    const mine = this.myTeam(), you = mine >= 0 ? ` · you: ${ONLINE_KITS[mine].name}` : '';
    if (g.phase === 'wait') return `Waiting for players… ${n}/${MODES[this.mode] || n}`;
    return `BLUE ${g.score[0]} - ${g.score[1]} RED · ${g.half === 1 ? '1st' : '2nd'} half ${mm}:${ss}${you}`;
  }
  roster() {
    const V = this.voice;
    const list = [{ id: this.self, name: this.h.me().name, pid: this.h.me().pid, nb: this.h.me().nb, ovr: this.h.me().ovr || 0, bd: this.h.me().bd, me: true }, ...[...this.info].map(([id, i]) => ({ id, name: i.name, pid: i.pid, nb: i.nb, ovr: i.ovr || 0, bd: i.bd }))];
    return list.map((p) => ({ ...p, team: this.teamOf(p.id), host: p.id === this.hostId(), badge: p.nb ? null : badgeFor(p.pid, p.bd), rank: p.nb ? 0 : badgeRank(badgeFor(p.pid, p.bd)),
      key: p.pid || p.id, muted: !!(V && !p.me && V.isMuted(p.pid || p.id)), talking: !!(V && !p.me && V.talking(p.id)), hasVoice: !!(V && V.peers.has(p.id)),
      friend: p.me ? '' : this.friendState(p.id) }))
      // (0.7) you first, then the highest badges: owner, red, blue, gold, grey
      .sort((a, b) => (b.me ? 1 : 0) - (a.me ? 1 : 0) || b.rank - a.rank);
  }
}
