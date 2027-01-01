// ============================================================
// main.js — starts everything and runs the game loop.
//   • builds the stadium, ball and boots
//   • Enter VR (Quest 3) or Test mode (phone / laptop)
//   • every frame: read controllers → run → move boots →
//     physics in small substeps → goals / out of play → HUD
// ============================================================
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CONFIG, inOwnBox } from './config.js';
import { buildWorld, disposeWorld, mapAvailable, MAPS, mirrorOnly, WEAR, WET as PITCH_WET, WETL } from './world.js';
import { Ball, BALLS, ballById, makeBallTexture } from './ball.js';
import { Foot, footTarget, yawQuat, legReach, BOOT_SHAPES } from './feet.js';
import { XRInput, BTN } from './input.js';
import { Locomotion } from './locomotion.js';
import { Calibration } from './calibration.js';
import { HUD } from './hud.js';
import { DesktopControls } from './desktop.js';
import { Legs } from './legs.js';
import { arenaCollide } from './arena.js';
import { Online, REGIONS, MODES, defaultRegion } from './online.js';
import { RemotePlayer, ONLINE_KITS, PRACTICE_KIT, clubKit } from './remote.js';
import { MenuMirror, inMenuMirror, MENU_MIRROR_ORDER } from './menumirror.js';
import { Ratings } from './rating.js';
import { sendReport, sendPending } from './reportnet.js';   // (1.0) reports reach the helper dashboard
import { VERSION } from './news.js';
import { Gloves } from './gloves.js';
import { checkName, checkClubName, checkShort } from './names.js';
import { billing, initBilling, buyCoins } from './billing.js';
import { START_COINS, SHOP_BOOTS, SHOP_BALLS, SHOP_HATS, SHOP_GLOVES, gloveById, BUNDLES, PAYMENTS_ON, localCurrency, bootDesignById, exclusiveOK } from './shop.js';
import { OWNER_ID, checkOwnerCode, canGetLimited, indexFromId, claimPlayerId } from './ids.js';
import { buildPlayer, kitMats, SKINS, HAIRS, NUMBERS, hangingShirt, TEAM_STYLES, TEAM_TRAITS, bubbleTexture, pushOutOfBox } from './match.js';
import { managerOf, buildManager, teamTalk, halfTimeTalk } from './managers.js';
import { pressQuestions, pressDue, reaction as pressReaction, TONES as PRESS_TONES, PROMISES } from './press.js';
import { badgeOf, badgeFor, picksFor } from './badges.js';
import { GIFTS } from './gifts.js';
import { fetchMyGifts, newSecret, pubOf } from './giftnet.js';
import { INVITE_PIDS, INVITE_LIFE, INVITE_TEXTS, requestEvent, inviteEvent, fetchApprovals, fetchInvites, shortCode, publish as publishInvite } from './invites.js';   // (2.0) public invites
import { fetchBoard, postEntry, ranked, lbPub } from './leaderboard.js';
import { Presence, MAX_FRIENDS, FRIEND_LEN } from './presence.js';
import { Commentator } from './commentary.js';
import { Replay } from './replay.js';
import { Rain, weatherFor, WET } from './weather.js';
import { Ceremony } from './ceremony.js';
import { buildTunnel, TUNNEL } from './tunnel.js';
import { pickRefKit } from './referee.js';
import { FORMATIONS, formationOf, formationName } from './formations.js';
import { makeHat } from './hats.js';
import { Menu, BOOT_COLOURS, SOCK_COLOURS } from './menu.js';
import { Match, DIFFICULTY, levelStrength, teamStyle, MUD, SWEAT } from './match.js';
import { Turf } from './turf.js';       // (5.0) bits of grass fly up
import { Blades } from './blades.js';   // (5.0) 3D grass blades round your feet
import { ManagerCareer, slotPenalty, MENTALITY, PRESSING, SHAPES, TALKS, talkSet, talkResult, talkReaction, applyTactics, MAX_SUBS,
  ROLES, ROLE_NAME, CLAUSES, fmtM, fmtW, valueOf, MAX_SQUAD, MIN_SQUAD } from './manager.js';   // (4.0) MANAGER CAREER
import { Career, positionById, overall, POSITIONS, UP_DOWN, simulateCup, squadOf, TIER_STARS, TIER_INFO, groundPoints, ELITE, AWARD_INFO, awardsOn } from './career.js';
import { TEAMS, teamById, homeKit, awayKit, venueTier, badgeCanvas, stadiumStars, DIV_IDS, COUNTRIES, countryOfDiv, isTopDiv, divById,
  isDerby, rivalOf, applyMyClub, myClubId, originalTeam, MY_SYMBOLS, MY_SHAPES, MY_KITS, MY_COLOURS } from './teams.js';
import { Voice } from './voice.js';
import { Flares } from './flares.js';
import { rollInjury, matchCost, speedScale, sprintScale, contactChance, muscleChance, AI_HURT, SESSIONS, daysText } from './injuries.js';
import { drawMedBoard, physioLines } from './medical.js';
import { updateNets } from './goalnet.js';
import { makeRainBuffer } from './rainsound.js';
import { FullReplay } from './fullreplay.js';
import { celebratePose, newScratch, clearCel, startOf, CEL_IDS, CEL_TOTAL, CELEBRATIONS, celName } from './celebrations.js';   // (2.0) goal celebrations
var fullReplay = null;   // (2.0) full game replays (made below; var: loadMap can run first)
const NET_BALLS = [];

const L = CONFIG.pitch.length, W = CONFIG.pitch.width;

// ---------- renderer / scene ----------
// (0.8) Store app: bootxr.js may already be showing a VR loading screen — use its canvas + WebGL context
const BOOT = window.__boot || null;
const renderer = new THREE.WebGLRenderer(BOOT ? { canvas: BOOT.canvas, context: BOOT.gl, antialias: true } : { antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // sharp on phones/laptops too
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; // richer, film-like colours
renderer.toneMappingExposure = 1.25;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.getElementById('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
// soft studio-style reflections for shiny things (ball, posts, boots) — looks much more real
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.03, 1000);
const rig = new THREE.Group(); // your play space; moving it = running
rig.add(camera);
scene.add(rig);

const flares = new Flares(scene);   // fans' flares behind the goals (0.3)
const turf = new Turf(scene), blades = new Blades(scene);   // (5.0)

// ---------- maps ----------
let world = null;
const BALL_DEFAULTS = { ...CONFIG.ball };
const G_mode = () => (typeof G === 'object' ? G.mode : 'menu');
let ballReady = false; // the ball is created just below
var avatarReady = false; // (var: set once settings + career are loaded; the mirror avatar needs both)
// map ids: 'starter', 'stadium', … or 'home:<club id>' for a club's own stadium
function loadMap(id, remember = true, venue = null) {
  if (fullReplay && fullReplay.active) endFullReplay(false);   // (2.0)
  clearScenes();
  if (world) disposeWorld(scene, world);
  flares.clear();
  if (!venue && id.startsWith('home:')) {
    const t = teamById(id.slice(5));
    if (t) venue = { team: t, tier: venueTier(t) }; else id = 'starter';
  }
  world = buildWorld(scene, id, venue);
  if (venue) world.id = venue.office ? 'office' : venue.press ? 'press' : venue.room ? 'locker' : venue.medical ? 'medical' : 'home:' + venue.team.id;
  // some maps change the ball (snow: orange ball, slower rolling, less bounce)
  Object.assign(CONFIG.ball, BALL_DEFAULTS, world.ballFeel || {});
  renderer.toneMappingExposure = world.exposure;
  if (ballReady) { ball.setStyle(ballStyleNow()); ball.setLights(world.ballLights); }
  blades.setPitch(world.pitch);   // (5.0) the grass blades take their colour from this pitch
  { const Ls = (world.ballLights || []).filter((l) => l.pos || l.dir);   // (5.0) where the lights glint off a wet pitch
    WETL.value.forEach((v, i) => { const l = Ls[i % Math.max(1, Ls.length)]; if (!l) return; if (l.pos) v.copy(l.pos); else v.copy(l.dir).multiplyScalar(500); }); }
  if (typeof sound === 'object') sound.crowd(G_mode() !== 'menu' ? world.crowd : 0);
  if (remember) { try { localStorage.setItem('vrcm.map', world.id); } catch (e) { /* storage unavailable */ } }
  if (avatarReady) buildAvatar();
}
let savedMap = 'starter';
try { savedMap = localStorage.getItem('vrcm.map') || 'starter'; } catch (e) { /* ignore */ }
if (savedMap.startsWith('home:') ? !teamById(savedMap.slice(5)) : (!mapAvailable(savedMap) || !MAPS.some((m) => m.id === savedMap))) savedMap = 'starter';
// the ball you picked in the Locker (the snow map always uses the orange ball so you can see it)
function ballStyleNow() {
  if (world.ballStyle === 'orange') return 'orange';
  try { return (JSON.parse(localStorage.getItem('vrcm.prefs')) || {}).ball || 'classic'; } catch (e) { return 'classic'; }
}
function practiceMapOk(id) {
  if (typeof id !== 'string') return false;
  if (id.startsWith('home:')) return !!teamById(id.slice(5));
  return MAPS.some((m) => m.id === id) && mapAvailable(id);
}
function mapLabel(id) {
  if (id.startsWith('home:')) { const t = teamById(id.slice(5)); return t ? (t.ground || t.name.replace(/ FC$/, '') + ' Stadium') : 'Home ground'; }
  return (MAPS.find((m) => m.id === id) || { name: 'Home ground' }).name;
}
loadMap(savedMap);
const ball = new Ball(scene);
ball.setStyle(ballStyleNow()); ball.setLights(world.ballLights); ballReady = true;
const feet = { left: new Foot(scene, 'left'), right: new Foot(scene, 'right') };
const input = new XRInput(renderer, rig);
const loco = new Locomotion();
const calib = new Calibration();
const hud = new HUD(camera);
const desk = new DesktopControls(renderer.domElement);
var sound = makeSound(); // (var: loadMap may run before this line)
// who the fans chant for: in a match the home club (and the away end), at a club's
// stadium that club, anywhere else just "come on lads"
sound.chantTeams = () => {
  if (G.match && career.club) {
    const home = G.match.isHome ? career.club : G.match.opponent, away = G.match.isHome ? G.match.opponent : career.club;
    return [home.id, away.id];
  }
  if (world && world.id.startsWith('home:')) return [world.id.slice(5), null];
  return [null, null];
};
const legs = new Legs(scene);
const gloves = new Gloves(scene); // goalkeeper hands (Y to switch)

// ---------- saved player choices + settings ----------
const prefs = { name: '', owner: false, playerId: null, coins: START_COINS, owned: { boots: [], balls: [], hats: [] }, bootDesign: null, hat: null, boot: 0, sock: 0, ball: 'classic', crowd: true, role: 'outfield', snap: 45, speed: 1, legMode: 'exact', commentary: true, replays: true, reach: CONFIG.feet.heightScale, sound: true, quality: '2k', cel: 'slide' };
try { Object.assign(prefs, JSON.parse(localStorage.getItem('vrcm.prefs')) || {}); } catch (e) { /* ignore */ }
if (prefs.quality !== 'normal') prefs.quality = '2k'; // older saves said 'sharp'
if (prefs.name && !checkName(prefs.name).ok) prefs.name = '';
if (!prefs.owned || !prefs.owned.boots) prefs.owned = { boots: [], balls: [], hats: [] };
if (!prefs.owned.hats) prefs.owned.hats = [];
if (!prefs.owned.gloves) prefs.owned.gloves = [];   // (0.8) glove designs
for (const gl of SHOP_GLOVES) if (gl.free && !prefs.owned.gloves.includes(gl.id)) prefs.owned.gloves.push(gl.id);
if (!prefs.glove) prefs.glove = 'classic';
// the owner (A-0) is given every item in the game, including ones added in future updates
function giveOwnerEverything() {
  if (!prefs.owner) return;
  for (const [k, list] of [['boots', SHOP_BOOTS], ['balls', SHOP_BALLS], ['hats', SHOP_HATS], ['gloves', SHOP_GLOVES]]) for (const it of list) if ((!it.giftOnly || exclusiveOK(it, OWNER_ID) && it.exclusive) && !prefs.owned[k].includes(it.id)) prefs.owned[k].push(it.id);   // (2.0: + the owner's own special items) (gift-only items come as a gift)
}
giveOwnerEverything();
// (2.0) SPECIAL ITEMS only some player IDs may have (Crimson Edge: AJayy + Doxyy) — anyone else loses them
const ITEM_LISTS = [['boots', SHOP_BOOTS], ['balls', SHOP_BALLS], ['hats', SHOP_HATS], ['gloves', SHOP_GLOVES]];
function keepExclusive() {
  const me = prefs.owner ? OWNER_ID : prefs.playerId;
  for (const [k, list] of ITEM_LISTS) {
    if (!prefs.owned[k]) continue;
    prefs.owned[k] = prefs.owned[k].filter((id) => exclusiveOK(list.find((x) => x.id === id), me));
  }
  if (prefs.bootDesign && !prefs.owned.boots.includes(prefs.bootDesign)) prefs.bootDesign = null;
  if (prefs.hat && !(prefs.owned.hats || []).includes(prefs.hat)) prefs.hat = null;   // (2.0: owner hats + gloves too)
  if (prefs.glove && prefs.owned.gloves && !prefs.owned.gloves.includes(prefs.glove)) prefs.glove = 'classic';
  if (prefs.ball && SHOP_BALLS.some((b) => b.id === prefs.ball) && !prefs.owned.balls.includes(prefs.ball)) prefs.ball = 'classic';   // (3.0) owner balls too
}
keepExclusive();
if (!Number.isFinite(prefs.coins)) prefs.coins = START_COINS;
const savePrefs = () => { try { localStorage.setItem('vrcm.prefs', JSON.stringify(prefs)); } catch (e) { /* ignore */ } };
// (1.0) YOUR PLAYER RATING: Dribbling · Shooting · Passing · Defending · Goalkeeping (js/rating.js)
const ratings = new Ratings(prefs, savePrefs);
// daily coins: +50 the first time you play each day; a new day starts at 12 am UK time
const DAILY_COINS = 50;
function ukDay(t = Date.now()) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t); }
  catch (e) { const d = new Date(t); return d.toISOString().slice(0, 10); }
}
function dailyCoins() {
  const today = ukDay();
  if (prefs.lastDaily === today) return;
  prefs.lastDaily = today; prefs.coins += DAILY_COINS; savePrefs();
  flash(`+${DAILY_COINS} daily coins`, '#facc15', 3);
  try { if (menu.isOpen) menu.draw(); } catch (e) { /* menu not ready yet */ }
}
setTimeout(dailyCoins, 2500); setInterval(dailyCoins, 30000);
// COIN PACKS (0.8): real-money coins through the Meta Horizon Store (billing.js). They only show when the
// Store really sells them (Store install + Horizon Billing build + add-ons set up) — never pretend.
setTimeout(() => initBilling({
  paid: () => prefs.paidTokens || [],
  grant: (coins, token) => {
    prefs.paidTokens = [...(prefs.paidTokens || []), token].slice(-300);   // receipts already paid out (never twice)
    prefs.coins += coins; savePrefs();
    flash(`+${coins.toLocaleString('en-GB')} coins · thank you!`, '#facc15', 4);
    try { if (menu.isOpen) menu.draw(); } catch (e) { /* menu not ready yet */ }
  },
  session: () => (renderer.xr.getSession && renderer.xr.getSession()) || null,
  onReady: () => { try { if (menu.isOpen) menu.draw(); } catch (e) { /* menu not ready yet */ } },
}).catch(() => {}), 1500);
// GIFTS (0.7): items + a message from the owner for one player ID, given once
// (0.8) + gifts sent from the Helper Dashboard (giftnet.js), checked every 2 minutes
function giveGift(gf) {
  prefs.giftsGot = prefs.giftsGot || []; prefs.giftShow = prefs.giftShow || [];
  if (prefs.giftsGot.includes(gf.id)) return false;
  const me = prefs.owner ? OWNER_ID : prefs.playerId, lists = Object.fromEntries(ITEM_LISTS);
  for (const k of ['boots', 'balls', 'hats', 'gloves']) for (const id of ((gf.items || {})[k] || [])) if (prefs.owned[k] && !prefs.owned[k].includes(id) && exclusiveOK(lists[k].find((x) => x.id === id), me)) prefs.owned[k].push(id);   // (2.0: special items only for their players)
  if (gf.coins > 0) prefs.coins += gf.coins;
  prefs.giftsGot.push(gf.id); prefs.giftShow.push(gf.id);
  if (gf.id.startsWith('n:')) { prefs.netGifts = prefs.netGifts || {}; prefs.netGifts[gf.id] = gf; }   // kept until you've seen it
  return true;
}
function giftNews(got) {
  if (!got) return;
  savePrefs(); flash('You got a gift! Open the menu', '#facc15', 4);
  try { if (menu.isOpen) menu.draw(); } catch (e) { /* menu not ready yet */ }
}
function checkGifts() {
  const me = prefs.owner ? OWNER_ID : prefs.playerId;
  if (!me) return;
  let got = false;
  for (const gf of GIFTS) if (String(gf.to).toUpperCase() === me && giveGift(gf)) got = true;
  giftNews(got);
  checkNetGifts();
  if (typeof WebSocket !== 'undefined') sendPending(window.__giftRelays ? { relays: window.__giftRelays, ms: 3000 } : {}).catch(() => {});   // (1.0) reports that couldn't go before (no internet)
}
let netGiftBusy = false;
async function checkNetGifts() {
  const me = prefs.owner ? OWNER_ID : prefs.playerId;
  if (!me || netGiftBusy || typeof WebSocket === 'undefined') return;
  netGiftBusy = true;
  try {
    const list = await fetchMyGifts(me, window.__giftRelays ? { relays: window.__giftRelays, ms: 3000 } : {});
    let got = false;
    for (const gf of list) if (giveGift(gf)) got = true;
    giftNews(got);
  } catch (e) { /* no internet: try again later */ }
  netGiftBusy = false;
}
const giftById = (id) => GIFTS.find((x) => x.id === id) || (prefs.netGifts && prefs.netGifts[id]) || null;
setTimeout(checkGifts, 2600);
setInterval(checkNetGifts, 120000);

// (2.0) THE ONLINE LEADERBOARD (js/leaderboard.js): your game posts your name, ID, overall rating, online goals and
// career goals now and then (only when they've changed, at most every 5 minutes); the menu shows everyone's.
const lbOpts = () => (window.__giftRelays ? { relays: window.__giftRelays, ms: 3000 } : {});
function lbMine() {
  const pid = prefs.owner ? OWNER_ID : prefs.playerId || '';
  return { name: prefs.name || '', pid, ovr: ratings.overall(), goals: prefs.onlineGoals || 0,
    cgoals: (career.data && career.data.careerStats && career.data.careerStats.goals) || 0,
    bd: picksFor(badgeOf(pid)) ? prefs.badgePick || undefined : undefined, ver: VERSION };
}
async function lbPost(force = false) {
  if (typeof WebSocket === 'undefined' || !prefs.name) return false;
  if (!prefs.lbKey) { prefs.lbKey = newSecret(); savePrefs(); }   // your own leaderboard key (made once, kept on the headset)
  const m = lbMine(), sig = `${m.name}|${m.pid}|${m.ovr}|${m.goals}|${m.cgoals}|${m.bd || ''}`;
  if (sig === prefs.lbSig && !force) return false;
  if (!force && Date.now() - (G.lbPostedAt || 0) < 5 * 60e3) return false;
  G.lbPostedAt = Date.now();
  try { const r = await postEntry(prefs.lbKey, m, lbOpts()); if (r.ok > 0) { prefs.lbSig = sig; savePrefs(); return true; } } catch (e) { /* no internet: next time */ }
  return false;
}
setTimeout(() => lbPost(), 20000); setInterval(() => lbPost(), 60000);
function buildBoard() {
  const L = G.lb; if (!L || !L.all) return;
  const by = L.by || 'ovr', list = ranked(L.all, by), myKey = prefs.lbKey ? lbPubCache() : null;
  const i = list.findIndex((r) => r.key === myKey);
  L.rows = list.slice(0, 10).map((r, k) => ({ rank: k + 1, name: r.name, pid: r.pid, badge: r.pid ? badgeFor(r.pid, r.bd) : null, value: r[by], me: r.key === myKey }));
  L.me = i >= 0 ? { rank: i + 1, value: list[i][by] } : null;
  L.total = list.length;
}
let _lbPub = null;
function lbPubCache() { if (!_lbPub || _lbPub[0] !== prefs.lbKey) _lbPub = [prefs.lbKey, lbPub(prefs.lbKey)]; return _lbPub[1]; }
async function loadBoard() {
  const L = G.lb; L.status = 'loading'; L.rows = L.rows || [];
  try { await lbPost(true); } catch (e) { /* fine */ }
  try {
    const { rows, answered } = await fetchBoard(lbOpts());
    if (!answered && !rows.length) L.status = 'offline';
    else { L.all = rows; L.status = rows.length ? 'ok' : 'empty'; buildBoard(); }
  } catch (e) { L.status = 'offline'; }
  if (menu.isOpen && menu.screen === 'leaderboard') menu.draw();
}
window.__checkNetGifts = checkNetGifts;
window.__checkGifts = checkGifts;
// (tests) load a club's stadium: window.__stadium('mred') — used to measure how much each stadium costs to draw
window.__map = (id) => loadMap(id);
window.__stadium = (id, tier) => { const t = teamById(id); if (t) loadMap('stadium', false, { team: t, tier: tier || career.groundTier(t.id) }); return !!t; };
window.__ukDay = ukDay;
// your player ID (A-1, A-2 …): asked for once, the first time you go online or open the Store
let idAsking = false;
function ensurePlayerId() {
  if (prefs.owner || prefs.playerId || idAsking) return;
  idAsking = true;
  claimPlayerId().then((id) => {
    idAsking = false;
    if (id && !prefs.playerId && !prefs.owner) { prefs.playerId = id; savePrefs(); flash(`Your player ID: ${id}`, '#facc15', 3); try { if (menu.isOpen) menu.draw(); } catch (e) { /* not ready */ } checkGifts(); }
  });
}
function applyPrefs() {
  CONFIG.role = prefs.role;
  // (1.0) turning: 'smooth' / 'fast' = smooth turn (degrees per second), a number = snap turn
  if (![30, 45, 60, 90, 'smooth', 'fast'].includes(prefs.snap)) prefs.snap = 45;
  CONFIG.move.snapTurnDegrees = typeof prefs.snap === 'number' ? prefs.snap : 45;
  CONFIG.move.smoothTurn = prefs.snap === 'smooth' ? 140 : prefs.snap === 'fast' ? 230 : 0;
  CONFIG.move.speedScale = 1;   // (2.0) run speed is the same for everyone now (13 / 28 km/h) — the old setting is ignored
  // 0.4: leg settings removed — everyone gets the same VRFS / Kickoff-style legs (old saved values are ignored)
  prefs.reach = CONFIG.feet.heightScale;
  sound.enabled = prefs.sound;
  // (2.0) turning sound (or just the rain sound) off/on also quiets/brings back rain that is already falling
  sound.rainOn = prefs.rainSound !== false;
  if (sound.rainNode && sound.ctx) sound.rainNode.g.gain.setTargetAtTime(prefs.sound && sound.rainOn ? 0.17 : 0.0001, sound.ctx.currentTime, 0.3);
  sound.crowdEnabled = prefs.crowd;
  sound.crowd(prefs.sound && G_mode() !== 'menu' ? world.crowd : 0);
  // boots: a design you bought in the Store, or one of the free colours
  const design = prefs.bootDesign && prefs.owned.boots.includes(prefs.bootDesign) ? bootDesignById(prefs.bootDesign) : null;
  for (const f of Object.values(feet)) { f.setShape(design && design.shape ? design.shape : prefs.bootShape || 'classic'); if (design) f.setColor(design.upper, design); else f.setColor(BOOT_COLOURS[prefs.boot][1]); }   // (1.0) + boot shape · (2.0) a boot with its own shape (Crimson Edge) always has it
  // (0.8) goalkeeper gloves in the design you picked in the Store
  const gl = prefs.owned.gloves.includes(prefs.glove) ? prefs.glove : 'classic';
  if (gloves.designId !== gl) { gloves.setDesign(gloveById(gl)); gloves.designId = gl; }
  legs.setSockColor(SOCK_COLOURS[prefs.sock][1]);
  ball.setStyle(ballStyleNow());
  if (avatarReady) buildAvatar();
}
applyPrefs();

// ---------- the VR menu ----------
// (1.0) turning: Smooth · Smooth fast (hold the right stick) or Snap 30° · 45° · 60° · 90° (flick it)
const SNAPS = ['smooth', 'fast', 30, 45, 60, 90];   // (smooth speeds are set in applyPrefs)
// (4.0) two saves: your PLAYER career and your MANAGER career. `career` is the one being played right now
// (most of the game — fixtures, tables, cups, news, matches — works the same for both).
// (5.0) YOUR OWN CLUB (it takes the place of the club you picked, in every mode)
const MYCLUB_KEY = 'vrcm.myclub.v1';
let myClub = null;
try { myClub = JSON.parse(localStorage.getItem(MYCLUB_KEY)) || null; } catch (e) { myClub = null; }
if (myClub) applyMyClub(myClub);
const playerCareer = new Career(), mgrCareer = new ManagerCareer();
let career = playerCareer;
function useMgr(on) {
  if (G.match || G.halfMatch) return;   // (not in the middle of a game)
  if (!!G.mgrMode !== !!on && (G.room || G.press || G.tunnel || G.training || G.office)) clearScenes();   // (the other career's dressing room / press room goes)
  career = on ? mgrCareer : playerCareer; G.mgrMode = !!on;
}
avatarReady = true;
buildAvatar();
const menuMirror = new MenuMirror(scene);   // (1.0) the dressing-room mirror next to the menu
const menu = new Menu(scene, {
  state: () => ({
    inMatch: G.match || G.halfMatch ? (G.halfMatch ? 'HALF-TIME · ' : '') + matchLine() : null,
    // (2.0) full game replay: can the last game be watched here? / what's playing
    replayOK: !!(fullReplay && !fullReplay.active && fullReplay.canWatch(world.id, G.match)),
    lb: G.lb || null,   // (2.0) leaderboard
    replay: fullReplay && fullReplay.active ? { line: fullReplay.line(), t: fullReplay.time, len: fullReplay.length, playing: fullReplay.playing, speed: fullReplay.speed } : null,
    career: career.exists ? careerSummary() : null,
    mgr: G.mgrMode ? mgrView() : null,   // (4.0)
    hasMgr: mgrCareer.exists ? { club: mgrCareer.club, season: mgrCareer.data.season } : null,
    myClub: myClub ? { ...myClub, baseName: originalTeam(myClub.base).name } : null,   // (5.0)
    myOpts: { symbols: MY_SYMBOLS, shapes: MY_SHAPES, kits: MY_KITS, colours: MY_COLOURS },
    rating: ratings.view(),   // (1.0)
    fulltime: G.fulltime,
    inVR: G.mode === 'vr',
    mapId: world.id, mapName: mapLabel(world.id),
    cel: prefs.cel || 'none', celName: celName(prefs.cel || 'none'),   // (2.0)
    hurt: G.hurt ? { step: G.hurt.step, serious: G.hurt.serious, name: G.hurt.inj.name, days: daysText(G.hurt.inj.days), playOnDays: daysText(Math.round(G.hurt.inj.days * 1.4) + 1) } : null,   // (2.0)
    watching: !!(G.watch && G.match),
    invite: { can: canInvite(), approved: IV.approved, asked: IV.asked, code: canInvite() && prefs.invKey ? shortCode(pubOf(prefs.invKey)) : '', text: INVITE_TEXTS[IV.text], msg: IV.msg,
      pending: G.invite ? { name: G.invite.name, pid: G.invite.pid, text: G.invite.text, mapName: G.invite.map === 'practice' ? 'Practice Cage' : mapLabel(G.invite.map),
        mins: Math.max(1, Math.ceil((INVITE_LIFE - (Date.now() / 1000 - G.invite.at)) / 60)) } : null },   // (2.0)
    ball: prefs.ball, balls: [...BALLS, ...SHOP_BALLS.filter((b) => prefs.owned.balls.includes(b.id))], teams: TEAMS, name: prefs.name,
    coins: prefs.coins, owned: prefs.owned, owner: prefs.owner, playerId: prefs.owner ? OWNER_ID : prefs.playerId, badge: badgeFor(prefs.owner ? OWNER_ID : prefs.playerId, prefs.badgePick), badgeOn: prefs.showBadge !== false,
    badgePicks: !!picksFor(badgeOf(prefs.owner ? OWNER_ID : prefs.playerId)),   // (2.0) owner + co-owners can change their badge
    gift: prefs.giftShow && prefs.giftShow.length ? giftById(prefs.giftShow[0]) : null, idIndex: indexFromId, bootDesign: prefs.bootDesign, bootShape: prefs.bootShape || 'classic', hat: prefs.hat, shopBoots: SHOP_BOOTS, shopBalls: SHOP_BALLS, shopHats: SHOP_HATS, shopGloves: SHOP_GLOVES, glove: prefs.glove, bundles: BUNDLES, currency: localCurrency(), paymentsOn: PAYMENTS_ON, coinPacks: billing.ready ? billing.packs() : [],
    levels: DIFFICULTY,
    loading: G.load ? { p: G.load.p, text: G.load.text || 'Loading…' } : null,
    maps: MAPS.filter((m) => mapAvailable(m.id)),
    role: prefs.role, roleName: prefs.role === 'keeper' ? 'Goalkeeper' : 'Outfield',
    boot: prefs.boot, sock: prefs.sock, snap: prefs.snap, speed: prefs.speed, legSwing: LEG_SWING_NAMES[legSwingIdx()], commentary: prefs.commentary !== false, replays: prefs.replays !== false,
    bootHeight: calib.data.heightTrim, reach: prefs.reach, sound: prefs.sound, crowd: prefs.crowd, rainSound: prefs.rainSound !== false, quality: prefs.quality,
    online: typeof online === 'object' ? { phase: online.phase, mode: online.mode, region: online.region, regionName: REGIONS[online.region], msg: online.msg, code: online.code,
      host: online.active && online.isHost(), roster: online.active ? online.roster() : [], result: online.result, line: online.hudLine(), gsPhase: online.gs ? online.gs.phase : null,
      practices: online.practiceRows().map((p) => ({ ...p, mapName: practiceMapOk(p.map) ? mapLabel(p.map) : 'Practice Cage' })), listening: !!online.list,
      room: online.roomId, cageRoom: `vrcm-${online.region}-practice-1`, mapNow: online.active ? (online.mapNow() === 'practice' ? 'Practice Cage' : mapLabel(online.mapNow())) : '', requests: online.active ? online.friendRequests() : [],
      voice: { enabled: voice.enabled, micOn: voice.micOn, muteAll: voice.muteAll, hasMic: !!voice.mic, asking: voice.asking, error: voice.micError } } : null,
    voiceOn: prefs.voice !== false,
    onlineCount: typeof presence === 'object' ? presence.count : null,   // (0.9)
    friendCode: typeof presence === 'object' ? presence.myCode : '',
    friends: typeof presence === 'object' ? presence.rows().map((f) => ({ ...f, mapName: f.live && f.live.map ? (practiceMapOk(f.live.map) ? mapLabel(f.live.map) : 'Practice Cage') : '' })) : [],
    maxFriends: MAX_FRIENDS, friendLen: FRIEND_LEN, friendsLoading: typeof presence === 'object' && (presence.fetching || !presence.friendsAt),
    mapLabel: (id) => (id === 'practice' ? 'Practice Cage' : mapLabel(id)),
    regions: REGIONS, modes: Object.keys(MODES),
  }),
  click: () => sound.tick(),
  freePlay: () => { if (online.active) online.leave(true); menu.close(); placeForRole(); flash(G.mode === 'vr' ? 'Free play · hold Y for the menu' : 'Free play', '#93c5fd', 3); },
  setMap: (id) => { if (online.active) online.leave(false); loadMap(id); placeForRole(); menuReopen(); },
  setRole: (r) => { prefs.role = r; savePrefs(); applyPrefs(); },
  setBoot: (i) => { prefs.boot = i; prefs.bootDesign = null; savePrefs(); applyPrefs(); },
  setBootShape: (sh) => { prefs.bootShape = BOOT_SHAPES.includes(sh) ? sh : 'classic'; savePrefs(); applyPrefs(); },   // (1.0) Locker: Classic · Knit · Flow · (2.0) Blaze
  // owner code (typed on the keyboard) → you're A-0: every item, now and in future, is yours
  claimOwner: (code) => checkOwnerCode(code).then((ok) => {
    if (ok) { prefs.owner = true; giveOwnerEverything(); savePrefs(); applyPrefs(); }
    return ok;
  }),
  closeGift: (wear) => {
    const gid = prefs.giftShow && prefs.giftShow[0], gf = gid ? giftById(gid) : null;
    if (gf && wear) { const it = gf.items || {}; if (it.hats && it.hats[0]) prefs.hat = it.hats[0]; if (it.boots && it.boots[0]) prefs.bootDesign = it.boots[0]; if (it.balls && it.balls[0]) prefs.ball = it.balls[0]; if (it.gloves && it.gloves[0]) prefs.glove = it.gloves[0]; applyPrefs(); }
    if (prefs.giftShow) prefs.giftShow.shift();
    if (gid && prefs.netGifts) delete prefs.netGifts[gid];
    savePrefs();
  },
  equipHat: (id) => { prefs.hat = id && prefs.owned.hats.includes(id) ? id : null; savePrefs(); },
  equipBoot: (id) => { if (prefs.owned.boots.includes(id)) { prefs.bootDesign = id; savePrefs(); applyPrefs(); } },
  equipGlove: (id) => { if (prefs.owned.gloves.includes(id)) { prefs.glove = id; savePrefs(); applyPrefs(); } },
  // buy something in the Store: { ok } or { ok: false, reason }
  buy: (kind, id) => {
    const list = kind === 'boots' ? SHOP_BOOTS : kind === 'hats' ? SHOP_HATS : kind === 'gloves' ? SHOP_GLOVES : SHOP_BALLS, item = list.find((x) => x.id === id);
    if (!item) return { ok: false, reason: 'Not found' };
    if (prefs.owned[kind].includes(id)) return { ok: false, reason: 'You already own it' };
    if (item.bundle) return { ok: false, reason: 'Only in the OG Bundle' };
    if (item.giftOnly) return { ok: false, reason: 'Only as a gift' };
    if (!canGetLimited(item, prefs.playerId, prefs.owner)) return { ok: false, reason: 'Sold out: only for the first players' };
    if (!prefs.owner && prefs.coins < item.price) return { ok: false, reason: `You need ${item.price - prefs.coins} more coins` };
    if (!prefs.owner) prefs.coins -= item.price;      // the owner (A-0) gets everything free
    prefs.owned[kind].push(id);
    if (kind === 'boots') prefs.bootDesign = id; else if (kind === 'hats') prefs.hat = id; else if (kind === 'gloves') prefs.glove = id; else prefs.ball = id;   // wear / use it straight away
    savePrefs(); applyPrefs(); sound.roar();
    return { ok: true };
  },
  // real-money bundles: payments are not switched on (no payment account yet), so never pretend
  buyCoins: (sku) => buyCoins(sku),
  buyBundle: (id) => {
    const b = BUNDLES.find((x) => x.id === id);
    if (!b) return { ok: false, reason: 'Not found' };
    const ownsAll = Object.entries(b.items).every(([k, ids]) => ids.every((i) => prefs.owned[k].includes(i)));
    if (ownsAll) return { ok: false, reason: prefs.owner ? 'You own it (owner)' : 'You already own it' };
    if (!PAYMENTS_ON) return { ok: false, reason: 'Real-money payments aren\'t switched on yet' };
    return { ok: false, reason: 'Payments not available' };
  },
  ensureId: () => ensurePlayerId(),
  // ---- online (0.2) ----
  setRegion: (r) => { if (online.phase === 'off') { online.setRegion(r); prefs.region = r; savePrefs(); } },
  findMatch: (mode) => { ensurePlayerId(); online.findMatch(mode); },
  joinPractice: () => { ensurePlayerId(); online.joinPractice().then(() => { menu.close(); }); },
  browsePractice: () => online.browsePractice(),
  stopBrowse: () => online.stopBrowse(),
  makePractice: (id) => { ensurePlayerId(); online.makePractice(id === 'practice' || practiceMapOk(id) ? id : 'practice').then(() => { menu.close(); }); },
  joinPracticeRoom: (room, map) => { ensurePlayerId(); online.joinPracticeRoom(room, map).then(() => { menu.close(); }); },
  createPrivate: () => { ensurePlayerId(); online.createPrivate(); },
  joinPrivate: (code) => { ensurePlayerId(); return online.joinPrivate(code); },
  // (0.9) friends
  addFriend: (code) => presence.addFriend(code),
  friendAdd: (id) => online.sendFriendReq(id),            // (1.0) tap "Add" next to someone in your lobby
  friendAnswer: (id, yes) => online.answerFriend(id, yes),
  removeFriend: (code) => presence.removeFriend(code),
  newFriendCode: () => presence.newCode(),
  joinFriend: (code) => joinFriend(code),
  startPrivate: () => online.startPrivate(),
  leaveOnline: () => { online.leave(true); },
  // ---- voice chat ----
  toggleMic: () => { voice.setMic(!voice.micOn); },
  micAnswer: (yes) => micAnswer(yes),   // (0.9) the "allow your microphone?" question
  // (0.7) turn your badge off and on: others see the change within a few seconds
  // (1.0) the owner picks which badge to wear: Owner or any content creator badge
  // (2.0) the owner and co-owners can change which badge they wear
  pickBadge: () => { const pid = prefs.owner ? OWNER_ID : prefs.playerId, base = badgeOf(pid), P = picksFor(base); if (!P) return; const i = P.indexOf(badgeFor(pid, prefs.badgePick)); prefs.badgePick = P[(i + 1) % P.length]; prefs.showBadge = true; savePrefs(); },
  toggleBadge: () => { prefs.showBadge = prefs.showBadge === false; savePrefs(); flash(prefs.showBadge ? 'Your badge is ON' : 'Your badge is OFF · nobody can see it', '#facc15', 2.5); },
  toggleMuteAll: () => { voice.setMuteAll(!voice.muteAll); },
  toggleMute: (key) => { voice.toggleMute(key); },
  // REPORT a player (0.8): they're muted for good (remembered by player ID) and you get a report card.
  // (1.0) The report is also SENT (locked, so only VRCM helpers can read it) to the helper dashboard.
  reportPlayer: (p, reason) => {
    if (!voice.isMuted(p.key)) voice.toggleMute(p.key);
    let when = '';
    try { when = new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { when = new Date().toISOString().slice(0, 16).replace('T', ' '); }
    const R = { name: p.name || 'Player', pid: p.pid || '', reason, when, room: online.code ? `Private room ${online.code}` : online.mode ? `Online ${online.mode}` : 'Online',
      by: prefs.name || 'Player', byId: (prefs.owner ? OWNER_ID : prefs.playerId) || '', status: 'sending' };
    G.reportsSent = (G.reportsSent || 0) + 1;
    if (G.reportsSent > 12) { R.status = 'later'; return R; }   // (no spamming)
    const redraw = () => { try { if (menu.isOpen && menu.screen === 'reported') menu.draw(); } catch (e) { /* menu closed */ } };
    sendReport({ name: R.name, pid: R.pid, reason, room: online.roomId || R.room, mode: online.mode || online.phase || '', by: R.by, byId: R.byId, ver: VERSION }, window.__giftRelays ? { relays: window.__giftRelays, ms: 3000 } : {})
      .then((ok) => { R.status = ok ? 'sent' : 'later'; redraw(); }, () => { R.status = 'later'; redraw(); });
    return R;
  },
  setSock: (i) => { prefs.sock = i; savePrefs(); applyPrefs(); },
  setBall: (id) => { prefs.ball = id; savePrefs(); applyPrefs(); },
  setName: (n) => { const r = checkName(n); if (r.ok) { prefs.name = r.name; savePrefs(); } return r; },
  setVenue: (teamId) => { if (online.active) online.leave(false); loadMap('home:' + teamId); placeForRole(); menuReopen(); },
  adjust: (key, dir) => {
    if (key === 'snap') prefs.snap = SNAPS[(SNAPS.indexOf(prefs.snap) + dir + SNAPS.length) % SNAPS.length];
    if (key === 'speed') prefs.speed = Math.round(THREE.MathUtils.clamp(prefs.speed + dir * 0.05, 0.8, 1.3) * 100) / 100;
    if (key === 'legSwing') prefs.legMode = LEG_MODES[THREE.MathUtils.clamp(legSwingIdx() + dir, 0, LEG_MODES.length - 1)];

    if (key === 'sound') prefs.sound = !prefs.sound;
    if (key === 'crowd') prefs.crowd = !prefs.crowd;
    if (key === 'rain') prefs.rainSound = prefs.rainSound === false;   // (2.0) rain sound on/off
    if (key === 'commentary') { prefs.commentary = prefs.commentary === false; if (!prefs.commentary) commentary.stop(); }   // (0.9)
    if (key === 'replays') prefs.replays = prefs.replays === false;
    if (key === 'voice') { prefs.voice = prefs.voice === false; voice.setEnabled(prefs.voice); if (prefs.voice && online.active) online.startVoice(); }
    if (key === 'quality') prefs.quality = prefs.quality === '2k' ? 'normal' : '2k';

    savePrefs(); applyPrefs();
  },
  recalibrate: () => {
    menu.close();
    if (G.mode === 'vr') G.recalT = 3.5; else flash('Calibration only works in the headset', '#fca5a5', 3);
  },
  exit: () => { menu.close(); toMenu(); },
  // ---- career mode ----
  openCareer: () => { useMgr(false); menu.go(career.exists ? 'hub' : 'newlevel'); },
  onScreen: (sc) => { if (sc === 'main') useMgr(false); },   // (4.0) back on the home screen: your player career again
  // ---- (4.0) MANAGER CAREER ----
  openManager: () => { useMgr(true); menu.go(mgrCareer.exists ? 'mgr' : 'mgrLevel'); },
  mgrStart: (clubId) => { mgrCareer.startManager(clubId, G.newLevel || 'intermediate'); useMgr(true); G.mgrTalk = null; menu.go('mgr'); },
  mgrReset: () => { mgrCareer.reset(); menu.go('mgrLevel'); },
  mgrPlay: () => { if (mgrCareer.M && mgrCareer.M.sacked) { menu.go('mgrSacked'); return; } if (online.active || online.phase === 'searching') online.leave(true); useMgr(true); G.mgrTalk = { pre: null, ht: null }; startLockerRoom(); },
  mgrSimAll: () => { if (mgrCareer.M && mgrCareer.M.sacked) { menu.go('mgrSacked'); return; } mgrSimAll(); },
  mgrSwap: (slot, id) => { if (mgrLive()) return; mgrCareer.setSlot(slot, id); },
  mgrAuto: () => { if (!mgrLive()) mgrCareer.autoPick(); },
  mgrShape: (sh) => mgrShape(sh),
  mgrTactic: (k, v) => { mgrCareer.setTactic(k, v); mgrStyle(mgrLive()); },
  mgrTaker: (kind) => mgrTaker(kind),
  mgrTalk: (i) => mgrTalk(i),
  mgrSub: (off, on) => mgrSub(off, on),
  mgrUnsub: (off) => { const m = mgrLive(); if (m) m.mgrUnsub(off); },
  mgrGo: () => { menu.close(); leaveRoom(); },
  mgrSimRest: () => mgrSimRest(),
  mgrNewSeason: () => { if (mgrCareer.M && mgrCareer.M.sacked) { menu.go('mgrSacked'); return; } G.seasonEnd = mgrCareer.newSeason(); menu.draw(); },
  // (4.0) SQUAD, CONTRACTS AND TRANSFERS
  mgrBench: (i, id) => { if (!mgrLive()) mgrCareer.setBench(i, id); },
  mgrList: (id) => mgrCareer.toggleList(id),
  mgrRelease: (id) => { const r = mgrCareer.release(id); flash(r.msg, r.ok ? '#86efac' : '#fca5a5', 3); return r; },
  mgrRenew: (id) => mgrOffice('renew', id),
  mgrSign: (key) => mgrOffice('sign', key),
  mgrMarket: (div, line) => mgrCareer.transferList(div, line),
  mgrTarget: (key) => mgrTargetView(key),
  mgrBid: (key, fee) => { const t = mgrCareer.findTarget(key); if (!t) return { msg: 'He isn\'t there any more.' }; G.mgrBidMsg = { key, ...mgrCareer.bid(t, fee) }; return G.mgrBidMsg; },
  mgrOfferSet: (k, v) => { const O = G.office; if (O && !O.T.done) { O.T.offer[k] = v; } },
  mgrOffer: () => mgrOfferNow(),
  mgrLeaveOffice: () => leaveOffice(),
  mgrAccept: (oid) => { const r = mgrCareer.acceptOffer(oid); flash(r.msg, r.ok ? '#86efac' : '#fca5a5', 4); return r; },
  mgrReject: (oid) => mgrCareer.rejectOffer(oid),
  // (5.0) THE BOARD + NEW JOBS + THE ACADEMY
  mgrTakeJob: (id) => { if (G.match || G.halfMatch) return false; const ok = mgrCareer.takeJob(id); if (ok) { flash(`NEW JOB! You're the manager of ${mgrCareer.club.name}`, '#86efac', 5); sound.roar?.(); } return ok; },
  mgrStay: () => mgrCareer.stayAtClub(),
  mgrSignKid: (id) => { const r = mgrCareer.signKid(id); flash(r.msg, r.ok ? '#86efac' : '#fca5a5', 3); return r; },
  mgrFocusKid: (id) => { const r = mgrCareer.focusKid(id); if (r.msg) flash(r.msg, '#fca5a5', 3); return r; },
  mgrReleaseKid: (id) => mgrCareer.releaseKid(id),
  mgrPromoteKid: (id) => { const r = mgrCareer.promoteKid(id); flash(r.msg, r.ok ? '#86efac' : '#fca5a5', 3); return r; },
  // (5.0) YOUR OWN CLUB
  myClubCheck: (name) => checkClubName(name),
  myShortCheck: (sh) => checkShort(sh),
  myClubBase: (id) => originalTeam(id),
  saveMyClub: (cfg) => saveMyClub(cfg),
  removeMyClub: () => { myClub = null; try { localStorage.removeItem(MYCLUB_KEY); } catch (e) { /* ignore */ } applyMyClub(null); flash('Your club is gone — the old club is back', '#fde047', 3); },
  pickPos: (id) => { G.newPos = id; },
  startCareer: (clubId) => { career.start(G.newPos || 'ST', clubId, G.newLevel || 'intermediate'); menu.go('hub'); },
  pickLevel: (lv) => { G.newLevel = lv; },
  setDifficulty: (lv) => { career.setDifficulty(lv); },
  // DISCORD: leave VR (if needed) and open the invite in the browser
  openDiscord: () => {
    const url = 'https://discord.gg/cMqgFvrmb';
    const s = renderer.xr.getSession && renderer.xr.getSession();
    const w = window.open(url, '_blank', 'noopener');
    if (s) s.end().catch(() => {});
    if (!w) flash('Type discord.gg/cMqgFvrmb into your browser', '#fde047', 4);
  },
  readNews: () => { if (career.data.news && !career.data.news.seen) { career.data.news.seen = true; career.save(); } },
  resetCareer: () => { career.reset(); menu.go('newlevel'); },
  playMatch: () => {
    if (online.active || online.phase === 'searching') online.leave(true);
    if (career.exists && career.injured) { skipInjured(); return; }   // (0.8) injured: the team plays without you
    startMatch();
  },
  skipMatch: () => skipInjured(),
  medical: () => { if (online.active || online.phase === 'searching') online.leave(true); startMedical(); },
  resume: () => menu.close(),
  hurtPick: (k) => hurtPick(k),                       // (2.0) the injury question
  redPick: (k) => redPick(k),                         // (3.0) sent off: 'watch' or 'sim'
  inviteAsk: () => inviteAsk(), inviteSend: () => inviteSend(),   // (2.0) public invites
  inviteText: () => { IV.text = (IV.text + 1) % INVITE_TEXTS.length; menu.draw(); },
  inviteJoin: () => inviteJoin(), inviteLater: () => { G.invite = null; G.inviteShow = false; menu.go('main'); },
  watchSim: () => { if (G.watch && G.match) quickSimRest(); },   // (2.0) watching: skip to the final score
  // (2.0) LEADERBOARD
  openBoard: () => { G.lb = G.lb || { by: 'ovr' }; menu.go('leaderboard'); loadBoard(); },
  lbSort: (by) => { G.lb.by = by; buildBoard(); menu.draw(); },
  pickCel: (dir) => { const id = pickCel(dir); flash(CEL_IDS.includes(id) ? `Celebration: ${celName(id)} · look in the mirror` : 'No celebration', '#fde047', 2); menu.draw(); },   // (2.0)
  // (2.0) How to play: shown once, the first time the menu opens on the home screen (not mid-match)
  firstHowto: () => { if (prefs.seenHowto || G.match || G.mode !== 'vr') return false; prefs.seenHowto = true; savePrefs(); return true; },   // (in the headset only)
  // (2.0) full game replays
  watchReplay: () => startFullReplay(),
  replayToggle: () => { fullReplay.toggle(); menu.draw(); },
  replaySkip: (s) => { fullReplay.skip(s); menu.draw(); },
  replaySeek: (fr) => { fullReplay.seekFrac(fr); menu.draw(); },
  replaySpeed: () => { fullReplay.setSpeed(fullReplay.speed === 2 ? 1 : 2); menu.draw(); },
  replayExit: () => endFullReplay(true),
  quitMatch: () => { const mg = G.mgrMode; stopMatch(); menu.go(mg ? 'mgr' : 'hub'); },
  upgrade: (a) => { career.upgrade(a); },
  newSeason: () => { G.seasonEnd = career.newSeason(); payBonus(); menu.draw(); },
  // (0.8) PRESS CONFERENCE
  pressAnswer: (k) => { const a = career.pressAnswer(k); return a ? { ...a, reaction: pressReaction(a) } : null; },
  pressDone: () => { menu.close(); leavePress(); },
  pressSkip: () => { career.skipPress(); menu.close(); leavePress(); },
  // (0.8) AWARDS NIGHT: seeing them pays the coins for every award you won (once)
  seeAwards: () => {
    const aw = career.seasonAwards(); if (!aw) return;
    if (!aw.paid) {
      aw.paid = true;
      if (aw.coins > 0) { prefs.coins += aw.coins; savePrefs(); flash(`+${aw.coins.toLocaleString('en-GB')} coins for your award${aw.won.length > 1 ? 's' : ''}!`, '#facc15', 4); sound.roar?.(); }
    }
    aw.seen = true; career.save();
  },
  // transfer market (0.5)
  signFor: (id) => { const ok = career.signFor(id); payBonus(); return ok; },
  // (0.9) contracts
  contractSign: () => { const b = career.acceptContract(); career.data.contractNote = ''; if (b > 0) { prefs.coins += b; savePrefs(); flash(`New contract signed! +${b} coins signing bonus`, '#facc15', 4); sound.roar?.(); } },
  contractAsk: () => career.askMore(),
  contractDecline: () => { career.declineContract(); career.data.contractNote = ''; career.save(); },
  stayPut: () => career.stayPut(),
  // title celebrations (0.5)
  liftTrophy: () => { if (G.fulltime && G.fulltime.trophy) startCeremony(G.fulltime.trophy); },
});
// ---------- online (0.2) ----------
if (prefs.region !== 'eu' && prefs.region !== 'na') prefs.region = defaultRegion();
var voice = new Voice(() => sound.ctx);   // voice chat — online rooms only
voice.setEnabled(prefs.voice !== false);
var online = new Online({
  voice,
  scene, get ball() { return ball; }, get feet() { return feet; },
  me: () => ({ name: prefs.name || 'Player', pid: prefs.owner ? OWNER_ID : (prefs.playerId || ''), nb: prefs.showBadge === false, ovr: ratings.overall(), bd: picksFor(badgeOf(prefs.owner ? OWNER_ID : prefs.playerId)) ? (prefs.badgePick || undefined) : undefined,
    look: { boot: prefs.boot, bootDesign: prefs.bootDesign && prefs.owned.boots.includes(prefs.bootDesign) ? prefs.bootDesign : null, sock: prefs.sock, hat: prefs.hat && prefs.owned.hats.includes(prefs.hat) ? prefs.hat : null,
      bootShape: prefs.bootShape || 'classic', reach: +legReach(calib.data, 'right').toFixed(2), club: career.exists && career.club ? career.club.id : null } }),   // (1.0) boot shape + how long your legs are · (2.0) your career club (its kit in lobbies)
  head: (out) => { if (fullReplay && fullReplay.active) return out.copy(FRZ.head); rig.updateMatrixWorld(true); return camera.getWorldPosition(out); },
  headQuat: (out) => (fullReplay && fullReplay.active ? out.copy(FRZ.headQ) : camera.getWorldQuaternion(out)),
  bodyYaw: () => (fullReplay && fullReplay.active ? FRZ.bodyYaw : G.bodyYaw),
  eyeHeight: () => (G.mode === 'vr' ? (calib.data.headY || 1.6) : 1.7),
  loadArena: (key) => { if (world.id !== 'arena:' + key) loadMap('arena:' + key, false); CONFIG.role = 'outfield'; if (gloves.held) gloves.release(ball); gloves.on = false; loco.stop(); },
  leaveArena: () => { let m = 'starter'; try { m = localStorage.getItem('vrcm.map') || 'starter'; } catch (e) { /* ignore */ } loadMap(m.startsWith('arena:') ? 'starter' : m, false); applyPrefs(); placeForRole(); },
  arena: () => (world.arena ? world.arena.id : null),
  arenaInfo: () => world.arena,
  // public practice on any map (Hub, stadiums, club grounds…); unknown ids fall back to the cage
  loadPracticeMap: (id) => {
    if (!practiceMapOk(id)) id = 'arena:practice';
    if (world.id !== id) loadMap(id, false);
    CONFIG.role = 'outfield'; if (gloves.held) gloves.release(ball); gloves.on = false; loco.stop();
  },
  mapName: (id) => (id === 'practice' || id === 'arena:practice' ? 'Practice Cage' : mapLabel(id)),
  goalInfo: () => world.arena || { hx: L / 2, hz: W / 2, gw: CONFIG.goal.width, gh: CONFIG.goal.height, full: true },
  // (1.0) players' own balls in public practice (one each)
  newBall: (style) => { const b = new Ball(scene, { material: xbMaterial(style) }); b.setLights(world.ballLights); b.sync(); return b; },
  myBallStyle: () => ballStyleNow(),
  myGoal: (kind) => { if (kind !== 'empty') { ratings.add('shooting', 1, 'goal', 1.5); prefs.onlineGoals = (prefs.onlineGoals || 0) + 1; savePrefs(); myCelebrate(true); } },   // (2.0) + your celebration (the others see it)   // (1.0) you scored online (not into an empty net) · (2.0) counts for the leaderboard
  myDefend: () => { if (!gloves.on) ratings.add('defending', 1, 'tackle', 1); },          // (1.0) you won it back from the other team
  myPass: () => ratings.add('passing', 2, 'pass', 0.8),                                   // (1.0) your pass reached a team-mate
  // (1.0) add friends in a lobby
  friendCode: () => (typeof presence === 'object' ? presence.myCode : ''),
  isFriend: (code) => (prefs.friends || []).some((f) => f.code === code),
  addFriend: (code, name, pid) => presence.addFriend(code, name, pid),
  goalFx: (name, side) => { if (!world.arena) { goalFx(side || 0); world.screen.show('GOAL!', String(name).toUpperCase().slice(0, 14)); } else sound.goal(false); },
  setPlayer: (x, z, yaw) => { loco.stop(); setPlayer(x, z, yaw); },
  shiftPlayer: (dx, dz) => { rig.position.x += dx; rig.position.z += dz; },
  flash: (t, c, secs) => flash(t, c, secs),
  get sound() { return sound; },
  redraw: () => { if (menu.isOpen) menu.draw(); },
  openMenu: (scr) => openMenu(scr),
});

// (0.9) how many people are online + FRIENDS (js/presence.js): one small locked "I'm online" note a minute
var presence = new Presence({
  prefs, savePrefs,
  status: presenceStatus,
  wants: () => [menu.isOpen && (menu.screen === 'main' || menu.screen === 'online'), menu.isOpen && menu.screen === 'friends'],
  redraw: () => { if (menu.isOpen) menu.draw(); },
});
presence.start();
// (0.9) the match COMMENTATOR (js/commentary.js) — the headset's own voice; a caption if it has none
const NUM_WORDS = ['nil', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const commentary = new Commentator({
  enabled: () => prefs.commentary !== false && prefs.sound !== false && !online.active,
  vars: () => {
    const m = G.match || G.lastMatch, us = career.exists ? career.club : null, sc = m ? m.score : [0, 0];
    return { you: prefs.name || 'you', us: (us && us.name) || 'the home side', them: (m && m.opponent && m.opponent.name) || 'the visitors',
      score: `${NUM_WORDS[sc[0]] || sc[0]}, ${NUM_WORDS[sc[1]] || sc[1]}` };
  },
  caption: (t) => flash('🎙 ' + t, '#e2e8f0', 3),
});
// (0.9) a signing bonus from a new club (paid when you move)
function payBonus() {
  const D = career.data; if (!D || !(D.pendingBonus > 0)) return;
  prefs.coins += D.pendingBonus; savePrefs(); flash(`+${D.pendingBonus} coins signing bonus!`, '#facc15', 4);
  D.pendingBonus = 0; career.save();
}
// (2.0) FULL GAME REPLAYS (js/fullreplay.js): the whole match / online game is remembered; watch it as a
// flying camera — pause, 2× speed, back 10 s, tap the timeline — to find and film your clip
fullReplay = new FullReplay({
  scene,
  newBall: (style, mat) => { const b = new Ball(scene, { material: mat || xbMaterial(style) }); b.setLights(world.ballLights); b.sync(); return b; },
  mainBallMat: () => ball.mesh.material,
});
const FRZ = { head: new THREE.Vector3(), headQ: new THREE.Quaternion(), bodyYaw: 0, rigPos: new THREE.Vector3(), rigRot: 0, deskYaw: 0, deskPitch: 0, back: null, redrawT: 0,
  me: { h: new THREE.Vector3(), q: new THREE.Quaternion(), y: 0, l: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, r: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, s: 1.7 },
  look: null, lookT: 0, fly: new THREE.Vector3(), side: new THREE.Vector3() };
const GK_KIT_SRC = { shirt: '#22c55e', shorts: '#111827', trim: '#14532d' };   // (your keeper kit in a match)
const hexNum = (c) => (typeof c === 'string' ? parseInt(c.replace('#', ''), 16) : c);
// what to remember this frame (or null: nothing to record — free play, menus, a goal replay, a paused match)
function replaySource() {
  if (G.mode === 'menu' || replay.playing || G.cinema) return null;
  let key = null;
  if (G.match) { if (menu.isOpen) return null; key = G.match; }
  else if (online.active && online.room) key = 'online:' + (online.roomId || online.code || 'room');
  if (!key) return null;
  const P = FRZ.me;
  rig.updateMatrixWorld(true); camera.getWorldPosition(P.h); camera.getWorldQuaternion(P.q); P.y = G.bodyYaw;
  P.l.p.copy(feet.left.center); P.l.q.copy(feet.left.bootQ); P.r.p.copy(feet.right.center); P.r.q.copy(feet.right.bootQ);
  P.s = G.mode === 'vr' ? (calib.data.headY || 1.6) : 1.7;
  celOn(P, G.myCel, 'myCel');   // (2.0) your goal celebration, as the others saw it
  FRZ.lookT -= 1;
  if (!FRZ.look || FRZ.lookT <= 0) {   // your look (boots, socks, hat, name) — refreshed now and then
    FRZ.lookT = 300;
    const M = online.h.me();
    FRZ.look = { ...M.look, name: M.name, pid: M.pid, nb: M.nb, ovr: M.ovr, bd: M.bd };
  }
  let kit = PRACTICE_KIT, names = null;
  if (G.match) {
    const k = CONFIG.role === 'keeper' ? GK_KIT_SRC : (G.match.o.kits || [])[0];
    if (k && FRZ.kitFor !== k) { FRZ.kitFor = k; FRZ.kit = { name: 'You', shirt: hexNum(k.shirt), shorts: hexNum(k.shorts), trim: k.trim ? hexNum(k.trim) : undefined, css: typeof k.shirt === 'string' ? k.shirt : '#e5e7eb' }; }
    if (k) kit = FRZ.kit;
    names = [career.club ? career.club.short : 'YOU', G.match.opponent ? G.match.opponent.short : 'OPP'];
  } else { const t = online.teamOf(online.self); kit = t >= 0 ? ONLINE_KITS[t] : (clubKit(career.exists && career.club ? career.club.id : null) || PRACTICE_KIT); }   // (2.0) lobbies: your club's kit
  const S = FRZ.src || (FRZ.src = {});   // (one object, reused every frame: no garbage)
  S.key = key; S.mapId = world.id; S.ball = ball; S.match = G.match || null; S.names = names; S.minute = G.match ? G.match.minute : 0; S.score = G.match ? G.match.score : null;
  S.me = G.watch && G.match ? null : P; S.meLook = FRZ.look; S.meKit = kit; S.remotes = online.active ? online.remotes : null; S.xb = online.xb.size ? online.xb : null;   // (2.0: you came off: you're not in the replay any more)
  return S;
}
function startFullReplay() {
  if (!fullReplay || fullReplay.active || !fullReplay.canWatch(world.id, G.match)) return;
  rig.updateMatrixWorld(true); camera.getWorldPosition(FRZ.head); camera.getWorldQuaternion(FRZ.headQ);
  FRZ.bodyYaw = G.bodyYaw; FRZ.rigPos.copy(rig.position); FRZ.rigRot = rig.rotation.y; FRZ.deskYaw = desk.yaw; FRZ.deskPitch = desk.pitch;
  FRZ.back = G.match ? 'main' : G.fulltime ? (G.fulltime.mgr ? 'mgrFull' : 'fulltime') : null;   // where the menu goes back to afterwards (4.0: the manager's full time)
  if (gloves.held) gloves.release(ball);
  if (!fullReplay.start(G.match)) return;
  menu.close(); loco.stop(); rigVel.set(0, 0, 0);
  G.powerLatch.left = G.powerLatch.right = false;
  flash(G.mode === 'vr' ? 'REPLAY · left stick = fly · right stick = turn / up & down · A = pause · B = 2× speed · X = back 10 s · hold Y = menu'
    : 'REPLAY · move to fly, look with the mouse · C = pause · R = 2× speed', '#e2e8f0', 7);
}
function endFullReplay(reopen = true) {
  if (!fullReplay || !fullReplay.active) return;
  fullReplay.stop();
  rig.position.copy(FRZ.rigPos); rig.rotation.y = FRZ.rigRot; G.bodyYaw = FRZ.bodyYaw; desk.yaw = FRZ.deskYaw; desk.pitch = FRZ.deskPitch;
  ball.mesh.visible = true; ball.setLights(world.ballLights);
  for (const X of online.xb.values()) { X.ball.mesh.visible = true; X.ball.setLights(world.ballLights); }
  G.noKickT = 0.6; loco.stop(); rigVel.set(0, 0, 0); G.msgT = 0;
  if (reopen && FRZ.back && (FRZ.back !== 'main' || G.match)) openMenu(FRZ.back); else if (menu.isOpen) menu.close();
}
// while you watch: the real game is hidden (an online game carries on for everyone else)
function hideLiveForReplay() {
  ball.mesh.visible = false; for (const sh of ball.shadows) sh.visible = false;
  for (const X of online.xb.values()) { X.ball.mesh.visible = false; for (const sh of X.ball.shadows) sh.visible = false; }
  for (const r of online.remotes.values()) r.group.visible = false;
  feet.left.mesh.visible = feet.right.mesh.visible = false; legs.visible = false; gloves.setVisible(false);
}
// fly: dir = where you look (forward), sx/sy = stick, up = rise/sink, fast = ×3
function replayFly(dt, sx, sy, up, fast) {
  camera.getWorldDirection(FRZ.fly);
  FRZ.side.set(-FRZ.fly.z, 0, FRZ.fly.x).normalize();
  const sp = 4.5 * (fast ? 3 : 1) * dt;
  rig.position.addScaledVector(FRZ.fly, -sy * sp).addScaledVector(FRZ.side, sx * sp);
  rig.position.y += up * 3 * (fast ? 2 : 1) * dt;
  const camY = G.mode === 'vr' ? camera.position.y : (G.viewH || 1.7);
  rig.position.y = THREE.MathUtils.clamp(rig.position.y, 0.12 - camY, 45);
  const PL = CONFIG.pitch.length, PW = CONFIG.pitch.width;
  rig.position.x = THREE.MathUtils.clamp(rig.position.x, -PL / 2 - 40, PL / 2 + 40);
  rig.position.z = THREE.MathUtils.clamp(rig.position.z, -PW / 2 - 40, PW / 2 + 40);
}
function replayVR(dt, Lh, Rh) {
  // hold Y: the replay menu (timeline, speed, exit)
  if (Lh.down(BTN.B)) { G.bHold += dt; if (G.bHold >= 0.5 && !G.bToggled) { G.bToggled = true; if (menu.isOpen) menu.close(); else openMenu('replay'); } }
  else { G.bHold = 0; G.bToggled = false; }
  if (menu.isOpen) {
    menu.update(input);
    FRZ.redrawT -= dt; if (FRZ.redrawT <= 0 && menu.screen === 'replay') { FRZ.redrawT = 0.25; menu.draw(); }
  } else {
    if (Rh.pressed(BTN.A)) fullReplay.toggle();
    if (Rh.pressed(BTN.B)) fullReplay.setSpeed(fullReplay.speed === 2 ? 1 : 2);
    if (Lh.pressed(BTN.A)) fullReplay.skip(-10);
    const dz = (a) => (Math.abs(a) < 0.15 ? 0 : a);
    const ry = dz(Rh.stick.y), rx = dz(Rh.stick.x);
    replayFly(dt, dz(Lh.stick.x), dz(Lh.stick.y), Math.abs(ry) > Math.abs(rx) * 0.8 ? -ry : 0, Lh.down(BTN.GRIP) || Rh.down(BTN.GRIP));
    // turning: the same as in the game (smooth, or snap)
    const m = Math.abs(rx);
    if (CONFIG.move.smoothTurn) { if (m > 0.15 && m >= Math.abs(ry)) snapTurn(-Math.sign(rx) * THREE.MathUtils.degToRad(CONFIG.move.smoothTurn) * Math.pow((m - 0.15) / 0.85, 1.6) * Math.min(dt, 0.05)); G.snapReady = m < 0.3; }
    else { if (m > 0.7 && G.snapReady) { snapTurn(-Math.sign(rx) * THREE.MathUtils.degToRad(CONFIG.move.snapTurnDegrees)); G.snapReady = false; } if (m < 0.3) G.snapReady = true; }
  }
  if (online.active) physics(dt, false);   // an online game keeps going for everyone else (your boots are out of it)
  fullReplay.step(dt);
  if (fullReplay.v && fullReplay.v.m) fullReplay.v.m.lod(headWorld);   // (2.0) the replay camera flies: detail follows it
  replayHud(dt);
}
function replayDesk(dt, want, ev) {
  rig.rotation.y = desk.yaw;
  camera.position.set(0, G.viewH || 1.7, 0);
  camera.rotation.set(desk.pitch, 0, 0);
  headInfo();
  if (!menu.isOpen) {
    replayFly(dt, want.stick.x, -want.stick.y, 0, want.sprint);
    if (ev.call) fullReplay.toggle();
    if (ev.reset) fullReplay.setSpeed(fullReplay.speed === 2 ? 1 : 2);
  } else { FRZ.redrawT -= dt; if (FRZ.redrawT <= 0 && menu.screen === 'replay') { FRZ.redrawT = 0.25; menu.draw(); } }
  if (online.active) physics(dt, false);
  fullReplay.step(dt);
  if (fullReplay.v && fullReplay.v.m) fullReplay.v.m.lod(headWorld);
  replayHud(dt);
}
function replayHud(dt) {
  sound.update(dt);
  G.msgT = Math.max(0, G.msgT - dt);
  const vr = G.mode === 'vr';
  hud.update(dt, { role: CONFIG.role, state: 'idle', speed: 0, carrying: false, ballSprint: 0, inBox: false, dashCool: 0, lastKick: G.lastKick, calibProgress: 0,
    message: G.msgT > 0 ? G.msg : '', messageColor: G.msgColor || '#fff',
    hint: `${fullReplay.line()} · ${vr ? 'A pause · B 2× · X −10 s · hold Y menu' : 'C pause · R 2×'}` });
}

// (0.9) GOAL REPLAYS (js/replay.js): the last few seconds again, in slow motion, after the celebration starts
const replay = new Replay();
function replayGoal() {
  if (prefs.replays === false || online.active || !G.match || G.match.so) return;
  replay.mark(); G.replayAt = G.time + 2.4;
}
function replayStart() {
  world.screen.show('REPLAY', 'GOAL'); G.screenHoldT = 99;
  flash('▶ REPLAY · slow motion · press A to skip', '#e2e8f0', 30);
}
function replayDone() {
  G.screenHoldT = 0; if (G.msg && G.msg.startsWith('▶ REPLAY')) G.msgT = 0;
}
// (0.9) MATCH WEATHER (js/weather.js): rain (skiddy ball, keepers spill it) or wind (long balls drift)
const rain = new Rain();
function applyWeather() {
  const W = G.weather; if (!W || W.kind === 'clear') return;
  if (W.kind === 'rain') {
    for (const k in WET) CONFIG.ball[k] = (BALL_DEFAULTS[k] * WET[k]);
    renderer.toneMappingExposure = world.exposure * 0.8;
    rain.show(scene, true); sound.rain(true);
  }
}
// (5.0) a COLD NIGHT? Night matches in the winter months (November – March) always are; other night matches sometimes.
// 0 = not cold, up to 1 = freezing. (Day matches at the small grounds are never cold enough to see your breath.)
function coldNight(seed) {
  const bg = scene.background, night = !!(bg && bg.isColor && bg.r + bg.g + bg.b < 0.3);
  if (!night) return 0;
  const mo = new Date().getMonth(), winter = mo >= 10 || mo <= 2;
  let h = 7; for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) % 100003;
  return winter ? (mo === 11 || mo <= 1 ? 1 : 0.7) : (h % 100 < 25 ? 0.6 : 0);
}
// (5.0) DERBY DAY: the home fans hold up a giant banner over their end (club colours, the badge, the name)
function derbyTifo(team) {
  const S = world.tifo; if (!S) return null;
  const W2 = 1024, H2 = Math.max(128, Math.min(512, Math.round(1024 * S.h / S.w)));
  const c = document.createElement('canvas'); c.width = W2; c.height = H2;
  const g = c.getContext('2d'), c1 = team.c1, c2 = team.c2 === team.c1 ? '#ffffff' : team.c2;
  const n = 14; for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? c2 : c1; g.fillRect((W2 / n) * i, 0, W2 / n + 1, H2); }
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 0, W2, H2 * 0.08); g.fillRect(0, H2 * 0.92, W2, H2 * 0.08);
  const bs = H2 * 0.78; g.drawImage(badgeCanvas(team, 256), W2 / 2 - bs / 2, H2 / 2 - bs / 2, bs, bs);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const word = (t, x) => { let fs = Math.round(H2 * 0.3); g.font = `italic 900 ${fs}px sans-serif`; while (g.measureText(t).width > W2 * 0.3 && fs > 12) { fs -= 2; g.font = `italic 900 ${fs}px sans-serif`; }
    g.lineWidth = fs * 0.14; g.strokeStyle = '#0b0f18'; g.strokeText(t, x, H2 / 2); g.fillStyle = '#ffffff'; g.fillText(t, x, H2 / 2); };
  word('OUR CITY', W2 * 0.2); word(team.short, W2 * 0.8);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide });
  G.tifoT = G.tifoT || { value: 0 };
  mat.onBeforeCompile = (sh) => {   // it ripples gently, like a big sheet held up by the crowd
    sh.uniforms.uT = G.tifoT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += sin(position.x * 0.45 + uT * 1.6) * 0.14 + sin(position.y * 0.9 + position.x * 0.21 + uT * 2.3) * 0.07;');
  };
  mat.customProgramCacheKey = () => 'vrcm-tifo';
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(S.w, S.h, 24, 6), mat);
  mesh.position.copy(S.pos); mesh.rotation.order = 'YXZ'; mesh.rotation.set(-S.tilt, S.rotY, 0);
  world.group.add(mesh);
  return mesh;
}
function clearTifo() {
  if (!G.tifo) return;
  G.tifo.parent?.remove(G.tifo); G.tifo.geometry.dispose(); G.tifo.material.map?.dispose(); G.tifo.material.dispose(); G.tifo = null;
}
function clearWeather() {
  rain.show(scene, false); sound.rain(false); CONFIG.wind.x = 0; CONFIG.wind.z = 0;
  Object.assign(CONFIG.ball, BALL_DEFAULTS, world.ballFeel || {}); renderer.toneMappingExposure = world.exposure;
}
// which way the wind blows, for you
function windWords(W, m) {
  const along = (W.x * m.dir(0)) / W.speed;
  return along > 0.6 ? 'behind you, toward their goal' : along < -0.6 ? 'in your face, toward your goal' : 'across the pitch';
}
// what your friends see (only people with your friend code can read it)
function presenceStatus() {
  const base = { pid: prefs.owner ? OWNER_ID : (prefs.playerId || ''), name: prefs.name || 'Player' };
  const ph = online.phase;
  if (ph === 'private' && online.code) return { ...base, where: 'private', code: online.code };
  if (ph === 'practice' && online.roomId) return { ...base, where: 'practice', room: online.roomId, map: online.mapNow() };
  if (ph === 'match') return { ...base, where: 'match', mode: online.mode || '' };
  if (ph === 'searching') return { ...base, where: 'searching' };
  return { ...base, where: 'solo' };
}
// join a friend: their private room (they don't need to tell you the code) or their public practice
function joinFriend(code) {
  const s = presence.friends.get(code);
  if (!s) return false;
  ensurePlayerId();
  if (s.where === 'private' && s.code) { online.joinPrivate(s.code); return true; }
  if (s.where === 'practice' && s.room && /^vrcm-(eu|na)-practice-[a-z0-9]{1,12}$/.test(s.room)) {
    online.joinPracticeRoom(s.room, practiceMapOk(s.map) ? s.map : 'practice'); return true;
  }
  return false;
}
online.setRegion(prefs.region);
window.__online = online;

// after switching map the player moved, so re-open the menu in front of them
function menuReopen() { const sc = menu.screen; headInfo(); menu.open(sc, headWorld, G.bodyYaw); }
function openMenu(screen = 'main') {
  if (screen === 'main' && G.invite && G.inviteShow && !inviteBusy()) { screen = 'invite'; G.inviteShow = false; }   // (2.0) an invite is waiting
  headInfo(); menu.open(screen, headWorld, G.bodyYaw);
}
// ---------- (2.0) PUBLIC INVITES (js/invites.js): AJayy + Doxyy invite everyone to their lobby ----------
const myPid = () => (prefs.owner ? OWNER_ID : prefs.playerId) || null;
const canInvite = () => INVITE_PIDS.includes(myPid());
const inviteBusy = () => !!(G.match || G.tunnel || G.ceremony || G.press || G.cinema || G.halfMatch || (fullReplay && fullReplay.active));
const IV = { approved: null, asked: false, sentAt: 0, text: 0, msg: '', pollT: null };
function invKey() { if (!prefs.invKey) { prefs.invKey = newSecret(); savePrefs(); } return prefs.invKey; }
const relayOpts = () => (window.__giftRelays ? { relays: window.__giftRelays, ms: 3000 } : {});
async function inviteCheck(fresh = false) {   // is my invite key approved?
  if (!canInvite() || typeof WebSocket === 'undefined') return;
  try {
    const ok = await fetchApprovals(relayOpts(), fresh), A = ok.get(myPid()), was = IV.approved;
    IV.approved = !!(A && prefs.invKey && A.key === pubOf(prefs.invKey));
    if (IV.approved && was === false) { IV.msg = 'Invites are on! Tap “Invite everyone” in a public lobby'; flash('📣 Invites approved', '#fde047', 3); }
  }
  catch (e) { /* no internet */ }
  if (menu.isOpen) menu.draw();
}
async function inviteAsk() {
  if (!canInvite()) return;
  IV.msg = 'Asking…'; menu.draw();
  try {
    const r = await publishInvite(requestEvent(invKey(), myPid(), prefs.name || 'Player'), relayOpts());
    IV.asked = r.ok > 0; IV.msg = r.ok > 0 ? `Asked! Approve code ${shortCode(pubOf(invKey()))} on the Helper Dashboard` : 'Couldn\'t reach the network · try again';
  } catch (e) { IV.msg = 'Couldn\'t reach the network · try again'; }
  menu.draw();
  if (IV.asked && !IV.pollT) { let n = 0; IV.pollT = setInterval(() => { if (IV.approved || ++n > 40) { clearInterval(IV.pollT); IV.pollT = null; return; } inviteCheck(true); }, 15000); }
}
async function inviteSend() {
  if (!canInvite() || !IV.approved) return;
  if (online.phase !== 'practice' || !online.roomId) { IV.msg = 'Go into a public lobby first'; menu.draw(); return; }
  const wait = 120 - (Date.now() - IV.sentAt) / 1000;
  if (wait > 0) { IV.msg = `You can send another invite in ${Math.ceil(wait)} s`; menu.draw(); return; }
  IV.msg = 'Sending…'; menu.draw();
  try {
    const r = await publishInvite(inviteEvent(invKey(), { pid: myPid(), name: prefs.name || 'Player', room: online.roomId, map: online.mapNow(), text: INVITE_TEXTS[IV.text] }), relayOpts());
    if (r.ok > 0) { IV.sentAt = Date.now(); IV.msg = 'Invite sent to everyone! It lasts 10 minutes'; flash('📣 Invite sent to everyone', '#fde047', 3); }
    else IV.msg = 'Couldn\'t reach the network · try again';
  } catch (e) { IV.msg = 'Couldn\'t reach the network · try again'; }
  menu.draw();
}
// everyone: look for invites every minute
async function invitePoll() {
  if (typeof WebSocket === 'undefined') return;
  let list = [];
  try { list = await fetchInvites(relayOpts()); } catch (e) { return; }
  prefs.invSeen = prefs.invSeen || [];
  const me = myPid(), nowS = Date.now() / 1000;
  const inv = list.find((i) => i.pid !== me && !prefs.invSeen.includes(i.id) && !(online.active && online.roomId === i.room) && nowS - i.at < INVITE_LIFE);
  if (!inv) return;
  prefs.invSeen = [...prefs.invSeen, inv.id].slice(-30); savePrefs();
  G.invite = inv; G.inviteShow = true;
  if (menu.isOpen && !inviteBusy() && !['name', 'hurt', 'fulltime', 'loading', 'replay'].includes(menu.screen)) { G.inviteShow = false; menu.go('invite'); }
  else if (!G.match) flash(`📣 ${inv.name} invites everyone to their lobby · open the menu to join`, '#fde047', 6);
}
function inviteJoin() {
  const inv = G.invite; G.invite = null; G.inviteShow = false;
  if (!inv || Date.now() / 1000 - inv.at > INVITE_LIFE) { flash('That invite has run out', '#fca5a5', 3); menu.go('main'); return; }
  if (inviteBusy()) { flash('Finish what you\'re playing first', '#fca5a5', 3); return; }
  online.joinPracticeRoom(inv.room, inv.map); menu.go('online');
}
setTimeout(() => { invitePoll(); inviteCheck(); }, 6000); setInterval(invitePoll, 60000);

// ---------- (2.0) GOAL CELEBRATIONS ----------
// you scored: online, everyone else's game plays your celebration on your avatar (celebrations.js);
// it's also kept in the full replay. Your own view never moves.
const celScratch = newScratch();
function myCelebrate(online_) {
  const id = prefs.cel || 'none';
  if (!CEL_IDS.includes(id)) return;
  if (online_ && online.active) online.celebrate(id);
  G.myCel = { id, t0: performance.now(), t: 0, a: null, m: 1 };
}
// P: a pose to change (if a celebration is playing) · key: where it's kept in G (cleared when it ends)
function celOn(P, c, key) {
  clearCel(P);
  if (!c) return;
  c.t = (performance.now() - c.t0) / 1000;
  if (c.t > CEL_TOTAL) { G[key] = null; return; }
  if (!c.a) c.a = startOf(P, c.m);
  celebratePose(c, P, celScratch);
}
function pickCel(dir = 1) {
  const ids = CELEBRATIONS.map((c) => c[0]);
  const i = Math.max(0, ids.indexOf(prefs.cel || 'none'));
  prefs.cel = ids[(i + dir + ids.length) % ids.length]; savePrefs();
  G.celPreview = CEL_IDS.includes(prefs.cel) ? { id: prefs.cel, t0: performance.now(), t: 0, a: null, m: 0 } : null;   // show it in the mirror
  return prefs.cel;
}

// ---------- mirror (Hub): you, the way OTHER PLAYERS see you online ----------
// (0.8) your online player model (avatar.js, through remote.js) stands in the mirror world
// (world.js) and copies your real head and boots every frame — sharp in VR, and cheap.
var avatar; // (var without a value: hoisted, so the mirror can be set up early)
function myLook() {
  return { name: prefs.name || 'Player', pid: '', self: true, boot: prefs.boot, sock: prefs.sock,
    bootDesign: prefs.bootDesign && prefs.owned.boots.includes(prefs.bootDesign) ? prefs.bootDesign : null,
    hat: prefs.hat && prefs.owned.hats.includes(prefs.hat) ? prefs.hat : null,
    bootShape: prefs.bootShape || 'classic', reach: +legReach(calib.data, 'right').toFixed(2) };
}
function buildAvatar() {
  if (avatar) { avatar.dispose(); (avatar.mirrorMats || []).forEach((m) => m.dispose()); avatar = null; }
  if (!world || !world.mirror) return;
  const kit = career.exists && career.club ? homeKit(career.club) : { shirt: '#1e3a8a', shorts: '#ffffff', socks: '#1e3a8a' };
  avatar = new RemotePlayer(world.mirror.world, 'mirror');
  avatar.setLook(myLook(), { ...kit, name: 'Mirror', socks: kit.socks ?? kit.shirt, css: '#ffffff' });   // (2.0: the whole club kit — pattern, badge, sponsor)
  // only drawn inside the mirror, after the mirror's backdrop
  const done = new Map();
  avatar.group.traverse((o) => {
    if (o.isSprite) { o.visible = false; return; }        // no name tag in the mirror
    if (!o.material) return;
    o.renderOrder = world.mirror.order;
    const one = (m) => { if (!done.has(m)) done.set(m, mirrorOnly(m)); return done.get(m); };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
  });
  avatar.mirrorMats = [...done.values()];
}
// (1.0) the DRESSING-ROOM MIRROR next to the menu: the same model as the Hub mirror, in its own mirror world
var menuAvatar = null;
function menuKit() { return career.exists && career.club ? homeKit(career.club) : { shirt: '#1e3a8a', shorts: '#ffffff', socks: '#1e3a8a' }; }
function buildMenuAvatar() {
  const kit = menuKit(), key = JSON.stringify([myLook(), kit]);
  if (menuAvatar && menuAvatar.lookStamp === key) return;
  if (menuAvatar) { menuAvatar.dispose(); (menuAvatar.mirrorMats || []).forEach((m) => m.dispose()); menuAvatar = null; }
  menuAvatar = new RemotePlayer(menuMirror.world, 'menumirror');
  menuAvatar.setLook(myLook(), { ...kit, name: 'Mirror', socks: kit.socks ?? kit.shirt, css: '#ffffff' });   // (2.0: the whole club kit)
  const done = new Map();
  menuAvatar.group.traverse((o) => {
    if (o.isSprite) { o.visible = false; return; }
    if (!o.material) return;
    o.renderOrder = MENU_MIRROR_ORDER;
    const one = (m) => { if (!done.has(m)) done.set(m, inMenuMirror(m)); return done.get(m); };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
  });
  menuAvatar.mirrorMats = [...done.values()];
  menuAvatar.lookStamp = key;
}
function placeMenuMirror() {
  const sp = menu.mirrorSpot;
  if (!sp || menu.screen === 'loading' || !avatarReady || G.office) { menuMirror.show(false); return; }   // (4.0: not in your office — it would hide the player)
  try {
    buildMenuAvatar();
    menuMirror.setName(prefs.name || 'Player', career.exists && career.club ? career.club.name.toUpperCase() : 'LOOKING GOOD');
    menuMirror.place(sp.x, sp.z, sp.yaw, sp.headY, headWorld);
    menuMirror.show(true);
    updateMenuMirror();
  } catch (e) { console.warn('menu mirror', e); menuMirror.show(false); }
}
function updateMenuMirror() {
  if (!menuMirror.on) return;
  if (!menu.isOpen || menu.screen === 'loading') { menuMirror.show(false); return; }
  if (!menuAvatar) return;
  const P = menuAvatar.pose;
  P.h.copy(headWorld); camera.getWorldQuaternion(P.q); P.y = G.bodyYaw;
  P.s = G.mode === 'vr' ? (calib.data.headY || 1.6) : 1.7;
  P.l.p.copy(feet.left.center); P.l.q.copy(feet.left.bootQ);
  P.r.p.copy(feet.right.center); P.r.q.copy(feet.right.bootQ);
  celOn(P, G.celPreview, 'celPreview');   // (2.0) trying a celebration in the Locker: the mirror shows it
  menuAvatar.apply();
}
menu.onOpen = () => placeMenuMirror();
menu.onClose = () => { menuMirror.show(false); G.noKickT = Math.max(G.noKickT || 0, 0.3); };   // (boots jump back to your controllers: no kick for a moment)

function updateMirror() {
  if (!world || !world.mirror) return;
  const near = Math.hypot(headWorld.x - world.mirror.pos.x, headWorld.z - world.mirror.pos.z) < 14;
  for (const p of world.mirror.parts) p.visible = near;   // the mirror only costs anything when you're near it
  if (!avatar || !near) return;
  // the same pose that is sent to other players (online.js)
  const P = avatar.pose;
  P.h.copy(headWorld); camera.getWorldQuaternion(P.q); P.y = G.bodyYaw;
  P.s = G.mode === 'vr' ? (calib.data.headY || 1.6) : 1.7;
  P.l.p.copy(feet.left.center); P.l.q.copy(feet.left.bootQ);
  P.r.p.copy(feet.right.center); P.r.q.copy(feet.right.bootQ);
  avatar.apply();
}

// ---------- loading screen: shown when you start. In VR it then CLOSES (0.8): you start on the
// pitch and hold Y for the menu. (Test mode on a computer still goes to the main menu.) ----------
function startLoading() {
  G.load = { t0: performance.now(), t: 0, p: 0, done: false, redraw: 0 };
  openMenu('loading');
  // 0.2.1: every player gets their ID (A-1, A-2 …) the first time they start the game in VR
  if (!navigator.webdriver) ensurePlayerId();
  Promise.race([sound.preload(), new Promise((r) => setTimeout(r, 8000))]).then(() => { G.load.done = true; });
}
function updateLoading(dt) {
  const L = G.load;
  if (!L || !menu.isOpen || menu.screen !== 'loading') return;
  L.t = (performance.now() - L.t0) / 1000; // real seconds (not game time)
  const target = L.done ? 1 : Math.min(0.9, L.t / 2.5);
  L.p += (target - L.p) * Math.min(1, dt * 4);
  L.text = L.p < 0.3 ? 'Building the stadium…' : L.p < 0.6 ? 'Warming up the crowd…' : L.p < 0.97 ? 'Lacing up your boots…' : 'Ready!';
  L.redraw -= dt;
  if (L.redraw <= 0) { L.redraw = 0.1; menu.draw(); }
  if (L.done && L.t > 1.8 && L.p > 0.98) {
    G.load = null;
    if (G.mode === 'vr') {
      menu.close();
      flash('Welcome! Hold Y to open the menu', '#93c5fd', 6);
      const hint = G.calibHint; G.calibHint = null;   // the calibration tip comes after the welcome
      const now = performance.now();
      if (hint) { G.hint = hint; G.hintAt = now + 6500; }
      G.micAskAt = now + 5000;                          // (0.9) 5 s in: "Do you want to allow your microphone?"

    } else {
      menu.go('main');
      flash('Welcome!', '#93c5fd', 4);
    }
  }
}

// ---------- (0.9) start-up questions: the microphone (5 s in), then the calibration tip ----------
// They wait while a menu is open or a match / tunnel / ceremony is on, so they never pop up in the middle of something.
const MIC_NO_DAYS = 7;   // "No thanks" = we don't ask again for a week (Settings › Voice chat still works)
function busyNow() { return menu.isOpen || !!(G.match || G.tunnel || G.ceremony || G.press || G.room || G.load) || !!(fullReplay && fullReplay.active); }
function startTimers() {
  const now = performance.now();
  if (G.micAskAt && now >= G.micAskAt) {
    if (busyNow()) G.micAskAt = now + 1000;
    else { G.micAskAt = 0; G.micChecking = true; micNeeded().then((ask) => { G.micChecking = false; if (ask && G.mode === 'vr' && !busyNow()) openMenu('mic'); }); }
  }
  if (G.hintAt && now >= G.hintAt && !G.micAskAt && !G.micChecking) {
    if (busyNow()) G.hintAt = now + 1000;
    else { G.hintAt = 0; if (G.mode === 'vr' && G.hint) flash(G.hint, '#fde047', 7); G.hint = null; }
  }
}
// ask only if voice chat is on, they didn't say "No thanks" this week, and the Quest hasn't already
// been told yes (or no — then only Quest Settings can change it, and the voice chat screen says how)
async function micNeeded() {
  if (prefs.voice === false || !voice.enabled) return false;
  if (prefs.micNo && Date.now() - prefs.micNo < MIC_NO_DAYS * 864e5) return false;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;
  try { const p = await navigator.permissions.query({ name: 'microphone' }); if (p.state === 'granted' || p.state === 'denied') return false; } catch (e) { /* can't tell: ask */ }
  return true;
}
function micAnswer(yes) {
  menu.close();
  if (G.hint) G.hintAt = Math.max(G.hintAt || 0, performance.now() + 4000);   // the calibration tip waits until this message has gone
  if (!yes) { prefs.micNo = Date.now(); savePrefs(); flash('OK · turn voice chat on any time in Settings', '#93c5fd', 3); return; }
  prefs.micNo = 0; savePrefs();
  // the Quest shows its own "Allow microphone?" box now
  voice.startMic().then((m) => {
    if (m) { flash('Microphone allowed ✓ · you can talk in online games', '#4ade80', 3.5); if (!online.active) voice.stopMic(); }   // (only on in online rooms)
    else if (voice.micError) flash(voice.micError, '#fca5a5', 7);
  });
}

// ---------- game state ----------
var G = {
  headVel: new THREE.Vector3(), prevHead: null,
  mode: 'menu',        // 'menu' | 'vr' | 'desktop'
  time: 0,
  lastKick: 0,
  msg: '', msgT: 0, msgColor: '#fff',
  goalLock: 0,         // seconds until ball resets after a goal / out
  pendingReset: null,
  bodyYaw: -Math.PI / 2,
  powerLatch: { left: false, right: false },
  lastGrip: { left: new THREE.Vector3(), right: new THREE.Vector3() },   // last controller spot (tracking glitch guard)
  snapReady: true,
  dashMsgT: 0,
  recalT: 0,          // recalibration countdown
  openMenuSoon: false, // open the menu once the headset pose is known
  bHold: 0, bToggled: false,
  match: null, fulltime: null, newPos: null,
};
const flash = (t, col = '#fff', secs = 2.2) => { G.msg = t; G.msgT = secs; G.msgColor = col; };

const v = new THREE.Vector3(), headWorld = new THREE.Vector3(), headLocal = new THREE.Vector3(),
  fwd = new THREE.Vector3(), tgt = new THREE.Vector3(), rigVel = new THREE.Vector3(),
  _bodyV0 = new THREE.Vector3();   // (3.0) the ball's speed just before it hits a player's body
const EAR = { pos: headWorld, right: new THREE.Vector3(1, 0, 0) };   // (0.8) your ears, for ball sounds
sound.ear = EAR;

// ---------- kick-off positions ----------
function placeForRole() {
  loco.stop();
  if (CONFIG.role === 'keeper') {
    setPlayer(-L / 2 + 1.2, 0, -Math.PI / 2);          // on your goal line, facing up the pitch
    ball.place(-L / 2 + 11, 0);                         // penalty spot
  } else {
    setPlayer(-1.5, 0, -Math.PI / 2);                    // just behind the centre spot
    ball.place(0, 0);
  }
}
// Put the player's HEAD at (x,z) facing yaw, whatever their spot in the room.
function setPlayer(x, z, yaw) {
  rig.rotation.y = yaw;
  desk.yaw = yaw;
  rig.position.set(0, 0, 0);
  rig.updateMatrixWorld(true);
  camera.getWorldPosition(headWorld);
  rig.position.x += x - headWorld.x;
  rig.position.z += z - headWorld.z;
  G.bodyYaw = yaw;
  // you were just moved (free kick, kick-off…): your boots must not "swipe" through the ball on the way
  if (typeof G !== 'undefined' && G) G.noKickT = 0.4;
}

// ---------- menu ----------
const ui = {
  menu: document.getElementById('menu'),
  vrBtn: document.getElementById('enter-vr'),
  testBtn: document.getElementById('enter-test'),
  status: document.getElementById('vr-status'),
  pad: document.getElementById('pad'),
  menuBtn: document.getElementById('to-menu'),
};
let xrSupported = false;
if (navigator.xr && navigator.xr.isSessionSupported) {
  navigator.xr.isSessionSupported('immersive-vr').then((ok) => {
    xrSupported = ok;
    ui.vrBtn.disabled = !ok;
    ui.status.textContent = ok
      ? 'Headset found. Press Enter VR.'
      : 'VR isn’t available on this device. Use Test mode here, and open this page in the Meta Quest Browser to play in VR.';
  }).catch(() => { ui.status.textContent = 'VR check failed. Test mode still works.'; });
} else {
  ui.vrBtn.disabled = true;
  ui.status.textContent = 'This browser has no WebXR (iPhone Safari doesn’t). Use Test mode here; open the page in the Meta Quest Browser for VR.';
}

// Launched as the Meta Quest Store app (start_url has ?pwa=1): go straight into VR.
// (0.8, Meta rule VRC.Quest.Performance.3) bootxr.js has usually ALREADY gone into VR with a loading
// screen before the game files arrived; we just take that session over. No more waiting on the flat
// page for the microphone question — voice chat asks for the microphone when you go online.
try {
  if (new URLSearchParams(location.search).get('pwa') === '1' && navigator.xr) {
    const fallback = () => navigator.xr.isSessionSupported('immersive-vr').then((ok) => { if (ok) setTimeout(() => { if (G.mode === 'menu') enterVR(); }, 100); }).catch(() => {});
    if (BOOT && BOOT.ready) BOOT.ready.then((s) => { if (s && !BOOT.stopped) enterVR(BOOT); else fallback(); });
    else fallback();
  }
} catch (e) { /* not a Store launch */ }

ui.vrBtn.addEventListener('click', () => enterVR());
async function enterVR(boot = null) {
  sound.unlock();
  try {
    // 2K: render each eye at about 2,100 px wide (the Quest 3's own screen is 2064 × 2208 per eye)
    renderer.xr.setFramebufferScaleFactor(prefs.quality === '2k' ? 1.25 : 1.0);
    let session;
    if (boot && boot.session && !boot.stopped) { boot.stop && boot.stop(); renderer.resetState(); session = boot.session; }   // take over the loading screen's session
    else session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
    await renderer.xr.setSession(session);
    session.addEventListener('selectstart', () => sound.unlock());   // (sound needs a real button press on some headsets)
    // (0.8 fix) the loading screen's session already had the controllers when we took it over, and three.js
    // only hears about controllers that arrive AFTER — so tell it about the ones already there
    // (otherwise your boots, legs and the menu laser stay hidden until a controller reconnects)
    if (boot && session.inputSources && session.inputSources.length) {
      const added = Array.from(session.inputSources);
      let ev;
      try { ev = new XRInputSourcesChangeEvent('inputsourceschange', { session, added, removed: [] }); }
      catch (e) { ev = new Event('inputsourceschange'); ev.added = added; ev.removed = []; }
      session.dispatchEvent(ev);
    }
    // foveation draws the edges of your view at low resolution: that made boots look blocky
    // when you look down. 2K = no foveation (sharp everywhere); Normal = a little, for speed.
    renderer.xr.setFoveation(prefs.quality === '2k' ? 0 : 0.3);
    G.mode = 'vr';
    ui.menu.hidden = true; ui.pad.hidden = true;
    sound.crowd(world.crowd);
    placeForRole();
    G.openMenuSoon = true; // menu appears as soon as we know where your head is
    // (shown after the welcome tip, once the loading screen has gone)
    G.calibHint = !calib.data.restQ ? 'New boots! Stand straight, arms by your sides, hold A + X to calibrate'
      : !calib.data.done ? 'First time? Hold A + X to calibrate (or Settings › Recalibrate)' : null;
    session.addEventListener('end', toMenu);
    // 0.6: when you press the Meta button (or take the headset off) the game PAUSES: no time
    // passes, nothing moves and the sound stops, until you come back (online games carry on)
    session.addEventListener('visibilitychange', () => {
      const away = session.visibilityState !== 'visible';
      G.osPaused = away;
      const ac = sound.ctx;
      if (ac) { try { away ? ac.suspend() : ac.resume(); } catch (e) { /* ignore */ } }
    });
  } catch (e) {
    ui.status.textContent = 'Couldn’t start VR here (' + (e.name || 'error') + '). If this page is inside a preview window, open the hosted link directly in the Meta Quest Browser.';
  }
}
// ---------- VOICE CHAT: allow the microphone (0.7) ----------
// Ask for the microphone here, on the flat start page, before VR: inside VR (and in the Quest app)
// the "allow the microphone?" question doesn't always show up, and then voice chat gets no mic.
// Once it's allowed, it stays allowed.
const micBtn = document.getElementById('allow-mic');
async function showMicBtn() {
  if (!micBtn) return;
  if (prefs.voice === false || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { micBtn.hidden = true; return; }
  let state = 'prompt';
  try { state = (await navigator.permissions.query({ name: 'microphone' })).state; } catch (e) { /* can't tell: show the button */ }
  micBtn.hidden = false;
  micBtn.disabled = state === 'granted';
  micBtn.textContent = state === 'granted' ? '🎤 Microphone allowed ✓ (voice chat is ready)' : state === 'denied' ? '🎤 Microphone blocked: allow VRCM in Quest Settings › Privacy & safety › App permissions › Microphone' : '🎤 Allow microphone (for voice chat)';
}
if (micBtn) micBtn.addEventListener('click', async () => {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
    micBtn.textContent = '🎤 Microphone allowed ✓ (voice chat is ready)'; micBtn.disabled = true;
  } catch (e) {
    micBtn.textContent = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? '🎤 Microphone blocked: allow VRCM in Quest Settings › Privacy & safety › App permissions › Microphone' : `🎤 No microphone found (${(e && e.name) || 'error'})`;
  }
});
showMicBtn();
window.__showMicBtn = showMicBtn;
ui.testBtn.addEventListener('click', () => {
  sound.unlock();
  G.mode = 'desktop'; desk.active = true; desk.pitch = -0.12;
  sound.crowd(world.crowd);
  ui.menu.hidden = true; ui.pad.hidden = false;
  camera.position.set(0, 1.7, 0); camera.rotation.set(desk.pitch, 0, 0); // undo the start-screen fly-around
  placeForRole();
  startLoading();
});
// Test mode: the Menu button opens the in-game menu; tapping the panel presses its buttons
ui.menuBtn.addEventListener('click', () => { if (menu.isOpen) menu.close(); else openMenu('main'); });
renderer.domElement.addEventListener('click', (e) => {
  if (G.mode !== 'desktop' || !menu.isOpen) return;
  const r = renderer.domElement.getBoundingClientRect();
  menu.clickFromCamera(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1, camera);
});
function toMenu(e) {
  const s = renderer.xr.getSession();
  if (s && !(e && e.type === 'end')) { s.removeEventListener('end', toMenu); s.end().catch(() => {}); }
  stopMatch();
  if (online.phase !== 'off') online.leave(true);   // taking the headset off / exiting leaves the online game
  G.mode = 'menu'; desk.active = false; menu.close();
  sound.crowd(0);
  ui.menu.hidden = false; ui.pad.hidden = true;
  camera.position.set(0, 1.7, 0); camera.rotation.set(0, 0, 0);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

camera.position.set(0, 1.7, 0);
placeForRole();

// ---------- main loop ----------
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => frame(Math.min(clock.getDelta(), 1 / 30)));
// one whole game frame (also used by the test/trailer tools with a fixed dt and their own camera)
function frame(dt, cam = camera, draw = true) {
  if (G.osPaused && G.mode === 'vr' && !online.active) { if (draw) renderer.render(scene, cam); return; }   // paused by the system menu
  G.time += dt;
  updateLoading(dt);
  if (G.mode === 'vr') stepVR(dt);
  else if (G.mode === 'desktop') stepDesktop(dt);
  if (G.mode !== 'menu') online.update(dt);
  if (G.mode !== 'menu' && G.room) roomStep(dt);
  if (G.press) pressStep(dt);
  if (G.mode !== 'menu' && G.tunnel) tunnelStep(dt);
  if (G.mode !== 'menu' && G.ceremony) ceremonyStep(dt);
  if (G.mode !== 'menu' && G.medical) medStep(dt);
  if (G.mode !== 'menu' && G.office) officeStep(dt);   // (4.0) the manager's office
  if (G.mode === 'menu') { // menu: slow orbit camera
    const a = G.time * 0.05;
    rig.rotation.y = 0;
    rig.position.set(Math.sin(a) * 40, 0, Math.cos(a) * 30);
    camera.position.set(0, 14, 0);
    camera.lookAt(0, 0, 0);
    camera.position.set(0, 14, 0);
    physics(dt, false);
  }
  // voice chat screen: refresh the "talking" lights a few times a second
  // (its own if — NOT part of the if/else above, or the menu camera would grab you every frame)
  if (menu.isOpen && menu.screen === 'voice') { G.voiceRedraw = (G.voiceRedraw || 0) - dt; if (G.voiceRedraw <= 0) { G.voiceRedraw = 0.25; menu.draw(); } }
  // hide the HUD while you look down at your feet/ball, so it never blocks dribbling
  camera.getWorldDirection(v);
  hud.mesh.visible = G.mode !== 'menu' && v.y > -0.5 && !menu.isOpen && !G.cinema;
  world.update(dt);
  flares.update(dt);
  // (5.0) derby day: the fans keep the flares going all match
  if (G.match && G.match.derby && !G.match.finished && !G.match.htBreak && (G.derbyFlareT -= dt) <= 0) { flares.burst(Math.random() < 0.5 ? 1 : -1, world.flare, 3, 7); G.derbyFlareT = 22 + Math.random() * 20; }
  // (5.0) the pitch wears and (in the rain) the kits get muddy as a career match goes on · the derby banner ripples
  if (G.match && G.match.venue) {
    const k = Math.min(1, (G.match.gameMin || 0) / 90), wet = !!(G.weather && G.weather.kind === 'rain');
    MUD.value = wet ? 0.12 + 0.8 * k : 0; WEAR.value.x = 0.2 + (wet ? 0.75 : 0.45) * k; WEAR.value.y = wet ? 1 : 0;
    SWEAT.value = Math.min(1, Math.max(0, ((G.match.gameMin || 0) - 35) / 50)) * 0.85;   // (5.0) sweaty later in the match
    PITCH_WET.value += ((wet ? 1 : 0) - PITCH_WET.value) * Math.min(1, dt * 0.5);      // (5.0) the wet pitch shines
  } else if (MUD.value || WEAR.value.x || SWEAT.value || PITCH_WET.value) { MUD.value = 0; WEAR.value.x = 0; SWEAT.value = 0; PITCH_WET.value = 0; }
  turf.update(dt);
  blades.update(dt, headWorld.x, headWorld.z, !(G.tunnel && headWorld.z < G.tunnel.mouthZ + 0.3));   // (5.0) (not on the tunnel floor)
  if (G.tifo && G.tifoT) G.tifoT.value += dt;
  for (const t of world.targets) { // hit targets pulse
    if (t.flash > 0) { t.flash -= dt; t.mesh.scale.setScalar(1 + 0.35 * Math.abs(Math.sin(t.flash * 10))); }
    else t.mesh.scale.setScalar(1);
  }
  ball.spinMesh(dt);
  ball.sync();
  if (online.xb.size) for (const X of online.xb.values()) { X.ball.spinMesh(dt); X.ball.sync(); }   // (1.0) players' own balls
  // (2.0) goal nets bulge where a ball hits them
  if (world.nets && world.nets.length) {
    NET_BALLS.length = 0; NET_BALLS.push(ball);
    if (online.xb.size) for (const X of online.xb.values()) NET_BALLS.push(X.ball);
    updateNets(world.nets, dt, NET_BALLS);
  }
  feet.left.sync(); feet.right.sync();
  legs.visible = G.mode !== 'menu';
  if (G.mode !== 'menu') {
    // standing height: from calibration in VR, 1.7 m in test mode
    const h = G.mode === 'vr' ? (calib.data.headY || Math.max(1.4, camera.position.y)) : 1.7;
    legs.update(headWorld, G.bodyYaw, h, feet, G.mode === 'vr' ? calib.data : null);
  }
  // holding the trophy in VR: your controllers are your hands, so hide the boots and legs
  if (G.ceremony && G.mode === 'vr' && (G.ceremony.state === 'held' || G.ceremony.state === 'lifted')) {
    feet.left.mesh.visible = feet.right.mesh.visible = false; legs.visible = false;
  }
  // (2.0) gloves out: no boots or legs either — your controllers are your hands
  if (gloves.on && G.mode === 'vr') { feet.left.mesh.visible = feet.right.mesh.visible = false; legs.group.visible = false; }   // (3.0: the drawn legs themselves — legs.visible only counts on the next update)
  // (2.0) full game replays: remember this moment / while watching, hide the live game
  if (fullReplay) { if (fullReplay.active) hideLiveForReplay(); else fullReplay.record(dt, replaySource()); }
  if (draw) renderer.render(scene, cam);
}

function headInfo() {
  rig.updateMatrixWorld(true);
  camera.getWorldPosition(headWorld);
  camera.getWorldDirection(fwd);
  fwd.y = 0;
  if (fwd.lengthSq() < 1e-4) fwd.set(-Math.sin(G.bodyYaw), 0, -Math.cos(G.bodyYaw));
  fwd.normalize();
  if (sound && sound.ear) sound.ear.right.set(-fwd.z, 0, fwd.x);   // (0.8) ball sounds come from where the ball is
  const yaw = Math.atan2(-fwd.x, -fwd.z);
  // smooth body yaw toward head yaw (shortest way round)
  let d = yaw - G.bodyYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
  G.bodyYaw += d * 0.15;
}

function carrying() {
  return G.time - ball.lastTouch < CONFIG.move.carryMemory &&
    Math.hypot(ball.pos.x - headWorld.x, ball.pos.z - headWorld.z) < CONFIG.move.carryDistance;
}

// ===================== CAREER MATCHES =====================
const userObj = { isUser: true, pos: new THREE.Vector3(), vel: new THREE.Vector3() };
let savedRatings = null;
function careerSummary() {
  const D = career.data, club = career.club, table = career.sortedTable(), L = career.league();
  const pos = career.position(), next = career.nextFixture();
  const fixtures = L.fixtures.map((games, w) => {
    const gm = games.find(([h, a]) => h === D.club || a === D.club), isHome = gm[0] === D.club;
    const r = L.results[w] && L.results[w].find((x) => x.h === gm[0] && x.a === gm[1]);
    let result = null;
    if (r) { const mine = isHome ? r.hg : r.ag, theirs = isHome ? r.ag : r.hg; result = { mine, theirs, outcome: mine > theirs ? 'W' : mine < theirs ? 'L' : 'D' }; }
    const oid = isHome ? gm[1] : gm[0];
    return { isHome, opponent: teamById(oid), result, derby: isDerby(D.club, oid) };   // (5.0: derbies are marked)
  });
  const movers = career.movers();
  const tieNow = career.specialTie(), nxtOpp = (tieNow || next) && (tieNow || next).opponent;
  return { club, clubName: club.name, season: D.season, week: D.week, position: pos, row: table[pos - 1], table, next, fixtures, nextDerby: !!nxtOpp && isDerby(D.club, nxtOpp.id), rival: teamById(rivalOf(D.club)),
    div: career.div, divName: career.divName, tables: Object.fromEntries(DIV_IDS.map((d) => [d, career.sortedTable(d)])), upDown: UP_DOWN,
    country: career.country, cupName: career.cupName, cupFinal: finalGround(career.cupCountry),
    goingUp: movers.up.includes(D.club), goingDown: movers.down.includes(D.club), last: D.history[D.history.length - 1] || null,
    cupTie: career.specialTie(), cup: career.myCup, elite: eliteView(), inElite: career.inElite, cupNext: !!(D.cup && !career.myCup), inCup: career.inCup, difficulty: D.difficulty || 'expert', levels: DIFFICULTY,
    posName: positionById(D.player.pos).name, overall: overall(D.player), points: D.player.points, attrs: D.player.attrs, stats: D.seasonStats,
    news: D.news && D.news.season === D.season ? D.news : null, big: bigGame(),
    window: career.transferWindow, market: marketView(), joining: career.joining, transfers: D.transfers || [],
    contract: career.contract, contractOffer: career.contractOffer, form: career.form, contractNote: D.contractNote || '',   // (0.9)
    squad: { ...mySquad(), manager: managerOf(club).name },
    oppSquad: (() => { const o = (career.specialTie() || next || {}).opponent; return o ? { team: o, players: career.squad(o.id, career.oppShape(o)), strength: D.strengths[o.id], shape: formationName(career.oppShape(o)), manager: managerOf(o).name } : null; })(),
    oppShape: (() => { const o = (career.specialTie() || next || {}).opponent; return o ? career.oppShape(o) : null; })(),
    myShape: career.myShape, body: bodyView(), fans: career.fans, press: G.press ? career.pressNow() : null, pressTones: PRESS_TONES, promises: PROMISES, awards: career.seasonAwards(), awardInfo: AWARD_INFO, cabinet: D.careerStats.awards || [],
    ground: { name: club.ground || `${club.name} Stadium`, tier: career.groundTier(club.id), stars: career.groundStars(club.id), meter: career.groundMeter,
      info: TIER_INFO[career.groundTier(club.id)], ifNow: groundPoints(pos, false) } };
}
// INJURIES + FITNESS (0.8) for the menus and the medical room
function bodyView() {
  const B = career.body, D = career.data, inj = B.inj && B.inj.until > B.day ? B.inj : null;
  const mates = Object.entries(career.matesOut(D.club)).map(([slot, m]) => {
    const p = squadOf(D.club)[slot];
    return { num: NUMBERS[slot], name: p ? p.name : 'Player', inj: m.name, days: Math.max(1, m.until - B.day) };
  });
  return { fit: career.fitness, injured: career.injured, injury: inj ? { name: inj.name, days: Math.max(1, inj.until - B.day), out: career.injured } : null,
    mates, done: B.med && B.med.day === B.day ? [...B.med.done] : [] };
}
// your club's squad with YOU in your position (your rating = your overall)
function mySquad() {
  const D = career.data, slot = career.mySlot;
  return { team: career.club, strength: D.strengths[D.club], shape: formationName(career.myShape), players: career.squad(D.club, career.myShape).map((p) => p.slot === slot ? { ...p, name: prefs.name || 'You', rating: overall(D.player), you: true, star: false } : p) };
}
// where a country's cup final is played (its biggest ground)
function finalGround(C) { const t = teamById(C.final); return t.ground || `${t.name}'s ground`; }
const groundName = (id) => { const t = teamById(id); return t.ground || `${t.name}'s ground`; };
// THE ELITE CUP for the menus: group tables + knockout ties
function eliteView() {
  const E = career.data.elite; if (!E) return null;
  return { season: E.season, md: E.md, koRound: E.koRound, winner: E.winner ? teamById(E.winner) : null, final: groundName(E.final),
    groups: E.groups.map((G) => ({ name: G.name, table: career.eliteTable(G) })), ko: E.ko, weeks: ELITE.md,
    wasIn: E.groups.some((G) => G.ids.includes(career.data.club)) };
}
function matchLine() {
  const m = G.match || G.halfMatch, c = career.club, o = m.opponent;
  return `${m.compName ? m.compName + ' · ' : ''}${c.short} ${m.score[0]} – ${m.score[1]} ${o.short} · ${m.minuteText || (m.minute || 0) + "'"}`;
}
// ---------- TEAM TRAINING before big games (0.5) ----------
// Cup ties, derbies, title deciders and games against the top sides start with 10 seconds of
// shooting practice at the match stadium: ball on a spot 18 m out, your own keeper in goal,
// a new ball after every shot. Then the whistle goes and the match kicks off.
const cityOf = (t) => t.city || (/London/.test(t.name) ? 'London' : t.name.split(' ')[0]);
function bigGame() {
  const cupTie = career.specialTie(), fx = cupTie || career.nextFixture();
  if (!fx) return null;
  const opp = fx.opponent, club = career.club, D = career.data;
  if (cupTie) return { kind: 'cup', label: cupTie.final ? `${cupTie.compName} final` : cupTie.comp === 'elite' ? `${cupTie.compName} · ${cupTie.round}` : `${cupTie.compName} tie` };
  if (isDerby(club.id, opp.id) || cityOf(opp) === cityOf(club)) return { kind: 'derby', label: 'Derby day' };   // (5.0: every club has a rival)
  const T = career.sortedTable(), pos = (id) => T.findIndex((r) => r.team.id === id) + 1;
  if (D.week >= 4 && pos(opp.id) <= 2 && pos(club.id) <= 2) return { kind: 'title', label: 'Title decider' };
  if ((D.week >= 4 && pos(opp.id) <= 4) || (D.strengths[opp.id] || 0) >= 80) return { kind: 'top', label: `Big game v ${opp.name}` };
  return null;
}
// Career matches: LOCKER ROOM first (0.5), then team training (big games only), then the walk out
// of the TUNNEL (0.6), then the match
function startMatch(fromRoom = false) {
  if (G.mgrMode) { if (fromRoom) beginMatch(); else startLockerRoom(); return; }   // (4.0) the manager: no press, training or tunnel
  if (!fromRoom) { if (pressNeeded()) { startPressRoom(); return; } startLockerRoom(); return; }
  if (!G.training) { const big = bigGame(); if (big) { startTraining(big); return; } }
  startTunnel();
}
// clean up the locker room / ceremony / training props (called whenever the map changes)
function clearScenes() {
  if (!G) return;   // (first map load happens before G exists)
  if (G.room) { for (const m of G.room.mates) scene.remove(m.mesh); clearBoss(G.room); G.room = null; }
  if (G.ceremony) { G.ceremony.dispose(); G.ceremony = null; }
  if (G.training) { scene.remove(G.training.keeper); G.training = null; }
  if (G.tunnel) clearTunnel();
  if (G.medical) clearMedical();
  if (G.press) clearPress();
  if (G.office) clearOffice();   // (4.0)
}
const KEEPER_KIT = { shirt: '#22c55e', shorts: '#111827', trim: '#14532d', second: '#16a34a', pattern: 'pin' };

// ---------- PRESS CONFERENCE (0.8, see press.js) ----------
// Before big games, cup ties and every 3rd league game: 3 questions from reporters, you pick an
// answer with your hand. Then on to the locker room as usual.
function pressContext() {
  const cupTie = career.specialTie(), fx = cupTie || career.nextFixture(); if (!fx) return null;
  const club = career.club, D = career.data, opp = fx.opponent;
  const T = career.sortedTable(), sameDiv = D.divs[opp.id] === career.div, pos = (id) => T.findIndex((r) => r.team.id === id) + 1;
  // last results (league) for the streak
  let last = null, streak = 0;
  if (!cupTie) {
    for (let w = D.week - 1; w >= 0; w--) {
      const r = (career.league().results || [])[w], g = r && r.find((x) => x.h === club.id || x.a === club.id); if (!g) break;
      const us = g.h === club.id ? g.hg : g.ag, th = g.h === club.id ? g.ag : g.hg, res = us > th ? 'W' : us < th ? 'L' : 'D';
      if (last === null) last = res;
      if (res !== last || res === 'D') break;
      streak += res === 'W' ? 1 : -1;
    }
  }
  const danger = career.squad(opp.id, career.oppShape(opp)).reduce((a, p) => (p.rating > a.rating ? p : a));
  const SS = D.seasonStats || { goals: 0, assists: 0, apps: 0 };
  const boot = Object.entries(D.scorers || {}).filter(([k]) => D.divs[k.split('|')[0]] === career.div).reduce((a, [, n]) => Math.max(a, n), 0);
  const rumour = (() => { const N = D.news, st = N && N.season === D.season && N.gw === D.week && N.stories.find((x) => x.kind === 'rumour' && x.you); return st ? teamById(st.teams[0]).name : null; })();
  // goals in your last 3 league games (from the results you played)
  const hist = (D.recentGoals || []).slice(-3);
  return {
    opp: opp.name, oppShort: opp.short || opp.name, you: prefs.name || 'You', line: positionById(D.player.pos).line, home: !!fx.isHome, big: bigGame(),
    cup: cupTie ? { name: cupTie.compName, final: !!cupTie.final } : null, ourPos: sameDiv ? career.position() : 0, oppPos: sameDiv ? pos(opp.id) : 0, teams: T.length,
    week: D.week, last, streak, goals: SS.goals || 0, assists: SS.assists || 0, apps: SS.apps || 0,
    recentGoals: hist.length >= 3 ? hist.reduce((a, n) => a + n, 0) : 1,
    danger: danger.name.split(' ').slice(1).join(' ') || danger.name, rumour, back: !!career.body.back,
    shape: formationName(career.myShape), usual: formationName(formationOf(club)),
    topScorer: (SS.goals || 0) >= 5 && (SS.goals || 0) >= boot, fans: career.fans, awards: awardsOn(),
  };
}
function pressNeeded() {
  if (!career.exists || career.pressNow()) return false;   // (already had one for this match)
  const c = pressContext(); return !!c && pressDue(c);
}
function startPressRoom() {
  const c = pressContext(); if (!c) { startLockerRoom(); return; }
  const club = career.club, P = career.startPress(pressQuestions(c), c.opp);
  loadMap('press', false, { team: club, press: { colours: [club.c1, club.c2], badge: badgeCanvas(club, 256), clubName: club.name, you: prefs.name || 'You' } });
  CONFIG.role = 'outfield'; if (gloves.held) gloves.release(ball); gloves.on = false;
  // the reporters (jackets and trousers, like the managers), sitting facing you
  const seats = (world.press && world.press.seats) || [], reporters = [];
  const JACKETS = ['#1f2937', '#334155', '#7c2d12', '#1e3a8a', '#3f3f46', '#14532d', '#e5e7eb', '#78350f'];
  const SHIRTS = ['#f8fafc', '#bfdbfe', '#fde68a', '#e5e7eb', '#fecaca'];
  const cloth = (col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.8, envMapIntensity: 0.3 });
  const used = seats.map((sq, i) => i).sort(() => Math.random() - 0.5).slice(0, Math.min(10, seats.length));
  for (const i of used) {
    const seat = seats[i], jk = JACKETS[Math.floor(Math.random() * JACKETS.length)], sh = SHIRTS[Math.floor(Math.random() * SHIRTS.length)];
    const m = buildPlayer(kitMats({ shirt: sh, shorts: '#1f2937', socks: '#111827', trim: sh, second: sh, pattern: 'plain', badge: null }), 0, false,
      { noNumber: true, boot: 0x111111, trousers: cloth('#1f2937'), jacket: cloth(jk) });
    m.position.set(seat.x, 0, seat.z); m.rotation.y = Math.PI; scene.add(m);
    reporters.push({ mesh: m, seat, ph: Math.random() * 6.28 });
  }
  const bub = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
  bub.scale.set(1.5, 0.49, 1); bub.visible = false; scene.add(bub);
  const askers = P.qs.map((q, i) => i % Math.max(1, reporters.length));   // each question: its own reporter
  G.press = { reporters, askers, bub, tex: [], t: 0, flashT: 1, shown: -1 };
  setPlayer(0, -3.0, Math.PI);   // behind the table, facing the reporters
  ball.place(1.9, -3.6); ball.vel.set(0, 0, 0); ball.spin.set(0, 0, 0);
  G.fulltime = null; loco.stop();
  sound.crowd(0);
  flash(`PRESS CONFERENCE · v ${c.opp}`, '#fde047', 3);
  headInfo(); menu.open('press', headWorld, G.bodyYaw);
}
function clearPress() {
  const P = G.press; if (!P) return;
  for (const r of P.reporters) scene.remove(r.mesh);
  scene.remove(P.bub); for (const t of P.tex) t.dispose(); P.bub.material.dispose();
  G.press = null;
}
function pressStep(dt) {
  const P = G.press, C = career.pressNow(); P.t += dt;
  const q = C && C.i < C.qs.length ? C.i : -1, ask = q >= 0 ? P.reporters[P.askers[q]] : null;
  for (const r of P.reporters) {
    const { legs, arms, head } = r.mesh.userData; if (!legs) continue;
    if (r === ask) {   // standing up, hand up, asking
      r.mesh.position.set(r.seat.x, 0, r.seat.z - 0.3);
      legs[0].hip.rotation.x = legs[1].hip.rotation.x = 0; legs[0].knee.rotation.x = legs[1].knee.rotation.x = 0;
      arms[0].rotation.set(-0.25, 0, 0.1); arms[1].rotation.set(-2.7 + Math.sin(P.t * 3) * 0.08, 0, -0.15);
      head.rotation.set(0.05, 0, 0);
    } else {           // sitting, writing in a notepad, looking up now and then
      r.mesh.position.set(r.seat.x, -0.4, r.seat.z);
      legs[0].hip.rotation.x = legs[1].hip.rotation.x = -1.5; legs[0].knee.rotation.x = legs[1].knee.rotation.x = 1.5;
      arms[0].rotation.set(-0.85, 0, 0.15); arms[1].rotation.set(-0.95 + Math.sin(P.t * 6 + r.ph) * 0.05, 0, -0.2);
      head.rotation.set(0.25 + Math.sin(P.t * 0.4 + r.ph) * 0.15, Math.sin(P.t * 0.3 + r.ph) * 0.2, 0);
    }
  }
  // the speech bubble (the reporter's paper) over whoever is asking
  if (q !== P.shown) {
    P.shown = q;
    if (ask) { const tx = bubbleTexture(C.qs[q].outlet); P.tex.push(tx); P.bub.material.map = tx; P.bub.material.needsUpdate = true; }
  }
  P.bub.visible = !!ask;
  if (ask) P.bub.position.set(ask.mesh.position.x, 2.45, ask.mesh.position.z);
  // camera flashes now and then
  P.flashT -= dt;
  const F = (world.press && world.press.flashes) || [];
  for (const f of F) if (f.visible && (f.userData.t -= dt) <= 0) f.visible = false;
  if (P.flashT <= 0 && P.reporters.length && F.length) {
    P.flashT = 0.4 + Math.random() * 1.6;
    const f = F.find((x) => !x.visible), r = P.reporters[Math.floor(Math.random() * P.reporters.length)];
    if (f && r) { f.position.set(r.mesh.position.x + 0.15, r.mesh.position.y + 1.45, r.mesh.position.z - 0.25); f.visible = true; f.userData.t = 0.07; }
  }
  // closed the menu by mistake? the questions come back (hold Y still opens the main menu)
  if (C && !menu.isOpen) { P.away = (P.away || 0) + dt; if (P.away > 1.5) { P.away = 0; headInfo(); menu.open('press', headWorld, G.bodyYaw); } } else P.away = 0;
}
function leavePress() { clearPress(); startLockerRoom(); }

// ---------- LOCKER ROOM (0.5) ----------
// Your club's dressing room before every career match: your shirt (your name + number) on the
// middle peg, team-mates sitting on the benches or looking at the tactics board, the plan for
// today's opponent on the board. Walk out of the door (or press A) to go to the pitch.
function startLockerRoom(ht = null) {   // ht = the match, paused at HALF-TIME (0.6)
  const cupTie = career.specialTie(), fx = cupTie || career.nextFixture(); if (!fx) return;
  const club = career.club, D = career.data, kit = homeKit(club), mySlot = career.mySlot;
  const surname = (n) => n.split(' ').slice(1).join(' ') || n;
  const rated = career.squad(club.id, career.myShape);
  const shirts = squadOf(club.id).map((p, slot) => {
    const you = slot === mySlot, name = you ? (prefs.name || 'You') : surname(rated[slot] ? rated[slot].name : p.name), num = (!you && rated[slot] && rated[slot].num) || NUMBERS[slot];   // (4.0: the manager's squad numbers)   // (0.8: an injured team-mate's reserve has his peg)
    return { you, num, name, slot, rating: you ? overall(D.player) : rated[slot].rating, canvas: hangingShirt(slot === 0 ? { ...KEEPER_KIT } : kit, name, num) };
  });
  const opp = fx.opponent, style = TEAM_STYLES[opp.style] || TEAM_STYLES.balanced, trait = TEAM_TRAITS[opp.trait];
  const T = career.sortedTable(D.divs[opp.id]), oppPos = T.findIndex((r) => r.team.id === opp.id) + 1;
  const danger = career.squad(opp.id, career.oppShape(opp)).reduce((a, p) => (p.rating > a.rating ? p : a));
  const plan = [`${formationName(career.oppShape(opp))} · ${style.name}`, trait ? trait.name : 'No weak spots', `Team rating ★ ${D.strengths[opp.id]}`, `Danger man: #${danger.num} ${danger.name.split(' ').slice(1).join(' ')} (${danger.rating})`];
  if (oppPos > 0 && D.week > 0) plan.push(`${oppPos}${oppPos === 1 ? 'st' : oppPos === 2 ? 'nd' : oppPos === 3 ? 'rd' : 'th'} in the ${divById(D.divs[opp.id]).short}`);
  const design = prefs.bootDesign && prefs.owned.boots.includes(prefs.bootDesign) ? bootDesignById(prefs.bootDesign) : null;
  const line = ht ? `HALF-TIME · ${club.short} ${ht.score[0]} – ${ht.score[1]} ${opp.short}` : cupTie ? `${cupTie.compName} · ${cupTie.round}` : `Gameweek ${fx.week} · ${fx.isHome ? 'Home' : 'Away'}`;
  // our shape on the tactics board: [across, up the board, shirt number] for each player
  const shape = FORMATIONS[career.myShape].slots.map((sl, slot) => [0.5 + sl.p[1] * 0.5, 0.92 - (sl.p[0] + 0.95) * 0.64, (slot !== mySlot && rated[slot] && rated[slot].num) || NUMBERS[slot]]);
  loadMap('locker', false, { team: club, room: { colours: [club.c1, club.c2], clubName: club.name, badge: badgeCanvas(club, 256), shirts, shape, shapeName: formationName(career.myShape),
    oppBadge: badgeCanvas(opp, 256), oppName: opp.name, line, plan, boot: design } });
  CONFIG.role = 'outfield'; if (gloves.held) gloves.release(ball); gloves.on = false;
  // team-mates: six sit on the benches under their pegs, the rest stand at the tactics board
  const mats = kitMats(kit), gkMats = kitMats({ ...KEEPER_KIT, badge: kit.badge });
  const seats = world.seats || [], mates = [];
  seats.forEach((seat, i) => {
    const m = buildPlayer(seat.s.slot === 0 ? gkMats : mats, seat.s.slot, seat.s.slot === 0);
    const sit = i < 6 || !!G.mgrMode;   // (4.0: the manager's team talk — everyone sits down to listen)
    const pos = sit ? new THREE.Vector3(seat.x, 0, seat.z + (seat.dir > 0 ? 0.02 : -0.02)) : new THREE.Vector3(-4.55 + (i % 2) * 0.55, 0, -1.65 + (i - 6) * 1.1);
    m.position.copy(pos);
    m.rotation.y = sit ? (seat.dir > 0 ? 0 : Math.PI) : Math.atan2(-6.4 - pos.x, 0 - pos.z * 0.6);
    scene.add(m);
    mates.push({ mesh: m, pos, sit, ph: Math.random() * 6.28, baseYaw: m.rotation.y });
  });
  // (4.0) MANAGER CAREER: YOU are the manager — stand by the tactics board, the team talk is on your menu
  if (G.mgrMode) {
    G.room = { mates, t: 0, door: world.door, fx, ht: !!ht, mood: ht ? Math.sign(ht.score[0] - ht.score[1]) : 0, boss: null, mgr: true, away: 0 };
    setPlayer(-4.8, 0, -Math.PI / 2);   // in front of the tactics board, facing your players
    ball.place(0.9, 0.2); ball.vel.set(0, 0, 0); ball.spin.set(0, 0, 0);
    G.fulltime = null; loco.stop();
    sound.crowd(world.crowd);
    flash(ht ? `HALF-TIME · ${club.short} ${ht.score[0]} – ${ht.score[1]} ${opp.short} · your team talk` : `DRESSING ROOM · v ${opp.name} · your team talk`, '#fde047', 4);
    headInfo(); menu.open(ht ? 'mgrHT' : 'mgrRoom', headWorld, G.bodyYaw);
    return;
  }
  // the MANAGER (0.6) gives the team talk by the tactics board
  const boss = buildManager({ buildPlayer, kitMats }, club);
  boss.position.set(-5.5, 0, 2.45); boss.rotation.y = Math.PI / 2 - 0.25;   // next to the board, facing the room
  scene.add(boss);
  const bub = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
  bub.scale.set(1.6, 0.52, 1); bub.position.set(0, 2.42, 0); bub.visible = false; boss.add(bub);
  const you = prefs.name || 'You', myLine = positionById(D.player.pos).line;
  let talk;
  if (ht) {
    // HALF-TIME: about the score, the cards and how YOU played
    const reds = (t) => ht.cards.filter((c) => c.team === t && c.kind !== 'yellow').length;
    talk = halfTimeTalk({ us: ht.score[0], them: ht.score[1], you, line: myLine, goals: ht.userStats.goals, assists: ht.userStats.assists, touches: ht.userStats.touches,
      tackles: ht.userStats.tackles || 0, passes: ht.userStats.passes || 0, saves: ht.userStats.saves || 0, shots: ht.userStats.shots || 0,
      booked: ht.cards.some((c) => c.team === 0 && c.slot === ht.o.userSlot && c.kind === 'yellow'), ourReds: reds(0), theirReds: reds(1),
      cup: cupTie ? { final: !!cupTie.final, knockout: !!ht.cup } : null });
  } else {
    // before the match: lots of different lines (the opponent, the table, last week, derby/cup, home/away, how they play, you)
    let last = null;
    if (D.week >= 1 && !cupTie) {
      const r = (career.league().results || [])[D.week - 1], g = r && r.find((x) => x.h === club.id || x.a === club.id);
      if (g) { const us = g.h === club.id ? g.hg : g.ag, th = g.h === club.id ? g.ag : g.hg; last = us > th ? 'W' : us < th ? 'L' : 'D'; }
    }
    const sameDiv = D.divs[opp.id] === career.div, SS = D.seasonStats || { goals: 0, apps: 0 };
    talk = teamTalk({ opp: opp.name, shape: formationName(career.myShape), usual: formationName(formationOf(club)), theirs: formationName(career.oppShape(opp)), you, line: myLine, big: bigGame(), cup: cupTie ? { name: cupTie.compName, final: !!cupTie.final } : null,
      home: !!fx.isHome, ourPos: sameDiv ? career.position() : 0, oppPos: sameDiv ? oppPos : 0, week: D.week, last,
      diff: (D.strengths[club.id] || 0) - (D.strengths[opp.id] || 0), style: opp.style, trait: opp.trait,
      danger: danger.name.split(' ').slice(1).join(' ') || danger.name, goals: SS.goals || 0, apps: SS.apps || 0,
      fit: career.fitness, back: !!career.body.back,
      mateOut: (() => { const o = career.squad(club.id).find((p) => p.out); return o ? o.out.name.split(' ').slice(1).join(' ') || o.out.name : null; })(),
      rumour: (() => { const N = D.news, st = N && N.season === D.season && N.gw === D.week && N.stories.find((x) => x.kind === 'rumour' && x.you); return st ? teamById(st.teams[0]).name : null; })() });
  }
  G.room = { mates, t: 0, door: world.door, fx, ht: !!ht, mood: ht ? Math.sign(ht.score[0] - ht.score[1]) : 0, boss: { mesh: boss, bub, lines: talk, i: -1, t: ht ? 0.8 : 1.2, tex: [] } };
  setPlayer(0, 1.2, 0);                    // in the middle, looking at your own shirt
  ball.place(0.9, 0.2); ball.vel.set(0, 0, 0); ball.spin.set(0, 0, 0);
  G.fulltime = null; menu.close(); loco.stop();
  sound.crowd(world.crowd);
  flash(ht ? `HALF-TIME TEAM TALK · ${club.short} ${ht.score[0]} – ${ht.score[1]} ${opp.short}` : `LOCKER ROOM · v ${opp.name}`, '#fde047', 4);
}
function roomStep(dt) {
  const R = G.room; R.t += dt;
  for (const m of R.mates) {
    const { legs, arms, head } = m.mesh.userData;
    if (m.sit) {
      // sitting on the bench: thighs forward, shins down, elbows on knees, looking about
      m.mesh.position.set(m.pos.x, -0.43, m.pos.z);
      legs[0].hip.rotation.x = legs[1].hip.rotation.x = -1.5;
      legs[0].knee.rotation.x = legs[1].knee.rotation.x = 1.5 + Math.sin(R.t * 9 + m.ph) * 0.04 * (m.ph > 4 ? 1 : 0);   // one or two tap a foot
      arms[0].rotation.set(-0.75, 0, 0.12); arms[1].rotation.set(-0.75, 0, -0.12);
      head.rotation.y = Math.sin(R.t * 0.35 + m.ph) * (R.mood < 0 ? 0.2 : 0.55); head.rotation.x = 0.08 + (R.mood < 0 ? 0.4 : 0) + Math.sin(R.t * 0.5 + m.ph) * 0.06;   // losing at half-time: heads down
    } else {
      // standing at the board: shifting weight, the odd stretch
      const st = Math.max(0, Math.sin(R.t * 0.4 + m.ph * 3)) > 0.93;
      m.mesh.position.set(m.pos.x, 0, m.pos.z);
      m.mesh.rotation.z = Math.sin(R.t * 0.8 + m.ph) * 0.03;
      arms[0].rotation.set(st ? -2.9 : 0, 0, st ? -0.2 : -0.1); arms[1].rotation.set(st ? -2.9 : 0, 0, st ? 0.2 : 0.1);
      head.rotation.y = Math.sin(R.t * 0.3 + m.ph) * 0.35;
    }
  }
  // the manager's team talk: one line at a time, then again from the start
  const B = R.boss;
  if (B) {
    B.t -= dt;
    if (B.t <= 0) {
      B.i++;
      if (B.i >= B.lines.length) { B.i = -1; B.t = 7; B.bub.visible = false; }
      else {
        const Ln = B.lines[B.i], txt = typeof Ln === 'string' ? Ln : Ln.t, md = typeof Ln === 'string' ? '' : Ln.m;
        B.t = Math.max(2.6, Math.min(4, 1.4 + txt.length * 0.07)); B.md = md;   // longer lines stay up longer
        const tx = bubbleTexture(txt, md === 'good' ? true : md === 'mad' ? 'mad' : false); B.tex.push(tx);
        B.bub.material.map = tx; B.bub.material.needsUpdate = true; B.bub.visible = true;
      }
    }
    const { arms, head } = B.mesh.userData, talking = B.i >= 0, md = talking ? B.md : '';
    if (md === 'mad') {          // angry: arms out wide, shaking his head
      const b = Math.sin(R.t * 9) * 0.12;
      arms[0].rotation.set(-0.55, 0, -1.05 - b); arms[1].rotation.set(-0.55, 0, 1.05 + b);
      head.rotation.set(0, Math.sin(R.t * 7) * 0.25, 0);
    } else if (md === 'good') {  // happy: a fist in the air
      arms[0].rotation.set(-0.05, 0, -0.12); arms[1].rotation.set(-2.7 + Math.sin(R.t * 6) * 0.15, 0, 0.15);
      head.rotation.set(-0.1, Math.sin(R.t * 0.5) * 0.3, 0);
    } else {
      arms[0].rotation.set(talking ? -0.7 + Math.sin(R.t * 3.1) * 0.3 : -0.05, 0, talking ? -0.3 : -0.12);
      arms[1].rotation.set(talking ? -0.5 + Math.sin(R.t * 2.3 + 1) * 0.3 : -0.05, 0, talking ? 0.3 : 0.12);
      head.rotation.set(talking ? Math.sin(R.t * 2) * 0.06 : 0, Math.sin(R.t * 0.5) * 0.4, 0);
    }
  }
  // (4.0) the manager's menu comes back if it was closed (walk out of the door when you're ready)
  if (R.mgr) { if (!menu.isOpen) { R.away += dt; if (R.away > 2.5) { R.away = 0; headInfo(); menu.open(R.ht ? 'mgrHT' : 'mgrRoom', headWorld, G.bodyYaw); } } else R.away = 0; }
  // through the door = out to the pitch
  const D = R.door;
  if (D && headWorld.x > D.x && Math.abs(headWorld.z) < D.z) leaveRoom();
}
function clearBoss(R) {
  const B = R && R.boss; if (!B) return;
  scene.remove(B.mesh); for (const t of B.tex) t.dispose(); B.bub.material.dispose(); R.boss = null;
}
function leaveRoom() {
  if (!G.room) return;
  const ht = G.room.ht;
  for (const m of G.room.mates) scene.remove(m.mesh);
  clearBoss(G.room);
  G.room = null;
  if (ht) secondHalf(); else startMatch(true);
}

// ---------- THE TUNNEL (0.6) ----------
// Both teams line up in the home club's tunnel (from the main stand out onto the pitch at the
// halfway line), the referees at the front, you in your team's line. Walk out (left stick) and
// the crowd roars, flares go off and both teams line up on the halfway line facing the main
// stand. Then it's kick-off. Press A to skip.
const sameStadium = (home, away) => world && world.id === 'home:' + home.id && (world.awayTeam ? world.awayTeam.id : null) === (away ? away.id : null);
const LANE = 0.78, GAP = 0.62;
function startTunnel() {
  const cupTie = career.specialTie(), fx = cupTie || career.nextFixture(); if (!fx) { beginMatch(); return; }
  const club = career.club, opp = fx.opponent, W2 = CONFIG.pitch.width / 2;
  const homeTeam = cupTie && cupTie.final ? teamById(cupTie.venue || career.cupCountry.final) : fx.isHome ? club : opp;
  const awayTeam = fx.isHome ? opp : club;
  G.weAreHome = !!fx.isHome;
  if (!sameStadium(homeTeam, awayTeam)) loadMap('stadium', false, { team: homeTeam, tier: career.groundTier(homeTeam.id), away: awayTeam, awayEnd: fx.isHome ? 1 : -1 });
  else clearScenes();
  CONFIG.role = 'outfield'; if (gloves.held) gloves.release(ball); gloves.on = false;
  // the tunnel itself (the home club's), from just inside the advertising boards onto the pitch
  const tun = buildTunnel({ team: homeTeam, ground: homeTeam.ground || null, badge: badgeCanvas(homeTeam, 256) });
  const backZ = -(W2 + 3.9), mouthZ = backZ + TUNNEL.len;
  tun.group.position.set(0, 0, backZ); scene.add(tun.group);
  // the people: our line on the left (x < 0), theirs on the right, the referee + assistants in front
  const kits = fx.isHome ? [homeKit(club), awayKit(club, opp)] : [awayKit(opp, club), homeKit(opp)];
  const ourGk = kitMats({ ...KEEPER_KIT, badge: kits[0].badge }), theirGk = kitMats({ shirt: '#f97316', shorts: '#111827', trim: '#7c2d12', second: '#fb923c', pattern: 'pin', badge: kits[1].badge });
  const mats = [kitMats(kits[0]), kitMats(kits[1])];
  const refKit = pickRefKit([kits[0].shirt, kits[1].shirt]), refMats = kitMats(refKit);
  const people = [], lineZ = mouthZ + 9.5;
  const order = [...Array(11).keys()].filter((s) => s !== career.mySlot);
  order.splice(2, 0, 'you');                    // you walk out third in our line
  let ourSpot = 0;
  order.forEach((slot, i) => {
    const x = -1.7 - ourSpot++ * 0.85;         // line-up spot: our half of the row
    if (slot === 'you') { people.youSpot = new THREE.Vector3(x, 0, lineZ); people.youIdx = i; return; }
    const m = buildPlayer(slot === 0 ? ourGk : mats[0], slot, slot === 0);
    people.push({ mesh: m, team: 0, idx: i, x: -LANE, z: mouthZ - 1.0 - i * GAP, spot: new THREE.Vector3(x, 0, lineZ) });
  });
  for (let i = 0; i < 11; i++) {
    const slot = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10][i], m = buildPlayer(slot === 0 ? theirGk : mats[1], slot, slot === 0);
    people.push({ mesh: m, team: 1, idx: i, x: LANE, z: mouthZ - 1.0 - i * GAP, spot: new THREE.Vector3(1.7 + i * 0.85, 0, lineZ) });
  }
  [-0.6, 0, 0.6].forEach((dx, i) => {
    const m = buildPlayer(refMats, 5, false, { noNumber: true });
    people.push({ mesh: m, team: 2, idx: -1, x: dx * 0.9, z: mouthZ - 0.35 - (i === 1 ? 0 : 0.25), spot: new THREE.Vector3(dx, 0, lineZ) });
  });
  for (const P of people) { P.pos = new THREE.Vector3(P.x, 0, P.z); P.startZ = P.z; P.ph = Math.random() * 6; P.mesh.position.copy(P.pos); P.mesh.rotation.y = 0; scene.add(P.mesh); }
  // (5.0) MASCOTS: every player walks out holding the hand of a young mascot in the home club's kit (you too)
  const kidMats = mats[fx.isHome ? 0 : 1], kids = [];
  const kid = () => { const k = buildPlayer(kidMats, 5, false, { noNumber: true, noShadow: true, noBeard: true }); k.scale.setScalar(0.6); scene.add(k); kids.push(k); return k; };
  for (const P of people) if (P.team < 2) { P.kid = kid(); P.kid.position.set(P.x + (P.team === 0 ? -0.36 : 0.36), 0, P.z); }
  people.youKid = kid(); people.kids = kids;
  // a gold ring on the grass: your spot in the line-up
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.42, 32), new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.9, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(people.youSpot.x, 0.02, lineZ); ring.visible = false; scene.add(ring);
  G.tunnel = { tun, people, ring, phase: 'wait', t: 0, walkT: 0, outT: 0, backZ, mouthZ, lineZ, homeTeam, awayTeam, startZ: mouthZ - 1.0 - people.youIdx * GAP, youOut: false };
  setPlayer(-LANE, G.tunnel.startZ, Math.PI);   // facing the pitch (+z)
  ball.place(0, 0); ball.vel.set(0, 0, 0); ball.spin.set(0, 0, 0);   // the match ball waits on the centre spot
  G.fulltime = null; menu.close(); loco.stop();
  sound.crowd(0.35);   // muffled in the tunnel
  world.screen?.show(homeTeam.short + ' v ' + awayTeam.short, 'TEAMS COMING OUT');
  flash('THE TUNNEL · walk out onto the pitch with your team!', '#fde047', 4);
}
function tunnelStep(dt) {
  const T = G.tunnel; T.t += dt;
  if (T.phase === 'wait' && (T.t > 2.5 || headWorld.z > T.startZ + 0.4)) { T.phase = 'walk'; sound.whistle('one'); }
  if (T.phase !== 'wait') T.walkT += dt;
  // you come out of the tunnel: the noise hits you
  if (!T.youOut && headWorld.z > T.mouthZ + 0.3) {
    T.youOut = true; T.ring.visible = true;
    sound.crowd(1); sound.roar(); sound.cheer(); world.celebrate(null);
    flares.burst(1, world.flare, 8, 10); flares.burst(-1, world.flare, 8, 10);
    flash('Line up with your team · stand on the gold ring', '#fde047', 4);
  }
  if (T.youOut) T.outT += dt;
  const yourZ = headWorld.z, inside = (z) => z < T.mouthZ + 0.8;
  let ready = 0;
  for (const P of T.people) {
    const was = P.pos.clone();
    if (!P.out) {
      // walk along the lane; the ones behind you in our line wait for you
      let z = Math.max(P.z, P.startZ + (T.phase === 'wait' ? 0 : T.walkT * 1.3));
      if (P.team === 0 && P.idx > T.people.youIdx && inside(yourZ)) z = Math.min(z, Math.max(P.z, yourZ - 0.55 - (P.idx - T.people.youIdx - 1) * GAP));
      P.z = z; P.pos.set(P.x, 0, z);
      if (z > T.mouthZ + 1.2) P.out = true;
    } else {
      // out on the pitch: walk to your spot in the line-up
      const d = P.spot.clone().sub(P.pos); d.y = 0; const L = d.length();
      if (L > 0.03) P.pos.addScaledVector(d, Math.min(1, (2.0 * dt) / L)); else P.there = true;
      if (P.there) ready++;
    }
    // walking legs + facing
    const v = P.pos.clone().sub(was), sp = v.length() / Math.max(dt, 1e-4);
    const { legs, arms } = P.mesh.userData;
    P.ph += sp * dt * 2.6;
    const sw = Math.min(1, sp / 1.6) * 0.45;
    legs[0].hip.rotation.x = Math.sin(P.ph) * sw; legs[1].hip.rotation.x = -Math.sin(P.ph) * sw;
    legs[0].knee.rotation.x = Math.max(0, -Math.sin(P.ph)) * sw; legs[1].knee.rotation.x = Math.max(0, Math.sin(P.ph)) * sw;
    arms[0].rotation.set(-Math.sin(P.ph) * sw * 0.7, 0, -0.08); arms[1].rotation.set(Math.sin(P.ph) * sw * 0.7, 0, 0.08);
    const want = P.there ? Math.PI : sp > 0.2 ? Math.atan2(v.x, v.z) : P.mesh.rotation.y;   // lined up: facing the main stand
    let dr = want - P.mesh.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    P.mesh.rotation.y += dr * Math.min(1, dt * 6);
    P.mesh.position.copy(P.pos);
    if (P.kid) {   // (5.0) the mascot: beside him holding his hand, then standing in front of him in the line-up
      const yaw = P.mesh.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw), side = P.team === 0 ? 1 : -1;   // ours on his right, theirs on his left
      const tx = P.there ? P.pos.x + fx * 0.5 : P.pos.x - fz * 0.36 * side, tz = P.there ? P.pos.z + fz * 0.5 : P.pos.z + fx * 0.36 * side;
      walkKid(P.kid, tx, tz, yaw, P.there ? 0 : side, dt);
      if (!P.there) { if (side > 0) arms[0].rotation.z = -0.32; else arms[1].rotation.z = 0.32; }   // his hand reaches down to the mascot
    }
  }
  if (T.people.youKid) {   // your mascot: on your right, then in front of you on your ring
    const fwx = -Math.sin(G.bodyYaw), fwz = -Math.cos(G.bodyYaw), on = T.youOut && Math.hypot(headWorld.x - T.people.youSpot.x, headWorld.z - T.people.youSpot.z) < 0.9;
    const tx = on ? headWorld.x + fwx * 0.5 : headWorld.x - fwz * 0.36, tz = on ? headWorld.z + fwz * 0.5 : headWorld.z + fwx * 0.36;
    walkKid(T.people.youKid, tx, tz, Math.atan2(fwx, fwz), on ? 0 : 1, dt);
  }
  T.ring.material.opacity = 0.55 + Math.sin(T.t * 5) * 0.35;
  // kick-off once everyone is lined up (you on your ring, or after a while)
  const youThere = Math.hypot(headWorld.x - T.people.youSpot.x, headWorld.z - T.people.youSpot.z) < 0.9;
  if (T.youOut && ready >= T.people.length && (youThere || T.outT > 14)) { T.endT = (T.endT || 0) + dt; if (T.endT > 1.5) endTunnel(); }
  else if (!T.youOut && T.walkT > 30) endTunnel();   // stayed in the tunnel: off we go anyway
}
// (5.0) move a mascot toward (tx, tz) with little walking steps · hand = which side his hand is held (1 = left, -1 = right, 0 = none)
function walkKid(K, tx, tz, yaw, hand, dt) {
  const dx = tx - K.position.x, dz = tz - K.position.z, d = Math.hypot(dx, dz), k = Math.min(1, dt * 7);
  K.position.x += dx * k; K.position.z += dz * k;
  const sp = d * 7;
  K.userData.ph = (K.userData.ph || 0) + Math.min(sp, 3) * dt * 4.2;
  const sw = Math.min(1, sp / 1.4) * 0.5, { legs, arms } = K.userData, ph = K.userData.ph;
  legs[0].hip.rotation.x = Math.sin(ph) * sw; legs[1].hip.rotation.x = -Math.sin(ph) * sw;
  legs[0].knee.rotation.x = Math.max(0, -Math.sin(ph)) * sw; legs[1].knee.rotation.x = Math.max(0, Math.sin(ph)) * sw;
  arms[0].rotation.set(hand < 0 ? 0 : -Math.sin(ph) * sw * 0.6, 0, hand < 0 ? -0.95 : -0.08);
  arms[1].rotation.set(hand > 0 ? 0 : Math.sin(ph) * sw * 0.6, 0, hand > 0 ? 0.95 : 0.08);
  let dr = yaw - K.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); K.rotation.y += dr * Math.min(1, dt * 6);
}
function clearTunnel() {
  const T = G.tunnel; if (!T) return;
  for (const P of T.people) scene.remove(P.mesh);
  for (const k of T.people.kids || []) scene.remove(k);   // (5.0) the mascots
  T.tun.dispose(); scene.remove(T.ring); T.ring.geometry.dispose(); T.ring.material.dispose();
  G.tunnel = null;
}
function endTunnel() {
  if (!G.tunnel) return;
  clearTunnel();
  beginMatch(true);
}

// ---------- TITLE CELEBRATIONS (0.5) ----------
// What did you just win? (league title on the last day, the cup final, promotion)
function trophyWon(res) {
  const club = career.club, cup = career.cupName;
  if (res.elite) return res.final && res.won ? { kind: 'elite', title: 'ELITE CUP WINNERS', sub: `${club.name.toUpperCase()} · SEASON ${career.data.season}`, plinth: 'ELITE CUP', label: 'Elite Cup', venue: res.venue } : null;
  if (res.cup) return res.final && res.won ? { kind: 'cup', title: `${cup.toUpperCase()} WINNERS`, sub: `${club.name.toUpperCase()} · SEASON ${career.data.season}`, plinth: cup.toUpperCase(), label: cup, country: career.cupCountry.id } : null;
  if (!career.seasonOver) return null;
  const pos = career.position(), div = career.div, up = career.movers().up.includes(club.id), dn = divById(div).name;
  if (pos === 1 && isTopDiv(div)) return { kind: 'prem', title: 'CHAMPIONS', sub: `${dn.toUpperCase()} · SEASON ${career.data.season}`, plinth: 'CHAMPIONS', label: `${dn} title` };
  if (pos === 1) return { kind: 'champ', title: 'CHAMPIONS', sub: `${dn.toUpperCase()} WINNERS · PROMOTED`, plinth: 'CHAMPIONS', label: `${dn} title` };
  if (up) return { kind: 'promoted', title: 'PROMOTED', sub: `${club.name.toUpperCase()} ARE GOING UP`, label: 'promotion' };
  return null;
}
function startCeremony(T) {
  const club = career.club, kit = homeKit(club);
  const venue = T.venue ? teamById(T.venue) : T.kind === 'cup' ? teamById((COUNTRIES.find((c) => c.id === T.country) || career.country).final) : club;   // the cup is lifted at the final's ground
  loadMap('stadium', false, { team: venue, tier: career.groundTier(venue.id) });
  CONFIG.role = 'outfield'; if (gloves.held) gloves.release(ball); gloves.on = false;
  const mats = kitMats(kit), gkMats = kitMats({ ...KEEPER_KIT, badge: kit.badge }), mySlot = career.mySlot;
  const mates = [];
  for (let s = 0; s < 11; s++) if (s !== mySlot) mates.push(buildPlayer(s === 0 ? gkMats : mats, s, s === 0));
  G.ceremony = new Ceremony(scene, { kind: T.kind, title: T.title, sub: T.sub, plinthText: T.plinth, colours: [club.c1, club.c2, club.alt || '#ffffff'], badge: badgeCanvas(club, 256), mates });
  G.ceremony.info = T; G.ceremony.roarT = 0;
  setPlayer(0, 5.5, 0);                      // facing the trophy in the centre circle
  ball.place(3.5, 6); ball.vel.set(0, 0, 0); ball.spin.set(0, 0, 0);
  world.screen.show(T.title, club.name.toUpperCase().slice(0, 18));
  menu.close(); loco.stop();
  sound.crowd(1);
  if (T.kind === 'promoted') { sound.roar(); world.celebrate(null); flares.burst(1, world.flare, 9, 14); flares.burst(-1, world.flare, 9, 14); G.ceremony.roarT = 6; }
  flash(T.kind === 'promoted' ? `PROMOTED! ${club.name} are going up!` : `${T.title}! Walk up to the trophy and press ${G.mode === 'vr' ? 'A' : 'C'} to pick it up`, '#fde047', 5);
}
const handL = new THREE.Vector3(), handR = new THREE.Vector3();
function ceremonyStep(dt) {
  const C = G.ceremony;
  let hands = null;
  if (G.mode === 'vr' && (C.state === 'held' || C.state === 'lifted') && input.left.connected && input.right.connected) {
    input.left.grip.getWorldPosition(handL); input.right.grip.getWorldPosition(handR); hands = [handL, handR];
  }
  const ev = C.update(dt, { head: headWorld, yaw: G.bodyYaw, hands });
  if (ev === 'lifted') {
    sound.roar(); sound.goal(true); world.celebrate(null);
    flares.burst(1, world.flare, 11, 14); flares.burst(-1, world.flare, 11, 14);
    flash(`${C.info.title}!!!`, '#fde047', 3);
    C.roarT = 6;
  }
  if (C.state === 'lifted' || C.state === 'party') { C.roarT -= dt; if (C.roarT <= 0) { C.roarT = 6; sound.roar(); world.celebrate(null); } }
}
function endCeremony() {
  if (!G.ceremony) return;
  G.ceremony.dispose(); G.ceremony = null;
  if (G.fulltime && G.fulltime.trophy) G.fulltime.trophy.done = true;
  openMenu('hub');
}
// A (VR) / C (test mode) in the locker room or at a celebration
function sceneAction() {
  if (G.medical) { medAction(); return; }
  if (G.room) { leaveRoom(); return; }
  if (G.tunnel) { endTunnel(); return; }
  const C = G.ceremony; if (!C) return;
  if (C.state === 'walk') {
    if (C.near(headWorld)) { C.grab(); flash(G.mode === 'vr' ? 'Now LIFT IT over your head!' : 'Up it goes…', '#fde047', 2); }
    else flash('Walk up to the trophy first', '#fca5a5', 1.5);
    return;
  }
  if ((C.state === 'lifted' || C.state === 'party') && C.liftedT > 3) endCeremony();
}
function sceneLine() {
  const b = G.mode === 'vr' ? 'A' : 'C';
  if (G.room) return G.room.ht ? `HALF-TIME ${matchLine().split(' · ').slice(-2, -1)[0] || ''} · walk out of the door (or press ${b}) for the 2nd half` : `Walk out of the door (or press ${b}) to play`;
  if (G.tunnel) return G.tunnel.youOut ? `Line up on the gold ring · kick-off soon (${b} = start now)` : `Walk out of the tunnel with your team (${b} = skip)`;
  const C = G.ceremony, T = C.info;
  if (C.state === 'walk') return C.near(headWorld) ? `Press ${b} to pick up the trophy!` : `${T.title}! Walk up to the trophy`;
  if (C.state === 'held') return G.mode === 'vr' ? 'LIFT IT OVER YOUR HEAD! (raise both hands)' : 'Lifting the trophy…';
  return C.liftedT > 3 ? `${T.title}! · press ${b} when you are done` : `${T.title}!`;
}

// ---------- TRANSFER MARKET (0.5): the offers, ready for the menu ----------
function marketView() {
  const M = career.market, D = career.data;
  if (!M) return null;
  return { kind: M.kind, closed: M.closed, signed: M.signed ? teamById(M.signed) : null,
    offers: M.offers.map((o) => { const t = teamById(o.id); return { team: t, div: o.div, why: o.why, strength: D.strengths[o.id], stars: stadiumStars(t),
      style: (TEAM_STYLES[t.style] || TEAM_STYLES.balanced).name }; }) };
}
function startTraining(big) {
  const cupTie = career.specialTie(), fx = cupTie || career.nextFixture(); if (!fx) return;
  const club = career.club, opp = fx.opponent, half = CONFIG.pitch.length / 2;
  const homeTeam = cupTie && cupTie.final ? teamById(cupTie.venue || career.cupCountry.final) : fx.isHome ? club : opp;
  G.weAreHome = !!fx.isHome;
  loadMap('stadium', false, { team: homeTeam, tier: career.groundTier(homeTeam.id), away: fx.isHome ? opp : club, awayEnd: fx.isHome ? 1 : -1 });
  CONFIG.role = 'outfield';   // everyone shoots in training (keepers too)
  // your own keeper in goal
  const kit = homeKit(club);
  const keeper = buildPlayer(kitMats({ shirt: '#22c55e', shorts: '#111827', trim: '#14532d', second: '#16a34a', pattern: 'pin', badge: kit.badge }), 0, true);
  keeper.position.set(half - 0.7, 0, 0); keeper.rotation.y = -Math.PI / 2; scene.add(keeper);
  const spot = new THREE.Vector3(half - 18, ball.r, 0);
  G.training = { big, phase: 'ready', t: 2.5, left: 10, goals: 0, shots: 0, spot, keeper, kz: 0, kv: 0, dive: 0, shot: null, resetT: 0,
    save: { beginner: 0.12, intermediate: 0.28, expert: 0.5 }[career.data.difficulty] ?? 0.4 };   // how often your keeper saves
  trainingBall();
  G.fulltime = null; menu.close(); sound.crowd(0.6); loco.stop();
  world.screen.show('TRAINING', big.label.toUpperCase().slice(0, 18));
  flash(`${big.label}! TEAM TRAINING · 10 seconds of shooting`, '#fde047', 3);
}
function trainingBall() {
  const T = G.training; if (!T) return;
  setPlayer(T.spot.x - 0.75, T.spot.z, -Math.PI / 2);   // facing the goal, ball just in front
  ball.place(T.spot.x, T.spot.z); ball.vel.set(0, 0, 0); ball.spin.set(0, 0, 0);
  T.shot = null; T.resetT = 0; T.dive = 0;
}
function trainingLine() {
  const T = G.training;
  if (T.phase === 'ready') return `${T.big.label} · TEAM TRAINING · get ready…`;
  if (T.phase === 'go') return `TRAINING ${Math.ceil(T.left)}s · ${T.goals} goal${T.goals === 1 ? '' : 's'} · shoot!`;
  return `Training done · ${T.goals} goal${T.goals === 1 ? '' : 's'} · kick-off soon`;
}
function trainingStep(dt) {
  const T = G.training, half = CONFIG.pitch.length / 2, K = T.keeper, b = ball.pos, v = ball.vel;
  T.t -= dt;
  if (T.phase === 'ready' && T.t <= 0) { T.phase = 'go'; sound.whistle(false); flash('GO! Shoot!', '#86efac', 1.5); }
  if (T.phase === 'go') {
    T.left -= dt;
    if (T.left <= 0) {
      T.phase = 'done'; T.t = 3; sound.whistle(true);
      flash(`Training done · ${T.goals} goal${T.goals === 1 ? '' : 's'} from ${T.shots} shot${T.shots === 1 ? '' : 's'}`, '#fde047', 3);
      world.screen.show(`${T.goals} GOAL${T.goals === 1 ? '' : 'S'}`, 'TRAINING DONE');
    }
  }
  if (T.phase === 'done' && T.t <= 0) {
    scene.remove(K); G.training = null;
    startTunnel();
    return;
  }
  // the shot: a kick that sends the ball off the spot
  const sp = v.length();
  if (!T.shot && T.phase !== 'done' && sp > 5 && b.distanceTo(T.spot) > 0.6) {
    if (T.phase === 'go') T.shots++;
    T.shot = { t: 0, saveRoll: Math.random() < T.save, saved: false, counted: T.phase === 'go' };
  }
  if (T.shot) {
    T.shot.t += dt;
    const S = T.shot;
    if (ball.goalSide() === 1 && !S.done) {
      S.done = true; T.resetT = 1.0;
      if (S.counted) { T.goals++; flash(`GOAL! ${T.goals}`, '#fde047', 1); sound.goal(false); ratings.add('shooting', 1, 'goal', 1.5); }
    } else if (!S.done) {
      // the keeper: gets across to the ball's line and dives if it's within reach
      if (v.x > 2) {
        const tHit = (half - 0.7 - b.x) / v.x;
        if (tHit > 0 && tHit < 1.5) {
          const zHit = b.z + v.z * tHit;
          T.kv = THREE.MathUtils.clamp((zHit - T.kz) * 6, -6.5, 6.5);
          const yHit = b.y + v.y * tHit - 4.9 * tHit * tHit;
          if (tHit < 0.32 && !T.dive && Math.abs(zHit - T.kz) > 0.5) T.dive = Math.sign(zHit - T.kz);
          // close enough to get a hand to it?
          if (b.x > half - 1.6 && Math.abs(b.z - T.kz) < 1.45 && b.y < 2.2 && yHit < 2.4 && S.saveRoll && !S.saved) {
            S.saved = true; S.done = true; T.resetT = 1.2;
            v.set(-Math.abs(v.x) * 0.25, 2.5 + Math.random() * 2, (Math.random() - 0.5) * 6 + T.kv * 0.3);
            if (S.counted) flash('Saved!', '#fca5a5', 1);
          }
        }
      }
      // missed, slowed down, or wandered off: next ball
      if (b.x > half + 0.4 || Math.abs(b.z) > CONFIG.pitch.width / 2 || (S.t > 1 && sp < 0.6) || S.t > 3.2) { S.done = true; T.resetT = 0.5; }
    }
    if (S.done) { T.resetT -= dt; if (T.resetT <= 0 && T.phase !== 'done') trainingBall(); }
  } else if (b.distanceTo(T.spot) > 3) trainingBall();   // dribbled off: back to the spot
  // keeper movement + a simple dive
  if (!T.shot || T.shot.done) T.kv = THREE.MathUtils.clamp((0 - T.kz) * 2, -2, 2);
  T.kz = THREE.MathUtils.clamp(T.kz + T.kv * dt, -3.4, 3.4);
  const { legs, arms } = K.userData;
  T.ph = (T.ph || 0) + Math.abs(T.kv) * dt * 3;
  const step = Math.min(1, Math.abs(T.kv) / 4) * 0.5;
  legs[0].hip.rotation.x = Math.sin(T.ph) * step; legs[1].hip.rotation.x = -Math.sin(T.ph) * step;
  const diving = T.dive && T.shot && T.shot.t < 1.4;
  K.rotation.x = THREE.MathUtils.lerp(K.rotation.x, diving ? -T.dive * 1.0 : 0, dt * 7);   // lean sideways (the keeper faces -x)
  arms[0].rotation.x = arms[1].rotation.x = THREE.MathUtils.lerp(arms[0].rotation.x, diving ? -2.8 : -0.6, dt * 8);
  K.position.set(half - 0.7, diving ? 0.25 : 0, T.kz);
}
function beginMatch(keepWorld = false) {
  // a cup tie this gameweek comes first, then the league game
  const cupTie = career.specialTie();   // an Elite Cup game, then a cup tie, then the league game
  const fx = cupTie || career.nextFixture(); if (!fx) return;
  const club = career.club, opp = fx.opponent, D = career.data;
  const kits = fx.isHome ? [homeKit(club), awayKit(club, opp)] : [awayKit(opp, club), homeKit(opp)];
  // FIGHTS (0.7): every 3rd career match (and every derby against your rivals) has a fight
  D.matchNo = (D.matchNo || 0) + 1;
  const BG = bigGame(), fightThisMatch = D.matchNo % 3 === 0 || !!(BG && BG.kind === 'derby');
  // matches are played at the home team's own stadium
  // (a cup final is at the country's biggest ground — England: Blue City Arena)
  const homeTeam = cupTie && cupTie.final ? teamById(cupTie.venue || career.cupCountry.final) : fx.isHome ? club : opp;
  // the visiting club brings its own fans (they have their own end and react to goals)
  const awayTeam = fx.isHome ? opp : club;
  G.weAreHome = !!fx.isHome;
  // away fans sit behind the goal the AWAY team defends (your team always attacks +x)
  if (!(keepWorld && sameStadium(homeTeam, awayTeam))) loadMap('stadium', false, { team: homeTeam, tier: career.groundTier(homeTeam.id), away: awayTeam, awayEnd: fx.isHome ? 1 : -1 });
  else clearScenes();
  // your career stats drive how you play
  savedRatings = { ...CONFIG.ratings, touchGain: CONFIG.feet.touchGain, radius: CONFIG.feet.radius, dash: CONFIG.move.dashBoost };
  Object.assign(CONFIG.ratings, D.player.attrs);
  const r01 = (v) => Math.min(1, Math.max(0, (v - 40) / 59));
  // passing makes normal touches a bit crisper (relative to the normal setting — don't
  // overwrite it, or kicks in matches get far too strong); defending = longer keeper dash
  CONFIG.feet.touchGain = savedRatings.touchGain * (0.92 + r01(D.player.attrs.passing) * 0.2);
  CONFIG.move.dashBoost = 4 + r01(D.player.attrs.defending) * 1.5;
  const pos = positionById(D.player.pos);
  CONFIG.role = pos.id === 'GK' ? 'keeper' : 'outfield';
  // FITNESS (0.8): tired legs = a bit slower and a shorter sprint (the injury chances are below)
  const fit = career.fitness, lvl = D.difficulty || 'expert';
  savedRatings.sprintSecs = CONFIG.move.ballSprintSeconds;
  // (2.0) PACE = how long your sprint lasts (everyone sprints at the same speed): 60 pace = 10 s, 99 = 13 s
  const paceLen = 0.85 + 0.45 * r01(D.player.attrs.pace ?? 60);
  CONFIG.move.fitScale = speedScale(fit); CONFIG.move.ballSprintSeconds = savedRatings.sprintSecs * sprintScale(fit) * paceLen;
  G.body = { fit, lvl, dist: 0, injury: null, playOn: false, muscle: Math.random() < muscleChance(fit, lvl) ? { at: 12 + Math.random() * 72 } : null };
  G.hurt = null;
  replay.reset(); G.replayAt = 0;   // (0.9)
  G.weather = weatherFor(`${D.season}-${D.week}-${fx.home}-${fx.away}-${cupTie ? cupTie.comp : 'lg'}`, !!world.ballFeel);   // (0.9) (no rain on the snow pitch)
  G.cold = coldNight(`${D.season}-${D.week}-${fx.home}`);   // (5.0) cold night: breath, long sleeves, gloves
  G.match = new Match({
    cold: G.cold,
    scene, kits, userSlot: career.mySlot, minutes: 6, formations: [career.myShape, career.oppShape(opp)], ai: DIFFICULTY[D.difficulty || 'expert'], names: [club.short, opp.short],
    teams: [club, opp],   // (0.6: each club's manager + dugout)
    lights: world.ballLights,   // (0.8: floodlights → each player casts a soft shadow from every light tower)
    styles: [{ style: club.style, trait: club.trait, id: club.id }, { style: opp.style, trait: opp.trait, id: opp.id }],   // each club plays its own way
    // (0.8) press conference: team morale makes your team-mates a bit better; cheeky answers fire them up
    strengths: [levelStrength(D.strengths[club.id], DIFFICULTY[D.difficulty || 'expert'].mine) + (career.pressNow() ? career.pressNow().morale * 1.2 : 0),
      levelStrength(D.strengths[opp.id], DIFFICULTY[D.difficulty || 'expert'].theirs) + (career.pressNow() ? career.pressNow().opp * 1.2 : 0)],
    // PLAYER RATINGS (0.5): every player is his own rating (the team strength above ± how much better/worse he is)
    offsets: [club, opp].map((t) => career.squad(t.id).map((p) => p.rating - D.strengths[t.id])),
    ratings: [club, opp].map((t) => career.squad(t.id).map((p) => p.rating)),
    onGoal: (team, sc, late, info = {}) => {
      if (team === 0 && info.you) { ratings.add('shooting', 1, 'goal', 1.5); myCelebrate(false); }   // (1.0) your goal (2 goals = +1) · (2.0) your celebration (seen in the full replay)
      if (team === 0 && info.assist) ratings.add('passing', 5, 'assist', 1.5);   // (1.0) your assist (half a point)
      commentary.say(team === 0 ? (info.you ? 'goalYou' : info.assist ? 'goalAssist' : 'goalUs') : 'goalThem', 3);   // (0.9)
      if (sc[0] === sc[1]) setTimeout(() => commentary.say('equaliser', 2), 4200); else if (late) setTimeout(() => commentary.say('late', 2), 4200);
      replayGoal();   // (0.9) the slow-motion replay, after the celebration
      goalFx(team === 0 ? 1 : -1, late, (team === 0) === G.weAreHome ? 'home' : 'away');
      world.screen.show('GOAL!', (team === 0 ? career.club : G.match.opponent).name.toUpperCase().slice(0, 16)); G.screenHoldT = 5;
    },
    onWhistle: (k) => sound.whistle(k === 'half' || k === 'full' ? true : k === 'kickoff' || k === 'pen' ? 'one' : false),   // half/full time: long · kick-off/penalty: one blast · fouls/offside: two short
    // your penalty: you're put behind the ball, facing the goal
    onPenalty: (team, spot, youTake) => { commentary.say('penalty', 3); if (youTake) { setPlayer(spot.x - 2.2, spot.z, -Math.PI / 2); loco.stop(); flash('Your penalty! Walk up and shoot', '#fde047', 3); } },
    // PENALTY SHOOTOUT: you take our kicks (and save theirs if you're our keeper)
    onShootout: (ev, S, team) => {
      const half = CONFIG.pitch.length / 2;
      if (ev === 'start') { flash(G.watch ? 'PENALTY SHOOTOUT!' : 'PENALTY SHOOTOUT · you take our penalties', '#fde047', 3.5); G.screenHoldT = 0; }
      else if (G.watch) { if (ev === 'goal') { const who = (team === 0) === G.weAreHome ? 'home' : 'away'; goalFx(1, false, who); } else if (ev === 'end') world.screen.show(S.winner === 0 ? 'WINNERS' : 'OUT', `${S.score[0]} – ${S.score[1]} ON PENS`), G.screenHoldT = 99; }   // (2.0) watching: you stay put
      else if (ev === 'you') { setPlayer(S.spot.x - 2.2, S.spot.z, -Math.PI / 2); loco.stop(); flash(`Your penalty! (${S.score[0]}–${S.score[1]}) Walk up and shoot`, '#fde047', 3); }
      else if (ev === 'them') {
        if (G.match && G.match.o.userSlot === 0) { setPlayer(half - 0.6, 0, Math.PI / 2); loco.stop(); flash('Their penalty · SAVE IT!', '#fde047', 3); }
        else { setPlayer(half - 30, -1, -Math.PI / 2); loco.stop(); }
      }
      else if (ev === 'goal') { const who = (team === 0) === G.weAreHome ? 'home' : 'away'; goalFx(1, false, who); }
      else if (ev === 'end') world.screen.show(S.winner === 0 ? 'WINNERS' : 'OUT', `${S.score[0]} – ${S.score[1]} ON PENS`), G.screenHoldT = 99;
    },
    // you were fouled: it's YOUR free kick — stand behind the ball, facing their goal
    onFreeKick: (team, spot, youTake) => {
      if (!youTake || G.watch) return;
      const gx = CONFIG.pitch.length / 2 - spot.x, gz = -spot.z, gl = Math.hypot(gx, gz) || 1;
      setPlayer(spot.x - (gx / gl) * 2, spot.z - (gz / gl) * 2, Math.atan2(-gx, -gz)); loco.stop();
      flash('You were fouled · your free kick!', '#fde047', 3);
    },
    // every kick-off (start, after a goal, second half): you go back to your position
    onKickoff: (team) => {
      if (!G.match) return;
      if (!G.watch) userToKickoff(team);   // (2.0: watching: you stay where you are)
      // (0.9) the commentator: the start of each half (and the weather, if there is some)
      const m = G.match, key = `${m.half}`;
      if (G.saidKO !== key && (m.gameMin || 0) < (m.half === 1 ? 1 : 46)) {
        G.saidKO = key; commentary.say(m.half === 1 ? 'kickoff' : 'secondHalf', 3);
        if (m.half === 1 && G.weather && G.weather.kind !== 'clear') setTimeout(() => commentary.say(G.weather.kind, 2), 5500);
      }
    },
    onSave: (team) => commentary.say(team === 1 ? 'saveThem' : 'saveUs', 2),
    onMiss: (team, user, kind) => commentary.say(team === 0 ? (kind === 'over' ? 'overUs' : 'wideUs') : 'missThem', 2),
    onCard: (team, kind) => commentary.say(kind === 'yellow' ? 'yellow' : 'red', kind === 'yellow' ? 2 : 3),
    onFoul: (team, inBox, victimIsUser) => { if (!inBox) commentary.say(victimIsUser ? 'fouledYou' : 'foul', victimIsUser ? 2 : 1); },
    onSkill: () => { commentary.say('skill', 2); },
    // (1.0) player rating: your passes, tackles, keeper saves and shots on target
    onStat: (kind, d = 0) => {
      if (kind === 'pass') ratings.add('passing', 2, 'pass', 0.8);                    // 5 passes = +1
      else if (kind === 'tackle') ratings.add('defending', 1, 'tackle', 1);          // 2 stops = +1
      else if (kind === 'gksave' && !gloves.on) rateSave();                          // a keeper's save with the feet
    },
    wet: !!(G.weather && G.weather.kind === 'rain'),   // (0.9) rain: keepers spill more
    onKick: (sp) => { sound.kick(Math.min(1, sp / 25) * 0.7, ball.pos); if (sp > 17 && ball.pos.y < 0.3) turf.burst(ball.pos.x, ball.pos.z, ball.vel.x, ball.vel.z, Math.min(1, sp / 28), !!(G.weather && G.weather.kind === 'rain')); },   // (5.0: grass flies up on big kicks)
    onTurf: (pos, k) => turf.burst(pos.x, pos.z, Math.random() - 0.5, Math.random() - 0.5, k, !!(G.weather && G.weather.kind === 'rain')),   // (5.0) tackles + fouls
    shirtNames: [club, opp].map((t) => career.squad(t.id).map((p) => p.name)),   // (5.0) names on the backs of the shirts
    fight: fightThisMatch,
    injRate: AI_HURT,                     // (0.8) players can get hurt
    // (4.0) MANAGER CAREER: our players' own numbers / squad ids / names, your subs and set-piece takers
    ...(G.mgrMode ? (() => { const S = career.squad(club.id); return { mgr: true, nums: [S.map((p) => p.num), null], mids: [S.map((p) => p.mid), null], pnames: [S.map((p) => p.name), null], takers: career.M.tactics.takers, userFightP: 0,
      onMgrHurt: (p) => { flash(`#${p.num} ${(p.pname || '').split(' ').slice(1).join(' ')} is hurt · menu › Subs to take him off`, '#fca5a5', 5); } }; })() : {}),
    onUserFouled: () => userFouled(),
    onFight: (F) => {
      sound.roar(); G.screenHoldT = 5;
      if (F && F.user) { flash(G.mode === 'vr' ? 'He\'s squaring up to you! · tap Y for your gloves · hit him: warning, then yellow, then RED' : 'He\'s squaring up to you! Walk away…', '#f87171', 4.5); world.screen.show('FIGHT!', 'He wants a go at you'); }
      else { flash('FIGHT! Pushing and shoving · the ref is on his way', '#f87171', 3); world.screen.show('FIGHT!', 'Pushing and shoving'); }
    },
    // (3.0) fights with you: you can't get in one while you're hurt; the ref's warning; your cards
    canFight: () => !G.hurt && !G.watch && !G.sentOff,
    onUserWarn: () => { flash('REF: last warning! Hit him again = YELLOW CARD', '#fde047', 3.5); },
    onUserCard: (kind, phase) => userCard(kind, phase),
    onSub: (team, off, on) => { world.screen.show('SUBSTITUTION', `${team === 0 ? career.club.short : opp.short}: #${on} ON · #${off} OFF`); G.screenHoldT = 4; },
    // HALF-TIME (0.6): a few seconds of the whistle, then back to the locker room for the team talk
    onHalfTime: () => {
      if (online.active) return false;
      G.htT = 3.5; const m = G.match;
      commentary.say('halftime', 3);
      flash(`HALF-TIME · ${career.club.short} ${m.score[0]} – ${m.score[1]} ${m.opponent.short}`, '#fde047', 3.5);
      world.screen.show('HALF-TIME', `${career.club.short} ${m.score[0]} – ${m.score[1]} ${m.opponent.short}`); G.screenHoldT = 99;
      return true;
    },
  });
  G.match.opponent = opp; G.match.isHome = fx.isHome; G.match.fx = fx;
  applyWeather();   // (0.9)
  G.match.venue = { team: homeTeam, tier: career.groundTier(homeTeam.id), away: awayTeam, awayEnd: fx.isHome ? 1 : -1 };   // (to come back after half-time)
  G.match.cup = cupTie && cupTie.knockout ? cupTie.round : null;   // knockout: a draw goes to penalties (Elite Cup group games can be draws)
  G.match.comp = cupTie ? cupTie.comp : null; G.match.compName = cupTie ? cupTie.compName : null;
  // (5.0) DERBY DAY: louder, flares all match, harder tackles and a bit of nerves (more mistakes)
  if (isDerby(club.id, opp.id)) {
    const m = G.match; m.derby = true; G.derbyFlareT = 8;
    clearTifo(); G.tifo = derbyTifo(homeTeam);   // (5.0) the giant banner
    for (const t of [0, 1]) m.style[t] = { ...m.style[t], tackleMul: (m.style[t].tackleMul || 1) * 1.12, errMul: (m.style[t].errMul || 1) * 1.06 };
    if (m.baseStyle0) m.baseStyle0 = { ...m.baseStyle0, tackleMul: (m.baseStyle0.tackleMul || 1) * 1.12, errMul: (m.baseStyle0.errMul || 1) * 1.06 };
  }
  if (G.mgrMode) {   // (4.0) MANAGER CAREER: you watch from your technical area (our AI manager isn't there: that's you)
    const m = G.match, T = career.M.tactics;
    m.baseStyle0 = { ...m.style[0] }; m.startMids = career.M.lineup.slice(); m.startShape = T.shape; m.startBench = career.benchIds.slice();
    if (G.mgrTalk && G.mgrTalk.pre) m.setMorale(0, G.mgrTalk.pre.v);
    mgrStyle(m);
    const me = m.managers.find((M) => M.team === 0); if (me) me.mesh.visible = false;
    G.body = null; G.watch = { manager: true, from: 0 };
    toWatchSpot();
  } else
  // you start in your position (in your own half for kick-off)
  userToKickoff(0);
  // pre-match atmosphere: flares at both ends (a derby: lots more)
  setTimeout(() => { if (G.match) { const n = G.match.derby ? 12 : 6; flares.burst(1, world.flare, n, 10); flares.burst(-1, world.flare, n, 10); } }, 600);
  loco.stop(); loco.ballSprint = CONFIG.move.ballSprintSeconds;
  G.fulltime = null;
  menu.close();
  sound.crowd(G.match.derby ? 1.4 : 1);
  if (G.match.derby) setTimeout(() => { if (G.match) { flash(`DERBY DAY! v ${opp.name} · the fans are going wild`, '#f97316', 5); commentary.say('derby', 3); } }, 2500);
  { const os = teamStyle({ style: opp.style, trait: opp.trait, id: opp.id });
    if (G.mgrMode) flash(`${fx.isHome ? 'Home' : 'Away'} v ${opp.name} · they play: ${os.styleName} · hold Y (menu) for subs + tactics`, '#fde047', 6); else
    flash(fit < 70 ? `Fitness ${fit}%: you're tired · slower, a shorter sprint and more injuries` : `${fx.isHome ? 'Home' : 'Away'} v ${opp.name} · they play: ${os.styleName}${os.traitName ? ' · ' + os.traitName : ''}`, fit < 70 ? '#fdba74' : '#fde047', 5); }
  // (0.9) the weather, after that
  { const W = G.weather; if (W && W.kind !== 'clear') setTimeout(() => { if (G.match) flash(W.kind === 'rain' ? '🌧 RAIN: the wet ball skids and keepers can spill it' : `💨 WINDY: the wind blows ${windWords(W, G.match)} · long balls drift`, '#93c5fd', 5); }, 5200); }
}
// back to your formation position for a kick-off (your own half). If you're the striker and
// it's our kick-off, you stand at the ball to take it.
function userToKickoff(team) {
  const m = G.match, slot = career.mySlot;
  const v = new THREE.Vector3();
  m.homePos(0, slot, v);
  if (team === 0 && slot === 9) setPlayer(-0.9, 0, -Math.PI / 2);
  else setPlayer(Math.min(v.x, -1.5), v.z, -Math.PI / 2);
  loco.stop();
}
// a goal: crowd roar, goal horn, net swish, flares behind that goal (side = +1 / -1)
function goalFx(side, late = false, who = null) {
  sound.goal(world.crowd > 0);
  world.celebrate(world.hasAway ? who : null);
  if (who === 'away' && world.hasAway) {
    // the AWAY end goes wild (and lights its flares); the home crowd goes quiet
    sound.awayRoar();
    const A = world.awayFlare;
    if (A && A.at) flares.burstAt(A.at, A.along || new THREE.Vector3(1, 0, 0), 16, late ? 8 : 5, late ? 12 : 9);
    else if (A) flares.burstAt(new THREE.Vector3(-A.x, A.y, 0), new THREE.Vector3(0, 0, 1), 16, late ? 8 : 5, late ? 12 : 9);
    return;
  }
  sound.cheer(); sound.roar();
  if (who === 'home' && world.hasAway) sound.boo();   // …and the away end groans
  if (side) flares.burst(side, world.flare, late ? 11 : 7, late ? 12 : 9);   // late goal: the whole end lights up
}
function stopMatch() {
  G.htT = 0; G.hurt = null; G.body = null; G.watch = null; G.sentOff = null; CONFIG.move.fitScale = 1;
  replay.reset(); G.replayAt = 0;   // (0.9)
  clearWeather(); G.weather = null; clearTifo(); MUD.value = 0; WEAR.value.x = 0;   // (5.0)
  if (G.halfMatch) { if (G.match) G.halfMatch.dispose(); else G.match = G.halfMatch; G.halfMatch = null; }   // quit at half-time
  if (!G.match) return;
  if (fullReplay && fullReplay.active) endFullReplay(false);
  if (!(fullReplay && fullReplay.keepMatch(G.match))) G.match.dispose();   // (2.0) a finished match is kept (hidden) for its full replay
  G.match = null;
  if (savedRatings) {
    const { touchGain, radius, dash, sprintSecs, ...r } = savedRatings;
    Object.assign(CONFIG.ratings, r); CONFIG.feet.touchGain = touchGain; CONFIG.feet.radius = radius; CONFIG.move.dashBoost = dash;
    if (sprintSecs) CONFIG.move.ballSprintSeconds = sprintSecs;
    savedRatings = null;
  }
  CONFIG.role = prefs.role;
  world.screen.show('VRCM', 'MATCH DAY');
}
function endMatch() {
  if (G.match && G.match.mgr) { endManagerMatch(); return; }   // (4.0)
  const m = G.match, fx = m.fx || career.nextFixture();
  const mine = m.score[0], theirs = m.score[1];
  const hg = fx.isHome ? mine : theirs, ag = fx.isHome ? theirs : mine;
  const line = positionById(career.data.player.pos).line;
  const rating = m.userRating(mine > theirs, mine < theirs, theirs === 0, line);
  const Bd = G.body || { dist: 600 };
  const perf = { goals: m.userStats.goals, assists: m.userStats.assists, rating,
    cost: matchCost(Bd.dist), injury: Bd.injury, mates: [...(m.injuries || [])] };   // (0.8) fitness + injuries
  // the real shootout result (home pens, away pens), if there was one
  const pens = m.so && m.so.done ? (fx.isHome ? [m.so.score[0], m.so.score[1]] : [m.so.score[1], m.so.score[0]]) : null;
  const press = career.pressResult({ mine, theirs, goals: m.userStats.goals, assists: m.userStats.assists });   // (0.8) promises
  const res = m.comp === 'elite' ? career.finishEliteMatch(hg, ag, perf, pens) : m.cup ? career.finishCupMatch(hg, ag, perf, pens) : career.finishMatch(hg, ag, perf);
  G.fulltime = { home: teamById(fx.home), away: teamById(fx.away), hg, ag, outcome: res.outcome, rating,
    goals: m.userStats.goals, assists: m.userStats.assists, earned: res.earned, clean: res.clean, position: career.position(),
    cup: res.cup || res.elite ? { round: res.round, won: res.won, pens: res.pens, final: res.final, name: m.compName, knockout: res.cup } : null };
  G.fulltime.coins = 0; // coins now come once a day (see dailyCoins), not per match
  G.fulltime.body = { fit: career.fitness, cost: perf.cost, injury: Bd.injury, out: career.injured, cameOff: m.cameOff || 0, playOn: !!Bd.playOn,
    days: career.body.inj ? Math.max(1, career.body.inj.until - career.body.day) : 0, mates: perf.mates.length };
  G.fulltime.trophy = trophyWon(res);   // won something? the full-time screen offers the celebration
  G.fulltime.press = press;
  G.lastMatch = m; commentary.say(mine > theirs ? 'winFull' : mine < theirs ? 'loseFull' : 'drawFull', 3);   // (0.9)
  stopMatch();
  openMenu('fulltime');
}
// run the match for this frame (before the ball physics)
const boxTmp = new THREE.Vector3();
// (2.0) the "YOU ARE OFFSIDE" hint: only while a TEAM-MATE has played the ball and it's in play — never after
// your own touch or your own goal (you can't be offside from your own shot)
function offsideWarn() {
  const M = G.match, T = M.lastTouch;
  if (G.watch) return false;   // (2.0) you're off the pitch
  return T.team === 0 && !T.user && !M.restart && !M.frozen && !M.pendingKickoff && !(G.goalLock > 0) && M.isOffside(0, { pos: headWorld });
}
// (2.0) THE OTHER TEAM'S SET PIECE (free kick, corner, throw-in, goal kick, penalty, kick-off): until they take it you
// can't touch the ball, and like the AI players you have to stand back — 9.15 m (2 m for a throw-in). You get the
// same 3 seconds as them to walk back for a free kick or penalty; after that you're moved back gently.
function theirSetPiece() { const R = G.match && G.match.restart; return !!R && R.team === 1 && R.kind !== 'wait'; }
function holdUserBack(dt) {
  const R = G.match && G.match.restart;
  if (!R || R.team !== 1 || R.kind === 'wait') { G.backWarnFor = null; return; }
  const minD = R.kind === 'throw' ? 2 : 9.15;
  let dx = headWorld.x - R.spot.x, dz = headWorld.z - R.spot.z, d = Math.hypot(dx, dz);
  if (d >= minD - 0.1) return;   // (a little leeway, so a hair's breadth never holds the kick up)
  if (G.backWarnFor !== R) { G.backWarnFor = R; flash(R.kind === 'throw' ? 'Their throw-in · give them 2 m' : `Their ${R.kind === 'free' ? 'free kick' : R.kind === 'goalkick' ? 'goal kick' : R.kind === 'kickoff' ? 'kick-off' : R.kind} · back 9.15 m`, '#fca5a5', 2.5); }
  if (R.t < 0.4) R.t = 0.4;                                             // they wait until you've backed off
  const wait = R.back !== undefined ? R.back > 2 : !(R.grace <= 0);     // a moment to walk back yourself first
  if (wait) return;
  if (d < 0.05) { dx = G.match.dir(1); dz = 0; d = 1; }                 // (right on the spot: back towards your own goal — the way they attack)
  const step = Math.min(minD + 0.05 - d, 6 * dt);
  rig.position.x += (dx / d) * step; rig.position.z += (dz / d) * step;
}
function matchStep(dt) {
  if (!G.match) return;
  userObj.pos.set(headWorld.x, 0, headWorld.z); userObj.vel.copy(rigVel);
  G.match.update(dt, ball, G.watch ? null : userObj, G.time);   // (2.0) watching: the match goes on without you
  G.match.lod(headWorld);   // (2.0) far-away players: lighter models, smoother frames
  if (!G.watch) holdUserBack(dt);   // (2.0)
  // (0.8) goal kick / their keeper has the ball: you can't go in their 6-yard box
  const BX = G.match.clearBox?.();
  if (BX && BX.team !== 0 && !G.watch) {
    const p = boxTmp.set(headWorld.x, 0, headWorld.z);
    if (pushOutOfBox(p, BX.end)) {
      rig.position.x += p.x - headWorld.x; rig.position.z += p.z - headWorld.z;
      if (!(G.boxWarnT > G.time)) { flash('Stay out of the 6-yard box!', '#fca5a5', 2); G.boxWarnT = G.time + 3; }
    }
  }
  if (bodyStep(dt)) return;   // (0.8) fitness + injuries (true = you came off: the match is over)
  commentary.tick(dt, !G.match.restart && !G.match.celeb && !G.match.so);   // (0.9) a little chatter when it's quiet
  // added time (0.6): the big screens show it too, then LAST ATTACK!
  const ST = G.match.stoppage, LA = G.match.lastAttack;
  if (ST && G.shownStoppage !== ST) { G.shownStoppage = ST; world.screen.show(`+${ST.added}`, 'MINUTES ADDED TIME'); G.screenHoldT = 6; }
  if (LA && G.shownLA !== LA) { G.shownLA = LA; world.screen.show('LAST ATTACK!', `${career.club.short} ${G.match.score[0]} – ${G.match.score[1]} ${G.match.opponent.short}`); G.screenHoldT = 4; }
  // the big screens: GOAL! for a few seconds, then the score (only redrawn when it changes)
  if (G.screenHoldT > 0) G.screenHoldT -= dt;
  else if (G.match.so) world.screen.show(`${G.match.so.score[0]} – ${G.match.so.score[1]}`, 'PENALTIES');
  else world.screen.show(`${G.match.score[0]} – ${G.match.score[1]}`, `${career.club.short} v ${G.match.opponent.short} · ${G.match.minuteText}`);
  if (G.match.msgT > 0 && G.match.message && !(G.htT > 0)) flash(G.match.message, '#fde047', 0.3);
  if (G.match.finished) { endMatch(); return; }
  if (G.htT > 0 && (G.htT -= dt) <= 0) startHalfTime();
}
// ---------- HALF-TIME (0.6) ----------
// The match is kept (score, cards, stats, players) but hidden; you go back to your locker room
// and the manager talks about the first half. Walk out of the door (or press A) for the second half.
function startHalfTime() {
  const m = G.match; if (!m) return;
  if (G.hurt) { if (G.hurt.serious) { hurtPick('sim'); return; } hurtPick('on'); }   // (a question still open at the whistle)
  for (const p of [...m.players, ...(m.managers || [])]) m.endMood(p);
  if (m.celeb) { m.celeb = null; m.resetPoses?.(); }
  m.group.visible = false; m.boys?.land();   // (5.0) (a ball boy's throw in the air: show the real ball again)
  G.match = null; G.htT = 0; G.screenHoldT = 0;
  clearWeather();   // (0.9) (no rain in the locker room)
  if (gloves.held) gloves.release(ball);
  startLockerRoom(m);
  G.halfMatch = m;   // (after the room loads: loading a map would throw an unfinished match away)
}
function secondHalf() {
  const m = G.halfMatch; if (!m) return;
  G.halfMatch = null;
  loadMap('stadium', false, m.venue);
  G.match = m; m.group.visible = true; m.htBreak = false;
  if (m.derby) { G.tifo = null; G.tifo = derbyTifo(m.venue.team); }   // (5.0) the banner is back up (the old one went with the map)
  if (m.mgr) m.mgrSubNow();   // (4.0) your half-time changes come out for the second half
  applyWeather();   // (0.9)
  CONFIG.role = positionById(career.data.player.pos).id === 'GK' ? 'keeper' : 'outfield';
  m.kickoff(1); m.restart.t = 2.5;            // they kick off the second half (puts you back in position)
  ball.vel.set(0, 0, 0); ball.spin.set(0, 0, 0);
  loco.stop(); sound.crowd(1); G.fulltime = null; menu.close();
  world.screen.show('2ND HALF', `${career.club.short} ${m.score[0]} – ${m.score[1]} ${m.opponent.short}`); G.screenHoldT = 4;
  flash(`SECOND HALF · ${career.club.short} ${m.score[0]} – ${m.score[1]} ${m.opponent.short}`, '#fde047', 4);
  setTimeout(() => { if (G.match === m) { flares.burst(1, world.flare, 4, 6); flares.burst(-1, world.flare, 4, 6); } }, 400);
  if (G.watch) toWatchSpot();   // (2.0) still watching: back to the touchline
}

// ---------- INJURIES + FITNESS in a match (0.8) ----------
// You can get hurt when you're fouled (more when you're tired), and tired legs can pull a muscle.
// (2.0) Hurt: the match stops and a question comes up —
//   a LIGHT injury: "Do you want to carry on? It might get worse" → Yes = play on (slower, and it
//     gets worse) · No = come off;
//   a SERIOUS injury (2 weeks or more): you can't play on — you come off.
// Coming off: WATCH the rest from the touchline (a sub comes on for you; quick sim any time from the
// menu) or QUICK SIM straight to the final score. AI players get hurt too (match.js).
const SERIOUS_DAYS = 14;
function bodyStep(dt) {
  const m = G.match, B = G.body; if (!m || !B) return false;
  B.dist += Math.hypot(rigVel.x, rigVel.z) * dt;   // how far you ran (fitness cost at full time)
  if (B.muscle && !B.injury && !G.hurt && !m.so && !m.finished && !(G.htT > 0) && !m.restart && m.gameMin >= B.muscle.at &&
      (loco.state === 'sprinting' || m.gameMin >= B.muscle.at + 8)) { B.muscle = null; hurtYou(rollInjury('muscle')); }
  if (G.hurt && !menu.isOpen) openMenu('hurt');   // (2.0) the question stays until you answer it
  if (G.sentOff === true && !menu.isOpen) openMenu('redcard');   // (3.0) the same for a red card
  return !G.match;
}
function userFouled() {
  const B = G.body; if (!B || B.injury || G.hurt || !G.match || G.watch) return;
  if (Math.random() < contactChance(B.fit, B.lvl)) hurtYou(rollInjury('contact'));
}
function hurtYou(inj) {
  if (!G.body || G.body.injury || G.hurt || !G.match || G.watch) return;
  const serious = inj.days >= SERIOUS_DAYS;
  G.hurt = { inj, serious, step: serious ? 'off' : 'ask' };
  flash(`OUCH! ${inj.name.toUpperCase()}`, '#f87171', 3);
  world.screen.show('INJURY', `${(prefs.name || 'You').slice(0, 16)} IS HURT`); G.screenHoldT = 5;
  sound.whistle(false);
  if (gloves.held) gloves.release(ball);
  openMenu('hurt');   // the match waits for your answer
}
// what you picked: 'on' = play on · 'off' = come off (then:) 'watch' or 'sim'
function hurtPick(k) {
  const H = G.hurt, B = G.body; if (!H || !B || !G.match) return;
  if (k === 'on' && !H.serious) {
    // you play on: slower, and the injury gets worse
    G.hurt = null;
    B.injury = { ...H.inj, days: Math.round(H.inj.days * 1.4) + 1 }; B.playOn = true;
    CONFIG.move.fitScale = (CONFIG.move.fitScale || 1) * 0.8;
    menu.close();
    flash('You play on… you are slower now, and it might get worse', '#fdba74', 4);
  } else if (k === 'off' || k === 'on') { H.step = 'off'; menu.go('hurt'); }
  else if (k === 'watch') { G.hurt = null; B.injury = H.inj; startWatching(); }
  else if (k === 'sim') { G.hurt = null; B.injury = H.inj; quickSimRest(); }
}
function hurtChoice(off) { hurtPick(off ? 'off' : 'on'); }   // (the old A / B buttons, and tests)
// (2.0) WATCH: a sub comes on for you, and you watch the rest from the touchline by our dugout.
// Your boots don't touch the ball any more; walk anywhere you like. Menu › Quick sim skips to the end.
function startWatching(why = 'hurt') {
  const m = G.match; if (!m) return;
  m.userOff(why);
  G.watch = { from: m.cameOff, red: why === 'red' };
  if (gloves.held) gloves.release(ball);
  gloves.on = false;
  menu.close();
  toWatchSpot();
  flash(why === 'red' ? 'Sent off · your team plays with 10 · watch from the touchline (menu › Quick sim to skip)' : 'You came off · a sub is on for you · watch from the touchline (menu › Quick sim to skip)', '#93c5fd', 6);
}
// (3.0) YOUR CARDS (fighting): a yellow is a warning on the big screen; a red = you're sent off — then
// watch the rest from the touchline (your team has 10) or quick sim it
function userCard(kind, phase) {
  if (phase === 'show') {
    const red = kind !== 'yellow';
    flash(red ? 'RED CARD! You\'re sent off for fighting' : 'YELLOW CARD! One more hit and you\'re off', red ? '#f87171' : '#fde047', 4);
    world.screen.show(red ? 'RED CARD' : 'YELLOW CARD', `${(prefs.name || 'You').slice(0, 16)} · fighting`); G.screenHoldT = 5;
    sound.whistle(false);
    return;
  }
  if (phase === 'off' && G.match && !G.watch) {
    G.sentOff = true;
    if (gloves.held) gloves.release(ball);
    gloves.on = false;
    openMenu('redcard');   // the match waits for your answer
  }
}
function redPick(k) {
  if (!G.sentOff || !G.match) return;
  G.sentOff = 'done';
  if (k === 'sim') quickSimRest('red'); else startWatching('red');
}
function toWatchSpot() {
  if (G.watch && G.watch.manager) setPlayer(-11, -(CONFIG.pitch.width / 2 + 1.7), Math.PI);   // (4.0) the manager: in your technical area
  else setPlayer(-6.2, -(CONFIG.pitch.width / 2 + 2.1), Math.PI);
  loco.stop();
}
// QUICK SIM: the rest of the match is played for you (straight to the final score)
function quickSimRest(why = null) {
  const m = G.match; if (!m) return;
  if ((why === 'red' || m.sentOffUser) && !m.so) {   // (3.0) sent off: your team plays the rest with 10
    m.userOff('red'); const D0 = career.data, off = m.cameOff;
    m.simulateRest((D0.strengths[D0.club] || 70) - 7 - (D0.strengths[m.opponent.id] || 70)); m.cameOff = off;
    endMatch(); flash(`Sent off (${off}') · your team played the rest with 10`, '#fca5a5', 4); return;
  }
  const D = career.data, off = m.cameOff;
  if (m.so) { m.so = null; if (m.score[0] === m.score[1]) m.score[Math.random() < 0.5 ? 0 : 1]++; m.finished = true; m.frozen = true; }   // (in a shootout: it's decided)
  else m.simulateRest((D.strengths[D.club] || 70) - 2 - (D.strengths[m.opponent.id] || 70));
  if (off) m.cameOff = off;   // (when you came off, not now)
  const name = G.body && G.body.injury ? G.body.injury.name : 'injured';
  endMatch();
  flash(`You came off injured (${name}) · the rest was played for you`, '#fca5a5', 4);
}
// INJURED: your next match is played without you (from the career screen)
function skipInjured() {
  const before = career.body.inj ? { ...career.body.inj } : null;
  const res = career.skipMatch(); if (!res) return;
  const fx = res.fx;
  G.fulltime = { home: teamById(fx.home), away: teamById(fx.away), hg: res.hg, ag: res.ag, outcome: res.outcome, rating: 0, goals: 0, assists: 0, earned: 0, clean: false,
    position: career.position(), coins: 0, skipped: true,
    cup: res.cup || res.elite ? { round: res.round, won: res.won, pens: res.pens, final: res.final, name: res.tie ? res.tie.compName : null, knockout: res.cup } : null,
    body: { fit: career.fitness, out: career.injured, injury: before, days: career.body.inj ? Math.max(1, career.body.inj.until - career.body.day) : 0 } };
  G.fulltime.trophy = trophyWon(res);
  if (menu.isOpen) menu.go('fulltime'); else openMenu('fulltime');
}

// ---------- (5.0) YOUR OWN CLUB ----------
function saveMyClub(cfg) {
  const n = checkClubName(cfg.name); if (!n.ok) return n;
  const sh = checkShort(cfg.short); if (!sh.ok) return sh;
  if (!teamById(cfg.base)) return { ok: false, reason: 'Pick which club yours replaces' };
  if (cfg.c1 === cfg.c2) return { ok: false, reason: 'Pick two different colours' };
  myClub = { base: cfg.base, name: n.name, short: sh.short, c1: cfg.c1, c2: cfg.c2, shape: MY_SHAPES.includes(cfg.shape) ? cfg.shape : 'classic',
    sym: MY_SYMBOLS.includes(cfg.sym) ? cfg.sym : 'star', kit: MY_KITS.includes(cfg.kit) ? cfg.kit : 'plain' };
  try { localStorage.setItem(MYCLUB_KEY, JSON.stringify(myClub)); } catch (e) { /* storage unavailable */ }
  applyMyClub(myClub);
  flash(`${myClub.name} is ready! Pick it in Career or Manager`, '#86efac', 4);
  return { ok: true };
}

// ---------- (4.0) MANAGER CAREER ----------
const mgrLive = () => { const m = G.match || G.halfMatch; return m && m.mgr ? m : null; };
const surOf = (n) => (n ? n.split(' ').slice(1).join(' ') || n : '');
// what the manager's screens show (squad, line-up, bench, tactics, the team talk, subs in a match)
function mgrView() {
  const C = mgrCareer; if (!C.exists) return { exists: false };
  const M = C.M, D = C.data, m = mgrLive(), slots = C.slots, T = M.tactics;
  let xi, bench;
  if (m) {   // in a match: who's on the pitch now (a red card = a gap)
    const on = m.players.filter((p) => p.team === 0);
    xi = slots.map((sl, i) => { const p = on.find((q) => q.slot === i), sp = p && C.player(p.mid);
      return p ? { slot: i, mid: p.mid, num: p.num, name: p.pname || '', rating: p.rating, fit: sp ? sp.fit : 100, own: sp ? sp.pos : '', out: !!sp && slotPenalty(sp, sl) > 0, hurt: !!p.hurt, yellow: !!p.yellows, q: m.mgrQ.some((x) => x.off === p.mid) } : { slot: i, empty: true }; });
    bench = (m.startBench || C.benchIds).map((id) => C.player(id)).filter((p) => p && !on.some((q) => q.mid === p.id) && !m.mgrOff.includes(p.id));
  } else {
    const S = C.squad(D.club);
    xi = S.map((p) => { const sp = C.player(p.mid); return { slot: p.slot, mid: p.mid, num: p.num, name: p.name, rating: p.rating, fit: p.fit, own: sp.pos, out: slotPenalty(sp, slots[p.slot]) > 0 }; });
    bench = C.benchIds.map((id) => C.player(id));
  }
  const tk = (k) => { const p = T.takers[k] && C.player(T.takers[k]); return p ? surOf(p.name) : 'Auto'; };
  const N = M.stats, Wn = C.window, over = C.seasonOver;
  const happyOf = (h) => (h >= 60 ? 'happy' : h >= 35 ? 'ok' : 'unhappy');
  const row = (p) => { const r = C.rating(p); return { mid: p.id, num: p.num, name: p.name, pos: p.pos, line: p.line, age: p.age, rating: r, fit: p.fit, value: valueOf(r, p.age),
    years: p.con.years - (over ? 1 : 0), wage: p.con.wage, role: p.con.role, clause: p.con.clause, happy: happyOf(p.happy), happyN: p.happy, listed: !!p.listed,
    apps: p.apps || 0, starts: p.starts || 0, xi: M.lineup.includes(p.id), bench: C.benchIds.includes(p.id), canTalk: C.canTalk(p.id), releaseCost: C.releaseCost(p) }; };
  return { exists: true, live: !!m, ht: !!G.halfMatch, club: C.club, season: D.season, week: D.week, position: C.position(), divName: C.divName, shape: T.shape, shapes: SHAPES,
    slots: slots.map((sl) => ({ p: sl.p, label: sl.label, line: sl.line })), xi,
    bench: bench.map((p) => ({ mid: p.id, num: p.num, name: p.name, pos: p.pos, line: p.line, rating: C.rating(p), fit: p.fit, q: !!(m && m.mgrQ.some((x) => x.on.mid === p.id)) })),
    tactics: { mentality: T.mentality, press: T.press }, mentality: MENTALITY, pressing: PRESSING, takers: { pen: tk('pen'), fk: tk('fk'), corner: tk('corner') },
    subsLeft: m ? MAX_SUBS - m.mgrSubs - m.mgrQ.length : MAX_SUBS, queue: m ? m.mgrQ.map((q) => ({ off: q.off, on: q.on.mid, offName: surOf((C.player(q.off) || {}).name), onName: surOf(q.on.name) })) : [],
    subsDone: m ? m.subs.filter((x) => x.team === 0 && x.onMid).map((x) => ({ min: x.minute, on: surOf((C.player(x.onMid) || {}).name), off: surOf((C.player(x.offMid) || {}).name) })) : [],
    talk: G.mgrTalk || null, talks: talkSet(G.halfMatch ? G.halfMatch.score[0] : null, G.halfMatch ? G.halfMatch.score[1] : null),
    score: m ? m.score.slice() : null, minute: m ? m.minuteText || '' : '', opp: m ? m.opponent : null,
    record: `P${N.p} W${N.w} D${N.d} L${N.l}`, goals: `${N.gf}–${N.ga}`, strength: Math.round(C.lineupStrength), trophies: D.careerStats ? D.careerStats.trophies || 0 : 0,
    level: D.difficulty || 'intermediate',
    // (4.0) the whole squad with contracts, reserves, money, the window, offers, the latest news
    squad: M.squad.map(row).sort((a, b) => ['GK', 'DEF', 'MID', 'FWD'].indexOf(a.line) - ['GK', 'DEF', 'MID', 'FWD'].indexOf(b.line) || b.rating - a.rating),
    reserves: m ? [] : C.reserveIds.map((id) => C.player(id)).map((p) => ({ mid: p.id, num: p.num, name: p.name, pos: p.pos, line: p.line, rating: C.rating(p), fit: p.fit })),
    size: M.squad.length, maxSquad: MAX_SQUAD, minSquad: MIN_SQUAD, bank: M.money.bank, cap: M.money.cap, bill: C.wageBill, fmtM, fmtW, roleName: ROLE_NAME, roles: ROLES,
    window: { open: !!Wn.open, name: Wn.name, left: Wn.left || 0 },
    offers: M.offers.map((o) => { const p = C.player(o.pid); return p ? { id: o.id, pid: o.pid, name: p.name, pos: p.pos, rating: C.rating(p), club: teamById(o.club), fee: o.fee, value: valueOf(C.rating(p), p.age) } : null; }).filter(Boolean),
    log: M.log.slice(0, 8).map((l) => l.txt), lastClause: M.lastClause || null, note: M.seasonNote || null,
    talk2: G.office ? officeView() : null,
    // (5.0) the board, new jobs, the academy
    board: M.board ? { text: M.board.text, pos: M.board.pos, conf: Math.round(M.board.conf), review: M.board.review } : null,
    sacked: M.sacked ? { reason: M.sacked.reason, when: M.sacked.when, offers: M.sacked.offers.map(teamById).filter(Boolean).map((t) => ({ t, s: D.strengths[t.id] ?? t.strength, div: divById(D.divs[t.id] ?? t.div).name })) } : null,
    jobOffers: M.jobOffers ? M.jobOffers.map(teamById).filter(Boolean).map((t) => ({ t, s: D.strengths[t.id] ?? t.strength, div: divById(D.divs[t.id] ?? t.div).name })) : null,
    academy: (() => { const A = C.academyData; const kid = (k) => ({ ...k, r: Math.round(k.rating), stars: k.pot >= 88 ? 5 : k.pot >= 80 ? 4 : k.pot >= 72 ? 3 : 2 });
      return { kids: A.kids.map(kid), report: A.report.map(kid), next: A.nextReport, full: A.kids.length >= 8, focus: A.kids.filter((k) => k.focus).length }; })(),
    clubsManaged: (M.clubs || []).length + 1 };
}
// tactics on the pitch: the club's own way of playing + your mentality and pressing (+ the team-talk mood)
function mgrStyle(m) {
  if (!m || !m.baseStyle0) return;
  const S = applyTactics(m.baseStyle0, mgrCareer.M.tactics);
  S.errMul = (S.errMul || 1) * (1 - (m.morale[0] || 0) * 0.04);
  m.style[0] = S; m.o.takers = mgrCareer.M.tactics.takers;
}
function mgrShape(sh) {
  const m = mgrLive();
  if (!m) { mgrCareer.setShape(sh); return; }
  mgrCareer.M.tactics.shape = sh; mgrCareer.save();
  m.setShape(0, sh);
  // the players' ratings in their new spots (out of position = lower)
  const slots = FORMATIONS[sh].slots;
  for (const p of m.players) if (p.team === 0 && p.mid) { const sp = mgrCareer.player(p.mid); if (!sp) continue; const r = mgrCareer.matchRating(sp, slots[p.slot]), d = r - p.rating; p.rating = r; p.skill += d; }
}
// set-piece takers: each tap = the next player (best first), then back to Auto (the game picks)
function mgrTaker(kind) {
  const C = mgrCareer, m = mgrLive(), T = C.M.tactics.takers;
  const ids = (m ? m.players.filter((p) => p.team === 0 && p.mid && !p.gk).map((p) => p.mid) : C.M.lineup.filter((id) => C.player(id).line !== 'GK'))
    .sort((a, b) => C.rating(C.player(b)) - C.rating(C.player(a)));
  const i = ids.indexOf(T[kind]);
  T[kind] = i < 0 ? ids[0] || null : i + 1 < ids.length ? ids[i + 1] : null;
  C.save(); if (m) m.o.takers = T;
}
// the team talk: 3 things to say → how they play (sharper, quicker — or a risky one can go wrong)
function mgrTalk(i) {
  const m = G.halfMatch, set = talkSet(m ? m.score[0] : null, m ? m.score[1] : null), opt = set[i]; if (!opt) return;
  G.mgrTalk = G.mgrTalk || { pre: null, ht: null };
  const key = m ? 'ht' : 'pre'; if (G.mgrTalk[key]) return;   // (one talk each time)
  const v = talkResult(opt);
  G.mgrTalk[key] = { i, say: opt.say, v, reaction: talkReaction(v) };
  if (m) { m.setMorale(0, (G.mgrTalk.pre ? G.mgrTalk.pre.v * 0.4 : 0) + v); mgrStyle(m); }   // (half-time: the new talk counts most)
  if (G.room) G.room.mood = v >= 0 ? 1 : -1;
  flash(talkReaction(v), v >= 1.2 ? '#86efac' : v > 0 ? '#fde047' : '#fca5a5', 4);
  sound.roar?.();
}
// a sub: tap a player on the pitch, then one on the bench (at the next stoppage · at half-time: straight away)
function mgrSub(off, on) {
  const m = mgrLive(), C = mgrCareer; if (!m) return false;
  const p = m.players.find((x) => x.team === 0 && x.mid === off), sp = C.player(on); if (!p || !sp) return false;
  const inc = { mid: sp.id, num: sp.num, name: sp.name, rating: C.matchRating(sp, m.form[0][p.slot]) };
  const ok = m.mgrSub(off, inc);
  if (ok) flash(G.halfMatch ? `${surOf(sp.name)} comes on for ${surOf(p.pname)} in the second half` : `${surOf(sp.name)} on for ${surOf(p.pname)} · at the next stoppage`, '#86efac', 3);
  else flash(m.mgrSubs + m.mgrQ.length >= MAX_SUBS ? `No subs left (${MAX_SUBS} a game)` : 'Already waiting to come on/off', '#fca5a5', 3);
  return ok;
}
// QUICK SIM the rest of a manager match: your 11 on the pitch v theirs
function mgrSimRest() {
  if (!G.match && G.halfMatch && G.halfMatch.mgr) {   // (from the dressing room at half-time)
    G.match = G.halfMatch; G.halfMatch = null;
    if (G.room) { for (const mt of G.room.mates) scene.remove(mt.mesh); G.room = null; }
  }
  const m = G.match; if (!m || !m.mgr) return;
  const avg = (t) => { const P = m.players.filter((p) => p.team === t); return P.reduce((a, p) => a + p.rating, 0) / Math.max(1, P.length) - (11 - P.length) * 2.5; };
  if (m.so) { m.so = null; if (m.score[0] === m.score[1]) m.score[Math.random() < 0.5 ? 0 : 1]++; m.finished = true; m.frozen = true; }
  else m.simulateRest(avg(0) - avg(1) + (m.morale[0] || 0));
  menu.close(); endManagerMatch();
}
// QUICK SIM a whole match from the hub / dressing room
function mgrSimAll() {
  if (G.room) { for (const mt of G.room.mates) scene.remove(mt.mesh); G.room = null; }
  const C = mgrCareer, res = C.skipMatch(); if (!res) return;
  const fx = res.fx;
  G.fulltime = { home: teamById(fx.home), away: teamById(fx.away), hg: res.hg, ag: res.ag, outcome: res.outcome, position: C.position(), skipped: true,
    cup: res.cup || res.elite ? { round: res.round, won: res.won, pens: res.pens, final: res.final, name: res.tie ? res.tie.compName : null, knockout: res.cup } : null,
    trophy: trophyWon(res), mgr: { subs: [], record: C.M.stats } };
  G.mgrTalk = null;
  if (menu.isOpen) menu.go('mgrFull'); else openMenu('mgrFull');
}
// full time: the result counts, who played gets tired, then the manager's full-time screen
function endManagerMatch() {
  const m = G.match, C = mgrCareer, fx = m.fx || C.nextFixture();
  const mine = m.score[0], theirs = m.score[1];
  const hg = fx.isHome ? mine : theirs, ag = fx.isHome ? theirs : mine;
  const pens = m.so && m.so.done ? (fx.isHome ? [m.so.score[0], m.so.score[1]] : [m.so.score[1], m.so.score[0]]) : null;
  const perf = { goals: 0, assists: 0, rating: 0, skipped: true };
  const res = m.comp === 'elite' ? C.finishEliteMatch(hg, ag, perf, pens) : m.cup ? C.finishCupMatch(hg, ag, perf, pens) : C.finishMatch(hg, ag, perf);
  // minutes played: the starters (till they came off / were sent off) and the subs (from when they came on)
  const mins = {}, end = 90;
  for (const id of m.startMids || []) mins[id] = end;
  for (const x of m.subs) if (x.team === 0 && x.onMid) { mins[x.offMid] = Math.min(mins[x.offMid] ?? end, x.minute); mins[x.onMid] = Math.max(1, end - x.minute); }
  const nOff = C.M.offers.length, gone = C.M.lastClause;
  C.afterMatch(mine, theirs, mins, (m.startMids || []).slice(), fx.home === C.data.club ? fx.away : fx.home);
  if (C.M.sacked) flash(`You've been SACKED by ${teamById(C.M.sacked.club).name}!`, '#fca5a5', 7);
  if (C.M.lastClause && C.M.lastClause !== gone) flash(`${C.M.lastClause.name} has gone: ${C.M.lastClause.club} paid his release clause (${fmtM(C.M.lastClause.fee)})`, '#fca5a5', 6);
  else if (C.M.offers.length > nOff) flash(`New transfer offer${C.M.offers.length - nOff > 1 ? 's' : ''} for your players · check Offers`, '#fde047', 5);
  if (m.startShape && m.startShape !== C.M.tactics.shape) C.setShape(C.M.tactics.shape);   // (the line-up fits the new shape next time)
  G.fulltime = { home: teamById(fx.home), away: teamById(fx.away), hg, ag, outcome: res.outcome, position: C.position(),
    cup: res.cup || res.elite ? { round: res.round, won: res.won, pens: res.pens, final: res.final, name: m.compName, knockout: res.cup } : null,
    trophy: trophyWon(res), mgr: { subs: m.subs.filter((x) => x.team === 0 && x.onMid).map((x) => ({ min: x.minute, on: surOf((C.player(x.onMid) || {}).name), off: surOf((C.player(x.offMid) || {}).name) })), talk: G.mgrTalk, record: C.M.stats } };
  G.lastMatch = m; commentary.say(mine > theirs ? 'winFull' : mine < theirs ? 'loseFull' : 'drawFull', 3);
  G.mgrTalk = null;
  stopMatch();
  openMenu('mgrFull');
}

// ---------- (4.0) THE MANAGER'S OFFICE: contract talks ----------
// The player walks in through the door and sits across the desk from you. On your menu you pick the
// years, his role, a release clause and his wages; he tells you what he thinks (a speech bubble too).
function mgrTargetView(key) {
  const C = mgrCareer, t = C.findTarget(key); if (!t) return null;
  const club = teamById(t.club), b = C.M.bids[key], W = C.window;
  return { ...t, club: club, ask: C.askingFee(t), agreed: C.agreedFee(key), tries: b && b.w === W.key ? b.n : 0, window: W.open, msg: G.mgrBidMsg && G.mgrBidMsg.key === key ? G.mgrBidMsg : null,
    expect: ROLE_NAME[C.expectRole(t.rating)], full: C.M.squad.length >= MAX_SQUAD };
}
function mgrOffice(kind, ref) {
  const C = mgrCareer;
  const who = kind === 'renew' ? C.player(ref) : C.findTarget(ref); if (!who) return false;
  if (kind === 'renew' && !C.canTalk(who.id)) { flash(`${surOf(who.name)} doesn't want to talk yet. Try again in a few games.`, '#fca5a5', 3); return false; }
  if (kind === 'sign' && !C.agreedFee(who.key)) { flash('Agree a fee with his club first.', '#fca5a5', 3); return false; }
  const info = C.talkInfo(kind, who);
  const offer = { years: Math.min(5, Math.max(1, info.want)), role: info.exp, clauseX: 2, wage: 0 };
  offer.wage = C.asking(kind, info, offer) || 1;
  const T = { kind, who, info, offer, tries: 0, msg: null, done: false, back: menu.screen };
  startOffice(T);
  return true;
}
function startOffice(T) {
  const C = mgrCareer, club = C.club, D = C.data;
  if (G.room) { for (const mt of G.room.mates) scene.remove(mt.mesh); G.room = null; }
  loadMap('office', false, { team: club, office: { colours: [club.c1, club.c2], clubName: club.name, badge: badgeCanvas(club, 256), you: prefs.name || 'Boss', trophies: (D.careerStats && D.careerStats.trophies) || 0 } });
  CONFIG.role = 'outfield'; if (gloves.held) gloves.release(ball); gloves.on = false;
  const O = world.office, from = T.kind === 'sign' ? teamById(T.who.club) : club, gk = T.who.line === 'GK';
  const kit = homeKit(from), mats = kitMats(gk ? { ...KEEPER_KIT, badge: kit.badge } : kit);
  const mesh = buildPlayer(mats, 5, gk, { num: T.kind === 'renew' ? T.who.num : undefined });
  mesh.position.set(O.door.x, 0, O.door.z); mesh.rotation.y = Math.PI; scene.add(mesh);
  const bub = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
  bub.scale.set(1.5, 0.49, 1); bub.visible = false; scene.add(bub);
  G.office = { T, mesh, bub, tex: [], phase: 'in', t: 0, k: 0, sayT: 0, away: 0,
    path: [new THREE.Vector3(O.door.x, 0, O.door.z - 0.9), new THREE.Vector3(0.75, 0, 0.75), new THREE.Vector3(O.chair.x, 0, O.chair.z + 0.62)] };
  setPlayer(O.you.x, O.you.z, Math.PI);   // behind your desk, facing the chair (and the door)
  ball.place(-3.4, -3.0); ball.vel.set(0, 0, 0); ball.spin.set(0, 0, 0);
  G.fulltime = null; loco.stop(); sound.crowd(0);
  flash(`YOUR OFFICE · ${T.kind === 'sign' ? 'signing' : 'contract talk with'} ${T.who.name}`, '#fde047', 3);
  headInfo(); menu.open('mgrTalkC', headWorld, G.bodyYaw + 0.6);   // (the menu on your left, so you can see him)
}
function officeSay(txt, mood = null) {
  const O = G.office; if (!O || !txt) return;
  const tx = bubbleTexture(txt.replace(/^"|"$/g, ''), mood === 'good' ? true : mood === 'mad' ? 'mad' : false); O.tex.push(tx);
  O.bub.material.map = tx; O.bub.material.needsUpdate = true; O.sayT = 4.5;
}
function clearOffice() {
  const O = G.office; if (!O) return;
  scene.remove(O.mesh); scene.remove(O.bub); for (const t of O.tex) t.dispose(); O.bub.material.dispose();
  G.office = null;
}
function leaveOffice() {
  const O = G.office, back = O ? (O.T.kind === 'sign' && O.T.done ? 'mgrSquadList' : O.T.back || 'mgrSquadList') : 'mgr';
  clearOffice();
  if (menu.isOpen) menu.go(back); else openMenu(back);
}
function mgrOfferNow() {
  const O = G.office; if (!O || O.T.done) return null;
  const r = mgrCareer.offerContract(O.T);
  O.T.msg = r; if (r.ok || r.end) { O.T.done = true; O.T.ok = !!r.ok; O.leaveT = r.ok ? 2.5 : 0.8; }
  officeSay(r.msg, r.ok ? 'good' : r.end ? 'mad' : null);
  if (r.ok) { sound.roar?.(); flash(O.T.kind === 'sign' ? `SIGNED! ${O.T.who.name} joins ${mgrCareer.club.name} · he's on your bench (Line-up to start him)` : `${O.T.who.name} signs a new contract`, '#86efac', 5); }
  return r;
}
function officeView() {
  const O = G.office, T = O.T, C = mgrCareer, ask = C.asking(T.kind, T.info, T.offer);
  return { kind: T.kind, name: T.who.name, pos: T.who.pos, age: T.info.age, rating: T.info.rating, value: T.info.value, want: T.info.want, exp: T.info.exp, offer: { ...T.offer },
    ask, tries: T.tries || 0, msg: T.msg, done: T.done, ok: !!T.ok, fee: T.kind === 'sign' ? C.agreedFee(T.who.key) : 0, club: T.kind === 'sign' ? teamById(T.who.club) : null,
    now: T.kind === 'renew' ? { years: T.who.con.years - (C.seasonOver ? 1 : 0), wage: T.who.con.wage, role: T.who.con.role, clause: T.who.con.clause } : null,
    clauses: CLAUSES.map((x) => ({ x, fee: x ? Math.round(T.info.value * x * 100) / 100 : 0 })), bill: C.wageBill - (T.kind === 'renew' ? T.who.con.wage : 0), cap: C.money.cap };
}
function officeStep(dt) {
  const O = G.office, m = O.mesh, U = m.userData, W = world.office; O.t += dt;
  if (!U.legs) return;
  const [L0, L1] = U.legs;
  const walk = (to, speed = 1.25) => {
    const d = to.clone().sub(m.position); d.y = 0; const len = d.length();
    if (len < 0.05) return true;
    m.position.addScaledVector(d.normalize(), Math.min(len, speed * dt)); m.rotation.y = Math.atan2(d.x, d.z);
    const sw = Math.sin(O.t * 7.5) * 0.5; L0.hip.rotation.x = sw; L1.hip.rotation.x = -sw; L0.knee.rotation.x = Math.max(0, -sw) * 0.8; L1.knee.rotation.x = Math.max(0, sw) * 0.8;
    U.arms[0].rotation.set(-sw * 0.6, 0, 0.1); U.arms[1].rotation.set(sw * 0.6, 0, -0.1);
    return false;
  };
  const stand = () => { m.position.y = 0; L0.hip.rotation.x = L1.hip.rotation.x = 0; L0.knee.rotation.x = L1.knee.rotation.x = 0; };
  if (O.phase === 'in') {
    if (walk(O.path[O.k])) { O.k++; if (O.k >= O.path.length) { O.phase = 'sit'; officeSay(O.T.kind === 'sign' ? '"Hi boss. So, what are you offering me?"' : '"You wanted to see me, boss?"'); } }
  } else if (O.phase === 'sit') {
    m.position.set(W.chair.x, -0.4, W.chair.z + 0.06); m.rotation.y = Math.PI;
    L0.hip.rotation.x = L1.hip.rotation.x = -1.5; L0.knee.rotation.x = L1.knee.rotation.x = 1.5;
    U.arms[0].rotation.set(-0.7, 0, 0.25); U.arms[1].rotation.set(-0.7, 0, -0.25);
    const happy = O.T.done && O.T.ok;
    U.head.rotation.set(0.05 + Math.sin(O.t * 0.5) * 0.04, Math.sin(O.t * 0.35) * 0.15, 0);
    if (happy) { U.arms[1].rotation.set(-2.6 + Math.sin(O.t * 8) * 0.1, 0, -0.2); }   // (a fist pump)
    if (O.T.done && (O.leaveT -= dt) <= 0) { O.phase = 'out'; stand(); O.k = 0; O.outPath = [new THREE.Vector3(W.chair.x, 0, W.chair.z + 0.62), new THREE.Vector3(0.75, 0, 0.75), new THREE.Vector3(W.door.x, 0, W.door.z - 0.9), new THREE.Vector3(W.door.x, 0, W.door.z + 0.3)]; }
  } else if (O.phase === 'out') {
    if (O.k < O.outPath.length && walk(O.outPath[O.k], 1.4)) O.k++;
    if (O.k >= O.outPath.length) m.visible = false;
  }
  // his speech bubble
  O.sayT -= dt; O.bub.visible = O.sayT > 0 && m.visible;
  if (O.bub.visible) O.bub.position.set(m.position.x, m.position.y + 2.35, m.position.z);
  // closed the menu by mistake? it comes back
  if (!menu.isOpen) { O.away += dt; if (O.away > 2) { O.away = 0; headInfo(); menu.open('mgrTalkC', headWorld, G.bodyYaw + 0.6); } } else O.away = 0;
}

// ---------- THE MEDICAL ROOM (0.8) ----------
// At your club's training centre: the physio (heals injuries faster), the ice bath and the
// exercise bike (fitness). Walk to a green ring and press A. One go at each between two matches.
// Walk out of the door (or open the menu) to go back to your career.
function startMedical() {
  if (!career.exists) return;
  const club = career.club;
  loadMap('medical', false, { team: club, medical: { colours: [club.c1, club.c2], clubName: club.name, badge: badgeCanvas(club, 256) } });
  CONFIG.role = 'outfield'; if (gloves.held) gloves.release(ball); gloves.on = false;
  const M = world.med;
  // the physio: white top with a green cross, club-coloured trim, dark trousers
  const cross = document.createElement('canvas'); cross.width = cross.height = 128;
  { const q = cross.getContext('2d'); q.fillStyle = '#16a34a'; q.fillRect(44, 14, 40, 100); q.fillRect(14, 44, 100, 40); }
  const cloth = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, envMapIntensity: 0.3 });
  const physio = buildPlayer(kitMats({ shirt: '#f1f5f9', shorts: '#1f2937', socks: '#1f2937', trim: club.c1, second: club.c1, pattern: 'plain', badge: cross }), 0, false,
    { noNumber: true, noShadow: false, boot: 0xf8fafc, trousers: cloth('#1f2937'), jacket: cloth('#f1f5f9') });
  physio.rotation.order = 'YXZ';
  physio.position.set(M.physioAt.x, 0, M.physioAt.z); physio.rotation.y = Math.PI / 2;   // across the table, facing you
  scene.add(physio);
  const bub = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
  bub.scale.set(1.5, 0.49, 1); bub.position.set(0, 2.38, 0); bub.visible = false; physio.add(bub);
  G.medical = { physio, bub, tex: [], lines: [], li: -1, lt: 1.2, t: 0, session: null };
  setPlayer(0, 1.4, 0);                              // in the middle, looking at the fitness board
  ball.place(-2.2, 3.7); ball.vel.set(0, 0, 0); ball.spin.set(0, 0, 0);
  G.fulltime = null; menu.close(); loco.stop(); sound.crowd(0);
  redrawMed();
  flash(`MEDICAL ROOM · ${club.name} training centre`, '#86efac', 4);
}
function medInfo() {
  const v = bodyView(), t = career.specialTie(), fx = t || career.nextFixture(), B = career.body;
  const inDays = Math.max(1, career.nextDay - B.day);
  return { ...v, name: prefs.name || 'You', short: prefs.name || 'mate',
    next: fx ? `v ${fx.opponent.name} · ${t ? t.compName : 'Gameweek ' + fx.week} · in ${inDays} day${inDays === 1 ? '' : 's'}` : 'The season is over' };
}
function redrawMed() {
  const Md = G.medical, M = world.med; if (!Md || !M) return;
  const info = medInfo();
  drawMedBoard(M.board.canvas, info); M.board.tex.needsUpdate = true;
  for (const st of M.stations) st.ring.material.color.set(info.done.includes(st.id) ? 0x64748b : 0x22c55e);
  Md.lines = physioLines(info); Md.li = -1; Md.lt = Math.min(Md.lt, 1.2);
}
function medNear() {
  const M = world.med; if (!M) return null;
  return M.stations.find((st) => Math.hypot(headWorld.x - st.x, headWorld.z - st.z) < 0.9) || null;
}
function medAction() {
  const Md = G.medical; if (!Md || Md.session) return;
  const st = medNear();
  if (!st) { flash('Walk to a green ring first', '#fca5a5', 1.6); return; }
  if (career.medDone(st.id)) { flash(`${SESSIONS[st.id].name}: done! Come back after your next match`, '#93c5fd', 2.5); return; }
  // ICE BATH: you get in (waist-deep) · BIKE: you get on and pedal · PHYSIO: he works on you at the table
  if (st.into) { setPlayer(st.into.x, st.into.z, st.id === 'bike' ? 0 : Math.PI / 2); rig.position.y = st.into.y; }
  Md.session = { st, t: 0, dur: 5, pos: rig.position.clone() };
  loco.stop();
  flash(st.id === 'ice' ? 'In you get! Brrr… it is 6°C' : st.id === 'bike' ? 'Pedal! Keep those legs moving' : 'The physio gets to work…', '#93c5fd', 2.5);
}
function medStep(dt) {
  const Md = G.medical, M = world.med; if (!Md || !M) return;
  Md.t += dt;
  const S = Md.session, { arms, head } = Md.physio.userData;
  // the physio: talks, looks at you; during treatment he leans over the table and works
  Md.lt -= dt;
  if (Md.lt <= 0 && Md.lines.length) {
    Md.li = (Md.li + 1) % (Md.lines.length + 1);
    if (Md.li === Md.lines.length) { Md.bub.visible = false; Md.lt = 6; }
    else {
      const tx = bubbleTexture(Md.lines[Md.li]); Md.tex.push(tx);
      if (Md.tex.length > 3) Md.tex.shift().dispose();
      Md.bub.material.map = tx; Md.bub.material.needsUpdate = true; Md.bub.visible = true;
      Md.lt = Math.max(2.6, Math.min(4, 1.4 + Md.lines[Md.li].length * 0.07));
    }
  }
  if (S && S.st.id === 'physio') {
    const w = Math.sin(Md.t * 7) * 0.25;
    Md.physio.rotation.x = 0.32;
    arms[0].rotation.set(-1.15 + w, 0, -0.15); arms[1].rotation.set(-1.15 - w, 0, 0.15);
    head.rotation.set(0.35, 0, 0);
  } else {
    Md.physio.rotation.x = 0;
    const talking = Md.bub.visible;
    arms[0].rotation.set(talking ? -0.5 + Math.sin(Md.t * 3) * 0.25 : -0.05, 0, -0.12);
    arms[1].rotation.set(talking ? -0.35 + Math.sin(Md.t * 2.3 + 1) * 0.2 : -0.05, 0, 0.12);
    const p = Md.physio.position, yaw = Math.atan2(headWorld.x - p.x, headWorld.z - p.z) - Md.physio.rotation.y;
    head.rotation.set(0, THREE.MathUtils.clamp(Math.atan2(Math.sin(yaw), Math.cos(yaw)), -0.9, 0.9), 0);
  }
  // the rings: the one you stand in glows
  const near = S ? null : medNear();
  for (const st of M.stations) { st.ring.material.opacity = st === near ? 0.65 + 0.35 * Math.abs(Math.sin(Md.t * 4)) : 0.8; st.ring.scale.setScalar(st === near ? 1.08 : 1); }
  if (S) {
    // hold still for the session
    rig.position.copy(S.pos); loco.stop(); rigVel.set(0, 0, 0);
    S.t += dt;
    if (S.st.id === 'bike') { M.crank.rotation.x -= dt * 9; M.wheel.rotation.x -= dt * 22; }
    if (S.st.id === 'ice') M.water.scale.setScalar(1 + Math.sin(Md.t * 6) * 0.01);
    if (S.t >= S.dur) {
      const r = career.medSession(S.st.id);
      Md.session = null; rig.position.y = 0;
      setPlayer(S.st.x, S.st.z, S.st.face);
      if (r) {
        const fitTxt = r.fitAfter !== r.fitBefore ? `Fitness ${r.fitBefore}% → ${r.fitAfter}%` : `Fitness ${r.fitAfter}%`;
        if (S.st.id === 'physio' && r.daysBefore > 0) flash(r.healed ? 'The physio fixed it: you are FIT for your next match!' : `Physio done: back in ${daysText(r.daysAfter)} now (was ${daysText(r.daysBefore)})`, '#86efac', 4);
        else flash(`${SESSIONS[S.st.id].name} done! ${fitTxt}`, '#86efac', 3.5);
      }
      redrawMed();
      Md.lines = [r && r.healed ? "You're fit! Go and score!" : S.st.id === 'ice' ? 'Cold, eh? It helps!' : S.st.id === 'bike' ? 'Good work on the bike!' : 'That should help.', ...Md.lines];
      Md.li = -1; Md.lt = 0;
    }
    return;
  }
  // out of the door = back to the career screen
  const Dr = world.door;
  if (Dr && headWorld.x < Dr.x && Math.abs(headWorld.z - Dr.z) < Dr.w) leaveMedical();
}
function medLine() {
  const Md = G.medical, S = Md && Md.session, a = G.mode === 'vr' ? 'A' : 'C';
  if (S) { const k = Math.min(5, Math.floor((S.t / S.dur) * 5)); return `${SESSIONS[S.st.id].name}  ${'■'.repeat(k)}${'□'.repeat(5 - k)}  ${Math.max(1, Math.ceil(S.dur - S.t))} s`; }
  const st = medNear();
  if (st) return career.medDone(st.id) ? `${SESSIONS[st.id].name}: done ✓ · come back after your next match` : `Press ${a}: ${SESSIONS[st.id].name} (${st.id === 'physio' && !career.body.inj ? '+5% fitness' : SESSIONS[st.id].what})`;
  return `Fitness ${career.fitness}%${career.injured ? ' · INJURED' : ''} · walk to a green ring · out of the door = career`;
}
function leaveMedical() {
  if (!G.medical) return;
  setPlayer(0, 1.4, 0); loco.stop();
  openMenu('hub');
}
function clearMedical() {
  const Md = G.medical; if (!Md) return;
  scene.remove(Md.physio);
  for (const t of Md.tex) t.dispose();
  Md.bub.material.dispose();
  if (Md.session) rig.position.y = 0;
  G.medical = null;
}

// ===================== VR =====================
function stepVR(dt) {
  input.update(dt);
  const Lh = input.left, Rh = input.right;
  headInfo();
  headLocal.copy(camera.position);
  if (G.openMenuSoon && camera.position.y > 0.3) { G.openMenuSoon = false; startLoading(); }
  startTimers();
  if (fullReplay && fullReplay.active) { replayVR(dt, Lh, Rh); return; }   // (2.0) watching a full replay: you're a flying camera

  // --- calibration / trims / recentre ---
  if (calib.update(dt, input, headLocal, headWorld, G.bodyYaw, rig.rotation.y)) placeForRole();
  if (G.recalT > 0) { // countdown started from Settings › Recalibrate
    G.recalT -= dt;
    flash(G.recalT > 0 ? `Stand straight, arms by your sides… ${Math.ceil(G.recalT)}` : 'Calibrated!', '#93c5fd', 0.6);
    if (G.recalT <= 0) calib.capture(input, headWorld, G.bodyYaw, rig.rotation.y);
  }

  // --- LEFT Y: hold = open/close the menu (the Quest's own ≡ button is reserved by the
  //     browser, so Y next to it does the job). Tap Y = gloves/feet for keepers (below).
  G.yTap = false;
  if (Lh.down(BTN.B)) {
    G.bHold += dt;
    if (G.bHold >= 0.5 && !G.bToggled) { G.bToggled = true; if (menu.isOpen) menu.close(); else openMenu('main'); }
  } else {
    if (Lh.released(BTN.B) && G.bHold < 0.5) G.yTap = true;
    G.bHold = 0; G.bToggled = false;
  }
  // --- RIGHT B: tap = ball to your feet (free play) ---
  // (1.0) in a public practice: tap = YOUR OWN ball to your feet (the first tap makes it), hold = put it away
  if (online.phase === 'practice' && online.room) {
    if (Rh.down(BTN.B) && !menu.isOpen) { G.rbHold = (G.rbHold || 0) + dt; if (G.rbHold >= 0.8 && !G.rbDone) { G.rbDone = true; myBallAway(); } }
    else { if (Rh.released(BTN.B) && !G.rbDone && !menu.isOpen && (G.rbHold || 0) > 0) myBallToFeet(); G.rbHold = 0; G.rbDone = false; }
  } else if (Rh.pressed(BTN.B) && !menu.isOpen && !G.match) ballToFeet();

  const isKeeper = CONFIG.role === 'keeper';
  const inBox = inOwnBox(headWorld.x, headWorld.z);
  const carry = carrying();

  if (replay.playing && !menu.isOpen && (Rh.pressed(BTN.A) || Lh.pressed(BTN.A))) { replay.stop(); replayDone(); }   // (0.9) skip the replay
  else if (G.hurt && G.match && !menu.isOpen && (Rh.pressed(BTN.A) || Rh.pressed(BTN.B))) hurtChoice(Rh.pressed(BTN.A));   // (0.8) hurt: A = come off, B = play on
  else if (G.match && !G.watch && Rh.pressed(BTN.A) && !Lh.down(BTN.A) && !menu.isOpen) G.match.callForBall();
  else if ((G.room || G.ceremony || G.tunnel || G.medical) && Rh.pressed(BTN.A) && !Lh.down(BTN.A) && !menu.isOpen) sceneAction();
  if (nearStore() && Rh.pressed(BTN.A) && !Lh.down(BTN.A) && !menu.isOpen) openMenu('shop');

  // --- goalkeepers: Y switches between gloves and feet ---
  // (2.0) FREE PLAY (on your own, no match, not online): anyone can tap Y for gloves, and catch anywhere
  G.freeGloves = !G.match && !online.active && !G.room && !G.ceremony && !G.tunnel && !G.medical && !replay.playing && !(fullReplay && fullReplay.active) && !world.arena && !['press', 'locker', 'medical'].includes(world.id);
  // (3.0) and in a match: when YOU have just scored (the celebration), or in a fight with you
  const M0 = G.match, handsOut = G.freeGloves || (!!M0 && !G.watch && !G.sentOff && ((M0.celeb && M0.celeb.user) || (M0.fight && M0.fight.user)));
  const handsOK = G.freeGloves || (isKeeper && inBox);   // (only keepers in their box, or free play, can handle the ball)
  if (!isKeeper && !handsOut) { if (gloves.on && !G.freeGloves && G.match) flash('Gloves away · back to your feet', '#b9f6ca', 1.4); if (gloves.held) gloves.release(ball); gloves.on = false; }
  else if (G.yTap && !menu.isOpen) {
    if (gloves.held) gloves.release(ball);
    gloves.on = !gloves.on;
    flash(gloves.on ? 'Gloves on · TRIGGER to catch · tap Y for feet' : 'Feet · tap Y for gloves', '#b9f6ca', 1.6);
  }
  gloves.setVisible(gloves.on && !menu.isOpen);

  if (menu.isOpen) {
    // menu open: point & trigger to press buttons; you stand still
    menu.update(input);
    loco.stop(); rigVel.set(0, 0, 0);
    G.powerLatch.left = G.powerLatch.right = false;
  } else {

  // --- turning (right stick): snap turn, or (1.0) SMOOTH TURN (Settings → Turning) ---
  {
    const sx = Rh.stick.x, m = Math.abs(sx);
    if (CONFIG.move.smoothTurn) {
      // push further = turn faster (gentle near the middle so small turns are easy)
      if (m > 0.15) { const k = Math.pow((m - 0.15) / 0.85, 1.6); snapTurn(-Math.sign(sx) * THREE.MathUtils.degToRad(CONFIG.move.smoothTurn) * k * Math.min(dt, 0.05)); }
      G.snapReady = m < 0.3;
    } else {
      if (m > 0.7 && G.snapReady) { snapTurn(-Math.sign(sx) * THREE.MathUtils.degToRad(CONFIG.move.snapTurnDegrees)); G.snapReady = false; }
      if (m < 0.3) G.snapReady = true;
    }
  }

  // --- left-stick click = keeper practice shot ---
  if (Lh.pressed(BTN.STICK) && CONFIG.role === 'keeper' && !G.match) practiceShot();

  // --- trigger: power-kick stance if that boot is near the ball, otherwise dash (keepers) ---
  let dashPressed = false;
  for (const side of ['left', 'right']) {
    const h = input[side], f = feet[side];
    if (gloves.on) {
      // gloves: trigger near the ball = catch it, release = let go / throw; otherwise dash
      if (h.pressed(BTN.TRIGGER)) {
        if (gloves.near(side, ball)) {
          if (!handsOK) flash('Hands only in your box', '#fca5a5', 1.2);
          else { const pre = ball.vel.length(), other = shotFromOther();
            if (gloves.tryGrab(side, ball, true)) { onTouch(1, false, true); sound.kick(0.25); if (other && pre > 6) rateSave(); } }
        } else dashPressed = true;
      }
      if (gloves.held === side && !h.down(BTN.TRIGGER)) { gloves.release(ball); onTouch(gloves[side].vel.length(), false); }
      G.powerLatch[side] = false;
      continue;
    }
    if (CONFIG.role !== 'keeper') {
      // outfield: hold the trigger = that boot holds the power-shot stance for as long as you hold it
      G.powerLatch[side] = h.down(BTN.TRIGGER);
      continue;
    }
    if (h.pressed(BTN.TRIGGER)) {
      const near = Math.hypot(f.pos.x - ball.pos.x, f.pos.z - ball.pos.z) < CONFIG.feet.powerKickRange;
      if (near) G.powerLatch[side] = true; else dashPressed = true;
    }
    if (!h.down(BTN.TRIGGER)) G.powerLatch[side] = false;
  }

  // --- running ---
  // run the way your BODY faces (smoothed head direction) — looking down at the ball or
  // glancing around doesn't make you wobble off course
  moveFwd.set(-Math.sin(G.bodyYaw), 0, -Math.cos(G.bodyYaw));
  const mv = loco.update(dt, {
    fwd: moveFwd, carrying: carry,
    grip: Lh.down(BTN.GRIP) || Rh.down(BTN.GRIP),
    dashPressed, isKeeper, inBox,
    stick: Lh.stick,
  });
  if (loco.dashBlocked) flash(loco.dashBlocked, '#fca5a5', 1.4);
  if (dashPressed && !loco.dashBlocked) sound.whoosh();
  rig.position.x += mv.x; rig.position.z += mv.z;
  keepOnPitch();
  rigVel.set(mv.vx, 0, mv.vz);
  } // end of "menu closed" gameplay

  // --- boots follow the controllers ---
  headInfo();
  for (const side of ['left', 'right']) {
    const h = input[side], f = feet[side];
    f.visible = h.connected;
    if (!h.connected) continue;
    h.grip.getWorldPosition(v);
    if (gloves.on || menu.isOpen) {
      // gloves follow the controllers; boots stand still under you
      // (1.0) the same while the menu is open: your boots never fly up in front of the menu when you
      // point at it, and the mirror shows you standing (no swing speed, so they can't kick the ball)
      if (gloves.on) {
        gloves[side].update(v, h.quat, dt);
        // (3.0) a fight with you: a glove swung into one of them counts as a hit (the ref sees it)
        if (G.match && G.match.fight && G.match.fight.user) { const hit = G.match.userPunch(gloves[side].palm, gloves[side].vel); if (hit) { sound.kick(hit.hard ? 0.5 : 0.3, gloves[side].palm); if (hit.n === 2) flash('That\'s a YELLOW coming…', '#fde047', 1.6); } }
      }
      const sg = side === 'left' ? -1 : 1, rx = Math.cos(G.bodyYaw), rz = -Math.sin(G.bodyYaw);
      tgt.set(headWorld.x + rx * 0.12 * sg, CONFIG.feet.radius, headWorld.z + rz * 0.12 * sg);
      if (menu.isOpen) f.teleport(tgt, yawQuat(G.bodyYaw, qTmp), dt, false);
      else f.setTarget(tgt, yawQuat(G.bodyYaw, qTmp), dt, false);
      continue;
    }
    const power = G.powerLatch[side];
    const lq = legQuat(h, side, qTmp);
    // the boot is fixed to the controller like the end of a leg and follows it EXACTLY in every direction
    // (it can go over your head). Settings › Leg swing can make it swing out less (Medium / Calm);
    // the boot still tilts and turns fully with your hand either way.
    const k = LEG_SWINGS[legSwingIdx()];
    footTarget(tgt, v, k >= 0.999 ? lq : calmLeg(lq, k, side), calib.data, side);
    f.boost = swingBoost(k);
    // tracking glitch guard: controller pose lost, or it jumped further than a hand can move in one frame
    const last = G.lastGrip[side], jump = last.lengthSq() ? h.grip.position.distanceTo(last) : 0;
    last.copy(h.grip.position);
    if (h.grip.visible === false || jump > 0.35) f.ghostT = 0.25;
    if (f.ghostT > 0 || G.noKickT > 0) { if (f.ghostT > 0) f.ghostT -= dt; f.teleport(tgt, lq, dt, power); }
    else f.setTarget(tgt, lq, dt, power, v);   // (1.0) + where your hand is (wrist flicks count less in kicks)
  }

  physics(dt, true);
  hudUpdate(dt, { carry, isKeeper, inBox });
}

// The boot + sock copy your controller's FULL rotation (turn, tilt and roll), like VRFS.
// Calibration (A + X) records how you hold the controller when standing with your boots
// flat, so that pose = boot flat and pointing forward. Before calibrating, a typical
// "arms hanging, controller pointing forward and a bit down" pose is assumed.
const DEFAULT_REST = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.6);
// (0.9) LEG SWING: how far the boot swings out when you turn the controller. EXACT (the default) = it follows
// the controller exactly. Medium / Calm swing out less, and their kicks get a small top-up (swingBoost).
const LEG_MODES = ['calm', 'medium', 'exact'], LEG_SWINGS = [0.42, 0.65, 1], LEG_SWING_NAMES = ['Calm', 'Medium', 'Exact'];
function legSwingIdx() { const i = LEG_MODES.indexOf(prefs.legMode); return i >= 0 ? i : 2; }
// arm swinging from the shoulder (~0.65 m) with the boot ~0.8 m below the hand: how much slower the calm boot moves
function swingBoost(k) { return Math.pow(1.45 / (0.65 + 0.8 * k), 0.85); }
const DOWN = new THREE.Vector3(0, -1, 0), legDir = new THREE.Vector3(), legAxis = new THREE.Vector3(), calmQ = new THREE.Quaternion();
const lastLegAxis = { left: new THREE.Vector3(1, 0, 0), right: new THREE.Vector3(1, 0, 0) };
function calmLeg(lq, k, side) {
  legDir.copy(DOWN).applyQuaternion(lq);
  const ang = Math.acos(THREE.MathUtils.clamp(-legDir.y, -1, 1));   // how far the leg points away from straight down
  legAxis.crossVectors(DOWN, legDir);
  const l = legAxis.length();
  if (l > 1e-4) lastLegAxis[side].copy(legAxis).divideScalar(l);     // (straight up/down: keep the last swing direction)
  return calmQ.setFromAxisAngle(lastLegAxis[side], ang * k);
}
const restQTmp = new THREE.Quaternion(), qTmp = new THREE.Quaternion(), moveFwd = new THREE.Vector3();
function legQuat(h, side, out) {
  const r = calib.data.restQ && calib.data.restQ[side];
  if (r) restQTmp.set(r[0], r[1], r[2], r[3]); else restQTmp.copy(DEFAULT_REST);
  return out.copy(h.quat).multiply(restQTmp).normalize();
}

function snapTurn(a) {
  rig.updateMatrixWorld(true);
  camera.getWorldPosition(headWorld);
  const before = headWorld.clone();
  rig.rotation.y += a;
  rig.updateMatrixWorld(true);
  camera.getWorldPosition(headWorld);
  rig.position.x += before.x - headWorld.x;
  rig.position.z += before.z - headWorld.z;
  G.bodyYaw += a;
}

// standing at the VRCM Store (Hub map)? shows a prompt the first time you walk up
function nearStore() {
  const st = world.store;
  if (!st || G.match) return false;
  const near = Math.hypot(headWorld.x - st.pos.x, headWorld.z - st.pos.z) < st.radius;
  if (near && !G.atStore) flash(G.mode === 'vr' ? 'VRCM Store · press A to shop' : 'VRCM Store · press C (Call) to shop', '#facc15', 3);
  G.atStore = near;
  return near;
}

function keepOnPitch() {
  rig.updateMatrixWorld(true);
  camera.getWorldPosition(headWorld);
  const mx = world.walls.x - 0.5, mz = world.walls.z - 0.5;
  let cx = THREE.MathUtils.clamp(headWorld.x, -mx, mx), cz = THREE.MathUtils.clamp(headWorld.z, -mz, mz);
  // in the tunnel: between its walls (and not through the back wall)
  const TU = G.tunnel;
  if (TU && headWorld.z < TU.mouthZ + 0.1) { cx = THREE.MathUtils.clamp(headWorld.x, -TUNNEL.wid / 2 + 0.3, TUNNEL.wid / 2 - 0.3); cz = Math.max(headWorld.z, TU.backZ + 0.35); }
  // KICK-OFF: stay in your own half until the ball is played (you attack +x). If THEY kick off,
  // stay out of the centre circle too.
  const R = G.match && G.match.restart;
  if (R && R.kind === 'kickoff') {
    cx = Math.min(cx, R.team === 0 ? -0.25 : -0.6);
    const d = Math.hypot(cx, cz);
    if (R.team !== 0 && d < 9.4) { const k = 9.4 / Math.max(d, 0.01); cx = Math.min(cx * k, -0.6); cz = d > 0.01 ? cz * k : 9.4; }
  }
  rig.position.x += cx - headWorld.x; rig.position.z += cz - headWorld.z;
}

// ===================== Test mode (no headset) =====================
function stepDesktop(dt) {
  const want = desk.update(dt);
  const ev = desk.consume();
  if (fullReplay && fullReplay.active) { replayDesk(dt, want, ev); return; }   // (2.0)
  if (menu.isOpen) { want.stick = { x: 0, y: 0 }; want.sprint = false; ev.dash = false; ev.kick = null; ev.reset = false; }
  rig.rotation.y = desk.yaw;
  camera.position.set(0, G.viewH || 1.7, 0);
  camera.rotation.set(desk.pitch, 0, 0);
  headInfo();
  G.bodyYaw = desk.yaw;

  const isKeeper = CONFIG.role === 'keeper';
  const inBox = inOwnBox(headWorld.x, headWorld.z);
  const carry = carrying();
  // exactly the same movement rules as VR: stick to jog, sprint button = GRIP
  const mv = loco.update(dt, { fwd, stick: want.stick, carrying: carry,
    grip: want.sprint, dashPressed: ev.dash, isKeeper, inBox });
  if (loco.dashBlocked) flash(loco.dashBlocked, '#fca5a5', 1.4);
  if (ev.dash && !loco.dashBlocked) sound.whoosh();
  rig.position.x += mv.x; rig.position.z += mv.z;
  keepOnPitch();
  rigVel.set(mv.vx, 0, mv.vz);

  // boots: fixed stance just ahead of you
  headInfo();
  const rx = Math.cos(desk.yaw), rz = -Math.sin(desk.yaw);
  for (const side of ['left', 'right']) {
    const sgn = side === 'left' ? -1 : 1;
    tgt.set(headWorld.x + rx * 0.13 * sgn + fwd.x * 0.3, CONFIG.feet.radius, headWorld.z + rz * 0.13 * sgn + fwd.z * 0.3);
    feet[side].visible = true;
    feet[side].setTarget(tgt, yawQuat(desk.yaw, qTmp), dt, false);
  }

  if (ev.reset && !G.match) { if (online.phase === 'practice' && online.room) myBallToFeet(); else ballToFeet(); }
  if (G.hurt && G.match && (ev.call || ev.reset)) hurtChoice(!!ev.call);   // (0.8) hurt: C = come off, R = play on
  else if (ev.call && G.match && !G.watch) G.match.callForBall();
  else if (ev.call && (G.room || G.ceremony || G.tunnel || G.medical)) sceneAction();
  if (ev.call && nearStore() && !menu.isOpen) openMenu('shop');
  if (ev.kick !== null) desktopKick(ev.kick);
  physics(dt, true);
  hudUpdate(dt, { carry, isKeeper, inBox });
}

// Simulated swing of the right boot through the ball, using the same contact physics as VR.
function desktopKick(charge) {
  const f = feet.right;
  const dx = ball.pos.x - f.pos.x, dz = ball.pos.z - f.pos.z;
  if (Math.hypot(dx, dz) > 1.6 || ball.pos.y > 0.6) { flash('Get closer to the ball to kick', '#fca5a5'); return; }
  const dir = new THREE.Vector3(fwd.x, 0, fwd.z).normalize();
  const lift = THREE.MathUtils.clamp(desk.pitch + 0.45, 0, 0.9); // look up = more lift
  const swing = (2 + charge * 6.5) * CONFIG.feet.reachGain / CONFIG.feet.swingGain;   // a VR hand swing (the boot's kick multiplies it by swingGain), m/s
  const footY = ball.pos.y - 0.015 - lift * 0.1;                     // strike below centre to lift it
  yawQuat(desk.yaw, f.q); f.power = charge > 0.35; f.cool = 0;
  f.prev.set(ball.pos.x - dir.x * 0.4, footY, ball.pos.z - dir.z * 0.4);
  f.pos.set(ball.pos.x + dir.x * 0.15, footY, ball.pos.z + dir.z * 0.15);
  f.computePose(); f.prevCenter.copy(f.center).add(f.prev).sub(f.pos);
  f.vel.copy(dir).multiplyScalar(swing).setY(lift * swing * 0.25);
  for (let i = 1; i <= 12; i++) {
    const sp = f.collide(ball, i / 12, rigVel);
    if (sp > 0) { onTouch(sp, f.power); break; }
  }
}

// ===================== shared =====================
function physics(dt, withFeet) {
  // (0.9) weather: the wind only blows in a match; rain falls around your head
  { const W = G.weather, on = !!(G.match && W && W.kind === 'wind'); CONFIG.wind.x = on ? W.x : 0; CONFIG.wind.z = on ? W.z : 0;
    if (rain.on) rain.update(dt, headWorld, on ? W : null); }
  if (G.match && menu.isOpen) return; // match paused
  // (0.9) a goal replay is playing: the match waits (everything moves from the recording instead)
  if (replay.playing) { if (!replay.step(dt)) replayDone(); return; }
  if (G.replayAt && G.time >= G.replayAt) {
    G.replayAt = 0;
    if (G.match && G.match.pendingKickoff && !G.match.so && replay.start(G.match, ball, feet, scene)) { replayStart(); return; }
  }
  if (G.noKickT > 0) { G.noKickT -= dt; withFeet = false; }   // just moved: boots ignore the ball for a moment
  if (G.watch && G.match) withFeet = false;   // (2.0) you came off: you're watching, your boots don't touch the ball
  if (G.match) matchStep(dt);
  if (!G.match && G.mode !== 'menu' && false) return;
  // head velocity (for headers)
  if (G.prevHead) G.headVel.subVectors(headWorld, G.prevHead).divideScalar(Math.max(dt, 1e-4));
  if (G.headVel.length() > 15) G.headVel.set(0, 0, 0); // ignore teleports/resets
  G.prevHead = (G.prevHead || new THREE.Vector3()).copy(headWorld);
  const n = CONFIG.substeps, h = dt / n;
  for (let i = 1; i <= n; i++) {
    if (!(G.match && (G.match.restart || G.match.held)) && !gloves.held) ball.step(h);
    if (withFeet && !theirSetPiece()) {   // (2.0) their set piece: the ball is theirs until they take it
      for (const side of ['left', 'right']) {
        const f = feet[side];
        if (!f.visible || f.ghostT > 0 || gloves.on) continue;   // tracking glitch: this boot ignores the ball for a moment (2.0: no boots with gloves on)
        const sp = f.collide(ball, i / n, rigVel);
        if (sp > 0) onTouch(sp, f.power);
      }
      if (gloves.on) {
        const pre = ball.vel.length(), other = pre > 6 && shotFromOther();
        const sp = gloves.collide(ball, rigVel, G.freeGloves || (CONFIG.role === 'keeper' && inOwnBox(headWorld.x, headWorld.z)));
        if (sp > 0) { onTouch(sp, false); if (sp > 4) { flash('Save!', '#b9f6ca', 0.8); if (other) rateSave(); if (G.match && sp > 8) commentary.say('saveYou', 2); } }
      }
      bodyCollide();
      headCollide();
    }
    for (const c of world.colliders) if (ball.collideCapsule(c, c.bounce ?? 0.6) && !c.soft) { sound.post(ball.pos); if (G.match && ball.vel.length() > 7 && !(G.postSaidT > G.time)) { G.postSaidT = G.time + 3; commentary.say('post', 2); } }
    if (G.match) for (const c of G.match.colliders) if (c.p.cool <= 0) { _bodyV0.copy(ball.vel); if (ball.collideCapsule(c, c.bounce)) G.match.bodyTouch(c.p, ball, _bodyV0); }   // (3.0: a body hit counts as his touch)
    if (world.arena) { if (arenaCollide(ball, world.arena)) sound.post(ball.pos); }
    else { ball.collideNets(); boards(); }
  }
  if (online.xb.size) extraBalls(dt, withFeet);   // (1.0) players' own balls (public practice)
  // (0.8) the ball thuds when it lands on the grass (harder landing = louder)
  if (ball.thud) { if (ball.thud > 0.9 && G.time - (G.bounceSndT || -9) > 0.06) { G.bounceSndT = G.time; sound.bounce(ball.thud, ball.pos); } ball.thud = 0; }
  if (gloves.held) gloves.carry(ball);
  if (G.match && !G.match.so && prefs.replays !== false) replay.record(dt, G.match, ball, feet);   // (0.9) for goal replays
  if (G.training) trainingStep(dt);
  else if (!G.match && !world.arena && !online.active && !G.ceremony && !G.tunnel) rules(dt);   // online practice on a big map: the ball's owner handles goals
}

function onTouch(speed, power, grab = false) {
  ball.lastTouch = G.time;
  if (online.active) online.localTouch(ball.vel.length());
  if (G.match) G.match.userTouch(G.time, grab ? 99 : speed);   // a keeper's catch always counts
  if (speed > 3) G.lastKick = ball.vel.length();
  if (speed > 11 && !grab && ball.pos.y < 0.3) turf.burst(ball.pos.x, ball.pos.z, ball.vel.x, ball.vel.z, Math.min(1, speed / 22), !!(G.weather && G.weather.kind === 'rain'));   // (5.0) a big kick off the grass
  // (0.8) every touch makes a sound — soft touches a soft tap, kicks a thud (not twice for one touch)
  if (speed > 0.5 && G.time - (G.touchSndT || -9) > 0.09) { G.touchSndT = G.time; sound.kick(Math.min(1, speed / 20), ball.pos); }
}

// (1.0) PLAYER RATING (made harder): touches, keepy-ups and catching your own ball don't count any more.
// Goalkeeping: a save (parry or catch) of a shot someone ELSE hit, going at least 6 m/s.
function shotFromOther() {
  if (G.match) { const T = G.match.lastTouch; return !!(T && T.team === 1 && !T.user); }
  if (online.active && online.ball) { const o = online.ball.lastToucher; return !!o && o !== online.self; }
  return false;
}
function rateSave() { ratings.add('goalkeeping', 1, 'save', 1.2); }
window.__dribbleCheck = () => dribbleCheck();   // (tests)
// Dribbling: you beat a player — they were in front of you and now they're behind you, and you kept the ball
const beatAt = new Map(), beatCD = new Map();
function dribbleCheck() {
  let opps = null, dir = 0;
  if (G.match && !G.match.frozen && !G.match.restart && !G.match.so) { opps = G.match.players; dir = G.match.dir(0); }
  else if (online.active && online.inPlay()) { opps = online.opponents(); dir = online.attackDir(); }
  if (!opps || !dir) { if (beatAt.size) beatAt.clear(); return; }
  const me = headWorld, bx = ball.pos.x - me.x, bz = ball.pos.z - me.z, since = G.time - (ball.lastTouch ?? -9);
  const have = since < 1.6 && bx * bx + bz * bz < 4.84 && ball.vel.lengthSq() < 81 && ball.pos.y < 1.2 && !(online.active && online.ball.owner !== online.self);
  if (!have) { if (beatAt.size && since > 2) beatAt.clear(); return; }
  for (const o of opps) {
    if (o.team !== undefined && o.team !== 1) continue;   // (match: only the other team)
    const k = o.key || o, p = o.pos, ahead = (p.x - me.x) * dir, side = Math.abs(p.z - me.z);
    if ((beatCD.get(k) || 0) > G.time) continue;
    if (ahead > 0.3 && ahead < 3.5 && side < 2.2) { if (!beatAt.has(k)) beatAt.set(k, G.time); }
    else if (beatAt.has(k)) {
      const t0 = beatAt.get(k);
      if (ahead < -0.6 && side < 3 && G.time - t0 < 4) { beatAt.delete(k); beatCD.set(k, G.time + 6); ratings.add('dribbling', 1); }
      else if (ahead > 3.5 || side > 3 || G.time - t0 > 4) beatAt.delete(k);
    }
  }
}
ratings.onUp = (s, v) => { if (!G.match || G.match.frozen) flash(`${s.name.toUpperCase()} ${v} ▲`, '#fde047', 2); };

// your legs/body: running into the ball nudges it (it never sticks to you)
function bodyCollide() {
  return; // no body hitbox (like VRFS): only your boots, socks and head touch the ball
  if (G.mode === 'menu' || ball.pos.y > 1.3) return;
  const dx = ball.pos.x - headWorld.x, dz = ball.pos.z - headWorld.z, d = Math.hypot(dx, dz), min = 0.2 + ball.r;
  if (d >= min || d < 1e-5) return;
  const nx = dx / d, nz = dz / d;
  ball.pos.x = headWorld.x + nx * (min + 0.001); ball.pos.z = headWorld.z + nz * (min + 0.001);
  const vn = (ball.vel.x - rigVel.x) * nx + (ball.vel.z - rigVel.z) * nz;
  if (vn < 0) { ball.vel.x -= 1.35 * vn * nx; ball.vel.z -= 1.35 * vn * nz; ball.lastTouch = G.time; if (G.match) G.match.userTouch(G.time); }
}

// headers: the ball bounces off your head, plus whatever speed your head moves at
const headPos = new THREE.Vector3(), hn = new THREE.Vector3();
function headCollide() {
  if (G.mode === 'menu') return;
  const s = headHit(ball);
  if (s > 0) {
    ball.lastTouch = G.time;
    if (G.match) G.match.userTouch(G.time);
    if (online.active) online.localTouch(ball.vel.length());
    if (s > 3) { G.lastKick = ball.vel.length(); sound.kick(0.5, ball.pos); }
  }
  // (2.0) CHEST: from your chest up to your neck (not while the ball is held in your gloves or placed for a restart)
  if (gloves.held || (G.match && (G.match.restart || G.match.held))) return;
  const c = chestHit(ball);
  if (c > 0) {
    ball.lastTouch = G.time;
    if (G.match) G.match.userTouch(G.time);
    if (online.active) online.localTouch(ball.vel.length());
    if (c > 3) { G.lastKick = ball.vel.length(); sound.kick(0.35, ball.pos); }
  }
}
// (2.0) your chest and shoulders: a soft upright capsule under your head (from about 22 cm to 50 cm below your
// eyes, a little behind them). The ball cushions off it — good for chest control. Only the ball moves:
// your boots and legs are not joined to it in any way.
const chestA = new THREE.Vector3(), chestB = new THREE.Vector3(), chestP = new THREE.Vector3(), chestD = new THREE.Vector3();
function chestHit(b) {
  camera.getWorldDirection(chestD); chestD.y = 0;
  if (chestD.lengthSq() < 1e-6) chestD.set(0, 0, -1); else chestD.normalize();
  chestA.copy(headWorld).addScaledVector(chestD, -0.05); chestA.y -= 0.22;   // top: the neck / shoulders
  chestB.copy(chestA); chestB.y = headWorld.y - 0.5;                       // bottom: the bottom of the chest
  if (chestB.y < 0.35) return 0;                                         // (lying on the floor: no chest)
  const t = THREE.MathUtils.clamp((b.pos.y - chestB.y) / (chestA.y - chestB.y), 0, 1);
  chestP.lerpVectors(chestB, chestA, t);
  hn.subVectors(b.pos, chestP);
  const d = hn.length(), min = CONFIG.feet.chestRadius + b.r;
  if (d >= min || d < 1e-5) return 0;
  hn.divideScalar(d);
  b.pos.copy(chestP).addScaledVector(hn, min + 0.001);
  const vn = (b.vel.x - G.headVel.x) * hn.x + (b.vel.y - G.headVel.y) * hn.y + (b.vel.z - G.headVel.z) * hn.z;
  if (vn >= 0) return 0;
  b.vel.addScaledVector(hn, -1.3 * vn);    // a soft bounce: the chest takes the pace off the ball
  b.spin.multiplyScalar(0.5);
  return -vn;
}
// the ball b bounces off your head: returns the hit speed (0 = no hit)
function headHit(b) {
  headPos.copy(headWorld); headPos.y -= 0.05;
  hn.subVectors(b.pos, headPos);
  const d = hn.length(), min = CONFIG.feet.headRadius + b.r;
  if (d >= min || d < 1e-5) return 0;
  hn.divideScalar(d);
  b.pos.copy(headPos).addScaledVector(hn, min + 0.001);
  const vn = (b.vel.x - G.headVel.x) * hn.x + (b.vel.y - G.headVel.y) * hn.y + (b.vel.z - G.headVel.z) * hn.z;
  if (vn >= 0) return 0;
  b.vel.addScaledVector(hn, -1.55 * vn);
  b.vel.addScaledVector(G.headVel, 0.6);   // a nod of the head adds power
  return -vn;
}

// advertising boards (or the training-ground fence) stop the ball
function boards(b = ball) {
  const wl = world.walls, bx = wl.x, bz = wl.z, p = b.pos, vl = b.vel;
  if (p.y > wl.h) return;
  if (Math.abs(p.x) > bx - b.r) { p.x = Math.sign(p.x) * (bx - b.r); vl.x *= -0.35; }
  if (Math.abs(p.z) > bz - b.r) { p.z = Math.sign(p.z) * (bz - b.r); vl.z *= -0.35; }
}

function rules(dt) {
  if (G.goalLock > 0) {
    G.goalLock -= dt;
    if (G.goalLock <= 0 && G.pendingReset) { G.pendingReset(); G.pendingReset = null; }
    return;
  }
  if (G.mode === 'menu') return;
  const p = ball.pos;
  const side = ball.goalSide();   // ±1 only if it crossed the line BETWEEN the posts (side netting doesn't count)
  if (side) {
    const kmh = (G.lastKick * 3.6).toFixed(0);
    const own = CONFIG.role === 'keeper' && p.x < 0;
    // did it go through one of the corner target rings?
    let hit = null;
    if (p.x > 0) for (const t of world.targets) if (Math.hypot(p.y - t.y, p.z - t.z) < t.r + ball.r * 0.5) hit = t;
    if (hit) { hit.flash = 1.5; flash(`TARGET HIT! ${kmh} km/h`, '#fde047', 3); world.screen.show('TARGET!', `${kmh} KM/H`); }
    else {
      flash(own ? 'Conceded!' : `GOAL! ${kmh} km/h`, own ? '#fca5a5' : '#fde047', 3);
      world.screen.show(own ? 'CONCEDED' : 'GOAL!', `${kmh} KM/H`);
    }
    goalFx(side);
    G.goalLock = 3; G.pendingReset = () => { placeForRole(); world.screen.show('VRCM', 'TRAINING'); };
  } else if (world.outOfPlay && (Math.abs(p.x) > L / 2 + 0.6 || Math.abs(p.z) > W / 2 + 0.6)) {
    flash('Out of play', '#e5e7eb', 1.5);
    G.goalLock = 1.5; G.pendingReset = ballToFeet;
  }
}

function ballToFeet() {
  rig.updateMatrixWorld(true);
  camera.getWorldPosition(headWorld);
  const fx = -Math.sin(G.bodyYaw), fz = -Math.cos(G.bodyYaw);
  ball.place(THREE.MathUtils.clamp(headWorld.x + fx * 0.8, -L / 2 + 0.5, L / 2 - 0.5),
    THREE.MathUtils.clamp(headWorld.z + fz * 0.8, -W / 2 + 0.5, W / 2 - 0.5));
}

// (1.0) YOUR OWN BALL in public practice: tap right B = your ball to your feet (the first tap makes it),
// hold right B = put it away. Everyone in the practice can have one each.
const XB_MATS = new Map();
function xbMaterial(style) {
  const id = typeof style === 'string' ? style : 'classic';
  if (!XB_MATS.has(id)) {
    const b = id === 'orange' ? { base: '#f97316', panel: '#1c1c1c', seam: '#7c2d12' } : ballById(id);
    XB_MATS.set(id, new THREE.MeshStandardMaterial({ map: makeBallTexture(b.base, b.panel, b.seam, b.accent, b.pattern, b.blades), roughness: 0.42, metalness: 0, envMapIntensity: 1.1 }));
  }
  return XB_MATS.get(id);
}
function myBallToFeet() {
  rig.updateMatrixWorld(true);
  camera.getWorldPosition(headWorld);
  const fx = -Math.sin(G.bodyYaw), fz = -Math.cos(G.bodyYaw);
  const fresh = online.spawnMyBall(THREE.MathUtils.clamp(headWorld.x + fx * 0.8, -L / 2 + 0.5, L / 2 - 0.5),
    THREE.MathUtils.clamp(headWorld.z + fz * 0.8, -W / 2 + 0.5, W / 2 - 0.5));
  if (fresh) flash(G.mode === 'vr' ? 'Your own ball! · tap B = bring it back · hold B = put it away' : 'Your own ball! · R = bring it back', '#4ade80', 3.5);
  G.noKickT = Math.max(G.noKickT || 0, 0.15);
}
function myBallAway() { if (online.removeMyBall()) flash('Ball put away', '#93c5fd', 1.5); }
// the extra balls: same physics as the main ball. Balls near you can touch your boots and head;
// a far-away ball someone else is moving only needs a rough guess (they send where it really is)
const XB_STEPS_FAR = 2;
function extraBalls(dt, withFeet) {
  const list = online.xbList();
  if (!list.length) return;
  const n = CONFIG.substeps;
  for (const X of list) {
    const b = X.ball;
    const near = Math.hypot(b.pos.x - headWorld.x, b.pos.z - headWorld.z) < 2.6 && b.pos.y < 3.2;
    const still = b.vel.lengthSq() < 1e-6 && b.pos.y <= b.r + 0.001;
    if (still && !near) continue;
    const steps = near || X.owner === online.self ? n : XB_STEPS_FAR, h = dt / steps;
    const feetOn = withFeet && near && G.mode !== 'menu';
    for (let i = 1; i <= steps; i++) {
      b.step(h);
      if (feetOn) {
        for (const side of ['left', 'right']) {
          const f = feet[side];
          if (!f.visible || f.ghostT > 0) continue;
          const sp = f.collide(b, i / steps, rigVel);
          if (sp > 0) xbTouched(X, sp);
        }
        const hs = headHit(b);
        if (hs > 0) { xbTouched(X, hs); if (hs > 3) sound.kick(0.5, b.pos); }
        const cs = chestHit(b);   // (2.0)
        if (cs > 0) { xbTouched(X, cs); if (cs > 3) sound.kick(0.35, b.pos); }
      }
      for (const c of world.colliders) if (b.collideCapsule(c, c.bounce ?? 0.6) && !c.soft && near) sound.post(b.pos);
      if (world.arena) { if (arenaCollide(b, world.arena) && near) sound.post(b.pos); }
      else { b.collideNets(); boards(b); }
    }
    if (b.thud) { if (b.thud > 0.9 && Math.hypot(b.pos.x - headWorld.x, b.pos.z - headWorld.z) < 25) sound.bounce(b.thud, b.pos); b.thud = 0; }
  }
  // balls bump into each other (yours, everyone's and the main ball)
  const all = [ball, ...list.map((X) => X.ball)], R2 = (2 * ball.r) ** 2;
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], c = all[j];
    if (i === 0 && gloves.held) continue;
    const dx = c.pos.x - a.pos.x, dy = c.pos.y - a.pos.y, dz = c.pos.z - a.pos.z, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= R2 || d2 < 1e-10) continue;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d, push = (2 * ball.r - d) / 2 + 0.0005;
    a.pos.x -= nx * push; a.pos.y -= ny * push; a.pos.z -= nz * push; c.pos.x += nx * push; c.pos.y += ny * push; c.pos.z += nz * push;
    if (a.pos.y < a.r) a.pos.y = a.r; if (c.pos.y < c.r) c.pos.y = c.r;
    const vn = (c.vel.x - a.vel.x) * nx + (c.vel.y - a.vel.y) * ny + (c.vel.z - a.vel.z) * nz;
    if (vn >= 0) continue;
    const j2 = -0.85 * vn;   // equal balls: swap most of the head-on speed (e = 0.7)
    a.vel.x -= nx * j2; a.vel.y -= ny * j2; a.vel.z -= nz * j2; c.vel.x += nx * j2; c.vel.y += ny * j2; c.vel.z += nz * j2;
  }
}
function xbTouched(X, speed) {
  online.xbTouch(X, X.ball.vel.length());
  if (speed > 0.5 && G.time - (G.touchSndT || -9) > 0.09) { G.touchSndT = G.time; sound.kick(Math.min(1, speed / 20), X.ball.pos); }
}

// keeper training: a shot from the edge of the box at your goal
function practiceShot() {
  const sx = -L / 2 + 17 + Math.random() * 6, sz = (Math.random() - 0.5) * 20;
  ball.place(sx, sz);
  const tz = (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 2.2), ty = 0.3 + Math.random() * 1.8;
  const dir = new THREE.Vector3(-L / 2 - sx, 0, tz - sz).normalize();
  const sp = 17 + Math.random() * 8;
  ball.vel.copy(dir).multiplyScalar(sp);
  ball.vel.y = ty * 2.2 + Math.random();
  ball.spin.set(0, (Math.random() - 0.5) * 30, 0);
  sound.kick(0.8, ball.pos);
  flash('Shot incoming!', '#fde047', 1.2);
}

function hudUpdate(dt, { carry, isKeeper, inBox }) {
  sound.update(dt);
  updateMirror();
  updateMenuMirror();   // (1.0)
  ratings.tick(dt);     // (1.0) saves your rating every few seconds
  dribbleCheck();       // (1.0) Dribbling: beating players
  if (G.mode !== 'menu') nearStore();
  G.msgT = Math.max(0, G.msgT - dt);
  let message = '', color = '#fff';
  if (calib.msgT > 0) { message = calib.message; color = '#93c5fd'; }
  else if (G.msgT > 0) { message = G.msg; color = G.msgColor; }
  hud.update(dt, {
    role: CONFIG.role, state: loco.state, speed: Math.hypot(rigVel.x, rigVel.z),
    carrying: carry, ballSprint: loco.ballSprint, inBox, dashCool: loco.dashCool,
    lastKick: G.lastKick, calibProgress: calib.progress || 0, message, messageColor: color,
    hint: online.active ? online.hudLine()
      : G.training ? trainingLine()
      : G.room || G.ceremony || G.tunnel ? sceneLine()
      : G.medical ? medLine()
      : G.match && G.hurt ? `YOU'RE HURT (${G.hurt.inj.name})`
      : G.match && G.watch ? `${matchLine()} · WATCHING (injured) · menu › Quick sim to skip`
      : G.match ? `${matchLine()} · ${offsideWarn() ? 'YOU ARE OFFSIDE · step back' : 'A: call for ball'}`
      : G.mode === 'desktop'
      ? (isKeeper ? 'Q / DASH in your box · KICK near the ball' : 'Hold KICK near the ball · look up to lift it')
      : !calib.data.done ? 'Arms down, hold A + X to calibrate'
      : isKeeper ? 'Trigger: dash in box · L-stick click: shot · hold Y: menu' : 'Left stick run · Grip sprint · hold Y: menu',
  });
}

// ---------- tiny synthesized sounds (no audio files needed) ----------
function makeSound() {
  let ac = null;
  const noise = (dur, freq, q, gain) => {
    if (!ac || !api.enabled) return;
    const len = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = ac.createBufferSource(); src.buffer = buf;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(ac.destination); src.start();
  };
  // ---- crowd (0.5): back to the soft, very quiet "wind" rumble of a far-off crowd ----
  // (no more recorded chatter, cheers, chants or boos — the user wanted the old sound back)
  let crowdGain = null, crowdLevel = 0;
  const BASE = 0.06, SWELL = 0.15;   // normal level · a goal swells it a little
  const bufs = {}, loading = {};
  const AUDIO = 'audio/';
  const load = (name) => {
    if (!ac) return Promise.resolve(null);
    if (bufs[name]) return Promise.resolve(bufs[name]);
    if (!loading[name]) loading[name] = fetch(AUDIO + name + '.mp3').then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((ab) => new Promise((res, rej) => ac.decodeAudioData(ab, res, rej))).then((b) => (bufs[name] = b))
      .catch(() => null);
    return loading[name];
  };
  const crowdOn = () => api.enabled && api.crowdEnabled && crowdLevel > 0;
  const startCrowd = () => {
    if (!ac || crowdGain) return;
    // 8 s of brown noise per ear (left and right different, so it feels wide), with the end
    // faded into the start so the loop never clicks, then muffled = soft wind / distant murmur
    const sec = 8, len = ac.sampleRate * sec, fade = ac.sampleRate * 1, buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch), raw = new Float32Array(len + fade);
      let last = 0;
      for (let i = 0; i < raw.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; raw[i] = last * 3.5; }
      for (let i = 0; i < len; i++) d[i] = raw[i];
      for (let i = 0; i < fade; i++) { const k = i / fade; d[i] = raw[i] * k + raw[len + i] * (1 - k); }
    }
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 450;
    // a very slow rise and fall, like wind
    const breathe = ac.createGain(); breathe.gain.value = 1;
    const lfo = ac.createOscillator(), depth = ac.createGain(); lfo.frequency.value = 0.07; depth.gain.value = 0.22;
    lfo.connect(depth).connect(breathe.gain); lfo.start();
    crowdGain = ac.createGain(); crowdGain.gain.value = 0;
    src.connect(f).connect(breathe).connect(crowdGain).connect(ac.destination); src.start();
  };
  // (0.8) ONE noise buffer, made once and reused (no new buffer per sound = no hitches)
  let noiseBuf = null;
  const getNoise = () => {
    if (!noiseBuf) { const len = Math.floor(ac.sampleRate * 0.5); noiseBuf = ac.createBuffer(1, len, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; }
    return noiseBuf;
  };
  // where a sound comes from: quieter further away, and from your left or right ear
  const place = (at) => {
    const e = api.ear; if (!at || !e) return [1, 0];
    const dx = at.x - e.pos.x, dy = at.y - e.pos.y, dz = at.z - e.pos.z, d = Math.hypot(dx, dy, dz), hd = Math.hypot(dx, dz);
    const vol = 1 / (1 + Math.max(0, d - 1) / 6);
    const pan = hd > 0.3 ? Math.max(-1, Math.min(1, (dx * e.right.x + dz * e.right.z) / hd)) * 0.6 : 0;
    return [vol, pan];
  };
  const out = (pan) => {
    if (!pan || !ac.createStereoPanner) return ac.destination;
    const p = ac.createStereoPanner(); p.pan.value = pan; p.connect(ac.destination); return p;
  };
  // a ball sound: a "thud" that drops in pitch (f0 → f1 over dur) + a short filtered slap (click × loudness, around cf Hz)
  const thud = (amp, at, f0, f1, dur, click, cf) => {
    if (!ac || !api.enabled) return;
    const [vol, pan] = place(at), a = amp * vol;
    if (a < 0.008) return;
    const t = ac.currentTime, dst = out(pan);
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dst); o.start(t); o.stop(t + dur + 0.02);
    if (click > 0) {
      const n = ac.createBufferSource(), f = ac.createBiquadFilter(), ng = ac.createGain(), cd = 0.012 + 0.018 * Math.min(1, click);
      n.buffer = getNoise(); f.type = 'bandpass'; f.frequency.value = cf; f.Q.value = 0.9;
      ng.gain.setValueAtTime(a * click, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + cd);
      n.connect(f).connect(ng).connect(dst); n.start(t, Math.random() * 0.4, cd + 0.01);
    }
  };
  const playOnce = (buf, gain) => {
    const s2 = ac.createBufferSource(); s2.buffer = buf;
    const g = ac.createGain(); g.gain.value = gain;
    s2.connect(g).connect(ac.destination); s2.start();
  };
  const api = {
    enabled: true,
    crowdEnabled: true,          // Settings › Crowd noise
    chantTeams: () => [],        // (not used any more)
    // warm up the sounds (used by the loading screen); resolves when done
    preload(extra = []) { return Promise.all(['goal_horn', ...extra].map(load)); },
    crowd(level) { // 0 = silent, 1 = full stadium
      crowdLevel = level || 0;
      if (!ac) return;
      startCrowd();
      crowdGain.gain.setTargetAtTime(crowdOn() ? crowdLevel * BASE : 0, ac.currentTime, 0.5);
    },
    update() { /* no chants any more */ },
    // a goal: the rumble swells a little, then settles back down
    roar() {
      if (!ac || !crowdGain || !crowdOn()) return;
      const g = crowdGain.gain, now = ac.currentTime;
      g.cancelScheduledValues(now); g.setTargetAtTime(crowdLevel * SWELL, now, 0.2); g.setTargetAtTime(crowdLevel * BASE, now + 2.5, 1.2);
    },
    // the away team scores: the home crowd goes quieter for a bit
    awayRoar() {
      if (!ac || !crowdGain || !crowdOn()) return;
      const g = crowdGain.gain, now = ac.currentTime;
      g.cancelScheduledValues(now); g.setTargetAtTime(crowdLevel * BASE * 0.45, now, 0.4); g.setTargetAtTime(crowdLevel * BASE, now + 6, 2);
    },
    boo() { /* no boos any more */ },
    tick() { if (!ac || !api.enabled) return; const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 1400; g.gain.setValueAtTime(0.08, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.06); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.07); },
    unlock() { try { const fresh = !ac; ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); if (fresh && api.rainWanted) api.rain(true); } catch (e) { ac = null; } },
    get ctx() { return ac; },
    ear: null,   // { pos, right } — where your head is (main.js), so ball sounds come from the ball
    // (2.0) rain: a real rain loop (soft wash + pattering drops, in stereo — rainsound.js), faded in and out.
    // (it used to be a short burst of plain hiss on repeat, which sounded harsh and buzzy)
    rain(on) {
      if (!ac) { api.rainWanted = on; return; }
      const t = ac.currentTime;
      if (on && !api.rainNode) {
        if (!api.rainBuf) api.rainBuf = makeRainBuffer(ac);
        const src = ac.createBufferSource(); src.buffer = api.rainBuf; src.loop = true;
        const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(api.enabled && api.rainOn !== false ? 0.17 : 0.0001, t + 2.5);
        src.connect(g).connect(ac.destination); src.start(0, Math.random() * 5);
        api.rainNode = { src, g };
      } else if (!on && api.rainNode) {
        const { src, g } = api.rainNode; api.rainNode = null;
        g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
        src.stop(t + 1.3);
      }
      api.rainWanted = on;
    },
    // (0.8) the boot on the ball: a short deep "thud" plus a leather "slap" that gets sharper the harder you hit
    kick(p, at) { const s = Math.max(0, Math.min(1, p)); thud(0.045 + 0.5 * s, at, 210 + 90 * s, 95, 0.08 + 0.06 * s, 0.5 + 0.9 * s, 1600 + 1200 * s); },
    // the ball landing on grass: softer and deeper, hardly any slap
    bounce(vin, at) { const s = Math.min(1, (vin - 0.6) / 9); thud(0.04 + 0.32 * Math.pow(s, 0.8), at, 170 + 40 * s, 80, 0.1, 0.25 + 0.25 * s, 1200); },
    post(at) { if (!ac || !api.enabled) return; const [vol, pan] = place(at); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.3 * vol, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.5); o.connect(g).connect(out(pan)); o.start(); o.stop(ac.currentTime + 0.5); },
    whoosh() { noise(0.25, 900, 0.7, 0.15); },
    // referee's whistle: two short peeps, or one long blast (long = true)
    whistle(long = false) {
      if (!ac || !api.enabled) return;
      const t0 = ac.currentTime, blasts = long === 'one' ? [[0, 0.38]] : long ? [[0, 0.9]] : [[0, 0.16], [0.24, 0.32]];
      for (const [a, d] of blasts) {
        const o = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain(), g = ac.createGain();
        o.type = 'square'; o.frequency.value = 2700; lfo.frequency.value = 32; lg.gain.value = 140;
        lfo.connect(lg).connect(o.frequency);
        const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2900; f.Q.value = 2.5;
        g.gain.setValueAtTime(0, t0 + a); g.gain.linearRampToValueAtTime(0.13, t0 + a + 0.02);
        g.gain.setValueAtTime(0.13, t0 + a + d - 0.04); g.gain.linearRampToValueAtTime(0, t0 + a + d);
        o.connect(f).connect(g).connect(ac.destination);
        o.start(t0 + a); lfo.start(t0 + a); o.stop(t0 + a + d + 0.02); lfo.stop(t0 + a + d + 0.02);
      }
    },
    cheer() { /* (no recorded cheer any more — roar() swells the rumble) */ },
    // GOAL: the ball rippling the net, then the stadium goal horn (audio/goal_horn.mp3, tools/make_goal_horn.py)
    goal(horn = true) {
      if (!ac || !api.enabled) return;
      noise(0.32, 2600, 0.7, 0.22);
      // the horn sits UNDER the crowd, not over it (not too loud)
      if (horn) setTimeout(() => load('goal_horn').then((b) => { if (b && api.enabled) playOnce(b, 0.28); }), 350);
    },
  };
  return api;
}

// expose for debugging in the browser console
// debug helpers (used for screenshots)
window.__setMap = (id) => { loadMap(id); placeForRole(); };
window.__venue = (id, awayId, awayEnd) => { const t = teamById(id); loadMap('stadium', false, { team: t, tier: venueTier(t), away: awayId ? teamById(awayId) : undefined, awayEnd }); placeForRole(); };
window.__world = () => world;
window.__cupSim = (h, a, st) => simulateCup(h, a, st);
window.__sim = (secs) => { for (let t = 0; t < secs; t += 1 / 60) { G.time += 1 / 60; headInfo(); physics(1 / 60, true); } };
window.__view = (x, z, yaw, pitch, h) => { G.viewH = h; setPlayer(x, z, yaw); desk.pitch = pitch; ball.place(x + -Math.sin(yaw) * 2, z + -Math.cos(yaw) * 2); };
window.__endTunnel = () => endTunnel();
window.__tunnel = () => G.tunnel;
window.__vr = { get input() { return input; }, step: (dt) => stepVR(dt), rig };
window.__frame = (dt, cam, draw) => frame(dt, cam, draw);   // trailer / tests: fixed-step frames
window.__desk = desk;
window.__setLegSwing = (i) => { prefs.legMode = LEG_MODES[i]; };   // (tests: 0 calm, 1 medium, 2 exact)
window.__leaveRoom = () => { if (G.press) { career.skipPress(); leavePress(); } leaveRoom(); };   // (tests: a press conference is skipped too)
window.__ceremony = (T) => startCeremony(T);
window.__trophyWon = (res) => trophyWon(res);
window.__sceneAction = () => sceneAction();
window.__hurt = (kind) => hurtYou(rollInjury(kind || 'contact'));   // (0.8 tests)
window.__hurtChoice = (off) => hurtChoice(off); window.__invitePoll = () => invitePoll(); window.__inviteCheck = (f) => inviteCheck(f); window.__hurtYou = (days, name = 'Test injury') => hurtYou({ name, days });   // (tests, 2.0)
window.__med = { start: () => startMedical(), action: () => medAction(), near: () => medNear(), line: () => medLine(), view: () => bodyView() };
window.VRCM = { G, ball, feet, CONFIG, calib, loco, legs, gloves, sound, career, mgrCareer, menu, camera, renderer, scene, flares, turf, blades };
Object.defineProperty(window.VRCM, 'world', { get: () => world });   // (tests)
window.VRCM.presence = presence; window.VRCM.online = online; window.VRCM.joinFriend = joinFriend;   // (tests)
window.VRCM.replay = replay; window.VRCM.commentary = commentary; window.VRCM.ratings = ratings;   // (tests)
window.__offsideWarn = () => offsideWarn(); window.VRCM.fullReplay = fullReplay; window.__fr = { start: () => startFullReplay(), end: (r) => endFullReplay(r), fly: (dt, x, y, up, fast) => replayFly(dt, x, y, up, fast), src: () => replaySource() };   // (tests, 2.0)
window.__weather = (w) => { clearWeather(); G.weather = w; applyWeather(); };   // (tests)
