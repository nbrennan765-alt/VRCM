// ============================================================
// world.js — the MAPS. Each map builds its own surroundings
// around the same full-size pitch, goals and ball.
//
//   stadium   – big modern night stadium (bowl, floodlight ring)
//   club      – small lower-league club ground, daytime
//   training  – training ground: fence, cones, mini goals, wall
//   christmas – snowy festive stadium (1 Dec – 5 Jan only)
//
// buildWorld(scene, mapId) returns:
//   { group, colliders, screen, targets, walls, outOfPlay, update(dt) }
// Everything a map makes goes in `group`, so switching maps is
// just: remove the old group, build the new one.
// ============================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeByMaterial } from './merge.js';
import { bootModel } from './feet.js';
import { makeHat } from './hats.js';
import { bootDesignById } from './shop.js';
import { CONFIG } from './config.js';
import { buildNet } from './goalnet.js';

const L = CONFIG.pitch.length, W = CONFIG.pitch.width;

export const MAPS = [
  { id: 'starter', name: 'VRCM Hub', desc: 'Starter map · training stadium + VRCM Store' },
  { id: 'stadium', name: 'Night stadium', desc: 'Big stadium, floodlights, full crowd' },
  { id: 'club', name: 'Club ground', desc: 'Small lower-league ground, daytime' },
  { id: 'training', name: 'Training ground', desc: 'Cones, mini goals, free-kick wall' },
  { id: 'christmas', name: 'Christmas stadium', desc: 'Snow and festive lights · until 5 Jan', seasonal: true },
];

// Online cage pitches (used by multiplayer): half-length hx, half-width hz, goal width/height
export const ARENAS = {
  '1v1': { id: '1v1', hx: 14, hz: 9, gw: 3, gh: 2, name: '1v1 Cage' },
  '2v2': { id: '2v2', hx: 17, hz: 11, gw: 4, gh: 2, name: '2v2 Cage' },
  '3v3': { id: '3v3', hx: 21, hz: 13, gw: 5, gh: 2.2, name: '3v3 Cage' },
  practice: { id: 'practice', hx: 21, hz: 13, gw: 5, gh: 2.2, name: 'Practice Cage' },
};

// Christmas map is only in the game from 1 December to 5 January.
export function mapAvailable(id, date = new Date()) {
  if (id !== 'christmas') return true;
  const m = date.getMonth(), d = date.getDate();
  return (m === 11 && d >= 1) || (m === 0 && d <= 5);
}

// 2K textures: every painted picture is drawn at double resolution
// (you draw in the normal coordinates; the canvas is just 2× sharper)
const RES = 2;
function hi(w, h) {
  const c = document.createElement('canvas'); c.width = w * RES; c.height = h * RES;
  const g = c.getContext('2d'); g.scale(RES, RES);
  return { c, g };
}

export function buildWorld(scene, mapId = 'starter', venue = null) {
  const arenaKey = mapId.startsWith('arena:') ? mapId.slice(6) : null;
  const isRoom = !!(venue && venue.room), isMed = !!(venue && venue.medical), isPress = !!(venue && venue.press), isOffice = !!(venue && venue.office);
  if (isOffice) mapId = 'office';
  else if (isPress) mapId = 'press';
  else if (isRoom) mapId = 'locker';
  else if (isMed) mapId = 'medical';
  else if (venue) mapId = 'home';
  else if (arenaKey && ARENAS[arenaKey]) { /* online cage */ }
  else if (!mapAvailable(mapId) || !MAPS.some((m) => m.id === mapId)) mapId = 'starter';
  const group = new THREE.Group();
  scene.add(group);
  LAST_PITCH = null;
  const ctx = { group, colliders: [], screen: null, targets: [], updaters: [],
    walls: { x: L / 2 + 4, z: W / 2 + 4, h: 0.9 }, outOfPlay: true,
    crowdTex: [], crowd: 0, ballLights: [{ dir: new THREE.Vector3(0, 1, 0) }] };
  if (isOffice) officeRoom(scene, ctx, venue);
  else if (isPress) pressRoom(scene, ctx, venue);
  else if (isRoom) lockerRoom(scene, ctx, venue);
  else if (isMed) medicalRoom(scene, ctx, venue);
  else if (venue) homeGround(scene, ctx, venue);
  else if (arenaKey && ARENAS[arenaKey]) cage(scene, ctx, ARENAS[arenaKey]);
  else ({ starter, stadium, club, training, christmas })[mapId](scene, ctx);
  if (!ctx.arena) {
    ctx.nets = [];
    for (const side of [-1, 1]) ctx.colliders.push(...buildGoal(group, side, ctx.nets));
    ctx.targets = buildTargets(group, 1);
  }
  if (group.userData.scenery) mergeByMaterial(group.userData.scenery);   // (0.8: trees, posts, pylons → a few meshes)
  batchSprites(group);   // (0.8: hundreds of glowing lights → a few draw calls)
  // the crowd gently bounces, and jumps up and down when a goal goes in.
  // AWAY FANS (career): jump about with arms up when THEIR team scores; hands on heads / arms
  // crossed when the home team scores.
  let t = 0, cheerT = 0, awayT = 0, awayMood = 'sit';
  const setAway = (mood) => {
    if (!ctx.away || mood === awayMood) return;
    awayMood = mood;
    for (const a of ctx.away.mats) { a.m.map = a.set[mood]; a.m.needsUpdate = true; }
  };
  if (ctx.crowdTex.length || ctx.away) ctx.updaters.push((dt) => {
    t += dt; cheerT = Math.max(0, cheerT - dt); awayT = Math.max(0, awayT - dt);
    const amp = cheerT > 0 ? 0.07 : 0.006, f = cheerT > 0 ? 14 : 5;
    for (const tex of ctx.crowdTex) tex.offset.y = -Math.abs(Math.sin(t * f)) * amp;
    if (ctx.away) {
      if (awayT <= 0) setAway('sit');
      const aAmp = awayMood === 'cheer' ? 0.08 : 0.006, af = awayMood === 'cheer' ? 13 : 4;
      for (const a of ctx.away.mats) for (const tex of Object.values(a.set)) tex.offset.y = -Math.abs(Math.sin(t * af + 1)) * aAmp;
    }
  });
  // (5.0) the flags (only at club grounds: career matches + Club stadiums)
  if (venue && !isOffice && !isPress && !isRoom && !isMed && ctx.flagSpots && ctx.flagSpots.length) {
    const F = crowdFlags(group, ctx.flagSpots, venue.team, ctx.awayKit);
    ctx.updaters.push((dt) => F.update(dt, cheerT > 0, awayT > 0 && awayMood === 'cheer'));
  }
  return {
    id: mapId, group: ctx.group, colliders: ctx.colliders, targets: ctx.targets,
    screen: ctx.screen || { show() {} }, walls: ctx.walls, outOfPlay: ctx.outOfPlay,
    ballStyle: ctx.ballStyle || 'classic', ballFeel: ctx.ballFeel || null,
    ballLights: ctx.ballLights, crowd: ctx.crowd, exposure: ctx.exposure || 1, store: ctx.store || null, mirror: ctx.mirror || null,
    tifo: ctx.tifo || null,   // (5.0) where a derby banner goes
    arena: ctx.arena || null, flare: ctx.flare || null, seats: ctx.seats || null, door: ctx.door || null, press: ctx.press || null, office: ctx.office || null,
    hasAway: !!ctx.away, med: ctx.med || null,
    nets: ctx.nets || [],   // (2.0) goal nets that bulge when the ball hits them (goalnet.js)
    pitch: isOffice || isPress || isRoom || isMed ? null : LAST_PITCH,      // (5.0) the pitch picture + size (3D grass blades; none in the rooms)
    // where the away fans light their flares (west end, or the small side stand)
    awayFlare: ctx.away && ctx.awayFlareAt ? { at: ctx.awayFlareAt, along: ctx.awayAlong || new THREE.Vector3(1, 0, 0) } : ctx.away ? (ctx.awayFlare || ctx.flare) : null,
    // who: 'home' (home team scored: home fans jump, away fans upset), 'away' (away fans go wild,
    // home fans go quiet) or nothing (free play: everyone cheers)
    celebrate: (who) => {
      if (who === 'away') { awayT = 6; setAway('cheer'); }
      else { cheerT = 4; if (who === 'home' && ctx.away) { awayT = 7; setAway('mad'); } }
    },
    update: (dt) => ctx.updaters.forEach((u) => u(dt)),
  };
}

export function disposeWorld(scene, world) {
  scene.remove(world.group);
  world.group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); }
  });
}

// ============================================================
// MAP 1 — Night stadium
// ============================================================
// (1.0) the underside of a stadium roof: steel beams and panels, lit by the floodlights (it used to be a
// black band). The texture repeats round the bowl; v goes from the back of the roof (0) to the front edge (1).
let ROOF_TEX = null;
function roofTexture() {
  if (ROOF_TEX) return ROOF_TEX;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#2a2f3a'); gr.addColorStop(0.7, '#4a5160'); gr.addColorStop(1, '#6b7282');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  g.fillStyle = 'rgba(0,0,0,0.22)'; for (let y = 0; y < 256; y += 32) g.fillRect(0, y, 256, 3);     // panel seams
  g.fillStyle = '#8a92a3'; g.fillRect(0, 0, 10, 256); g.fillRect(128, 0, 6, 256);                 // main beams
  g.strokeStyle = 'rgba(160,168,185,0.75)'; g.lineWidth = 3;                                       // cross bracing
  for (let y = 0; y < 256; y += 64) { g.beginPath(); g.moveTo(10, y); g.lineTo(128, y + 64); g.moveTo(128, y); g.lineTo(10, y + 64); g.moveTo(134, y); g.lineTo(256, y + 64); g.moveTo(256, y); g.lineTo(134, y + 64); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
  ROOF_TEX = t;
  return t;
}
function roofMaterial() { const t = roofTexture(); return new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0x4a4f5a, side: THREE.DoubleSide }); }

function stadium(scene, ctx) {
  const g = ctx.group;
  scene.background = new THREE.Color(0x070b16);
  scene.fog = new THREE.Fog(0x0b1222, 160, 420);
  nightLights(g);
  g.add(skyDome(nightSky()));
  buildPitch(g, { c1: '#2c7323', c2: '#378330', apron: 0x236c1b, apronSize: 160 });
  buildBoards(g, [['#3b82f6', 'VRCM'], ['#f8fafc', 'KICKSTART'], ['#22d3ee', 'NORTHFIELD'], ['#ef4444', 'GOLDEN GOAL'], ['#a3e635', 'PITCHSIDE'], ['#f8fafc', 'U19 LEAGUE']]);
  const bowl = { A: L / 2 + 12, B: W / 2 + 12, N: 6 };
  ctx.crowd = 1;
  ctx.flare = { x: L / 2 + 12.8, y: 2.1 };   // fans' flares: front rows behind each goal
  const concrete = new THREE.MeshLambertMaterial({ color: 0x3a3e47, side: THREE.DoubleSide });
  // ball shadows: one from each corner of the floodlight ring
  ctx.ballLights = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ pos: new THREE.Vector3(sx * (L / 2 + 20), 30, sz * (W / 2 + 20)) })));
  const dark = new THREE.MeshLambertMaterial({ color: 0x15171d, side: THREE.DoubleSide });
  g.add(loft(bowl, [[0, 0], [0, 1.6]], dark));
  crowdTiers(g, ctx, bowl, 0.3, 1.6, 16, 10, 18);
  g.add(loft(bowl, [[16, 10], [16, 13], [17.5, 13]], concrete));
  g.add(loft(bowl, [[16.2, 11.2], [16.2, 12.6]], new THREE.MeshBasicMaterial({ color: 0x0a0d16, side: THREE.DoubleSide })));
  crowdTiers(g, ctx, bowl, 17.5, 13, 31, 25, 15);
  g.add(loft(bowl, [[31, 25], [31, 29]], dark));
  g.add(loft(bowl, [[31.5, 29], [12, 31.5]], roofMaterial(), 14));   // (1.0) steel roof, lit
  g.add(loft(bowl, [[12, 31.5], [12, 30.2]], dark));
  floodlights(g, bowl, 11.6, 29.6);
  beams(g, bowl, 11.6, 29.6);
  ctx.screen = buildScreen(g, L / 2 + 26, 23.5, 16, 'VRCM', 'MATCH DAY');
  cornerFlags(g, ctx, 0xfde047);
  ctx.exposure = 1.2;
}

// ============================================================
// HOME GROUNDS — every Division 1 club has its own stadium.
// venue = { team, tier: 'elite' | 'big' | 'mid' | 'small' }
// Seats are painted in the club colour, the club name runs
// round the stand, and bigger clubs get bigger stadiums.
// Manchester Red, Manchester Blue + Mersey Athletic ('elite') are the nicest (5 stars).
// ============================================================
function hashStr(str) { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
function mix(hex, other, f) { return '#' + new THREE.Color(hex).lerp(new THREE.Color(other), f).getHexString(); }

// club name repeated round a stand fascia
function fascia(group, bowl, off, h0, h1, team, glow = false) {
  const { c, g } = hi(1024, 64);
  g.fillStyle = mix(team.c1, '#000000', 0.55); g.fillRect(0, 0, 1024, 64);
  g.fillStyle = team.c1 === '#ffffff' ? team.c2 : '#ffffff';
  g.font = 'italic 900 38px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(team.name.toUpperCase(), 512, 34);
  g.fillStyle = team.c2 === '#ffffff' ? team.c1 : team.c2;
  g.fillRect(0, 0, 1024, 4); g.fillRect(0, 60, 1024, 4);
  const t = canvasTex(c); t.wrapS = THREE.RepeatWrapping;
  const mat = glow ? new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, fog: false })
    : new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide });
  let perim = 0, prev = ringPoint(bowl, 0, off);
  for (let i = 1; i <= 200; i++) { const p = ringPoint(bowl, (i / 200) * Math.PI * 2, off); perim += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; }
  group.add(loft(bowl, [[off, h0], [off, h1]], mat, 30, Math.max(4, Math.round(perim / ((h1 - h0) * 16)))));
}

function homeGround(scene, ctx, venue) {
  const { team, tier } = venue;
  const g = ctx.group, hsh = hashStr(team.id);
  // career match: the visiting club's fans get their own end (they react to goals — world.celebrate)
  ctx.awayKit = venue.away ? { c1: venue.away.c1 === team.c1 ? venue.away.c2 : venue.away.c1, c2: venue.away.c2 } : null;
  ctx.awayTeam = venue.away || null;
  // which end the away fans go: behind the goal the AWAY team defends (+1 = east/+x, -1 = west/-x)
  ctx.awayEnd = venue.awayEnd === 1 ? 1 : -1;
  const seat = mix(team.c1, '#000000', team.c1 === '#ffffff' ? 0.15 : 0.35);
  const fill = tier === 'elite' ? 0.97 : tier === 'big' ? 0.93 : tier === 'mid' ? 0.88 : 0.7;
  const crowdOpts = { fill, seat };
  const stripes = [['#2c7323', '#378330'], ['#2e7626', '#3a8833'], ['#2a6f22', '#35802e']][hsh % 3];   // (0.8: deeper, more natural greens)
  const ads = [['#f8fafc', team.short + ' · HOME'], ['#22d3ee', 'VRCM'], ['#f8fafc', 'KICKSTART'], ['#fde047', 'GOLDEN GOAL'], ['#a3e635', 'PITCHSIDE'], ['#f8fafc', team.name.toUpperCase()]];
  const dark = new THREE.MeshLambertMaterial({ color: 0x15171d, side: THREE.DoubleSide });
  const concrete = new THREE.MeshLambertMaterial({ color: 0x3a3e47, side: THREE.DoubleSide });
  const teamDark = new THREE.MeshLambertMaterial({ color: mix(team.c1, '#000000', 0.7), side: THREE.DoubleSide });
  ctx.ballLights = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ pos: new THREE.Vector3(sx * (L / 2 + 20), 30, sz * (W / 2 + 20)) })));
  const night = () => {
    scene.background = new THREE.Color(0x070b16);
    scene.fog = new THREE.Fog(0x0b1222, 170, 460);
    nightLights(g); g.add(skyDome(nightSky()));
  };

  if (tier === 'elite') {
    // three tiers, team-colour seats, name fascias, LED ring, roof lights and two giant screens
    night();
    buildPitch(g, { c1: stripes[0], c2: stripes[1], apron: 0x236c1b, apronSize: 200 });
    buildBoards(g, ads);
    const bowl = { A: L / 2 + 12, B: W / 2 + 12, N: team.id === 'mersa' ? 5 : 7 };   // Mersey's bowl is rounder
    ctx.crowd = 1; ctx.flare = { x: L / 2 + 12.8, y: 2.1 };
    g.add(loft(bowl, [[0, 0], [0, 1.6]], teamDark));
    crowdTiers(g, ctx, bowl, 0.3, 1.6, 15, 9.5, 17, { ...crowdOpts, floor: 0x24262d, awayHere: true });
    ctx.tifo = tifoSpot(bowl, 0.3, 1.6, 15, 9.5, ctx.awayEnd);
    g.add(loft(bowl, [[15, 9.5], [15, 12.6], [16.5, 12.6]], concrete));
    fascia(g, bowl, 14.95, 10.0, 12.2, team, true);
    crowdTiers(g, ctx, bowl, 16.5, 12.6, 28, 22, 14, { ...crowdOpts, floor: 0x24262d });
    g.add(loft(bowl, [[28, 22], [28, 25], [29.5, 25]], concrete));
    fascia(g, bowl, 27.95, 22.4, 24.6, team, true);
    crowdTiers(g, ctx, bowl, 29.5, 25, 40, 36, 13, { ...crowdOpts, floor: 0x24262d });
    g.add(loft(bowl, [[40, 36], [40, 40]], dark));
    // big roof sweeping in over the stands, club-colour underside
    g.add(loft(bowl, [[40.5, 40], [14, 43]], new THREE.MeshLambertMaterial({ color: 0x2b2f38, side: THREE.DoubleSide })));
    g.add(loft(bowl, [[14, 43], [14, 41.6]], teamDark));
    // LED ring in club colours along the roof edge + under the top tier
    const cA = new THREE.Color(team.c1 === '#ffffff' ? team.c2 : team.c1).getHex();
    const cB = new THREE.Color(team.c2).getHex();
    lightRing(g, bowl, 13.8, 41.2, 90, (i) => (i % 2 ? cA : cB), 5);
    lightRing(g, bowl, 27.6, 21.6, 120, () => cA, 3);
    floodlights(g, bowl, 13.6, 41);
    beams(g, bowl, 13.6, 41, 10);
    const s1 = buildScreen(g, L / 2 + 30, 30, 22, team.short, team.ground || 'MATCH DAY');
    const s2 = buildScreen(g, -(L / 2 + 30), 30, 22, team.short, team.ground || 'MATCH DAY');
    s2.group.rotation.y = Math.PI / 2; // faces the pitch from the other end
    ctx.screen = { show: (t, sub) => { s1.show(t, sub); s2.show(t, sub); } };
    cornerFlags(g, ctx, new THREE.Color(team.c1).getHex());
    ctx.exposure = 1.25;
  } else if (tier === 'big') {
    // two tiers with a name fascia, full roof and floodlights
    night();
    buildPitch(g, { c1: stripes[0], c2: stripes[1], apron: 0x236c1b, apronSize: 170 });
    buildBoards(g, ads);
    const bowl = { A: L / 2 + 11, B: W / 2 + 11, N: 6 };
    ctx.flare = { x: L / 2 + 11.8, y: 2.1 };
    ctx.crowd = 0.95;
    g.add(loft(bowl, [[0, 0], [0, 1.6]], dark));
    crowdTiers(g, ctx, bowl, 0.3, 1.6, 15, 9.5, 17, { ...crowdOpts, awayHere: true });
    ctx.tifo = tifoSpot(bowl, 0.3, 1.6, 15, 9.5, ctx.awayEnd);
    g.add(loft(bowl, [[15, 9.5], [15, 12.4], [16.5, 12.4]], concrete));
    fascia(g, bowl, 14.95, 9.9, 12.0, team, (hsh & 1) === 0);
    crowdTiers(g, ctx, bowl, 16.5, 12.4, 28, 22, 13, crowdOpts);
    g.add(loft(bowl, [[28, 22], [28, 26]], dark));
    g.add(loft(bowl, [[28.5, 26], [12, 28.5]], new THREE.MeshLambertMaterial({ color: 0x2b2f38, side: THREE.DoubleSide })));
    g.add(loft(bowl, [[12, 28.5], [12, 27.2]], teamDark));
    floodlights(g, bowl, 11.6, 26.6);
    beams(g, bowl, 11.6, 26.6);
    ctx.screen = buildScreen(g, L / 2 + 24, 21, 15, team.short, 'MATCH DAY');
    cornerFlags(g, ctx, new THREE.Color(team.c1).getHex());
    ctx.exposure = 1.2;
  } else if (tier === 'mid') {
    // one big tier all the way round, roof, fewer floodlights
    night();
    buildPitch(g, { c1: stripes[0], c2: stripes[1], apron: 0x236c1b, apronSize: 150 });
    buildBoards(g, ads);
    const bowl = { A: L / 2 + 10, B: W / 2 + 10, N: 5 + (hsh % 3) };
    ctx.flare = { x: L / 2 + 10.8, y: 1.9 };
    ctx.crowd = 0.85;
    g.add(loft(bowl, [[0, 0], [0, 1.4]], dark));
    crowdTiers(g, ctx, bowl, 0.3, 1.4, 19, 12.5, 20, { ...crowdOpts, awayHere: true });
    ctx.tifo = tifoSpot(bowl, 0.3, 1.4, 19, 12.5, ctx.awayEnd);
    g.add(loft(bowl, [[19, 12.5], [19, 15.5]], teamDark));
    fascia(g, bowl, 18.95, 12.9, 15.1, team);
    g.add(loft(bowl, [[19.5, 15.5], [7, 17.5]], new THREE.MeshLambertMaterial({ color: 0x31353e, side: THREE.DoubleSide })));
    floodlights(g, bowl, 7, 17.2, 22);
    beams(g, bowl, 7, 17.2, 6);
    ctx.screen = buildScreen(g, L / 2 + 21, 15, 11, team.short, 'HOME 0 – 0 AWAY');
    cornerFlags(g, ctx, new THREE.Color(team.c1).getHex());
    ctx.exposure = 1.15;
  } else {
    // smaller traditional ground: four separate stands, corner pylons (day or night)
    const day = (hsh & 1) === 1;
    if (day) {
      scene.background = new THREE.Color(0x8cc4f0); scene.fog = new THREE.Fog(0xbfdcf5, 140, 380);
      dayLights(g); g.add(skyDome(daySky()));
      ctx.ballLights = [{ dir: new THREE.Vector3(-40, 70, 30).normalize() }];
      ctx.exposure = 0.95;
    } else { night(); ctx.exposure = 1.1; }
    buildPitch(g, { c1: stripes[0], c2: stripes[1], apron: 0x2f7d27, apronSize: 220 });
    buildBoards(g, ads, day ? new THREE.Color(mix(team.c1, '#000000', 0.5)).getHex() : 0x05070d);
    ctx.crowd = 0.4;
    const main = new THREE.Color(team.c1 === '#ffffff' ? team.c2 : team.c1).getHex();
    // small, old-school ground (these clubs will be in a lower division later):
    // one small covered main stand, a little stand opposite, open terraces behind the goals
    const terrace = { fill: 0.45, seat: '#8b8f98', aisles: false };
    ctx.flare = { x: L / 2 + 7.6, y: 1.2 };     // terraces / grass banks behind the goals
    if (tier === 'tiny') {
      // lower Championship club: one small covered stand, a little terrace opposite,
      // grass banks behind the goals — a proper small-town ground
      ctx.crowd = 0.3;
      straightStand(g, 36, 0, -(W / 2 + 6), 0, { ...crowdOpts, fill: 0.55 }, { rows: 4, roof: true, color: main, ctx });
      const ax = venue.away ? ctx.awayEnd * 30 : 0;   // the little stand sits on the away team's half
      straightStand(g, 24, ax, W / 2 + 6, Math.PI, { ...terrace, fill: 0.35, awayHere: true }, { rows: 3, roof: (hsh & 2) === 0, color: 0x374151, ctx });
      ctx.awayFlareAt = new THREE.Vector3(ax, 2.2, W / 2 + 8); ctx.awayAlong = new THREE.Vector3(1, 0, 0);
      if (venue.away) awayBanner(g, venue.away, 16, new THREE.Vector3(ax, 0.5, W / 2 + 5.75), 0);
      for (const sx of [-1, 1]) {
        const bank = new THREE.Mesh(new THREE.BoxGeometry(6, 1.2, W * 0.7), new THREE.MeshLambertMaterial({ color: 0x3f7f2c }));
        bank.position.set(sx * (L / 2 + 9), 0.4, 0); bank.rotation.z = sx * 0.12; g.add(bank);
      }
    } else if (tier === 'compact') {
      // in-between ground: a decent covered main stand, a smaller stand opposite,
      // one covered end and a grass bank at the other
      ctx.crowd = 0.35;
      straightStand(g, 46, 0, -(W / 2 + 6), 0, crowdOpts, { rows: 6, roof: true, color: main, ctx });
      straightStand(g, 32, 0, W / 2 + 6, Math.PI, crowdOpts, { rows: 4, roof: true, color: 0x1f2937, ctx });
      const sx = ctx.awayEnd;   // the covered end = the away end
      straightStand(g, 24, sx * (L / 2 + 7), 0, -sx * Math.PI / 2, { ...terrace, awayHere: true }, { rows: 4, roof: true, color: 0x4b5563, ctx });
      if (venue.away) awayBanner(g, venue.away, 16, new THREE.Vector3(sx * (L / 2 + 6.75), 0.5, 0), -sx * Math.PI / 2);
      ctx.awayFlareAt = new THREE.Vector3(sx * (L / 2 + 7.6), 1.6, 0); ctx.awayAlong = new THREE.Vector3(0, 0, 1);
      const bank = new THREE.Mesh(new THREE.BoxGeometry(6, 1.2, W * 0.7), new THREE.MeshLambertMaterial({ color: 0x3f7f2c }));
      bank.position.set(-sx * (L / 2 + 9), 0.4, 0); bank.rotation.z = -sx * 0.12; g.add(bank);
    } else {
      straightStand(g, 54, 0, -(W / 2 + 6), 0, crowdOpts, { rows: 7, roof: true, color: main, ctx });
      straightStand(g, 36, 0, W / 2 + 6, Math.PI, crowdOpts, { rows: 5, roof: (hsh & 2) === 0, color: 0x1f2937, ctx });
      const sx = ctx.awayEnd;
      straightStand(g, 26, sx * (L / 2 + 7), 0, -sx * Math.PI / 2, { ...terrace, awayHere: true }, { rows: 4, roof: false, color: 0x4b5563, ctx });
      if (venue.away) awayBanner(g, venue.away, 16, new THREE.Vector3(sx * (L / 2 + 6.75), 0.5, 0), -sx * Math.PI / 2);
      ctx.awayFlareAt = new THREE.Vector3(sx * (L / 2 + 7.6), 1.6, 0); ctx.awayAlong = new THREE.Vector3(0, 0, 1);
      straightStand(g, 26, -sx * (L / 2 + 7), 0, sx * Math.PI / 2, terrace, { rows: 4, roof: false, color: 0x4b5563, ctx });
    }
    ctx.tifo = { pos: new THREE.Vector3(0, 1.75, -(W / 2 + 5.7)), rotY: 0, tilt: 0, w: 26, h: 3.1 };   // (5.0) derby banner: hung on the front of the main stand
    clubhouse(g, -(L / 2 + 16), -(W / 2 + 18), Math.PI / 4);
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 0.25;
      tree(g, Math.cos(a) * (L / 2 + 30) * r, Math.sin(a) * (W / 2 + 30) * r, 1 + Math.random() * 0.6, false);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) pylon(g, sx * (L / 2 + 10), sz * (W / 2 + 10));
    if (!day) {
      const pl = glowTexture();
      const gm = new THREE.SpriteMaterial({ map: pl, color: 0xdbeaff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const s = new THREE.Sprite(gm); s.position.set(sx * (L / 2 + 10), 24, sz * (W / 2 + 10)); s.scale.set(14, 10, 1); g.add(s); }
    }
    ctx.screen = buildScreen(g, L / 2 + 16, 11, 10, team.short, 'HOME 0 – 0 AWAY', true);
    cornerFlags(g, ctx, new THREE.Color(team.c1).getHex());
  }
}

// Cones, mini goals, a free-kick wall and its spot (training maps)
function trainingKit(g, ctx) {
  // cone slalom (left half) and cone gates (right half)
  const coneMat = new THREE.MeshLambertMaterial({ color: 0xf97316 });
  const cone = (x, z) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 12), coneMat);
    m.position.set(x, 0.15, z); g.add(m);
    ctx.colliders.push({ a: new THREE.Vector3(x, 0.05, z), b: new THREE.Vector3(x, 0.2, z), r: 0.07, soft: true, bounce: 0.3 });
  };
  for (let i = 0; i < 9; i++) cone(-36 + i * 2.5, -20 + (i % 2) * 0.6);
  for (let i = 0; i < 5; i++) { cone(8 + i * 6, 20); cone(8 + i * 6, 21.5); }
  // mini goals along the far touchline, facing the pitch
  miniGoal(g, ctx, -20, W / 2 - 1.5, Math.PI);
  miniGoal(g, ctx, 0, W / 2 - 1.5, Math.PI);
  miniGoal(g, ctx, 20, W / 2 - 1.5, Math.PI);
  // free-kick wall of dummies 9 m in front of a ball spot, 25 m from goal
  const dummyMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
  const wx = L / 2 - 16.5;
  for (let i = 0; i < 4; i++) {
    const z = -0.9 + i * 0.6;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.2, 4, 10), dummyMat);
    body.position.set(wx, 0.84, z); g.add(body);
    ctx.colliders.push({ a: new THREE.Vector3(wx, 0.24, z), b: new THREE.Vector3(wx, 1.6, z), r: 0.24, soft: true, bounce: 0.35 });
  }
  // free-kick spot marker
  const spot = new THREE.Mesh(new THREE.CircleGeometry(0.25, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  spot.rotation.x = -Math.PI / 2; spot.position.set(wx - 9.15, 0.012, 0); g.add(spot);
}

// ============================================================
// MAP 0 — Training stadium (the starter map)
// A real stadium at night under a deep blue sky, seats empty,
// floodlights on, set up for training. Ball never goes "out".
// ============================================================
function starter(scene, ctx) {
  const g = ctx.group;
  scene.background = new THREE.Color(0x0b1e4f);
  scene.fog = new THREE.Fog(0x14285e, 170, 420);
  nightLights(g);
  g.add(skyDome(blueNightSky()));
  buildPitch(g, { c1: '#2c7323', c2: '#378330', apron: 0x236c1b, apronSize: 160 });
  buildBoards(g, [['#3b82f6', 'VRCM'], ['#f8fafc', 'TRAINING'], ['#22d3ee', 'VRCM ACADEMY'], ['#ef4444', 'KICKSTART'], ['#a3e635', 'PITCHSIDE'], ['#f8fafc', 'U19 LEAGUE']]);
  const bowl = { A: L / 2 + 12, B: W / 2 + 12, N: 6 };
  const dark = new THREE.MeshLambertMaterial({ color: 0x15171d, side: THREE.DoubleSide });
  const concrete = new THREE.MeshLambertMaterial({ color: 0x3a3e47, side: THREE.DoubleSide });
  g.add(loft(bowl, [[0, 0], [0, 1.6]], dark));
  // empty blue seats (just a handful of coaches and staff watching)
  const seats = { fill: 0.28, seat: '#1d4ed8', floor: 0x1e2433 }; // a small crowd watching training
  ctx.flare = { x: L / 2 + 12.8, y: 2.1 };
  crowdTiers(g, ctx, bowl, 0.3, 1.6, 16, 10, 18, seats);
  g.add(loft(bowl, [[16, 10], [16, 13], [17.5, 13]], concrete));
  crowdTiers(g, ctx, bowl, 17.5, 13, 31, 25, 15, seats);
  g.add(loft(bowl, [[31, 25], [31, 29]], dark));
  g.add(loft(bowl, [[31.5, 29], [12, 31.5]], roofMaterial(), 14));   // (1.0) steel roof, lit
  g.add(loft(bowl, [[12, 31.5], [12, 30.2]], dark));
  floodlights(g, bowl, 11.6, 29.6);
  beams(g, bowl, 11.6, 29.6);
  ctx.ballLights = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ pos: new THREE.Vector3(sx * (L / 2 + 20), 30, sz * (W / 2 + 20)) })));
  ctx.screen = buildScreen(g, L / 2 + 26, 23.5, 16, 'VRCM', 'HUB');
  cornerFlags(g, ctx, 0xf97316);
  trainingKit(g, ctx);
  storeKiosk(g, ctx, -14, -(W / 2 - 4.5), 0);  // VRCM STORE on the touchline side of the pitch
  outfitMirror(g, ctx, -21, -(W / 2 - 2.6), 0.35); // mirror next to it, to see your outfit
  ctx.outOfPlay = false;      // the ball bounces off the boards and stays in play
  ctx.walls = { x: L / 2 + 4, z: W / 2 + 4, h: 0.9 };
  ctx.crowd = 0.25;           // small crowd: quiet murmur
  ctx.exposure = 1.15;
}

// ============================================================
// VRCM STORE kiosk (on the pitch in the Hub, like the VRFS store):
// a tall glowing screen, three boots spinning on stands in front.
// Walk up to it and press A (or use the Shop button in the menu).
// ============================================================
function storeKiosk(g, ctx, x, z, rotY) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = rotY; g.add(grp);
  // screen texture
  const { c, g: q } = hi(360, 600);
  const bg = q.createLinearGradient(0, 0, 0, 600); bg.addColorStop(0, '#0b2a7a'); bg.addColorStop(1, '#06113a');
  q.fillStyle = bg; q.fillRect(0, 0, 360, 600);
  q.fillStyle = '#facc15'; q.fillRect(0, 0, 360, 10);
  q.textAlign = 'center'; q.fillStyle = '#ffffff'; q.font = 'italic 900 64px sans-serif'; q.fillText('VRCM', 180, 92);
  q.fillStyle = '#22d3ee'; q.font = '900 46px sans-serif'; q.fillText('STORE', 180, 146);
  // a big boot drawing
  q.save(); q.translate(180, 330); q.rotate(-0.15);
  q.fillStyle = '#19c6d0'; q.beginPath(); q.moveTo(-130, 30); q.quadraticCurveTo(-140, -10, -90, -20); q.lineTo(30, -40);
  q.quadraticCurveTo(70, -95, 110, -70); q.lineTo(120, 30); q.closePath(); q.fill();
  q.fillStyle = '#0f172a'; q.fillRect(-135, 30, 260, 16);
  q.fillStyle = '#facc15'; for (let i = 0; i < 6; i++) q.fillRect(-120 + i * 42, 46, 14, 12);
  q.strokeStyle = '#ffffff'; q.lineWidth = 6; q.beginPath(); q.moveTo(-90, 8); q.quadraticCurveTo(0, -12, 100, -20); q.stroke();
  q.restore();
  q.fillStyle = '#ffffff'; q.font = 'bold 30px sans-serif'; q.fillText('New boots & balls', 180, 470);
  q.fillStyle = '#facc15'; q.font = '900 34px sans-serif'; q.fillText('Press A to shop', 180, 540);
  const tex = canvasTex(c);
  const frame = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.5 });
  const W2 = 3.6, H2 = 6;
  const body = new THREE.Mesh(new THREE.BoxGeometry(W2 + 0.3, H2 + 0.3, 0.5), frame); body.position.y = H2 / 2 + 0.4; grp.add(body);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W2, H2), new THREE.MeshBasicMaterial({ map: tex, fog: false }));
  face.position.set(0, H2 / 2 + 0.4, 0.26); grp.add(face);
  // neon edge
  const neon = new THREE.MeshBasicMaterial({ color: 0x22d3ee, fog: false });
  for (const [w, h, px, py] of [[W2 + 0.4, 0.06, 0, H2 + 0.6], [W2 + 0.4, 0.06, 0, 0.2], [0.06, H2 + 0.4, -(W2 / 2 + 0.2), H2 / 2 + 0.4], [0.06, H2 + 0.4, W2 / 2 + 0.2, H2 / 2 + 0.4]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), neon); b.position.set(px, py, 0.28); grp.add(b);
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x38bdf8, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  glow.position.set(0, H2 / 2 + 0.4, 0.6); glow.scale.set(9, 9, 1); grp.add(glow);
  const base = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.3, 3.2), frame); base.position.set(0, 0.15, 0.9); grp.add(base);
  // three boots spinning on stands
  const stands = [];
  [['inferno', -1.6], ['galaxy', 0], ['volt', 1.6]].forEach(([id, sx]) => {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.9, 24), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.2 }));
    st.position.set(sx, 0.75, 1.6); grp.add(st);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.025, 8, 32), neon); ring.rotation.x = Math.PI / 2; ring.position.set(sx, 1.21, 1.6); grp.add(ring);
    const boot = bootModel(bootDesignById(id)); boot.scale.setScalar(1.7); boot.position.set(sx, 1.42, 1.6); grp.add(boot);
    stands.push(boot);
  });
  // the OG bucket hat on its own stand, left of the screen
  const hs = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 1.3, 24), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.2 }));
  hs.position.set(-3.0, 0.95, 1.0); grp.add(hs);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 }));
  head.scale.set(0.95, 1.1, 1); head.position.set(-3.0, 1.72, 1.0); grp.add(head);
  const hat = makeHat('og'); hat.scale.setScalar(1.6); hat.position.set(-3.0, 1.79, 1.0); grp.add(hat);
  let t = 0;
  ctx.updaters.push((dt) => { t += dt; stands.forEach((b, i) => { b.rotation.y = t * 0.8 + i * 2; b.position.y = 1.42 + Math.sin(t * 2 + i) * 0.04; }); hat.rotation.y = Math.sin(t * 0.6) * 0.9; });
  // the ball bounces off the kiosk and stands
  grp.updateMatrixWorld(true);
  const wpos = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyMatrix4(grp.matrixWorld);
  ctx.colliders.push({ a: wpos(-1.2, 0.2, 0), b: wpos(1.2, 0.2, 0), r: 0.5, soft: true, bounce: 0.4 });
  for (const sx of [-1.6, 0, 1.6]) ctx.colliders.push({ a: wpos(sx, 0, 1.6), b: wpos(sx, 1.2, 1.6), r: 0.5, soft: true, bounce: 0.4 });
  ctx.colliders.push({ a: wpos(-3, 0, 1), b: wpos(-3, 1.6, 1), r: 0.38, soft: true, bounce: 0.4 });
  // where you stand to shop
  ctx.store = { pos: wpos(0, 0, 3.2), radius: 3.2 };
}

// A full-length mirror (Hub, next to the Store) so you can see your outfit.
// The game puts YOUR avatar (kit, boots, socks, hat) in front of it — you only see
// the avatar in the reflection, not in your own view.
// (0.8) THE MIRROR, rebuilt for VR. It no longer films the whole stadium a second time (that
// picture was blurry in the headset and cost frame rate). Instead it's a "window" into a mirror
// world: your own player model is drawn there, flipped like a reflection, as real 3D — so it's
// sharp and correct in both eyes — standing on mirrored grass in front of a mirrored night
// stadium (the stands, sky and floodlights are painted, worked out for each eye's angle).
// How: 1) the glass marks its pixels in the stencil buffer, 2) the backdrop is painted there and
// the depth pushed far back, 3) the mirror world draws only inside those pixels, 4) a faint glass sheen.
// main.js puts your model (remote.js RemotePlayer) into ctx.mirror.world and moves it with you.
const MIRROR_ORDER = 900;
function mirrorBackdropMat(n) {
  return new THREE.ShaderMaterial({
    uniforms: { uN: { value: n.clone() } },
    vertexShader: `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
      vec4 p = projectionMatrix * viewMatrix * w; gl_Position = vec4(p.xy, p.w * 0.99999, p.w); }`,   // (depth right at the back)
    fragmentShader: `uniform vec3 uN; varying vec3 vW;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vW - cameraPosition), r = reflect(d, uN);
        float el = r.y, az = atan(r.x, r.z);
        vec3 c = mix(vec3(0.10, 0.20, 0.42), vec3(0.02, 0.05, 0.16), smoothstep(0.0, 0.6, el));   // night sky
        // the stands: a dark bowl with crowd dots
        float st = smoothstep(0.32, 0.28, el) * step(-0.02, el);
        vec2 cell = floor(vec2(az * 130.0, el * 160.0));
        float row = smoothstep(0.0, 0.3, fract(el * 160.0));   // rows of seats
        vec3 crowd = mix(vec3(0.06, 0.08, 0.15), vec3(0.16 + 0.3 * h(cell), 0.15 + 0.25 * h(cell + 3.1), 0.2 + 0.3 * h(cell + 7.3)), 0.22 * row);
        crowd *= 0.75 + 0.5 * smoothstep(0.3, 0.0, el);   // lit more near the pitch
        c = mix(c, crowd, st);
        // floodlights on the roof
        float fl = 0.0;
        for (int i = 0; i < 4; i++) { float a = -2.4 + float(i) * 1.6; fl += exp(-pow((az - a) * 9.0, 2.0) - pow((el - 0.36) * 22.0, 2.0)); }
        c += vec3(1.0, 0.97, 0.88) * fl * 1.4;
        // grass below the horizon (the near grass is real 3D in the mirror world)
        c = mix(c, vec3(0.03, 0.16, 0.05), step(el, -0.02));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth,
    stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 1, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp,
  });
}
// make a material only draw inside the mirror (for things in the mirror world)
export function mirrorOnly(m) {
  const c = m.clone();
  c.stencilWrite = true; c.stencilFunc = THREE.EqualStencilFunc; c.stencilRef = 1;
  c.stencilFail = c.stencilZFail = c.stencilZPass = THREE.KeepStencilOp;
  return c;
}
function outfitMirror(g, ctx, x, z, rotY) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = rotY; g.add(grp);
  const mw = 2.2, mh = 2.6;
  const glassGeo = new THREE.PlaneGeometry(mw, mh);
  const glassAt = new THREE.Vector3(0, mh / 2 + 0.25, 0.06);
  // 1) mark the mirror's pixels (only where nothing is in front of it)
  const mask = new THREE.Mesh(glassGeo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false,
    stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp }));
  mask.position.copy(glassAt); mask.renderOrder = MIRROR_ORDER; grp.add(mask);
  grp.updateMatrixWorld(true);
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(grp.getWorldQuaternion(new THREE.Quaternion())).normalize();
  const o = glassAt.clone().applyMatrix4(grp.matrixWorld);
  // 2) the painted mirrored stadium, and depth pushed back so the mirror world can draw
  const back = new THREE.Mesh(glassGeo, mirrorBackdropMat(n));
  back.position.copy(glassAt); back.renderOrder = MIRROR_ORDER + 1; grp.add(back);
  // 3b) after the mirror world: put the glass's own depth back, so see-through things BEHIND the
  //     mirror (shadows, signs, crowd cards) don't show through it
  const seal = new THREE.Mesh(glassGeo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, depthFunc: THREE.AlwaysDepth,
    stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 1, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp }));
  seal.position.copy(glassAt); seal.renderOrder = MIRROR_ORDER + 4; grp.add(seal);
  // 4) faint glass sheen on top (lighter at the top edge)
  const { c: sc, g: sg } = hi(64, 256);
  const sgr = sg.createLinearGradient(0, 0, 0, 256); sgr.addColorStop(0, 'rgba(255,255,255,0.16)'); sgr.addColorStop(0.4, 'rgba(255,255,255,0.03)'); sgr.addColorStop(1, 'rgba(255,255,255,0.06)');
  sg.fillStyle = sgr; sg.fillRect(0, 0, 64, 256);
  const sheen = new THREE.Mesh(glassGeo, new THREE.MeshBasicMaterial({ map: canvasTex(sc), transparent: true, depthWrite: false }));
  sheen.position.copy(glassAt); sheen.renderOrder = MIRROR_ORDER + 5; grp.add(sheen);
  // 3) the mirror world: everything in it is flipped through the glass
  const world = new THREE.Group(); world.matrixAutoUpdate = false;
  const R = new THREE.Matrix4().set(
    1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, 0,
    -2 * n.y * n.x, 1 - 2 * n.y * n.y, -2 * n.y * n.z, 0,
    -2 * n.z * n.x, -2 * n.z * n.y, 1 - 2 * n.z * n.z, 0,
    0, 0, 0, 1);
  const M = new THREE.Matrix4().makeTranslation(o.x, o.y, o.z).multiply(R).multiply(new THREE.Matrix4().makeTranslation(-o.x, -o.y, -o.z));
  g.updateMatrixWorld(true);
  world.matrix.copy(new THREE.Matrix4().copy(g.matrixWorld).invert().multiply(M));
  g.add(world);
  // mirrored grass under your feet (real 3D, so your feet stand on it properly)
  const { c: gc, g: gg } = hi(128, 128);
  gg.fillStyle = '#1f6b2a'; gg.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 16) { gg.fillStyle = (i / 16) % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'; gg.fillRect(0, i, 128, 16); }
  const gt = canvasTex(gc); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(4, 4);
  gt.repeat.set(16, 16);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), mirrorOnly(new THREE.MeshLambertMaterial({ map: gt })));
  floor.rotation.x = -Math.PI / 2; floor.position.set(o.x + n.x * 28, 0.001, o.z + n.z * 28); floor.renderOrder = MIRROR_ORDER + 2;   // (the grass in FRONT of the mirror, seen flipped)
  world.add(floor);
  // the frame, neon edges and sign (unchanged)
  const frame = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 });
  // (the frame is a ring now, so the back of the mirror doesn't block the mirror world)
  for (const [w, h, px, py] of [[mw + 0.3, 0.15, 0, mh + 0.325], [mw + 0.3, 0.15, 0, 0.175], [0.15, mh, -(mw / 2 + 0.075), mh / 2 + 0.25], [0.15, mh, mw / 2 + 0.075, mh / 2 + 0.25]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.1), frame); b.position.set(px, py, 0); grp.add(b);
  }
  const backPanel = new THREE.Mesh(new THREE.PlaneGeometry(mw + 0.3, mh + 0.3), frame);
  backPanel.position.set(0, mh / 2 + 0.25, -0.05); backPanel.rotation.y = Math.PI; grp.add(backPanel);   // the back, facing backwards only
  const neon = new THREE.MeshBasicMaterial({ color: 0xfacc15, fog: false });
  for (const [w, h, px, py] of [[mw + 0.34, 0.05, 0, mh + 0.42], [mw + 0.34, 0.05, 0, 0.08], [0.05, mh + 0.34, -(mw / 2 + 0.17), mh / 2 + 0.25], [0.05, mh + 0.34, mw / 2 + 0.17, mh / 2 + 0.25]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), neon); b.position.set(px, py, 0.08); grp.add(b);
  }
  const { c, g: q } = hi(256, 48);
  q.fillStyle = '#0f172a'; q.fillRect(0, 0, 256, 48); q.fillStyle = '#facc15'; q.font = '900 28px sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('MIRROR', 128, 25);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.22), new THREE.MeshBasicMaterial({ map: canvasTex(c) }));
  sign.position.set(0, mh + 0.62, 0.02); grp.add(sign);
  grp.updateMatrixWorld(true);
  ctx.colliders.push({ a: new THREE.Vector3(-mw / 2, 1, 0.1).applyMatrix4(grp.matrixWorld), b: new THREE.Vector3(mw / 2, 1, 0.1).applyMatrix4(grp.matrixWorld), r: 0.3, soft: true, bounce: 0.4 });
  ctx.mirror = { glass: mask, parts: [mask, back, seal, sheen, world], world, order: MIRROR_ORDER + 3, pos: new THREE.Vector3(0, 0, 0.5).applyMatrix4(grp.matrixWorld) };
}

// deep blue night sky with stars and a glow over the stadium
function blueNightSky() {
  const { c, g } = hi(1024, 512);
  const grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, '#040b26'); grd.addColorStop(0.3, '#0a1d52'); grd.addColorStop(0.46, '#1c3a85');
  grd.addColorStop(0.5, '#2b4c9a'); grd.addColorStop(0.56, '#0f2257'); grd.addColorStop(1, '#071338');
  g.fillStyle = grd; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 380; i++) {
    const y = Math.random() * 220, a = 0.3 + Math.random() * 0.7 * (1 - y / 260);
    g.fillStyle = `rgba(255,255,255,${a})`; const sz = Math.random() < 0.08 ? 1.6 : 0.9;
    g.fillRect(Math.random() * 1024, y, sz, sz);
  }
  // a few faint clouds catching the stadium light
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * 1024, y = 180 + Math.random() * 60, r = 30 + Math.random() * 60;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, 'rgba(120,150,220,0.18)'); rg.addColorStop(1, 'rgba(120,150,220,0)');
    g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return canvasTex(c);
}

// ============================================================
// ONLINE CAGE — small walled pitch for 1v1 / 2v2 / 3v3 / practice.
// Boards all round (1 m) with a tall net fence on top, so the ball
// never goes out: it bounces back in. Small goals set into the ends.
// ============================================================
function cage(scene, ctx, A) {
  const g = ctx.group, { hx, hz, gw, gh } = A, gd = 1.2, top = 4.5;
  scene.background = new THREE.Color(0x0b1e4f);
  scene.fog = new THREE.Fog(0x14285e, 90, 300);
  nightLights(g);
  g.add(skyDome(blueNightSky()));
  // ground: dark apron + the playing surface with stripes and lines
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshLambertMaterial({ color: 0x1b4d16 }));
  apron.rotation.x = -Math.PI / 2; apron.position.y = -0.01; g.add(apron);
  const m = 1, ppm = 24, PL = (hx + m) * 2, PW = (hz + m) * 2;
  const { c, g: cg } = hi(Math.round(PL * ppm / 2), Math.round(PW * ppm / 2));
  const S = ppm / 2;                                      // canvas units per metre (hi() doubles it)
  const n = 10;
  for (let i = 0; i < n; i++) { cg.fillStyle = i % 2 ? '#2f8a26' : '#287a20'; cg.fillRect(i * PL * S / n, 0, PL * S / n + 1, PW * S); }
  for (let i = 0; i < 2600; i++) { cg.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.035)'; cg.fillRect(Math.random() * PL * S, Math.random() * PW * S, 2, 1); }
  const X = (x) => (x + hx + m) * S, Z = (z) => (z + hz + m) * S;
  cg.strokeStyle = 'rgba(255,255,255,0.92)'; cg.lineWidth = 0.1 * S;
  cg.strokeRect(X(-hx), Z(-hz), 2 * hx * S, 2 * hz * S);
  cg.beginPath(); cg.moveTo(X(0), Z(-hz)); cg.lineTo(X(0), Z(hz)); cg.stroke();
  cg.beginPath(); cg.arc(X(0), Z(0), 2.5 * S, 0, Math.PI * 2); cg.stroke();
  cg.fillStyle = '#fff'; cg.beginPath(); cg.arc(X(0), Z(0), 0.15 * S, 0, Math.PI * 2); cg.fill();
  const box = Math.min(hz - 1, gw / 2 + 2.5), depth = Math.min(hx * 0.3, 5);
  for (const sd of [-1, 1]) {
    const x0 = sd < 0 ? X(-hx) : X(hx - depth);
    cg.strokeRect(x0, Z(-box), depth * S, 2 * box * S);
    cg.beginPath(); cg.arc(X(sd * (hx - depth * 0.7)), Z(0), 0.12 * S, 0, Math.PI * 2); cg.fill();
  }
  const pt = canvasTex(c); pt.anisotropy = 16;
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(PL, PW), grassMaterial(pt, { stripeW: PL / n, x0: -PL / 2 }));   // (1.0) proper grass
  pitch.rotation.x = -Math.PI / 2; g.add(pitch);
  // boards: dark with a glowing VRCM strip, all the way round (gaps for the goal mouths)
  const { c: bc, g: bg } = hi(1024, 64);
  bg.fillStyle = '#07090f'; bg.fillRect(0, 0, 1024, 64);
  const ads = [['#22d3ee', 'VRCM ONLINE'], ['#fde047', '1V1 · 2V2 · 3V3'], ['#f472b6', 'VRCM'], ['#a3e635', 'PUBLIC PRACTICE']];
  ads.forEach(([col, t], i) => { bg.fillStyle = col; bg.shadowColor = col; bg.shadowBlur = 8; bg.font = 'italic 800 24px sans-serif'; bg.textAlign = 'center'; bg.textBaseline = 'middle'; bg.fillText(t, (i + 0.5) * 256, 33); });
  const bt = canvasTex(bc); bt.wrapS = THREE.RepeatWrapping;
  const face = new THREE.MeshBasicMaterial({ map: bt }), dark = new THREE.MeshLambertMaterial({ color: 0x0a0c12 });
  const bh = 1.0, th = 0.16;
  const board = (len, x, z, rotY) => {
    const t2 = bt.clone(); t2.needsUpdate = true; t2.repeat.set(Math.max(1, len / 14), 1);
    const mb = new THREE.Mesh(new THREE.BoxGeometry(len, bh, th), [dark, dark, dark, dark, new THREE.MeshBasicMaterial({ map: t2 }), dark]);
    mb.position.set(x, bh / 2, z); mb.rotation.y = rotY; g.add(mb);
  };
  board(2 * hx + 2 * th, 0, -(hz + th / 2), 0); board(2 * hx + 2 * th, 0, hz + th / 2, Math.PI);
  const endLen = hz - gw / 2;
  for (const sd of [-1, 1]) for (const zs of [-1, 1]) board(endLen, sd * (hx + th / 2), zs * (gw / 2 + endLen / 2), -sd * Math.PI / 2);
  // net fence on top of the boards (and above the goals), with posts
  const pts = [], step = 0.4, line = (a, b) => pts.push(...a, ...b);
  const wall = (ax, az, bx, bz, y0, y1) => {
    const len = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.round(len / step));
    for (let i = 0; i <= k; i++) { const t = i / k, x = ax + (bx - ax) * t, z = az + (bz - az) * t; line([x, y0, z], [x, y1, z]); }
    for (let y = y0; y <= y1 + 1e-6; y += step) line([ax, y, az], [bx, y, bz]);
  };
  wall(-hx, -hz, hx, -hz, bh, top); wall(-hx, hz, hx, hz, bh, top);
  for (const sd of [-1, 1]) {
    wall(sd * hx, -hz, sd * hx, -gw / 2, bh, top); wall(sd * hx, gw / 2, sd * hx, hz, bh, top);
    wall(sd * hx, -gw / 2, sd * hx, gw / 2, gh + 0.05, top);
  }
  const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(ng, new THREE.LineBasicMaterial({ color: 0x9ca3af, transparent: true, opacity: 0.28 })));
  const postMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6, metalness: 0.4 });
  const post = (x, z) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, top, 8), postMat); p.position.set(x, top / 2, z); g.add(p); };
  for (let x = -hx; x <= hx + 1e-6; x += hx / 3) { post(x, -hz - th); post(x, hz + th); }
  for (const sd of [-1, 1]) for (const z of [-hz, -gw / 2 - 0.1, gw / 2 + 0.1, hz]) post(sd * (hx + th), z);
  // goals set into the ends
  for (const sd of [-1, 1]) ctx.colliders.push(...cageGoal(g, sd * hx, sd, gw, gh, gd));
  // four floodlight poles at the corners
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff7d6 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (hx + 3), z = sz * (hz + 3);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 14, 8), postMat); p.position.set(x, 7, z); g.add(p);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.3), lampMat); lamp.position.set(x, 14, z); lamp.lookAt(0, 0, 0); g.add(lamp);
  }
  ctx.ballLights = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ pos: new THREE.Vector3(sx * (hx + 3), 14, sz * (hz + 3)) })));
  ctx.arena = { id: A.id, hx, hz, gw, gh, gd, top };
  ctx.walls = { x: hx + 0.25, z: hz + 0.25, h: top };   // keeps players inside (0.25 m from the boards)
  ctx.outOfPlay = false;
  ctx.crowd = 0;
  ctx.exposure = 1.1;
}

// a small goal: posts at x (goal line), net going back 'gd' metres
function cageGoal(group, x, side, gw, gh, gd) {
  const pr = 0.05, white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.05 });
  for (const z of [-gw / 2, gw / 2]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, gh + pr, 12), white); p.position.set(x, (gh + pr) / 2, z); group.add(p); }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, gw + pr * 2, 12), white); bar.rotation.x = Math.PI / 2; bar.position.set(x, gh, 0); group.add(bar);
  const xb = x + side * gd, pts = [], step = 0.14, seg = (a, b) => pts.push(...a, ...b);
  for (let z = -gw / 2; z <= gw / 2 + 1e-6; z += step) { seg([xb, 0, z], [xb, gh, z]); seg([x, gh, z], [xb, gh, z]); }
  for (let y = 0; y <= gh + 1e-6; y += step) seg([xb, y, -gw / 2], [xb, y, gw / 2]);
  for (const zs of [-gw / 2, gw / 2]) {
    for (let y = 0; y <= gh + 1e-6; y += step) seg([x, y, zs], [xb, y, zs]);
    for (let t = 0; t <= gd + 1e-6; t += step) seg([x + side * t, 0, zs], [x + side * t, gh, zs]);
  }
  for (let t = 0; t <= gd + 1e-6; t += step) seg([x + side * t, gh, -gw / 2], [x + side * t, gh, gw / 2]);
  const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  group.add(new THREE.LineSegments(ng, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 })));
  const V = (a, b, c) => new THREE.Vector3(a, b, c);
  return [{ a: V(x, 0, -gw / 2), b: V(x, gh, -gw / 2), r: pr }, { a: V(x, 0, gw / 2), b: V(x, gh, gw / 2), r: pr }, { a: V(x, gh, -gw / 2), b: V(x, gh, gw / 2), r: pr }];
}

// ============================================================
// LOCKER ROOM (0.5) — your club's dressing room before career matches.
// venue.room (made in main.js): { team, colours [c1, c2], badge (canvas), shirts: [{ canvas, num, name, you }],
//   oppBadge (canvas), oppName, line ('Gameweek 12 · Home'), plan ['…'], boot (design or null) }
// Room: 13 x 9 m, 3.5 m high. Pegs with hanging shirts on the long walls (yours in the middle
// of the back wall), a tactics board on the west wall, the door to the pitch on the east wall.
// ============================================================
// ---------- PRESS ROOM (0.8) ----------
// Before some career matches: you stand behind a table with microphones, in front of a club
// backdrop; reporters sit in rows facing you, TV cameras at the back. Fictional papers only.
function pressRoom(scene, ctx, venue) {
  const g = ctx.group, P = venue.press, hx = 5.5, hz = 4.5, H = 3.4;
  const [c1, c2] = P.colours;
  scene.background = new THREE.Color(0x05070d);
  scene.fog = new THREE.Fog(0x05070d, 60, 120);
  g.add(new THREE.HemisphereLight(0xf8fbff, 0x2b2f3d, 1.3));
  const key = new THREE.DirectionalLight(0xffffff, 1.15); key.position.set(0, 6, 3); g.add(key);
  const props = new THREE.Group(); g.add(props); g.userData.scenery = props;   // (all merged into a few meshes)
  const mat = (color, rough = 0.7, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, g: c.getContext('2d') }; };
  const box = (w, h, d, m, x, y, z, parent = props) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); parent.add(b); return b; };
  const plane = (w, h, m, x, y, z, ry = 0, parent = props) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.rotation.y = ry; parent.add(p); return p; };
  // floor: dark blue carpet
  {
    const { c, g: q } = cv(512, 512); q.fillStyle = '#111a33'; q.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5000; i++) { q.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.15)'; q.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
    const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(hx * 2, hz * 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 })); f.rotation.x = -Math.PI / 2; props.add(f);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(hx * 2, hz * 2), mat(0x0b1020, 0.9)); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; props.add(ceil);
    const lamp = new THREE.MeshBasicMaterial({ color: 0xfefce8 });
    for (const x of [-3, 0, 3]) for (const z of [-2.5, 0.5, 3]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.5), lamp); l.rotation.x = Math.PI / 2; l.position.set(x, H - 0.01, z); props.add(l); }
  }
  // walls: navy, with a thin club-colour stripe and "PRESS ROOM" on the side walls
  {
    const wall = mat(0x16213e, 0.85), stripe = mat(c1, 0.6);
    plane(hx * 2, H, wall, 0, H / 2, hz, Math.PI); plane(hz * 2, H, wall, -hx, H / 2, 0, Math.PI / 2); plane(hz * 2, H, wall, hx, H / 2, 0, -Math.PI / 2);
    plane(hx * 2, H, wall, 0, H / 2, -hz);
    for (const sx of [-1, 1]) box(0.02, 0.12, hz * 2, stripe, sx * (hx - 0.02), 1.15, 0);
    box(hx * 2, 0.12, 0.02, stripe, 0, 1.15, hz - 0.02);
    const { c, g: q } = cv(1024, 160);
    q.fillStyle = 'rgba(0,0,0,0)'; q.clearRect(0, 0, 1024, 160); q.fillStyle = '#e2e8f0'; q.font = '900 96px sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('PRESS ROOM', 512, 84);
    const sign = new THREE.MeshBasicMaterial({ map: canvasTex(c), transparent: true });
    plane(3.2, 0.5, sign, -hx + 0.03, 2.4, 0.5, Math.PI / 2); plane(3.2, 0.5, sign, hx - 0.03, 2.4, 0.5, -Math.PI / 2);
  }
  // the BACKDROP behind you: club badge + VRCM, over and over (a "step and repeat" board)
  {
    const TW = 256, TH = 200, cols = 8, rows = 4, { c, g: q } = cv(TW * cols, TH * rows);
    q.fillStyle = '#f8fafc'; q.fillRect(0, 0, c.width, c.height);
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const x = k * TW, y = r * TH, club = (k + r) % 2 === 0;
      if (club) q.drawImage(P.badge, x + TW / 2 - 70, y + TH / 2 - 70, 140, 140);
      else { q.fillStyle = c1; q.font = '900 64px sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('VRCM', x + TW / 2, y + TH / 2 - 10); q.fillStyle = '#334155'; q.font = '700 22px sans-serif'; q.fillText('CAREER MODE', x + TW / 2, y + TH / 2 + 34); }
    }
    q.fillStyle = c1; q.fillRect(0, c.height - 14, c.width, 14);
    plane(7.2, 2.8, new THREE.MeshBasicMaterial({ map: canvasTex(c) }), 0, 1.5, -hz + 0.06);
  }
  // the TABLE in front of you: club-colour front with the badge and name, microphones, your name card, water
  const tz = -2.25, tw = 3.2, th = 0.78, td = 0.7;
  {
    box(tw, 0.05, td, mat(0x0f172a, 0.4), 0, th, tz);
    const { c, g: q } = cv(1280, 300);
    q.fillStyle = c1; q.fillRect(0, 0, 1280, 300); q.fillStyle = c2; q.fillRect(0, 0, 1280, 18); q.fillRect(0, 282, 1280, 18);
    q.drawImage(P.badge, 70, 40, 220, 220);
    q.fillStyle = '#fff'; q.font = '900 84px sans-serif'; q.textAlign = 'left'; q.textBaseline = 'middle'; q.fillText(P.clubName.toUpperCase(), 330, 130, 900);
    q.font = '700 46px sans-serif'; q.fillStyle = 'rgba(255,255,255,0.85)'; q.fillText('PRESS CONFERENCE', 332, 214);
    plane(tw, th - 0.02, new THREE.MeshBasicMaterial({ map: canvasTex(c) }), 0, (th - 0.02) / 2, tz + td / 2 + 0.002, 0);
    for (const sx of [-1, 1]) box(0.04, th, td, mat(0x0f172a, 0.5), sx * (tw / 2 - 0.02), th / 2, tz);
    // name card (facing the reporters) with your name
    const { c: nc, g: n } = cv(512, 128); n.fillStyle = '#fff'; n.fillRect(0, 0, 512, 128); n.fillStyle = '#0f172a'; n.font = '900 64px sans-serif'; n.textAlign = 'center'; n.textBaseline = 'middle'; n.fillText(P.you, 256, 68, 480);
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.11), new THREE.MeshBasicMaterial({ map: canvasTex(nc) }));
    card.position.set(0, th + 0.085, tz + 0.18); card.rotation.x = -0.25; props.add(card);
    box(0.42, 0.11, 0.004, mat(0xe5e7eb, 0.6), 0, th + 0.085, tz + 0.16).rotation.x = 0.25;
    // two microphones on little stands, pointing at you
    const black = mat(0x111827, 0.4, 0.3), foam = mat(c1, 0.9);
    for (const sx of [-0.16, 0.16]) {
      box(0.09, 0.015, 0.09, black, sx, th + 0.03, tz + 0.02);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 6), black); arm.position.set(sx, th + 0.17, tz - 0.04); arm.rotation.x = -0.6; props.add(arm);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), foam); head.scale.set(1, 1, 1.5); head.position.set(sx * 0.8, th + 0.3, tz - 0.13); props.add(head);
    }
    // a water bottle and a glass
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 10), new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.15, transparent: true, opacity: 0.55 }));
    bottle.position.set(0.95, th + 0.13, tz - 0.05); props.add(bottle);
    box(0.045, 0.03, 0.045, mat(c1, 0.5), 0.95, th + 0.255, tz - 0.05);
  }
  // CHAIRS for the reporters (3 rows), facing you
  const seats = [];
  {
    const seatMat = mat(0x334155, 0.7), legMat = mat(0x0f172a, 0.5);
    const rows = [[-0.3, [-1.95, -0.65, 0.65, 1.95]], [1.05, [-2.6, -1.3, 0, 1.3, 2.6]], [2.4, [-1.95, -0.65, 0.65, 1.95]]];
    for (const [z, xs] of rows) for (const x of xs) {
      box(0.5, 0.06, 0.48, seatMat, x, 0.46, z); box(0.5, 0.5, 0.06, seatMat, x, 0.74, z + 0.24);
      for (const lx of [-0.21, 0.21]) for (const lz of [-0.2, 0.2]) box(0.03, 0.46, 0.03, legMat, x + lx, 0.23, z + lz);
      seats.push({ x, z });
    }
  }
  // two TV CAMERAS on tripods at the back
  {
    const black = mat(0x111827, 0.5, 0.2), grey = mat(0x475569, 0.5, 0.4), red = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    for (const x of [-3.6, 3.6]) {
      const cam = new THREE.Group(); cam.position.set(x, 0, 3.7); cam.rotation.y = Math.PI + Math.atan2(x, 3.7 - tz) * 1; props.add(cam);
      for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3, leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.5, 5), grey); leg.position.set(Math.cos(a) * 0.25, 0.72, Math.sin(a) * 0.25); leg.rotation.set(Math.sin(a) * 0.33, 0, -Math.cos(a) * 0.33); cam.add(leg); }
      box(0.22, 0.26, 0.5, black, 0, 1.6, 0, cam);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.22, 12), black); lens.rotation.x = Math.PI / 2; lens.position.set(0, 1.6, 0.34); cam.add(lens);
      const tally = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), red); tally.position.set(0, 1.76, 0.2); cam.add(tally);
    }
  }
  // camera FLASHES (main.js pops them now and then)
  const flashes = [];
  {
    const { c, g: q } = cv(128, 128), gr = q.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = gr; q.fillRect(0, 0, 128, 128);
    const m = new THREE.SpriteMaterial({ map: canvasTex(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    for (let i = 0; i < 3; i++) { const sp = new THREE.Sprite(m); sp.scale.set(0.5, 0.5, 1); sp.visible = false; g.add(sp); flashes.push(sp); }
  }
  ctx.press = { seats, flashes, you: { x: 0, z: -3.0 }, table: { z: tz, h: th } };
  ctx.arena = { id: 'press', hx: hx - 0.06, hz: hz - 0.3, gw: 0, gh: 0, gd: 0.3, top: H - 1.5 };
  ctx.walls = { x: hx - 0.05, z: hz - 0.3, h: H };
  ctx.outOfPlay = false;
  ctx.crowd = 0;
  ctx.exposure = 1.0;
  ctx.ballLights = [{ pos: new THREE.Vector3(0, H - 0.1, 0) }];
}

function lockerRoom(scene, ctx, venue) {
  const g = ctx.group, R = venue.room, hx = 6.5, hz = 4.5, H = 3.5;
  const [c1, c2] = R.colours;
  scene.background = new THREE.Color(0x05070d);
  scene.fog = new THREE.Fog(0x05070d, 60, 120);
  g.add(new THREE.HemisphereLight(0xfff6e8, 0x3a3a46, 1.25));
  const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(2, 10, 4); g.add(key);
  const mat = (color, rough = 0.7, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const tex = (c, rep) => { const t = canvasTex(c); t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } return t; };
  const plane = (w, h, m, x, y, z, ry = 0) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.rotation.y = ry; g.add(p); return p; };
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, g: c.getContext('2d') }; };   // plain canvas (full-size pixel coords)
  const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };

  // ---- floor: dark rubber with the club badge in a big circle in the middle ----
  {
    const S = 64, PW = hx * 2 * S, PH = hz * 2 * S, { c, g: q } = cv(PW, PH);
    q.fillStyle = '#1b1f2a'; q.fillRect(0, 0, PW, PH);
    for (let i = 0; i < 9000; i++) { q.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.12)'; q.fillRect(Math.random() * PW, Math.random() * PH, 3, 3); }
    const cx = PW / 2, cy = PH / 2, rr = 1.75 * S;
    q.fillStyle = c1; q.beginPath(); q.arc(cx, cy, rr, 0, Math.PI * 2); q.fill();
    q.strokeStyle = c2; q.lineWidth = 0.09 * S; q.beginPath(); q.arc(cx, cy, rr - 0.12 * S, 0, Math.PI * 2); q.stroke();
    q.drawImage(R.badge, cx - 1.25 * S, cy - 1.25 * S, 2.5 * S, 2.5 * S);
    // arrows on the floor to the door
    q.fillStyle = 'rgba(134,239,172,0.55)';
    for (let k = 0; k < 3; k++) {
      const x = PW - (2.4 - k * 0.55) * S;
      q.beginPath(); q.moveTo(x, cy - 0.35 * S); q.lineTo(x + 0.35 * S, cy); q.lineTo(x, cy + 0.35 * S); q.lineTo(x - 0.12 * S, cy + 0.35 * S); q.lineTo(x + 0.23 * S, cy); q.lineTo(x - 0.12 * S, cy - 0.35 * S); q.closePath(); q.fill();
    }
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(hx * 2, hz * 2), new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.85 }));
    fl.rotation.x = -Math.PI / 2; g.add(fl);
  }
  // ---- ceiling with light panels ----
  { const ce = plane(hx * 2, hz * 2, new THREE.MeshBasicMaterial({ color: 0x9c9a95 }), 0, H, 0); ce.rotation.x = Math.PI / 2;
    const lamp = new THREE.MeshBasicMaterial({ color: 0xfffbea });
    for (const x of [-4, 0, 4]) for (const z of [-2, 2]) box(1.8, 0.04, 0.55, lamp, x, H - 0.03, z); }
  // ---- walls: club colour at the bottom, a stripe, light grey above ----
  const wallTex = (w, label, labelCol) => {
    const S = 96, PW = w * S, PH = H * S, { c, g: q } = cv(PW, PH);
    q.fillStyle = '#d9dde4'; q.fillRect(0, 0, PW, PH);
    for (let x = 0; x < PW; x += 1.2 * S) { q.fillStyle = 'rgba(0,0,0,0.05)'; q.fillRect(x, 0, 2, PH); }
    q.fillStyle = c1; q.fillRect(0, PH - 1.15 * S, PW, 1.15 * S);
    q.fillStyle = c2; q.fillRect(0, PH - 1.3 * S, PW, 0.12 * S);
    if (label) { q.fillStyle = labelCol || c1; q.font = `900 ${0.5 * S}px sans-serif`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(label, PW / 2, 0.55 * S); }
    return new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.85 });
  };
  const dark = (hex) => '#' + new THREE.Color(hex).multiplyScalar(0.8).getHexString();
  plane(hx * 2, H, wallTex(hx * 2, R.clubName.toUpperCase(), dark(c1) === '#cccccc' ? '#111827' : c1), 0, H / 2, -hz);
  plane(hx * 2, H, wallTex(hx * 2, 'ONE CLUB · ONE TEAM · ONE DREAM', '#111827'), 0, H / 2, hz, Math.PI);
  plane(hz * 2, H, wallTex(hz * 2, ''), -hx, H / 2, 0, Math.PI / 2);
  plane(hz * 2, H, wallTex(hz * 2, ''), hx, H / 2, 0, -Math.PI / 2);

  // ---- pegs: a wooden cubby for every player, his shirt hanging up, name plate, bench in front ----
  const wood = mat(0x8a5a33, 0.6), woodDark = mat(0x5e3b20, 0.65), back = mat(dark(c1), 0.8), hook = mat(0xd1d5db, 0.3, 0.8);
  const gold = new THREE.MeshBasicMaterial({ color: 0xf2c53d });
  const spot = (x, z, dir, S) => {   // dir: +1 = on the back wall (faces +z), -1 = front wall (faces -z)
    const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = dir > 0 ? 0 : Math.PI; g.add(grp);
    const add = (o, px, py, pz) => { o.position.set(px, py, pz); grp.add(o); return o; };
    add(new THREE.Mesh(new THREE.BoxGeometry(1.76, 2.3, 0.04), back), 0, 1.15, 0.02);
    for (const sx of [-0.9, 0.9]) add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.3, 0.5), wood), sx, 1.15, 0.25);
    add(new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.05, 0.52), wood), 0, 2.3, 0.26);
    // name plate
    const { c, g: q } = cv(512, 96);
    q.fillStyle = S.you ? '#f2c53d' : '#111827'; q.fillRect(0, 0, 512, 96);
    q.fillStyle = S.you ? '#111827' : '#ffffff'; q.font = '900 50px sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle';
    const label = `${S.num}  ${S.name.toUpperCase()}${S.rating ? '  · ' + S.rating : ''}`;   // number, name, rating
    let fs = 50; while (q.measureText(label).width > 480 && fs > 24) { fs -= 2; q.font = `900 ${fs}px sans-serif`; }
    q.fillText(label, 256, 50);
    add(new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.26, 0.04), wood), 0, 2.44, 0.5);
    add(new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.2), new THREE.MeshBasicMaterial({ map: canvasTex(c) })), 0, 2.44, 0.525);
    // the hanging shirt (the back of it: name + number) on a hook
    const shirt = add(new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.94), new THREE.MeshStandardMaterial({ map: tex(S.canvas), transparent: true, alphaTest: 0.4, roughness: 0.8, side: THREE.DoubleSide })), 0, 1.38, 0.09);
    shirt.rotation.x = -0.04;
    add(new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 6, 14, Math.PI), hook), 0, 1.86, 0.08);
    if (S.you) {   // YOUR spot: gold frame and a light above it
      for (const [w, h, px, py] of [[1.7, 0.04, 0, 2.27], [1.7, 0.04, 0, 0.5], [0.04, 1.8, -0.85, 1.38], [0.04, 1.8, 0.85, 1.38]]) add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), gold), px, py, 0.05);
      if (R.boot) {   // your boots on the bench
        for (const s of [-1, 1]) { const bt = bootModel(R.boot); bt.scale.set(s, 1, 1); bt.rotation.y = s * 0.25; add(bt, s * 0.18, 0.49, 0.32); }
      }
    }
    return grp;
  };
  const backX = [-4, -2, 0, 2, 4], frontX = [-5, -3, -1, 1, 3, 5];
  const mine = R.shirts.find((s) => s.you), others = R.shirts.filter((s) => !s.you);
  const spots = [];
  if (mine) spot(0, -hz, 1, mine);
  let k = 0;
  for (const x of frontX) if (others[k]) { spot(x, hz, -1, others[k]); spots.push({ x, z: hz - 0.3, dir: -1, s: others[k++] }); }
  for (const x of backX) if (x !== 0 && others[k]) { spot(x, -hz, 1, others[k]); spots.push({ x, z: -hz + 0.3, dir: 1, s: others[k++] }); }
  ctx.seats = spots;   // main.js sits team-mates here
  // benches along both long walls
  for (const z of [-hz + 0.27, hz - 0.27]) {
    box(hx * 2 - 0.3, 0.06, 0.46, wood, 0, 0.45, z);
    box(hx * 2 - 0.3, 0.42, 0.04, woodDark, 0, 0.21, z + (z < 0 ? 0.2 : -0.2));
  }
  // ---- tactics board on the west wall ----
  {
    const PW = 1280, PH = 760, { c, g: q } = cv(PW, PH);
    q.fillStyle = '#f8fafc'; q.fillRect(0, 0, PW, PH);
    // the pitch (left)
    const px = 40, py = 60, pw = 640, ph = 640;
    q.fillStyle = '#2f7d32'; q.fillRect(px, py, pw, ph);
    q.strokeStyle = 'rgba(255,255,255,0.9)'; q.lineWidth = 4; q.strokeRect(px + 10, py + 10, pw - 20, ph - 20);
    q.beginPath(); q.moveTo(px + 10, py + ph / 2); q.lineTo(px + pw - 10, py + ph / 2); q.stroke();
    q.beginPath(); q.arc(px + pw / 2, py + ph / 2, 70, 0, Math.PI * 2); q.stroke();
    q.strokeRect(px + pw / 2 - 150, py + 10, 300, 110); q.strokeRect(px + pw / 2 - 150, py + ph - 120, 300, 110);
    // our shape (formation), attacking up the board
    const XI = R.shape || [[0.5, 0.92, 1], [0.15, 0.74, 2], [0.38, 0.78, 5], [0.62, 0.78, 4], [0.85, 0.74, 3], [0.3, 0.55, 8], [0.5, 0.6, 6], [0.7, 0.55, 10], [0.2, 0.3, 11], [0.5, 0.24, 9], [0.8, 0.3, 7]];
    q.fillStyle = '#111827'; q.font = '900 34px sans-serif'; q.textAlign = 'left'; q.textBaseline = 'alphabetic';
    q.fillText(`OUR SHAPE: ${R.shapeName || '4-3-3'}`, px, 46);
    // runs: the front players go forward, the wide ones cut in
    q.strokeStyle = '#ef4444'; q.lineWidth = 5; q.setLineDash([16, 12]);
    for (const [a, b] of XI.filter(([, b]) => b < 0.36)) {
      q.beginPath(); q.moveTo(px + a * pw, py + b * ph); q.lineTo(px + (a + (0.5 - a) * 0.25) * pw, py + Math.max(0.08, b - 0.16) * ph); q.stroke();
    }
    q.setLineDash([]);
    for (const [a, b, n] of XI) {
      q.fillStyle = c1; q.strokeStyle = c2; q.lineWidth = 5;
      q.beginPath(); q.arc(px + a * pw, py + b * ph, 30, 0, Math.PI * 2); q.fill(); q.stroke();
      q.fillStyle = new THREE.Color(c1).getHSL({}).l > 0.6 ? '#111' : '#fff'; q.font = '900 28px sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle';
      q.fillText(String(n), px + a * pw, py + b * ph + 1);
    }
    // the opponent (right)
    q.fillStyle = '#111827'; q.textAlign = 'left'; q.textBaseline = 'alphabetic';
    q.font = '900 46px sans-serif'; q.fillText('TODAY', 730, 110);
    q.font = '700 30px sans-serif'; q.fillStyle = '#475569'; q.fillText(R.line, 730, 152);
    q.drawImage(R.oppBadge, 730, 180, 170, 170);
    q.fillStyle = '#111827'; q.font = '900 40px sans-serif';
    let nm = 'v ' + R.oppName; let fs = 40; while (q.measureText(nm).width > 330 && fs > 22) { fs -= 2; q.font = `900 ${fs}px sans-serif`; }
    q.fillText(nm, 915, 280);
    q.font = '800 30px sans-serif'; q.fillStyle = '#1d4ed8'; q.fillText('THEY PLAY:', 730, 410);
    q.font = '600 28px sans-serif'; q.fillStyle = '#111827';
    R.plan.slice(0, 5).forEach((t, i) => q.fillText('• ' + t, 730, 452 + i * 42));
    q.font = '800 30px sans-serif'; q.fillStyle = '#b91c1c'; q.fillText('WIN YOUR BATTLES!', 730, 690);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.02), new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.5 }));
    board.position.set(-hx + 0.06, 1.75, 0); board.rotation.y = Math.PI / 2; g.add(board);
    box(0.05, 2.14, 3.52, mat(0x9ca3af, 0.3, 0.7), -hx + 0.025, 1.75, 0);
  }
  // ---- the door to the tunnel (east wall): bright light coming through, TO THE PITCH sign ----
  {
    const frame = mat(0x111827, 0.4, 0.5);
    box(0.2, 2.5, 0.12, frame, hx - 0.06, 1.25, -0.8); box(0.2, 2.5, 0.12, frame, hx - 0.06, 1.25, 0.8); box(0.2, 0.14, 1.72, frame, hx - 0.06, 2.5, 0);
    const { c, g: q } = cv(256, 512);
    const gr = q.createRadialGradient(128, 300, 10, 128, 300, 320); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#dbeafe'); gr.addColorStop(1, '#64748b');
    q.fillStyle = gr; q.fillRect(0, 0, 256, 512);
    plane(1.5, 2.44, new THREE.MeshBasicMaterial({ map: canvasTex(c) }), hx - 0.02, 1.22, 0, -Math.PI / 2);
    const s = cv(512, 128);
    s.g.fillStyle = '#16a34a'; s.g.fillRect(0, 0, 512, 128);
    s.g.fillStyle = '#ffffff'; s.g.font = '900 64px sans-serif'; s.g.textAlign = 'center'; s.g.textBaseline = 'middle'; s.g.fillText('TO THE PITCH  ➜', 256, 68);
    plane(1.7, 0.42, new THREE.MeshBasicMaterial({ map: canvasTex(s.c) }), hx - 0.05, 2.9, 0, -Math.PI / 2);
  }
  // ---- a bag of match balls and a kit hamper in the corners ----
  {
    const white = mat(0xf8fafc, 0.5), black = mat(0x111827, 0.6);
    for (let i = 0; i < 7; i++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 1), i % 2 ? white : mat(0xe5e7eb, 0.5));
      b.position.set(-hx + 0.55 + (i % 3) * 0.2 - (i > 5 ? -0.1 : 0), 0.11 + Math.floor(i / 3) * 0.17, -hz + 1.0 + ((i * 7) % 3) * 0.12); g.add(b);
    }
    const net = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.62, 12, 3, true), new THREE.MeshBasicMaterial({ color: 0x111827, wireframe: true, transparent: true, opacity: 0.6 }));
    net.position.set(-hx + 0.75, 0.31, -hz + 1.12); g.add(net);
    box(0.9, 0.7, 0.6, black, -hx + 0.75, 0.35, hz - 1.0);
    box(0.92, 0.05, 0.62, mat(c1, 0.6), -hx + 0.75, 0.72, hz - 1.0);
  }
  ctx.arena = { id: 'locker', hx: hx - 0.06, hz: hz - 0.52, gw: 0, gh: 0, gd: 0.3, top: H - 1.5 };
  ctx.walls = { x: hx - 0.05, z: hz - 0.3, h: H };   // players stay 0.55 m from the side walls, 0.8 m from the benches
  ctx.door = { x: hx - 1.25, z: 0.9 };               // walk in here = out to the pitch
  ctx.outOfPlay = false;
  ctx.crowd = 0.3;                                    // the crowd, muffled through the walls
  ctx.exposure = 1.0;
  ctx.ballLights = [{ pos: new THREE.Vector3(0, H - 0.1, 0) }];
}

// ============================================================
// MAP 2 — Small club ground (daytime)
// ============================================================
function club(scene, ctx) {
  const g = ctx.group;
  scene.background = new THREE.Color(0x8cc4f0);
  scene.fog = new THREE.Fog(0xbfdcf5, 140, 380);
  dayLights(g);
  g.add(skyDome(daySky()));
  buildPitch(g, { c1: '#32842a', c2: '#3a9131', apron: 0x2f7d27, apronSize: 220 });
  buildBoards(g, [['#ffffff', 'ASHFORD MOTORS'], ['#fde047', 'THE RED LION'], ['#ffffff', 'VRCM'], ['#93c5fd', 'MILLBROOK BAKERY'], ['#ffffff', 'KICKSTART']], 0x1e3a8a);
  const crowd = { fill: 0.55, seat: '#1e40af' };
  const terrace = { fill: 0.32, seat: '#8b8f98', aisles: false };
  ctx.crowd = 0.5; ctx.exposure = 0.9; ctx.flare = { x: L / 2 + 7.6, y: 1.2 };
  ctx.ballLights = [{ dir: new THREE.Vector3(-40, 70, 30).normalize() }];
  // main stand (covered) on one side, smaller stand on the other, terraces behind goals
  straightStand(g, 70, 0, -(W / 2 + 6), 0, crowd, { rows: 10, roof: true, color: 0x7f1d1d, ctx });
  straightStand(g, 50, 0, W / 2 + 6, Math.PI, crowd, { rows: 7, roof: true, color: 0x1f2937, ctx });
  straightStand(g, 36, -(L / 2 + 7), 0, Math.PI / 2, terrace, { rows: 5, roof: false, color: 0x4b5563, ctx });
  straightStand(g, 36, L / 2 + 7, 0, -Math.PI / 2, terrace, { rows: 5, roof: false, color: 0x4b5563, ctx });
  // floodlight pylons in the corners
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) pylon(g, sx * (L / 2 + 9), sz * (W / 2 + 9));
  // clubhouse + trees
  clubhouse(g, -(L / 2 + 16), -(W / 2 + 18), Math.PI / 4);
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 0.25;
    tree(g, Math.cos(a) * (L / 2 + 30) * r, Math.sin(a) * (W / 2 + 30) * r, 1 + Math.random() * 0.6, false);
  }
  ctx.screen = buildScreen(g, L / 2 + 14, 9.5, 9, 'VRCM', 'HOME 0 – 0 AWAY', true);
  cornerFlags(g, ctx, 0xdc2626);
}

// ============================================================
// MAP 3 — Training ground
// ============================================================
function training(scene, ctx) {
  const g = ctx.group;
  scene.background = new THREE.Color(0x9ccbef);
  scene.fog = new THREE.Fog(0xcfe4f6, 150, 400);
  dayLights(g);
  ctx.ballLights = [{ dir: new THREE.Vector3(-40, 70, 30).normalize() }];
  ctx.exposure = 0.9;
  g.add(skyDome(daySky()));
  buildPitch(g, { c1: '#358a2c', c2: '#3c9533', apron: 0x358a2c, apronSize: 240 });
  // green mesh fence all round; the ball stays inside it (no out-of-play resets)
  const fx = L / 2 + 10, fz = W / 2 + 10, fh = 4;
  fence(g, fx, fz, fh);
  ctx.walls = { x: fx, z: fz, h: fh };
  ctx.outOfPlay = false;
  trainingKit(g, ctx);
  // training building + trees outside the fence
  trainingBuilding(g, 0, -(W / 2 + 30));
  cornerFlags(g, ctx, 0xf97316);
  for (let i = 0; i < 50; i++) {
    const a = Math.random() * Math.PI * 2, r = 1.1 + Math.random() * 0.4;
    tree(g, Math.cos(a) * (L / 2 + 30) * r, Math.sin(a) * (W / 2 + 40) * r, 1 + Math.random() * 0.7, false);
  }
}

// ============================================================
// MAP 4 — Christmas stadium (seasonal)
// ============================================================
function christmas(scene, ctx) {
  const g = ctx.group;
  scene.background = new THREE.Color(0x0b1430);
  scene.fog = new THREE.Fog(0x1a2448, 120, 360);
  // warm floodlights + cold blue moonlight
  g.add(new THREE.HemisphereLight(0xdfe8ff, 0x9fb3d9, 0.95));
  const key = new THREE.DirectionalLight(0xfff1dc, 1.7); key.position.set(20, 80, 30); g.add(key);
  const moonLight = new THREE.DirectionalLight(0x9db8ff, 0.7); moonLight.position.set(-60, 60, -80); g.add(moonLight);
  g.add(skyDome(nightSky(true)));
  g.add(moon());
  // snow-covered pitch: lines cleared down to the grass
  buildPitch(g, { snow: true, apron: 0xeef3fb, apronSize: 190 });
  buildBoards(g, [['#ef4444', 'MERRY CHRISTMAS'], ['#22c55e', 'HAPPY NEW YEAR'], ['#f8fafc', 'VRCM'], ['#fbbf24', 'SEASONS GREETINGS']]);
  boardSnow(g);
  snowDrifts(g);
  const bowl = { A: L / 2 + 10, B: W / 2 + 10, N: 6 };
  ctx.crowd = 0.9;
  ctx.ballLights = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ pos: new THREE.Vector3(sx * (L / 2 + 14), 17, sz * (W / 2 + 14)) })));
  const dark = new THREE.MeshLambertMaterial({ color: 0x1b1f2a, side: THREE.DoubleSide });
  const snowRoof = new THREE.MeshLambertMaterial({ color: 0xf1f5f9, side: THREE.DoubleSide });
  g.add(loft(bowl, [[0, 0], [0, 1.4]], dark));
  crowdTiers(g, ctx, bowl, 0.3, 1.4, 18, 12, 20, { hats: true });
  ctx.flare = { x: L / 2 + 10.8, y: 1.9 };
  g.add(loft(bowl, [[18, 12], [18, 16]], dark));
  g.add(loft(bowl, [[18.5, 16], [6, 18]], snowRoof)); // snow on the roof
  g.add(loft(bowl, [[6, 18], [6, 17.3]], snowRoof));   // snowy lip
  // twinkling festive lights: a ring under the roof + a garland along the front of the stand
  const cols = [0xff4d4d, 0x4dff88, 0xffd166, 0x7ab8ff];
  const ring = twinkleRing(g, bowl, 6.2, 17.0, 110, (i) => cols[i % 4], 3.2, 2.2, 1.7, 0.55, 0.45);
  const garland = twinkleRing(g, bowl, -0.1, 1.55, 260, (i) => cols[(i + 2) % 4], 0.9, 3.1, 2.3, 0.5, 0.5);
  // icicles hanging from the roof lip + warm floodlights
  icicles(g, bowl, 6.05, 17.3);
  floodlights(g, bowl, 7.5, 16.4, 20, 0xfff0d8, false);
  // big trees with presents, snowmen, candy-cane corner posts
  const t1 = tree(g, L / 2 + 36, -18, 5, true, true);
  const t2 = tree(g, -(L / 2 + 36), 0, 4, true, true);
  presents(g, L / 2 + 36, -18, 5); presents(g, -(L / 2 + 36), 0, 4);
  for (const [x, z] of [[-L / 2 + 2, -(W / 2 + 6)], [L / 2 - 2, W / 2 + 6], [-L / 2 + 2, W / 2 + 6], [L / 2 - 2, -(W / 2 + 6)]]) snowman(g, x, z);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) candyCane(g, ctx, sx * L / 2, sz * W / 2);
  ctx.screen = buildScreen(g, L / 2 + 16, 21, 12, 'MERRY XMAS', 'VRCM');
  ctx.updaters.push(snowfall(g));
  // twinkle: lights fade in and out at different times
  let t = 0;
  const bulbs = [...t1, ...t2];
  ctx.updaters.push((dt) => {
    t += dt;
    ring.tick(t); garland.tick(t);   // (0.8: the twinkle is worked out on the graphics chip)
    bulbs.forEach((m, i) => { m.color.setScalar(0.55 + 0.45 * Math.sin(t * 2.6 + i * 1.3)).multiply(m.userData.base); });
  });
  // snow: the ball is orange, rolls slower and bounces less
  ctx.exposure = 0.82; // snow is bright
  ctx.ballStyle = 'orange';
  ctx.ballFeel = { rollingResistance: 1.0, grassDrag: 0.55, bounce: 0.45 };
}

function moon() {
  const { c, g } = hi(256, 256);
  const glow = g.createRadialGradient(128, 128, 30, 128, 128, 128);
  glow.addColorStop(0, 'rgba(220,230,255,0.5)'); glow.addColorStop(1, 'rgba(220,230,255,0)');
  g.fillStyle = glow; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#f4f1e6'; g.beginPath(); g.arc(128, 128, 46, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(170,165,150,0.45)';
  [[112, 116, 10], [142, 140, 7], [130, 104, 5], [118, 146, 6]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(c), fog: false, depthWrite: false }));
  s.position.set(-200, 150, -260); s.scale.set(70, 70, 1);
  return s;
}

function boardSnow(group) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xf8fbff });
  const gap = 4;
  const add = (len, x, z, rotY) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.3), mat);
    m.position.set(x, 0.94, z); m.rotation.y = rotY; group.add(m);
  };
  add(L + 6, 0, -(W / 2 + gap), 0); add(L + 6, 0, W / 2 + gap, 0);
  add(W + 6, -(L / 2 + gap), 0, Math.PI / 2); add(W + 6, L / 2 + gap, 0, Math.PI / 2);
}

// soft white mounds of snow piled against the boards (one instanced mesh)
function snowDrifts(group) {
  const spots = [];
  const gap = 4;
  for (let x = -L / 2 - 2; x <= L / 2 + 2; x += 2.2) for (const sz of [-1, 1]) for (const o of [-0.5, 0.5]) spots.push([x + Math.random(), sz * (W / 2 + gap) + o * sz * (o < 0 ? 1 : 1.2)]);
  for (let z = -W / 2 - 2; z <= W / 2 + 2; z += 2.2) for (const sx of [-1, 1]) for (const o of [-0.5, 0.5]) spots.push([sx * (L / 2 + gap) + o * sx, z + Math.random()]);
  const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), new THREE.MeshLambertMaterial({ color: 0xf3f7ff }), spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  spots.forEach(([x, z], i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI);
    sc.set(1.4 + Math.random() * 1.2, 0.25 + Math.random() * 0.25, 0.6 + Math.random() * 0.4);
    p.set(x, 0, z); m.compose(p, q, sc); inst.setMatrixAt(i, m);
  });
  group.add(inst);
}

function icicles(group, bowl, off, y) {
  const n = 240, inst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.08, 1, 5), new THREE.MeshLambertMaterial({ color: 0xdff0ff, transparent: true, opacity: 0.85 }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI), p = new THREE.Vector3(), sc = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const [x, z] = ringPoint(bowl, (i / n) * Math.PI * 2 + Math.random() * 0.01, off);
    const len = 0.3 + Math.random() * 0.9;
    p.set(x, y - len / 2, z); sc.set(1, len, 1); m.compose(p, q, sc); inst.setMatrixAt(i, m);
  }
  group.add(inst);
}

function presents(group, x, z, s) {
  const cols = [0xdc2626, 0x16a34a, 0x2563eb, 0xf59e0b, 0xdb2777, 0xf8fafc];
  const ribbon = new THREE.MeshLambertMaterial({ color: 0xfde047 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + Math.random() * 0.3, r = 3 * s * (0.9 + Math.random() * 0.3);
    const w = 0.6 + Math.random() * 0.8, h = 0.5 + Math.random() * 0.7;
    const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshLambertMaterial({ color: cols[i % cols.length] }));
    box.position.set(px, h / 2, pz); box.rotation.y = Math.random(); group.add(box);
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, h + 0.02, 0.1), ribbon); r1.position.copy(box.position); r1.rotation.y = box.rotation.y; group.add(r1);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, h + 0.02, w + 0.02), ribbon); r2.position.copy(box.position); r2.rotation.y = box.rotation.y; group.add(r2);
  }
}

// red-and-white striped candy cane in each corner (instead of a corner flag)
function candyCane(group, ctx, x, z) {
  const { c, g } = hi(64, 256);
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 256);
  g.fillStyle = '#dc2626';
  for (let y = -64; y < 256; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(64, y + 32); g.lineTo(64, y + 48); g.lineTo(0, y + 16); g.fill(); }
  const tex = canvasTex(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 3);
  const mat = new THREE.MeshLambertMaterial({ map: tex });
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 10), mat);
  stick.position.set(x, 0.75, z); group.add(stick);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 8, 16, Math.PI), mat);
  hook.position.set(x + 0.16 * Math.sign(x), 1.5, z); hook.rotation.y = Math.sign(x) > 0 ? 0 : Math.PI; group.add(hook);
  ctx.colliders.push({ a: new THREE.Vector3(x, 0, z), b: new THREE.Vector3(x, 1.5, z), r: 0.05, soft: true, bounce: 0.4 });
}

// standard corner flags (other maps)
function cornerFlags(group, ctx, colour = 0xfde047) {
  const pole = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const flag = new THREE.MeshLambertMaterial({ color: colour, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * L / 2, z = sz * W / 2;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6), pole); p.position.set(x, 0.75, z); group.add(p);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.3), flag); f.position.set(x - sx * 0.2, 1.33, z); group.add(f);
    ctx.colliders.push({ a: new THREE.Vector3(x, 0, z), b: new THREE.Vector3(x, 1.5, z), r: 0.02, soft: true, bounce: 0.4 });
  }
}

// ============================================================
// Shared pieces
// ============================================================
// Snow-covered pitch: soft white with blue shadows, sparkles, footprints and roller tracks
function snowSurface(g, cv, margin, ppm) {
  g.fillStyle = '#eef3fb'; g.fillRect(0, 0, cv.width, cv.height);
  // gentle drifts: big soft blue-grey patches
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * cv.width, y = Math.random() * cv.height, r = 30 + Math.random() * 120;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, Math.random() < 0.5 ? 'rgba(190,205,230,0.25)' : 'rgba(255,255,255,0.35)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // groundsman roller tracks running end to end
  g.fillStyle = 'rgba(170,190,220,0.12)';
  for (let i = 0; i < 11; i++) g.fillRect(0, (cv.height / 11) * i, cv.width, cv.height / 22);
  // fine grain + sparkles
  const img = g.getImageData(0, 0, cv.width, cv.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 10;
    d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.6;
    if (Math.random() < 0.0015) { d[i] = d[i + 1] = d[i + 2] = 255; }
  }
  g.putImageData(img, 0, 0);
  // a few trails of footprints
  g.fillStyle = 'rgba(150,170,205,0.35)';
  for (let t = 0; t < 14; t++) {
    let x = Math.random() * cv.width, y = Math.random() * cv.height, a = Math.random() * Math.PI * 2;
    for (let k = 0; k < 40; k++) {
      a += (Math.random() - 0.5) * 0.3; x += Math.cos(a) * 14; y += Math.sin(a) * 14;
      const side = k % 2 ? 4 : -4;
      g.beginPath(); g.ellipse(x - Math.sin(a) * side, y + Math.cos(a) * side, 4, 2.5, a, 0, Math.PI * 2); g.fill();
    }
  }
}

function nightLights(g, keyColor = 0xffffff) {
  g.add(new THREE.HemisphereLight(0xdfe8ff, 0x1d3a1a, 1.0));
  const key = new THREE.DirectionalLight(keyColor, 1.9); key.position.set(20, 80, 30); g.add(key);
  const fill = new THREE.DirectionalLight(0xcfe0ff, 0.6); fill.position.set(-30, 50, -40); g.add(fill);
}
function dayLights(g) {
  g.add(new THREE.HemisphereLight(0xeaf4ff, 0x4a7a35, 1.3));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.3); sun.position.set(-40, 70, 30); g.add(sun);
}

// (1.0) no more line in the sky: the left and right edges of a sky picture meet at the back of the sky
// dome, and if they don't match you see a hard line. This blends the right edge into the left edge so
// every sky wraps round without a join.
function seamless(src) {
  const W = src.width, H = src.height, S = Math.round(W * 0.1), W2 = W - S;
  const out = document.createElement('canvas'); out.width = W2; out.height = H;
  const g = out.getContext('2d');
  g.drawImage(src, 0, 0, W2, H, 0, 0, W2, H);
  const strip = document.createElement('canvas'); strip.width = S; strip.height = H;
  const sg = strip.getContext('2d');
  sg.drawImage(src, W2, 0, S, H, 0, 0, S, H);
  sg.globalCompositeOperation = 'destination-in';
  const fade = sg.createLinearGradient(0, 0, S, 0); fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  sg.fillStyle = fade; sg.fillRect(0, 0, S, H);
  g.drawImage(strip, 0, 0);
  return out;
}
function skyDome(tex) {
  if (tex && tex.image && tex.image.getContext && !tex.userData.seamless) { tex.image = seamless(tex.image); tex.userData.seamless = true; tex.needsUpdate = true; }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(390, 24, 12),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1;
  return sky;
}
function nightSky(festive = false) {
  // (0.8) sharper and much richer: lots of small stars of different brightness (a few tinted), a faint
  // Milky Way band, and the glow of the stadium lights on the haze at the horizon
  const W2 = 2048, H2 = 1024, { c, g } = hi(W2, H2);
  const grd = g.createLinearGradient(0, 0, 0, H2);
  if (festive) { grd.addColorStop(0, '#050a1f'); grd.addColorStop(0.4, '#0d1a40'); grd.addColorStop(0.5, '#25336a'); grd.addColorStop(1, '#0a1026'); }
  else { grd.addColorStop(0, '#02040b'); grd.addColorStop(0.3, '#050a17'); grd.addColorStop(0.44, '#0c1730'); grd.addColorStop(0.5, '#1c2c4c'); grd.addColorStop(0.53, '#101b33'); grd.addColorStop(1, '#05070e'); }
  g.fillStyle = grd; g.fillRect(0, 0, W2, H2);
  // Milky Way: a soft band of light across the sky
  for (let i = 0; i < 90; i++) {
    const t = i / 90, x = t * W2, y = H2 * (0.12 + 0.2 * Math.sin(t * Math.PI * 2 + 0.7)) + (Math.random() - 0.5) * 60, r = 40 + Math.random() * 90;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(170,180,230,${0.035 + Math.random() * 0.03})`); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const star = (x, y, r, a, col) => { g.fillStyle = col.replace('A', a.toFixed(2)); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  const n = festive ? 1600 : 1300;
  for (let i = 0; i < n; i++) {
    const y = Math.pow(Math.random(), 1.4) * H2 * 0.46, x = Math.random() * W2, b = Math.random();
    const col = b > 0.97 ? 'rgba(255,214,170,A)' : b > 0.94 ? 'rgba(180,205,255,A)' : 'rgba(255,255,255,A)';
    star(x, y, 0.5 + Math.pow(Math.random(), 3) * 1.4, 0.25 + Math.random() * 0.6, col);
  }
  // (1.0) a layer of night clouds low in the sky, lit from below by the stadium lights
  if (!festive) {
    for (let i = 0; i < 420; i++) {
      const x = Math.random() * W2, y = H2 * (0.18 + Math.pow(Math.random(), 0.6) * 0.31), r = 26 + Math.random() * 80, lit = (y / H2 - 0.18) / 0.31;
      for (const dx of [0, W2, -W2]) {
        const rg = g.createRadialGradient(x + dx, y, 0, x + dx, y, r);
        rg.addColorStop(0, `rgba(${40 + lit * 40 + Math.random() * 16 | 0},${54 + lit * 40 + Math.random() * 16 | 0},${88 + lit * 34 + Math.random() * 20 | 0},${0.3 + Math.random() * 0.28})`); rg.addColorStop(1, 'rgba(20,30,55,0)');
        g.fillStyle = rg; g.fillRect(x + dx - r, y - r * 0.6, r * 2, r * 1.2);
      }
    }
    // the warm glow of the floodlights on the underside of the clouds
    const glow = g.createLinearGradient(0, H2 * 0.38, 0, H2 * 0.5); glow.addColorStop(0, 'rgba(255,220,170,0)'); glow.addColorStop(1, 'rgba(255,214,160,0.10)');
    g.fillStyle = glow; g.fillRect(0, H2 * 0.38, W2, H2 * 0.12);
  }
  // a few bright ones with a soft glow
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * W2, y = Math.random() * H2 * 0.4, rg = g.createRadialGradient(x, y, 0, x, y, 7);
    rg.addColorStop(0, 'rgba(255,255,255,0.9)'); rg.addColorStop(0.3, 'rgba(220,230,255,0.25)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(x - 7, y - 7, 14, 14);
  }
  const t = canvasTex(c); t.anisotropy = 4;
  return t;
}
function daySky() {
  // (1.0) a proper sky: deep blue up high, hazy near the horizon, and fluffy clouds that are bright on
  // top and soft grey underneath (several puffs each, so they look round)
  const W2 = 2048, H2 = 1024, { c, g } = hi(W2, H2);
  const grd = g.createLinearGradient(0, 0, 0, H2);
  grd.addColorStop(0, '#1f63c4'); grd.addColorStop(0.28, '#3f8ae0'); grd.addColorStop(0.44, '#8cc0f0'); grd.addColorStop(0.5, '#d9ecfb'); grd.addColorStop(1, '#a9cbe8');
  g.fillStyle = grd; g.fillRect(0, 0, W2, H2);
  let seed = 4242; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const puff = (x, y, r, top, bot) => {
    for (const dx of [0, W2, -W2]) {
      const rg = g.createRadialGradient(x + dx, y - r * 0.25, r * 0.1, x + dx, y, r);
      rg.addColorStop(0, top); rg.addColorStop(0.65, bot); rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(x + dx, y, r, 0, Math.PI * 2); g.fill();
    }
  };
  for (let i = 0; i < 34; i++) {
    const cx = rnd() * W2, cy = H2 * (0.2 + rnd() * 0.24), s = 26 + rnd() * 46 * (cy / H2 + 0.4);
    // grey bottoms first, then bright tops
    for (let j = 0; j < 10; j++) puff(cx + (rnd() - 0.5) * s * 3.2, cy + s * 0.25 + (rnd() - 0.5) * s * 0.3, s * (0.5 + rnd() * 0.5), 'rgba(214,224,238,0.85)', 'rgba(196,208,226,0.5)');
    for (let j = 0; j < 12; j++) puff(cx + (rnd() - 0.5) * s * 2.6, cy - s * 0.1 + (rnd() - 0.5) * s * 0.5, s * (0.4 + rnd() * 0.5), 'rgba(255,255,255,0.95)', 'rgba(250,252,255,0.55)');
  }
  // thin high streaks
  for (let i = 0; i < 18; i++) {
    const x = rnd() * W2, y = H2 * (0.06 + rnd() * 0.16), w = 120 + rnd() * 260;
    g.save(); g.translate(x, y); g.rotate((rnd() - 0.5) * 0.3); g.scale(1, 0.08);
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, w); rg.addColorStop(0, 'rgba(255,255,255,0.28)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(0, 0, w, 0, Math.PI * 2); g.fill(); g.restore();
  }
  const t = canvasTex(c); t.anisotropy = 4;
  return t;
}
// ---------- 0.8: SPRITE BATCHING (the frame-rate fix) ----------
// Every Sprite is its own draw call: the big stadiums had up to 270 of them (floodlight glows, flares,
// LED rings). Sprites that share a material are turned into ONE mesh of camera-facing quads (the vertex
// shader turns each quad to face you, like a sprite). Sprites with their own material (twinkling lights,
// glows that change) are left alone.
const _bbW = new THREE.Vector3();
function batchSprites(group) {
  group.updateMatrixWorld(true);
  const byMat = new Map();
  group.traverse((o) => { if (o.isSprite) { if (!byMat.has(o.material)) byMat.set(o.material, []); byMat.get(o.material).push(o); } });
  for (const [sm, list] of byMat) {
    if (list.length < 2 || !sm.map) continue;
    const n = list.length, pos = new Float32Array(n * 12), ctr = new Float32Array(n * 12), uv = new Float32Array(n * 8), idx = [];
    list.forEach((sp, i) => {
      sp.getWorldPosition(_bbW);
      const ws = sp.getWorldScale(new THREE.Vector3()), hx = ws.x / 2, hy = ws.y / 2;
      const corners = [[-hx, -hy, 0, 0], [hx, -hy, 1, 0], [hx, hy, 1, 1], [-hx, hy, 0, 1]];
      corners.forEach(([cx, cy, u, v], k) => {
        pos.set([cx, cy, 0], (i * 4 + k) * 3); ctr.set([_bbW.x, _bbW.y, _bbW.z], (i * 4 + k) * 3); uv.set([u, v], (i * 4 + k) * 2);
      });
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      sp.parent.remove(sp);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('bbCenter', new THREE.BufferAttribute(ctr, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ map: sm.map, color: sm.color, opacity: sm.opacity, transparent: true,
      blending: sm.blending, depthWrite: false, depthTest: sm.depthTest, fog: false, toneMapped: sm.toneMapped });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute vec3 bbCenter;\n' + sh.vertexShader.replace('#include <project_vertex>',
        'vec4 mvPosition = modelViewMatrix * vec4( bbCenter, 1.0 );\nmvPosition.xy += position.xy;\ngl_Position = projectionMatrix * mvPosition;');
    };
    mat.customProgramCacheKey = () => 'vrcm-billboard';
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;   // (the lights are all round the stadium: one batch, always drawn)
    mesh.renderOrder = list[0].renderOrder;
    group.add(mesh);
  }
}

// ============================================================
// MEDICAL ROOM (0.8) — at your club's training centre. A physio and a treatment table, an ice
// bath, an exercise bike and a big FITNESS BOARD (your fitness, injuries, today's sessions).
// The window looks out on the training pitches. main.js does the sessions (see medStep).
// ============================================================
function medicalRoom(scene, ctx, venue) {
  const g = ctx.group, R = venue.medical, hx = 6, hz = 4.5, H = 3.4;
  const [c1, c2] = R.colours;
  scene.background = new THREE.Color(0x05070d);
  scene.fog = new THREE.Fog(0x05070d, 60, 120);
  g.add(new THREE.HemisphereLight(0xf4fbff, 0x404452, 1.3));
  const key = new THREE.DirectionalLight(0xffffff, 1.05); key.position.set(-2, 10, 5); g.add(key);
  const mat = (color, rough = 0.7, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const tex = (c) => { const t = canvasTex(c); t.anisotropy = 8; return t; };
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, g: c.getContext('2d') }; };
  const plane = (w, h, m, x, y, z, ry = 0) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.rotation.y = ry; g.add(p); return p; };
  const box = (w, h, d, m, x, y, z, parent = g) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); parent.add(b); return b; };
  const cyl = (rt, rb, h, m, x, y, z, seg = 16, parent = g) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); c.position.set(x, y, z); parent.add(c); return c; };
  const sign = (title, sub, col, w = 1.5) => {   // a sign plate: big word + a short line
    const { c, g: q } = cv(512, 176);
    q.fillStyle = '#0f172a'; q.fillRect(0, 0, 512, 176);
    q.fillStyle = col; q.fillRect(0, 0, 512, 14);
    q.fillStyle = '#ffffff'; q.font = '900 66px sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(title, 256, 70, 480);
    q.fillStyle = col; q.font = '800 34px sans-serif'; q.fillText(sub, 256, 136, 480);
    return new THREE.Mesh(new THREE.PlaneGeometry(w, w * 176 / 512), new THREE.MeshBasicMaterial({ map: canvasTex(c) }));
  };
  const steel = mat(0xc7ccd4, 0.32, 0.75), white = mat(0xf8fafc, 0.55), dark = mat(0x1f2937, 0.6), black = mat(0x0b0f17, 0.5);

  // ---- floor: light sports vinyl, the club badge in the middle ----
  {
    const S = 64, PW = hx * 2 * S, PH = hz * 2 * S, { c, g: q } = cv(PW, PH);
    q.fillStyle = '#c9d1db'; q.fillRect(0, 0, PW, PH);
    for (let i = 0; i < 9000; i++) { q.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)'; q.fillRect(Math.random() * PW, Math.random() * PH, 3, 3); }
    q.strokeStyle = 'rgba(0,0,0,0.06)'; q.lineWidth = 2;
    for (let x = 0; x < PW; x += 1.0 * S) { q.beginPath(); q.moveTo(x, 0); q.lineTo(x, PH); q.stroke(); }
    const cx = PW / 2, cy = PH / 2 + 0.6 * S, rr = 1.05 * S;
    q.fillStyle = c1; q.beginPath(); q.arc(cx, cy, rr, 0, Math.PI * 2); q.fill();
    q.strokeStyle = c2; q.lineWidth = 0.07 * S; q.beginPath(); q.arc(cx, cy, rr - 0.09 * S, 0, Math.PI * 2); q.stroke();
    q.drawImage(R.badge, cx - 0.75 * S, cy - 0.75 * S, 1.5 * S, 1.5 * S);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(hx * 2, hz * 2), new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.6 }));
    fl.rotation.x = -Math.PI / 2; g.add(fl);
  }
  // ---- ceiling + light panels ----
  { const ce = plane(hx * 2, hz * 2, new THREE.MeshBasicMaterial({ color: 0xb4b8bf }), 0, H, 0); ce.rotation.x = Math.PI / 2;
    const lamp = new THREE.MeshBasicMaterial({ color: 0xf5fbff });
    for (const x of [-3.5, 0, 3.5]) for (const z of [-2, 2]) box(1.6, 0.04, 0.6, lamp, x, H - 0.03, z); }
  // ---- walls: clean white, the club colour along the bottom ----
  const wallTex = (w, label) => {
    const S = 96, PW = w * S, PH = H * S, { c, g: q } = cv(PW, PH);
    q.fillStyle = '#e9eef3'; q.fillRect(0, 0, PW, PH);
    for (let y = 0; y < PH; y += 0.6 * S) { q.fillStyle = 'rgba(0,0,0,0.035)'; q.fillRect(0, y, PW, 2); }
    q.fillStyle = c1; q.fillRect(0, PH - 0.9 * S, PW, 0.9 * S);
    q.fillStyle = c2; q.fillRect(0, PH - 1.02 * S, PW, 0.1 * S);
    if (label) { q.fillStyle = '#0f172a'; q.font = `900 ${0.34 * S}px sans-serif`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(label, PW / 2, 0.36 * S, PW - 40); }
    return new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.85 });
  };
  plane(hx * 2, H, wallTex(hx * 2, `${R.clubName.toUpperCase()} · TRAINING CENTRE`), 0, H / 2, -hz);
  plane(hx * 2, H, wallTex(hx * 2, ''), 0, H / 2, hz, Math.PI);
  plane(hz * 2, H, wallTex(hz * 2, ''), -hx, H / 2, 0, Math.PI / 2);
  plane(hz * 2, H, wallTex(hz * 2, 'RECOVER · REST · RETURN'), hx, H / 2, 0, -Math.PI / 2);

  // ---- the FITNESS BOARD (north wall) — main.js draws on it ----
  const bc = cv(1280, 720);
  const boardTex = tex(bc.c);
  const board = plane(3.8, 3.8 * 720 / 1280, new THREE.MeshBasicMaterial({ map: boardTex }), 0, 1.72, -hz + 0.05);
  box(3.94, 3.8 * 720 / 1280 + 0.14, 0.05, black, 0, 1.72, -hz + 0.02);
  void board;

  // ---- PHYSIO: treatment table by the west wall ----
  const PT = { x: -4.15, z: -1.5 };
  {
    const pad = mat(0x1e3a8a, 0.55);
    box(0.72, 0.12, 1.95, pad, PT.x, 0.72, PT.z);                     // the padded top
    box(0.6, 0.012, 1.5, white, PT.x, 0.785, PT.z + 0.12);              // paper roll over it
    box(0.5, 0.09, 0.34, mat(0xf1f5f9, 0.8), PT.x, 0.82, PT.z - 0.72);  // pillow
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.025, 0.025, 0.66, steel, PT.x + sx * 0.28, 0.33, PT.z + sz * 0.82, 10);
    box(0.62, 0.03, 1.7, steel, PT.x, 0.2, PT.z);                       // shelf underneath
    for (let i = 0; i < 3; i++) box(0.4, 0.06, 0.28, mat([0xffffff, 0x60a5fa, 0xf1f5f9][i], 0.9), PT.x, 0.25 + i * 0.065, PT.z + 0.4);   // folded towels
    // the trolley: tape, spray, scissors
    const tx = PT.x + 0.15, tz = PT.z + 1.45;
    box(0.55, 0.03, 0.4, steel, tx, 0.82, tz); box(0.55, 0.03, 0.4, steel, tx, 0.42, tz);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.015, 0.015, 0.82, steel, tx + sx * 0.25, 0.41, tz + sz * 0.17, 8);
    [0xffffff, 0x2563eb, 0xef4444, 0x111827].forEach((col, i) => { const t = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.022, 8, 16), mat(col, 0.7)); t.rotation.x = Math.PI / 2; t.position.set(tx - 0.18 + i * 0.12, 0.855, tz - 0.08); g.add(t); });
    cyl(0.03, 0.03, 0.2, mat(0x16a34a, 0.4), tx + 0.12, 0.94, tz + 0.1, 10); cyl(0.012, 0.012, 0.05, black, tx + 0.12, 1.06, tz + 0.1, 8);
    const sg = sign('PHYSIO', 'Heals injuries faster', '#60a5fa'); sg.position.set(-hx + 0.03, 2.5, PT.z + 1.35); sg.rotation.y = Math.PI / 2; g.add(sg);
  }
  // ---- ICE BATH (north-east) ----
  const IB = { x: 3.95, z: -1.75, r: 0.85 };
  let water;
  {
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(IB.r, IB.r, 0.74, 40, 1, true), steel); outer.position.set(IB.x, 0.37, IB.z); g.add(outer);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(IB.r - 0.04, IB.r - 0.04, 0.72, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.3, side: THREE.BackSide })); inner.position.set(IB.x, 0.38, IB.z); g.add(inner);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(IB.r - 0.02, 0.04, 8, 40), mat(0x94a3b8, 0.3, 0.8)); rim.rotation.x = Math.PI / 2; rim.position.set(IB.x, 0.74, IB.z); g.add(rim);
    water = new THREE.Mesh(new THREE.CircleGeometry(IB.r - 0.04, 40), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.82 }));
    water.rotation.x = -Math.PI / 2; water.position.set(IB.x, 0.6, IB.z); g.add(water);
    const ice = new THREE.MeshStandardMaterial({ color: 0xf0f9ff, roughness: 0.12, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4, rr = 0.15 + ((i * 37) % 10) / 16, cube = box(0.09, 0.06, 0.09, ice, IB.x + Math.cos(a) * rr * (IB.r - 0.2), 0.61, IB.z + Math.sin(a) * rr * (IB.r - 0.2));
      cube.rotation.set(i * 0.3, i * 0.7, i * 0.2);
    }
    box(0.7, 0.3, 0.42, mat(0x64748b, 0.6), IB.x - 1.05, 0.15, IB.z + 0.25);   // the step
    // a thermometer sign
    const { c, g: q } = cv(256, 128); q.fillStyle = '#0ea5e9'; q.fillRect(0, 0, 256, 128); q.fillStyle = '#fff'; q.font = '900 70px sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('6°C', 128, 68);
    const th = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.22), new THREE.MeshBasicMaterial({ map: canvasTex(c) })); th.position.set(hx - 0.03, 1.35, IB.z + 0.9); th.rotation.y = -Math.PI / 2; g.add(th);
    const sg = sign('ICE BATH', '+12% fitness', '#38bdf8'); sg.position.set(hx - 0.03, 2.5, IB.z); sg.rotation.y = -Math.PI / 2; g.add(sg);
  }
  // ---- EXERCISE BIKE (south-east), facing north ----
  const BK = { x: 4.15, z: 1.95 };
  const crank = new THREE.Group(), wheel = new THREE.Group();
  {
    const frame = mat(0x111827, 0.4, 0.5), accent = new THREE.MeshStandardMaterial({ color: c1, roughness: 0.45, metalness: 0.3 });
    box(0.5, 0.06, 0.08, frame, BK.x, 0.03, BK.z - 0.55); box(0.5, 0.06, 0.08, frame, BK.x, 0.03, BK.z + 0.5);   // feet
    box(0.08, 0.06, 1.1, frame, BK.x, 0.07, BK.z);
    const down = box(0.09, 0.95, 0.09, accent, BK.x, 0.5, BK.z - 0.18); down.rotation.x = -0.35;               // down tube to the handlebars
    const post = box(0.07, 0.78, 0.07, frame, BK.x, 0.5, BK.z + 0.25); post.rotation.x = 0.2;                  // seat post
    box(0.26, 0.07, 0.34, black, BK.x, 0.92, BK.z + 0.33);                                                       // saddle
    box(0.5, 0.04, 0.05, frame, BK.x, 1.12, BK.z - 0.42);                                                       // handlebars
    for (const sx of [-1, 1]) box(0.05, 0.04, 0.16, black, BK.x + sx * 0.24, 1.12, BK.z - 0.36);
    // the console
    const { c, g: q } = cv(256, 160); q.fillStyle = '#0b1220'; q.fillRect(0, 0, 256, 160); q.fillStyle = '#22c55e'; q.font = '900 46px monospace'; q.textAlign = 'center'; q.fillText('RPM 90', 128, 70); q.fillStyle = '#60a5fa'; q.font = '700 30px monospace'; q.fillText('LEVEL 6', 128, 125);
    const con = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.15), new THREE.MeshBasicMaterial({ map: canvasTex(c) })); con.position.set(BK.x, 1.2, BK.z - 0.47); con.rotation.x = -0.6; con.rotation.y = Math.PI; g.add(con);
    box(0.26, 0.17, 0.03, frame, BK.x, 1.2, BK.z - 0.49).rotation.x = -0.6;
    // flywheel at the front (spins) + its cover
    wheel.position.set(BK.x, 0.42, BK.z - 0.42); g.add(wheel);
    const fw = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 28), mat(0x9ca3af, 0.3, 0.85)); fw.rotation.z = Math.PI / 2; wheel.add(fw);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.06), accent); wheel.add(spoke);
    // the crank + pedals (they turn when you ride)
    crank.position.set(BK.x, 0.36, BK.z); g.add(crank);
    cyl(0.07, 0.07, 0.22, frame, 0, 0, 0, 16, crank).rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) {
      const arm = box(0.03, 0.34, 0.04, steel, s * 0.13, s * 0.15, 0, crank);
      void arm;
      box(0.12, 0.03, 0.09, black, s * 0.19, s * 0.3, 0, crank);
    }
    const sg = sign('BIKE', '+8% fitness', '#f97316'); sg.position.set(hx - 0.03, 2.5, BK.z); sg.rotation.y = -Math.PI / 2; g.add(sg);
  }
  // ---- the window: the TRAINING PITCHES outside (south wall) ----
  {
    const W2 = 4.6, Hh = 1.5, { c, g: q } = cv(1200, 392);
    const sky = q.createLinearGradient(0, 0, 0, 200); sky.addColorStop(0, '#7cb4ec'); sky.addColorStop(1, '#d6e9fb'); q.fillStyle = sky; q.fillRect(0, 0, 1200, 392);
    q.fillStyle = 'rgba(255,255,255,0.8)'; for (const [x, y, r] of [[200, 50, 34], [240, 44, 40], [280, 56, 28], [820, 70, 30], [860, 60, 38], [905, 72, 26]]) { q.beginPath(); q.arc(x, y, r, 0, Math.PI * 2); q.fill(); }
    q.fillStyle = '#2f5d32'; for (let x = 0; x < 1200; x += 26) { q.beginPath(); q.arc(x, 168 + Math.sin(x) * 6, 30 + (x % 7) * 2, 0, Math.PI * 2); q.fill(); }   // trees
    q.fillStyle = '#4a8a3f'; q.fillRect(0, 168, 1200, 224);
    // two pitches with stripes, lines, goals, cones and players training
    for (const [x0, x1] of [[40, 560], [640, 1160]]) {
      for (let i = 0; i < 8; i++) { q.fillStyle = i % 2 ? '#3f8f3a' : '#4d9e46'; const a = 186 + i * 25; q.fillRect(x0 - i * 6, a, (x1 - x0) + i * 12, 25); }
      q.strokeStyle = 'rgba(255,255,255,0.85)'; q.lineWidth = 3;
      q.beginPath(); q.moveTo(x0, 186); q.lineTo(x1, 186); q.lineTo(x1 + 48, 386); q.lineTo(x0 - 48, 386); q.closePath(); q.stroke();
      const mx = (x0 + x1) / 2; q.beginPath(); q.moveTo(mx, 186); q.lineTo(mx, 386); q.stroke();
      q.beginPath(); q.ellipse(mx, 286, 50, 22, 0, 0, Math.PI * 2); q.stroke();
      for (const gx of [x0 - 14, x1 + 14]) { q.strokeStyle = '#fff'; q.lineWidth = 4; q.strokeRect(gx - 10, 250, 20, 50); }
      for (let k = 0; k < 7; k++) { q.fillStyle = '#f97316'; const cx = x0 + 60 + k * 55, cy = 340 - (k % 2) * 40; q.beginPath(); q.moveTo(cx, cy - 12); q.lineTo(cx + 7, cy); q.lineTo(cx - 7, cy); q.fill(); }
      for (let k = 0; k < 6; k++) { const px = x0 + 90 + ((k * 83) % (x1 - x0 - 140)), py = 230 + ((k * 47) % 110); q.fillStyle = k % 3 ? c1 : '#facc15'; q.fillRect(px - 5, py - 18, 10, 18); q.fillStyle = '#e0b48c'; q.beginPath(); q.arc(px, py - 23, 5, 0, Math.PI * 2); q.fill(); }
    }
    const win = plane(W2, Hh, new THREE.MeshBasicMaterial({ map: tex(c) }), -0.6, 1.75, hz - 0.03, Math.PI);
    void win;
    const fr = mat(0x334155, 0.4, 0.5);
    box(W2 + 0.16, 0.08, 0.1, fr, -0.6, 1.75 + Hh / 2, hz - 0.05); box(W2 + 0.16, 0.12, 0.22, fr, -0.6, 1.75 - Hh / 2, hz - 0.1);
    for (const x of [-0.6 - W2 / 2, -0.6 - W2 / 6, -0.6 + W2 / 6, -0.6 + W2 / 2]) box(0.07, Hh, 0.1, fr, x, 1.75, hz - 0.05);
    const s2 = sign('TRAINING PITCHES', `${R.clubName} training centre`, '#86efac', 1.7); s2.position.set(-0.6, 2.86, hz - 0.03); s2.rotation.y = Math.PI; g.add(s2);
    // gym balls + foam rollers under the window
    [[c1, -2.3], ['#60a5fa', -1.55], ['#a3e635', 0.9]].forEach(([col, x]) => { const b = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 16), mat(col, 0.45)); b.position.set(x, 0.32, hz - 0.45); g.add(b); });
    for (let i = 0; i < 4; i++) { const r = cyl(0.075, 0.075, 0.6, mat([0x111827, 0x2563eb, 0x111827, 0xf97316][i], 0.8), 0.0 + i * 0.17, 0.075, hz - 0.5); r.rotation.x = Math.PI / 2; }
  }
  // ---- a medicine cabinet (north-west) and a water cooler (north-east) ----
  {
    box(1.1, 1.2, 0.32, white, -hx + 0.9, 1.6, -hz + 0.18);
    const { c, g: q } = cv(128, 128); q.fillStyle = '#16a34a'; q.fillRect(44, 14, 40, 100); q.fillRect(14, 44, 100, 40);
    plane(0.32, 0.32, new THREE.MeshBasicMaterial({ map: canvasTex(c), transparent: true }), -hx + 0.9, 1.75, -hz + 0.345);
    box(1.04, 0.015, 0.02, dark, -hx + 0.9, 1.6, -hz + 0.345);
    cyl(0.17, 0.17, 0.9, white, hx - 0.6, 0.45, -hz + 0.4, 20);
    cyl(0.15, 0.15, 0.38, new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.1, transparent: true, opacity: 0.7 }), hx - 0.6, 1.1, -hz + 0.4, 20);
  }
  // ---- the door (west wall, south end): back to your career ----
  const DZ = 2.7;
  {
    const frame = mat(0x111827, 0.4, 0.5);
    box(0.12, 2.5, 0.2, frame, -hx + 0.06, 1.25, DZ - 0.8); box(0.12, 2.5, 0.2, frame, -hx + 0.06, 1.25, DZ + 0.8); box(0.12, 0.14, 1.72, frame, -hx + 0.06, 2.5, DZ);
    const { c, g: q } = cv(256, 512);
    const gr = q.createRadialGradient(128, 300, 10, 128, 300, 320); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#dbeafe'); gr.addColorStop(1, '#64748b');
    q.fillStyle = gr; q.fillRect(0, 0, 256, 512);
    plane(1.5, 2.44, new THREE.MeshBasicMaterial({ map: canvasTex(c) }), -hx + 0.02, 1.22, DZ, Math.PI / 2);
    const s = cv(512, 128);
    s.g.fillStyle = '#2563eb'; s.g.fillRect(0, 0, 512, 128);
    s.g.fillStyle = '#ffffff'; s.g.font = '900 58px sans-serif'; s.g.textAlign = 'center'; s.g.textBaseline = 'middle'; s.g.fillText('EXIT · CAREER', 256, 68, 490);
    plane(1.7, 0.42, new THREE.MeshBasicMaterial({ map: canvasTex(s.c) }), -hx + 0.05, 2.9, DZ, Math.PI / 2);
  }
  // ---- glowing rings on the floor where you stand for each session (main.js colours them) ----
  const ringAt = (x, z) => { const r = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.46, 40), new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.85 })); r.rotation.x = -Math.PI / 2; r.position.set(x, 0.012, z); g.add(r); return r; };
  const stations = [
    { id: 'physio', x: PT.x + 1.05, z: PT.z, face: Math.PI / 2, ring: null },   // stand by the table, the physio across from you
    { id: 'ice', x: IB.x - 1.25, z: IB.z + 1.0, face: -Math.PI / 2, ring: null, into: { x: IB.x, z: IB.z, y: -0.42 } },
    { id: 'bike', x: BK.x - 1.15, z: BK.z, face: -Math.PI / 2, ring: null, into: { x: BK.x, z: BK.z + 0.32, y: 0 } },
  ];
  for (const st of stations) st.ring = ringAt(st.x, st.z);
  ctx.med = { board: { canvas: bc.c, tex: boardTex }, stations, physioAt: { x: PT.x - 0.62, z: PT.z + 0.15 }, table: PT, crank, wheel, water };
  ctx.arena = { id: 'medical', hx: hx - 0.06, hz: hz - 0.3, gw: 0, gh: 0, gd: 0.3, top: H - 1.5 };
  ctx.walls = { x: hx - 0.3, z: hz - 0.3, h: H };
  ctx.door = { x: -hx + 1.0, z: DZ, w: 0.8 };   // walk in here = back to the career screen
  ctx.outOfPlay = false;
  ctx.crowd = 0;
  ctx.exposure = 1.0;
  ctx.ballLights = [{ pos: new THREE.Vector3(0, H - 0.1, 0) }];
}


// ---------- (4.0) THE MANAGER'S OFFICE (manager career: contract talks) ----------
// A wooden desk with your laptop and a name plate, the club badge on the wall behind you, a big window
// looking out over the stadium, a trophy cabinet (your trophies) and a sofa. The player comes in
// through the door, sits in the chair across the desk, and you talk about his contract.
function officeRoom(scene, ctx, venue) {
  const g = ctx.group, O = venue.office, hx = 4.2, hz = 3.6, H = 3.1;
  const [c1, c2] = O.colours;
  scene.background = new THREE.Color(0x05070d);
  scene.fog = new THREE.Fog(0x05070d, 60, 120);
  g.add(new THREE.HemisphereLight(0xfff8ee, 0x3b3226, 1.25));
  const key = new THREE.DirectionalLight(0xfff3dd, 1.1); key.position.set(3, 5, 1); g.add(key);
  const props = new THREE.Group(); g.add(props); g.userData.scenery = props;
  const mat = (color, rough = 0.7, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, g: c.getContext('2d') }; };
  const box = (w, h, d, m, x, y, z, parent = props) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); parent.add(b); return b; };
  const plane = (w, h, m, x, y, z, ry = 0, parent = props) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.rotation.y = ry; parent.add(p); return p; };
  const cyl = (rt, rb, h, m, x, y, z, seg = 16, parent = props) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); c.position.set(x, y, z); parent.add(c); return c; };
  // floor: warm wooden boards + a club-colour rug under the desk
  {
    const { c, g: q } = cv(512, 512);
    for (let i = 0; i < 16; i++) { q.fillStyle = ['#7c4a24', '#8a552b', '#6f4220', '#80502a'][i % 4]; q.fillRect(0, i * 32, 512, 32); q.fillStyle = 'rgba(0,0,0,0.25)'; q.fillRect(0, i * 32 + 31, 512, 1); q.fillRect(((i * 197) % 512), i * 32, 2, 32); }
    for (let i = 0; i < 1800; i++) { q.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)'; q.fillRect(Math.random() * 512, Math.random() * 512, 6, 1); }
    const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.5, 2.5);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(hx * 2, hz * 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })); f.rotation.x = -Math.PI / 2; props.add(f);
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.0), mat(c1, 0.95)); rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.004, -0.9); props.add(rug);
    const rug2 = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 2.7), mat(c2 === '#ffffff' || c2 === '#fff' ? 0x1f2937 : c2, 0.95)); rug2.rotation.x = -Math.PI / 2; rug2.position.set(0, 0.006, -0.9); props.add(rug2);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(hx * 2, hz * 2), mat(0xf1f0ec, 0.9)); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; props.add(ceil);
    const lamp = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    for (const [x, z] of [[-1.6, -1.2], [1.6, -1.2], [-1.6, 1.6], [1.6, 1.6]]) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.28, 24), lamp); l.rotation.x = Math.PI / 2; l.position.set(x, H - 0.01, z); props.add(l); }
  }
  // walls: cream with a dark wooden lower half and a club-colour line
  {
    const wall = mat(0xe9e4da, 0.9), wood = mat(0x4a2e18, 0.6), stripe = mat(c1, 0.5);
    plane(hx * 2, H, wall, 0, H / 2, hz, Math.PI); plane(hx * 2, H, wall, 0, H / 2, -hz);
    plane(hz * 2, H, wall, -hx, H / 2, 0, Math.PI / 2); plane(hz * 2, H, wall, hx, H / 2, 0, -Math.PI / 2);
    box(hx * 2, 1.0, 0.04, wood, 0, 0.5, -hz + 0.02); box(hx * 2, 1.0, 0.04, wood, 0, 0.5, hz - 0.02);
    box(0.04, 1.0, hz * 2, wood, -hx + 0.02, 0.5, 0); box(0.04, 1.0, hz * 2, wood, hx - 0.02, 0.5, 0);
    box(hx * 2, 0.06, 0.05, stripe, 0, 1.03, -hz + 0.03); box(hx * 2, 0.06, 0.05, stripe, 0, 1.03, hz - 0.03);
    box(0.05, 0.06, hz * 2, stripe, -hx + 0.03, 1.03, 0); box(0.05, 0.06, hz * 2, stripe, hx - 0.03, 1.03, 0);
  }
  // behind you: the club badge, the club name and "MANAGER"
  {
    plane(1.3, 1.3, new THREE.MeshBasicMaterial({ map: canvasTex(O.badge), transparent: true }), 0, 2.05, -hz + 0.05);
    const { c, g: q } = cv(1024, 200); q.clearRect(0, 0, 1024, 200);
    q.fillStyle = '#1f2937'; q.font = '900 84px sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(O.clubName.toUpperCase(), 512, 70, 1000);
    q.fillStyle = c1; q.font = '800 52px sans-serif'; q.fillText('MANAGER\u2019S OFFICE', 512, 160);
    plane(3.0, 0.58, new THREE.MeshBasicMaterial({ map: canvasTex(c), transparent: true }), 0, 1.25, -hz + 0.05);
  }
  // the DESK (between you and the player): wooden top, front panel, laptop, name plate, papers, a mug
  const dz = -1.15, dh = 0.76;
  {
    const top = mat(0x5b3a1f, 0.45), side = mat(0x3f2814, 0.6);
    box(2.2, 0.06, 0.95, top, 0, dh, dz);
    box(2.1, dh - 0.06, 0.04, side, 0, (dh - 0.06) / 2, dz + 0.42);
    for (const sx of [-1, 1]) box(0.06, dh - 0.03, 0.88, side, sx * 1.05, (dh - 0.03) / 2, dz);
    // laptop (open, facing you)
    const grey = mat(0x9ca3af, 0.35, 0.6);
    box(0.42, 0.018, 0.29, grey, 0.35, dh + 0.04, dz - 0.12);
    const scr = cv(256, 160); scr.g.fillStyle = '#0b1220'; scr.g.fillRect(0, 0, 256, 160); scr.g.fillStyle = c1; scr.g.fillRect(0, 0, 256, 26);
    scr.g.fillStyle = '#e5e7eb'; scr.g.font = '700 18px sans-serif'; scr.g.fillText('SQUAD · CONTRACTS', 12, 19);
    for (let i = 0; i < 6; i++) { scr.g.fillStyle = i % 2 ? '#1e293b' : '#111827'; scr.g.fillRect(8, 34 + i * 20, 240, 18); scr.g.fillStyle = '#93c5fd'; scr.g.fillRect(14, 39 + i * 20, 60 + (i * 37) % 90, 7); scr.g.fillStyle = '#facc15'; scr.g.fillRect(210, 39 + i * 20, 28, 7); }
    const lid = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.26), new THREE.MeshBasicMaterial({ map: canvasTex(scr.c) }));
    lid.position.set(0.35, dh + 0.17, dz - 0.27); lid.rotation.set(-0.25, Math.PI, 0); props.add(lid);
    box(0.42, 0.28, 0.012, grey, 0.35, dh + 0.17, dz - 0.285).rotation.x = 0.25;
    // name plate (facing the player): your name
    const { c: nc, g: n } = cv(512, 128); n.fillStyle = '#facc15'; n.fillRect(0, 0, 512, 128); n.fillStyle = '#1f2937'; n.font = '900 58px sans-serif'; n.textAlign = 'center'; n.textBaseline = 'middle'; n.fillText(O.you, 256, 52, 480);
    n.font = '700 30px sans-serif'; n.fillText('MANAGER', 256, 104);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.1), new THREE.MeshBasicMaterial({ map: canvasTex(nc) }));
    plate.position.set(-0.45, dh + 0.07, dz + 0.3); plate.rotation.x = -0.35; props.add(plate);
    box(0.4, 0.1, 0.02, mat(0x1f2937, 0.4), -0.45, dh + 0.065, dz + 0.285).rotation.x = -0.35;
    // the CONTRACT on the desk (in front of the player's chair) + a pen
    const { c: pc, g: pq } = cv(256, 340); pq.fillStyle = '#fafafa'; pq.fillRect(0, 0, 256, 340); pq.fillStyle = '#111827'; pq.font = '800 26px serif'; pq.textAlign = 'center'; pq.fillText('CONTRACT', 128, 40);
    pq.fillStyle = '#9ca3af'; for (let i = 0; i < 11; i++) pq.fillRect(24, 64 + i * 20, 160 + (i * 29) % 50, 4);
    pq.fillStyle = c1; pq.fillRect(24, 300, 110, 3); pq.fillStyle = '#111827'; pq.font = '600 14px sans-serif'; pq.textAlign = 'left'; pq.fillText('signed', 24, 322);
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.28), new THREE.MeshStandardMaterial({ map: canvasTex(pc), roughness: 0.9 }));
    paper.rotation.x = -Math.PI / 2; paper.rotation.z = 0.15; paper.position.set(-0.1, dh + 0.032, dz + 0.12); props.add(paper);
    const pen = cyl(0.006, 0.006, 0.15, mat(0x111827, 0.3, 0.4), 0.08, dh + 0.04, dz + 0.12, 8); pen.rotation.z = Math.PI / 2; pen.rotation.y = 0.5;
    // a mug in club colours
    cyl(0.04, 0.035, 0.1, mat(c1, 0.4), -0.85, dh + 0.08, dz - 0.15, 16);
  }
  // YOUR chair (behind the desk) and the PLAYER'S chair (across the desk)
  const chairAt = (x, z, faceZ, colour) => {
    const m = mat(colour, 0.55), legs = mat(0x111827, 0.4, 0.5);
    box(0.55, 0.08, 0.52, m, x, 0.47, z);
    box(0.55, 0.62, 0.08, m, x, 0.84, z - faceZ * 0.24);
    for (const sx of [-1, 1]) box(0.06, 0.06, 0.4, m, x + sx * 0.28, 0.66, z - faceZ * 0.02);
    cyl(0.03, 0.03, 0.4, legs, x, 0.24, z, 8);
    for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; box(0.3, 0.03, 0.04, legs, x + Math.cos(a) * 0.15, 0.04, z + Math.sin(a) * 0.15).rotation.y = -a; }
  };
  chairAt(0, -2.05, 1, 0x111827);
  chairAt(0, -0.1, -1, 0x7c2d12);
  // the big WINDOW (right wall): the stadium outside, lit up
  {
    const W2 = 3.4, Hh = 1.5, { c, g: q } = cv(1024, 452);
    const sky = q.createLinearGradient(0, 0, 0, 220); sky.addColorStop(0, '#0b1a3a'); sky.addColorStop(1, '#3b5b9a'); q.fillStyle = sky; q.fillRect(0, 0, 1024, 452);
    q.fillStyle = '#1f2937'; q.beginPath(); q.moveTo(0, 300); q.lineTo(120, 150); q.lineTo(900, 150); q.lineTo(1024, 300); q.lineTo(1024, 452); q.lineTo(0, 452); q.fill();
    for (let i = 0; i < 700; i++) { q.fillStyle = ['#e5e7eb', c1, '#9ca3af', '#f8fafc'][i % 4]; q.fillRect(130 + Math.random() * 760, 160 + Math.random() * 90, 3, 3); }
    q.fillStyle = '#2f8a3c'; q.beginPath(); q.moveTo(70, 452); q.lineTo(220, 270); q.lineTo(800, 270); q.lineTo(954, 452); q.fill();
    q.strokeStyle = 'rgba(255,255,255,0.8)'; q.lineWidth = 3; q.beginPath(); q.moveTo(220, 270); q.lineTo(800, 270); q.lineTo(954, 452); q.moveTo(220, 270); q.lineTo(70, 452); q.moveTo(512, 270); q.lineTo(512, 452); q.stroke();
    for (const x of [140, 884]) { q.fillStyle = '#9ca3af'; q.fillRect(x - 3, 40, 6, 120); q.fillStyle = '#fffbe6'; q.fillRect(x - 26, 28, 52, 18); }
    const win = plane(W2, Hh, new THREE.MeshBasicMaterial({ map: canvasTex(c) }), hx - 0.03, 1.8, -0.6, -Math.PI / 2);
    void win;
    const fr = mat(0x1f2937, 0.4, 0.5);
    box(0.1, 0.08, W2 + 0.12, fr, hx - 0.05, 1.8 + Hh / 2, -0.6); box(0.2, 0.1, W2 + 0.12, fr, hx - 0.1, 1.8 - Hh / 2, -0.6);
    for (const z of [-0.6 - W2 / 2, -0.6, -0.6 + W2 / 2]) box(0.1, Hh, 0.07, fr, hx - 0.05, 1.8, z);
  }
  // the TROPHY CABINET (left wall): glass shelves with your trophies (gold cups)
  {
    const wood = mat(0x3f2814, 0.6), glass = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.05, transparent: true, opacity: 0.18 });
    const gold = mat(0xfacc15, 0.25, 0.9), cx = -hx + 0.3, cz = -0.9;
    box(0.5, 2.2, 1.9, wood, cx, 1.1, cz); box(0.02, 1.9, 1.75, glass, cx + 0.26, 1.2, cz);
    for (const y of [0.55, 1.1, 1.65]) box(0.42, 0.03, 1.75, mat(0xe5e7eb, 0.2), cx + 0.02, y, cz);
    const n = Math.min(9, O.trophies || 0);
    for (let i = 0; i < n; i++) {
      const y = [0.57, 1.12, 1.67][Math.floor(i / 3)], z = cz - 0.55 + (i % 3) * 0.55;
      cyl(0.05, 0.07, 0.04, gold, cx + 0.02, y + 0.02, z, 12); cyl(0.015, 0.015, 0.1, gold, cx + 0.02, y + 0.09, z, 8);
      const cup = cyl(0.09, 0.04, 0.14, gold, cx + 0.02, y + 0.21, z, 16); void cup;
      for (const s2 of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 6, 12, Math.PI), gold); h.position.set(cx + 0.02, y + 0.22, z + s2 * 0.1); h.rotation.set(0, Math.PI / 2, s2 * Math.PI / 2); props.add(h); }
    }
    if (!n) { const { c, g: q } = cv(256, 64); q.fillStyle = '#9ca3af'; q.font = '700 26px sans-serif'; q.textAlign = 'center'; q.fillText('Your trophies go here', 128, 40); plane(0.9, 0.22, new THREE.MeshBasicMaterial({ map: canvasTex(c), transparent: true }), cx + 0.28, 1.35, cz, Math.PI / 2); }
  }
  // a SOFA and a plant by the door side, a TV on the wall facing you
  {
    const sofa = mat(0x334155, 0.85);
    box(1.8, 0.42, 0.75, sofa, -2.2, 0.21, 2.95); box(1.8, 0.55, 0.18, sofa, -2.2, 0.62, 3.25);
    for (const sx of [-1, 1]) box(0.18, 0.6, 0.75, sofa, -2.2 + sx * 0.9, 0.3, 2.95);
    cyl(0.2, 0.16, 0.42, mat(0xf5f5f4, 0.6), 3.6, 0.21, 3.1, 16);
    for (let i = 0; i < 9; i++) { const lf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mat(0x2f7d32, 0.8)); lf.position.set(3.6 + Math.cos(i * 2.1) * 0.15, 0.55 + (i % 3) * 0.16, 3.1 + Math.sin(i * 2.1) * 0.15); lf.scale.set(1, 1.5, 0.6); props.add(lf); }
    const { c, g: q } = cv(512, 288); q.fillStyle = '#0b1220'; q.fillRect(0, 0, 512, 288); q.drawImage(O.badge, 186, 40, 140, 140);
    q.fillStyle = '#e5e7eb'; q.font = '900 34px sans-serif'; q.textAlign = 'center'; q.fillText(O.clubName.toUpperCase(), 256, 225, 480); q.fillStyle = c1; q.fillRect(0, 270, 512, 18);
    plane(1.5, 0.85, new THREE.MeshBasicMaterial({ map: canvasTex(c) }), -0.4, 1.95, hz - 0.04, Math.PI);
    box(1.58, 0.92, 0.04, mat(0x111827, 0.3, 0.3), -0.4, 1.95, hz - 0.01);
  }
  // the DOOR (wall facing you, on the right): the player comes in here
  const DX = 2.3;
  {
    const frame = mat(0x3f2814, 0.5), door = mat(0x6b4423, 0.55);
    box(1.0, 2.2, 0.06, door, DX, 1.1, hz - 0.04);
    box(0.08, 2.3, 0.1, frame, DX - 0.54, 1.15, hz - 0.05); box(0.08, 2.3, 0.1, frame, DX + 0.54, 1.15, hz - 0.05); box(1.16, 0.08, 0.1, frame, DX, 2.3, hz - 0.05);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), mat(0xfacc15, 0.25, 0.9)); knob.position.set(DX - 0.36, 1.0, hz - 0.1); props.add(knob);
  }
  ctx.office = { you: { x: 0, z: -2.0 }, chair: { x: 0, z: -0.1 }, door: { x: DX, z: hz - 0.5 }, desk: { z: dz, h: dh } };
  ctx.arena = { id: 'office', hx: hx - 0.06, hz: hz - 0.3, gw: 0, gh: 0, gd: 0.3, top: H - 1.5 };
  ctx.walls = { x: hx - 0.3, z: hz - 0.3, h: H };
  ctx.outOfPlay = false;
  ctx.crowd = 0;
  ctx.exposure = 1.0;
  ctx.ballLights = [{ pos: new THREE.Vector3(0, H - 0.1, 0) }];
}

function canvasTex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// Pitch: mowing stripes with grain + crisp lines. opts: c1, c2, apron, apronSize, frost
// (1.0) PROPER GRASS: one material instead of the old see-through blade layer (that layer cost frame
// rate). The big pitch picture is multiplied by a fine "grass blades" texture at two sizes (so you don't
// see it repeat), and the mowing stripes catch the light differently depending on where you stand —
// like a real pitch on TV: walk round and the light/dark stripes swap.
let GRASS_DETAIL = null;
function grassDetail() {
  if (GRASS_DETAIL) return GRASS_DETAIL;
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, N, N);
  let seed = 1234567; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // soft clumps (some patches a bit thicker / darker)
  for (let i = 0; i < 90; i++) {
    const x = rnd() * N, y = rnd() * N, r = 12 + rnd() * 34, dark = rnd() < 0.5;
    for (const [dx, dy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N]]) {
      const rg = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      rg.addColorStop(0, dark ? 'rgba(70,70,70,0.22)' : 'rgba(190,190,190,0.16)'); rg.addColorStop(1, 'rgba(128,128,128,0)');
      g.fillStyle = rg; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
  }
  // thousands of little blades seen from above: short strokes, dark at the root, bright at the tip
  g.lineCap = 'round';
  for (let i = 0; i < 16000; i++) {
    const x = rnd() * N, y = rnd() * N, a = rnd() * Math.PI * 2, l = 2 + rnd() * 6, w = 0.8 + rnd() * 1.1;
    const v = rnd() < 0.55 ? 40 + rnd() * 60 : 165 + rnd() * 80;
    g.strokeStyle = `rgba(${v | 0},${v | 0},${v | 0},${0.35 + rnd() * 0.45})`; g.lineWidth = w;
    for (const [dx, dy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N]]) {
      g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; t.colorSpace = THREE.NoColorSpace;
  GRASS_DETAIL = t;
  return t;
}
// stripeW: width of one mowing stripe (metres, along x); x0: where the stripes start
// (5.0) A WORN PITCH: as a career match goes on, the goalmouths, the penalty spots, the centre spot and the strips
// along the touchlines get worn (tired yellowish grass — or MUD in the rain). main.js sets WEAR.value:
// x = how worn (0 = perfect), y = how wet (0 dry … 1 mud), z/w = half the pitch length/width.
export const WEAR = { value: new THREE.Vector4(0, 0, L / 2, W / 2) };
// (5.0) A WET PITCH SHINES: in the rain the floodlights glint off the wet grass (and it's a touch darker).
// WET.value 0 … 1 (main.js fades it in), WETL = where the 4 floodlight towers are.
export const WET = { value: 0 };
export const WETL = { value: [0, 1, 2, 3].map((i) => new THREE.Vector3((i & 1 ? 1 : -1) * (L / 2 + 20), 30, (i & 2 ? 1 : -1) * (W / 2 + 20))) };
let LAST_PITCH = null;   // (5.0) the pitch picture, for the 3D grass blades round your feet (blades.js)
export function grassMaterial(map, { stripeW = 0, x0 = 0, detail = 1, sheen = 0.07 } = {}) {
  const m = new THREE.MeshLambertMaterial({ map });
  const det = grassDetail();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDetail = { value: det };
    sh.uniforms.uStripe = { value: new THREE.Vector3(stripeW, x0, sheen) };
    sh.uniforms.uDetAmt = { value: detail };
    sh.uniforms.uWear = WEAR; sh.uniforms.uWet = WET; sh.uniforms.uWetL = WETL;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;\nuniform sampler2D uDetail;\nuniform vec3 uStripe;\nuniform float uDetAmt;\nuniform vec4 uWear;\nuniform float uWet;\nuniform vec3 uWetL[4];')
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec2 p = vGW.xz;
          float d1 = texture2D(uDetail, p * 0.85).r * 2.0;
          float d2 = texture2D(uDetail, vec2(p.x * 0.6 - p.y * 0.8, p.x * 0.8 + p.y * 0.6) * 0.21).r * 2.0;
          float d = mix(1.0, d1 * (0.55 + 0.45 * d2), uDetAmt);
          diffuseColor.rgb *= d;
          if (uStripe.x > 0.0) {   // the mowing sheen: light and dark stripes swap as you walk round
            float sp = mod(floor((vGW.x - uStripe.y) / uStripe.x), 2.0) * 2.0 - 1.0;
            vec3 V = normalize(cameraPosition - vGW);
            diffuseColor.rgb *= 1.0 + uStripe.z * sp * clamp(V.x * 1.6, -1.0, 1.0);
          }
          if (uWear.x > 0.001) {
            float gx = uWear.z - abs(p.x);
            float goal = exp(-pow(max(gx - 2.2, 0.0) / 3.2, 2.0)) * exp(-pow(p.y / 4.2, 2.0)) * step(-0.3, gx);   // in front of the goal
            float pen = exp(-(pow(gx - 11.0, 2.0) + p.y * p.y) / 0.9);                                             // the penalty spots
            float ctr = exp(-dot(p, p) / 2.6);                                                                      // the centre spot
            float wing = exp(-pow((uWear.w - abs(p.y)) / 1.6, 2.0)) * 0.35 * step(abs(p.x), uWear.z);               // the linesmen's strips
            float zone = clamp(goal + pen * 0.85 + ctr * 0.75 + wing, 0.0, 1.0);
            float e1 = texture2D(uDetail, p * 0.9 + vec2(0.31, 0.17)).r * 2.0 - 1.0;   // broken up: bare bits and tufts of grass
            float e2 = texture2D(uDetail, p * 0.27).r * 2.0 - 1.0;
            float w = smoothstep(0.3, 0.7, zone * uWear.x * 1.05 + e1 * 0.5 + e2 * 0.3) * step(0.03, zone);
            vec3 worn = mix(vec3(0.38, 0.41, 0.21), vec3(0.25, 0.19, 0.12), uWear.y);   // dry: tired yellow-green · wet: mud
            diffuseColor.rgb = mix(diffuseColor.rgb, worn * (0.85 + 0.35 * (d1 - 1.0)), w * mix(0.55, 0.75, uWear.y));
          }
          if (uWet > 0.001) {
            vec3 Vw = normalize(cameraPosition - vGW);
            float gl = 0.0;
            for (int i = 0; i < 4; i++) { vec3 Hw = normalize(normalize(uWetL[i] - vGW) + Vw); gl += pow(max(Hw.y, 0.0), 220.0); }
            float patchy = smoothstep(0.55, 1.35, d1) * (0.5 + 0.5 * clamp(d2, 0.0, 1.0));   // glints off wet patches, not a smooth mirror
            float fres = pow(1.0 - max(Vw.y, 0.0), 5.0);
            diffuseColor.rgb *= 1.0 - 0.12 * uWet;
            totalEmissiveRadiance += (vec3(1.0, 0.96, 0.88) * min(gl, 1.5) * 0.9 * patchy + vec3(0.5, 0.6, 0.78) * fres * 0.1) * uWet;
          }
        }`);
  };
  m.customProgramCacheKey = () => 'vrcm-grass-2';
  return m;
}

function buildPitch(group, o) {
  const margin = 6, GL = L + margin * 2, GW = W + margin * 2, ppm = 24; // ~2.8K-wide pitch texture
  const cv = document.createElement('canvas');
  cv.width = Math.round(GL * ppm); cv.height = Math.round(GW * ppm);
  const g = cv.getContext('2d');
  if (o.snow) { snowSurface(g, cv, margin, ppm); }
  else {
  // realistic turf: deep green base, soft wide mowing bands, cloudy light/dark
  // variation across the pitch, then strong fine grain (looks like real grass up close)
  g.fillStyle = o.c1; g.fillRect(0, 0, cv.width, cv.height);
  const stripes = 18;   // (stripes are L/18 wide — grassMaterial's sheen uses the same width)
  g.fillStyle = o.c2;
  for (let i = 1; i < stripes; i += 2) g.fillRect((cv.width / stripes) * i, 0, cv.width / stripes + 1, cv.height);
  // (0.8) cross-mowing: faint bands the other way too, so the pitch gets a soft chequered look
  const across = 10;
  // (1.0: soft edges — the hard edge in the middle of the pitch looked like a line on the grass)
  for (let i = 0; i < across; i++) {
    const y0 = (cv.height / across) * i, h = cv.height / across, col = i % 2 ? '255,255,230,0.035' : '0,20,0,0.045';
    const bg = g.createLinearGradient(0, y0, 0, y0 + h);
    bg.addColorStop(0, `rgba(${col.replace(/,[^,]+$/, ',0')})`); bg.addColorStop(0.3, `rgba(${col})`); bg.addColorStop(0.7, `rgba(${col})`); bg.addColorStop(1, `rgba(${col.replace(/,[^,]+$/, ',0')})`);
    g.fillStyle = bg; g.fillRect(0, y0, cv.width, h);
  }
  // soft mower lines where the stripes meet
  g.fillStyle = 'rgba(0,0,0,0.05)';
  for (let i = 1; i < stripes; i++) g.fillRect((cv.width / stripes) * i - 1, 0, 2, cv.height);
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * cv.width, y = Math.random() * cv.height, r = 40 + Math.random() * 220;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, Math.random() < 0.5 ? 'rgba(10,40,5,0.065)' : 'rgba(120,180,60,0.05)'); rg.addColorStop(1, 'rgba(0,0,0,0)');   // (0.8: softer — smoother, like a TV pitch)
    g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const img = g.getImageData(0, 0, cv.width, cv.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 32;               // blade-to-blade brightness
    const h = (Math.random() - 0.5) * 10;               // slight hue wobble
    d[i] += n * 0.45 + h; d[i + 1] += n; d[i + 2] += n * 0.3 - h * 0.5;
  }
  g.putImageData(img, 0, 0);
  g.globalAlpha = 1;
  // worn patches where players stand most: goalmouths, penalty spots, centre circle
  const Pm = (m) => m * ppm;
  const wear = (x, y, rx, ry, a) => {
    g.save(); g.translate(Pm(margin + x), Pm(margin + y)); g.scale(1, ry / rx);
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, Pm(rx));
    rg.addColorStop(0, `rgba(150,140,80,${a})`); rg.addColorStop(1, 'rgba(150,140,80,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(0, 0, Pm(rx), 0, Math.PI * 2); g.fill(); g.restore();
  };
  for (const x0 of [0, L]) { wear(x0 + (x0 ? -3 : 3), W / 2, 4, 6, 0.35); wear(x0 + (x0 ? -11 : 11), W / 2, 1.5, 1.5, 0.3); }
  wear(L / 2, W / 2, 4, 4, 0.18);
  } // end grass
  const P = (m) => m * ppm, ox = P(margin), oy = P(margin);
  // on snow the lines are cleared down to the green grass (a bit wider)
  g.strokeStyle = o.snow ? '#3f8f3a' : 'rgba(255,255,255,0.95)'; g.fillStyle = o.snow ? '#3f8f3a' : '#fff'; g.lineWidth = P(o.snow ? 0.22 : 0.12);
  g.strokeRect(ox, oy, P(L), P(W));
  g.beginPath(); g.moveTo(ox + P(L / 2), oy); g.lineTo(ox + P(L / 2), oy + P(W)); g.stroke();
  g.beginPath(); g.arc(ox + P(L / 2), oy + P(W / 2), P(9.15), 0, Math.PI * 2); g.stroke();
  const spot = (x, y) => { g.beginPath(); g.arc(ox + P(x), oy + P(y), P(0.18), 0, Math.PI * 2); g.fill(); };
  spot(L / 2, W / 2);
  for (const side of [0, 1]) {
    const x0 = side ? L : 0, dir = side ? -1 : 1;
    const box = (depth, width) => g.strokeRect(ox + P(side ? x0 - depth : x0), oy + P(W / 2 - width / 2), P(depth), P(width));
    box(16.5, 40.32); box(5.5, 18.32);
    spot(x0 + dir * 11, W / 2);
    g.save(); g.beginPath(); g.rect(ox + P(side ? x0 - 26.5 : x0 + 16.5), 0, P(10), cv.height); g.clip();
    g.beginPath(); g.arc(ox + P(x0 + dir * 11), oy + P(W / 2), P(9.15), 0, Math.PI * 2); g.stroke(); g.restore();
    for (const y0 of [0, W]) { g.beginPath(); g.arc(ox + P(x0), oy + P(y0), P(1), 0, Math.PI * 2); g.stroke(); }
  }
  const tex = canvasTex(cv); tex.anisotropy = 16;
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(GL, GW), o.snow ? new THREE.MeshLambertMaterial({ map: tex }) : grassMaterial(tex, { stripeW: L / 18, x0: -GL / 2 + margin }));
  LAST_PITCH = o.snow ? null : { tex, GL, GW };   // (5.0) (no blades on the snow pitch)
  grass.rotation.x = -Math.PI / 2; group.add(grass);
  // razor-sharp markings: real geometry on top of the painted ones (stay crisp right up close)
  group.add(pitchLines(o.snow ? 0x3f8f3a : 0xffffff, o.snow ? 0.22 : 0.12));
  // (1.0: the close-up grass blades are now part of the grass material above — no extra see-through layer)
  // (0.8) the grass round the pitch is real-looking turf too (it used to be one flat colour)
  const apronMat = o.snow ? new THREE.MeshLambertMaterial({ color: o.apron }) : grassMaterial(null, { detail: 0.8 });
  apronMat.color = new THREE.Color(o.apron);
  if (!o.snow) {
    const { c: ac, g: ag } = hi(256, 256);
    ag.fillStyle = '#ffffff'; ag.fillRect(0, 0, 256, 256);
    const ai = ag.getImageData(0, 0, 256, 256), ad = ai.data;
    for (let i = 0; i < ad.length; i += 4) { const n = 200 + Math.random() * 55; ad[i] = n * 0.97; ad[i + 1] = n; ad[i + 2] = n * 0.92; }
    ag.putImageData(ai, 0, 0);
    for (let i = 0; i < 40; i++) { const x = Math.random() * 256, y = Math.random() * 256, r = 10 + Math.random() * 40, rg = ag.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(0,30,0,0.10)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); ag.fillStyle = rg; ag.fillRect(x - r, y - r, r * 2, r * 2); }
    const at = canvasTex(ac); at.wrapS = at.wrapT = THREE.RepeatWrapping; at.repeat.set(o.apronSize * 1.4 / 6, o.apronSize / 6); at.anisotropy = 8;
    apronMat.map = at; apronMat.color = new THREE.Color(o.apron).multiplyScalar(1.08);
  }
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(o.apronSize * 1.4, o.apronSize), apronMat);
  apron.rotation.x = -Math.PI / 2; apron.position.y = -0.02; group.add(apron);
  // ground that reaches the horizon, so you never see a gap at the edge of the world
  const far = new THREE.Mesh(new THREE.CircleGeometry(385, 48), new THREE.MeshLambertMaterial({ color: o.apron }));
  far.rotation.x = -Math.PI / 2; far.position.y = -0.05; group.add(far);
}

// Pitch markings as flat white geometry (one mesh): lines, circles, arcs, spots
function pitchLines(color, w) {
  const pos = [];
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const y = 0.007;
  const strip = (x1, z1, x2, z2) => {
    const dx = x2 - x1, dz = z2 - z1, l = Math.hypot(dx, dz), nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
    quad([x1 + nx, y, z1 + nz], [x2 + nx, y, z2 + nz], [x2 - nx, y, z2 - nz], [x1 - nx, y, z1 - nz]);
  };
  const arc = (cx, cz, r, a0, a1, keep = () => true) => {
    const seg = Math.max(8, Math.round(Math.abs(a1 - a0) * r * 4));
    for (let i = 0; i < seg; i++) {
      const t0 = a0 + (a1 - a0) * i / seg, t1 = a0 + (a1 - a0) * (i + 1) / seg, tm = (t0 + t1) / 2;
      if (!keep(cx + Math.cos(tm) * r, cz + Math.sin(tm) * r)) continue;
      const ri = r - w / 2, ro = r + w / 2;
      quad([cx + Math.cos(t0) * ri, y, cz + Math.sin(t0) * ri], [cx + Math.cos(t0) * ro, y, cz + Math.sin(t0) * ro],
        [cx + Math.cos(t1) * ro, y, cz + Math.sin(t1) * ro], [cx + Math.cos(t1) * ri, y, cz + Math.sin(t1) * ri]);
    }
  };
  const spot = (cx, cz, r = 0.18) => { for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, b = ((i + 1) / 16) * Math.PI * 2; pos.push(cx, y, cz, cx + Math.cos(b) * r, y, cz + Math.sin(b) * r, cx + Math.cos(a) * r, y, cz + Math.sin(a) * r); } };
  const hx = L / 2, hz = W / 2;
  // outline + halfway line
  strip(-hx - w / 2, -hz, hx + w / 2, -hz); strip(-hx - w / 2, hz, hx + w / 2, hz);
  strip(-hx, -hz, -hx, hz); strip(hx, -hz, hx, hz); strip(0, -hz, 0, hz);
  arc(0, 0, 9.15, 0, Math.PI * 2); spot(0, 0);
  for (const s of [-1, 1]) {
    const gx = s * hx;
    for (const [d, wd] of [[16.5, 40.32], [5.5, 18.32]]) {
      const bx = gx - s * d;
      strip(gx, -wd / 2, bx, -wd / 2); strip(gx, wd / 2, bx, wd / 2); strip(bx, -wd / 2 - w / 2, bx, wd / 2 + w / 2);
    }
    const px = gx - s * 11; spot(px, 0);
    arc(px, 0, 9.15, 0, Math.PI * 2, (x) => s < 0 ? x > gx + 16.5 : x < gx - 16.5); // the "D"
    for (const cz of [-hz, hz]) arc(gx, cz, 1, 0, Math.PI * 2, (x, z) => Math.abs(x) < hx && Math.abs(z) < hz); // corner arcs
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  return m;
}

// Advertising boards: list of [textColour, text]; bg = board colour
function buildBoards(group, ads, bg = 0x05070d) {
  const { c, g } = hi(1024, 64);
  g.fillStyle = '#' + bg.toString(16).padStart(6, '0'); g.fillRect(0, 0, 1024, 64);
  const w = 1024 / ads.length;
  ads.forEach(([col, txt], i) => {
    const x = i * w;
    if (bg === 0x05070d && i % 3 === 0) {
      // big blue panel with a red label
      g.fillStyle = '#1f3fb8'; g.fillRect(x + 14, 6, w - 28, 52);
      g.fillStyle = '#d7263d'; roundRect(g, x + w / 2 - 60, 18, 120, 28, 6); g.fill();
      g.fillStyle = '#fff'; g.font = 'italic 900 18px sans-serif';
    } else if (bg === 0x05070d && i % 3 === 1) {
      // small red sign
      g.fillStyle = '#c81e32'; g.fillRect(x + w / 2 - 70, 16, 140, 32);
      g.fillStyle = '#fff'; g.font = 'italic 900 16px sans-serif';
    } else {
      g.fillStyle = col; g.font = 'italic 800 24px sans-serif';
      g.shadowColor = col; g.shadowBlur = bg === 0x05070d ? 8 : 0;
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(txt, x + w / 2, 33); g.shadowBlur = 0;
  });
  const t = canvasTex(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(5, 1);
  const face = new THREE.MeshBasicMaterial({ map: t });
  const dark = new THREE.MeshLambertMaterial({ color: 0x0a0c12 });
  const bh = 0.9, gap = 4;
  const { c: sc, g: sg } = hi(4, 64);
  const sgr = sg.createLinearGradient(0, 0, 0, 64); sgr.addColorStop(0, 'rgba(0,0,0,0.55)'); sgr.addColorStop(1, 'rgba(0,0,0,0)');
  sg.fillStyle = sgr; sg.fillRect(0, 0, 4, 64);
  const shadeMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false });
  const add = (len, x, z, rotY) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, bh, 0.2), [dark, dark, dark, dark, face, face]);
    m.position.set(x, bh / 2, z); m.rotation.y = rotY; group.add(m);
    // soft contact shadow on the grass in front of the board
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.2), shadeMat);
    sh.rotation.order = 'YXZ'; sh.rotation.set(-Math.PI / 2, rotY, 0);
    sh.position.set(x, 0.009, z); sh.translateY(-0.7); group.add(sh);
  };
  add(L + 6, 0, -(W / 2 + gap), 0); add(L + 6, 0, W / 2 + gap, Math.PI);
  add(W + 6, -(L / 2 + gap), 0, Math.PI / 2); add(W + 6, L / 2 + gap, 0, -Math.PI / 2);
}

// --- bowl helpers (rounded-rectangle "superellipse" loft) ---
function ringPoint(bowl, t, off) {
  const c = Math.cos(t), s = Math.sin(t), e = 2 / bowl.N;
  return [(bowl.A + off) * Math.sign(c) * Math.pow(Math.abs(c), e), (bowl.B + off) * Math.sign(s) * Math.pow(Math.abs(s), e)];
}
function loft(bowl, profile, material, uMetres = 24, repeats = 0, t0 = 0, t1 = Math.PI * 2) {
  const SEG = Math.max(8, Math.round(200 * (t1 - t0) / (Math.PI * 2))), pos = [], uv = [], idx = [], rows = profile.length;
  let perim = 0, prev = ringPoint(bowl, t0, profile[0][0]);
  const us = [0];
  for (let i = 1; i <= SEG; i++) {
    const p = ringPoint(bowl, t0 + (i / SEG) * (t1 - t0), profile[0][0]);
    perim += Math.hypot(p[0] - prev[0], p[1] - prev[1]); us.push(perim); prev = p;
  }
  for (let i = 0; i <= SEG; i++) {
    const t = t0 + (i / SEG) * (t1 - t0);
    for (let r = 0; r < rows; r++) {
      const [off, h] = profile[r];
      const [x, z] = ringPoint(bowl, t, off);
      // repeats: fixed number of texture repeats round the bowl, so every row lines up (aisles stay straight)
      pos.push(x, h, z); uv.push(repeats ? (us[i] / perim) * repeats : us[i] / uMetres, r / (rows - 1));
    }
  }
  for (let i = 0; i < SEG; i++) for (let r = 0; r < rows - 1; r++) {
    const a = i * rows + r, b = (i + 1) * rows + r;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}
// (0.8) twinkling lights in ONE mesh (370 lights used to be 370 draw calls): camera-facing quads like
// sprites; each light fades in and out (opacity = base + amp·sin(t·speed + i·step)) in the shader
function twinkleRing(group, bowl, off, y, n, colorOf, size, speed, step, base, amp) {
  const pos = new Float32Array(n * 12), ctr = new Float32Array(n * 12), uv = new Float32Array(n * 8), col = new Float32Array(n * 12), tw = new Float32Array(n * 16), idx = [];
  const hx = size / 2, hy = size * 0.33, c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const [x, z] = ringPoint(bowl, (i / n) * Math.PI * 2, off);
    c.set(colorOf(i));
    [[-hx, -hy, 0, 0], [hx, -hy, 1, 0], [hx, hy, 1, 1], [-hx, hy, 0, 1]].forEach(([qx, qy, u, v], k) => {
      const j = i * 4 + k;
      pos.set([qx, qy, 0], j * 3); ctr.set([x, y, z], j * 3); uv.set([u, v], j * 2); col.set([c.r, c.g, c.b], j * 3); tw.set([speed, i * step, base, amp], j * 4);
    });
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('bbCenter', new THREE.BufferAttribute(ctr, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('twk', new THREE.BufferAttribute(tw, 4)); geo.setIndex(idx);
  const uTime = { value: 0 };
  const mat = new THREE.MeshBasicMaterial({ map: glowTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'attribute vec3 bbCenter;\nattribute vec4 twk;\nuniform float uTime;\nvarying float vTw;\n' + sh.vertexShader.replace('#include <project_vertex>',
      'vec4 mvPosition = modelViewMatrix * vec4( bbCenter, 1.0 );\nmvPosition.xy += position.xy;\ngl_Position = projectionMatrix * mvPosition;\nvTw = twk.z + twk.w * sin( uTime * twk.x + twk.y );');
    sh.fragmentShader = 'varying float vTw;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= clamp( vTw, 0.0, 1.0 );');
  };
  mat.customProgramCacheKey = () => 'vrcm-twinkle';
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; group.add(mesh);
  return { mesh, tick: (t) => { uTime.value = t; } };
}
function lightRing(group, bowl, off, y, n, colorOf, size = 9, own = false) {
  const tex = glowTexture();
  const mats = new Map(), list = [];
  const make = (col) => new THREE.SpriteMaterial({ map: tex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  for (let i = 0; i < n; i++) {
    const col = colorOf(i);
    let mat;
    if (own) mat = make(col); // each light its own material so it can twinkle
    else { if (!mats.has(col)) mats.set(col, make(col)); mat = mats.get(col); }
    const [x, z] = ringPoint(bowl, (i / n) * Math.PI * 2, off);
    const s = new THREE.Sprite(mat); s.position.set(x, y, z); s.scale.set(size, size * 0.66, 1); group.add(s);
    list.push(s);
  }
  return list;
}
// Stadium floodlights: big blue-white lamps that glow and flare, plus dotted lines of
// small lights along the roof edges
function floodlights(group, bowl, off, y, lamps = 30, colour = 0xcfe6ff, dots = true) {
  const glow = glowTexture(), flare = flareTexture();
  const gm = new THREE.SpriteMaterial({ map: glow, color: colour, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const fm = new THREE.SpriteMaterial({ map: flare, color: 0x9fd0ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const core = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const boxes = [];   // (0.8) all the lamp boxes in ONE mesh
  for (let i = 0; i < lamps; i++) {
    const [x, z] = ringPoint(bowl, ((i + 0.5) / lamps) * Math.PI * 2, off);
    const lamp = new THREE.Object3D(); lamp.position.set(x, y, z); lamp.lookAt(0, 0, 0); lamp.updateMatrix();
    boxes.push(new THREE.BoxGeometry(2.6, 0.9, 0.3).applyMatrix4(lamp.matrix));
    const s = new THREE.Sprite(gm); s.position.set(x, y, z); s.scale.set(16, 13, 1); group.add(s);
    const f = new THREE.Sprite(fm); f.position.set(x, y, z); f.scale.set(34, 2.2, 1); group.add(f);
  }
  if (boxes.length) { group.add(new THREE.Mesh(mergeGeometries(boxes), core)); boxes.forEach((b) => b.dispose()); }
  // dotted light lines (two rows) along the roof lip
  if (dots) for (const [o2, y2] of [[off + 0.3, y + 1.4], [off + 4, y + 2.2]]) {
    const pts = [], n = 520;
    for (let i = 0; i < n; i++) { const [x, z] = ringPoint(bowl, (i / n) * Math.PI * 2, o2); pts.push(x, y2, z); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    group.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xdbeaff, size: 0.28, fog: false })));
  }
}
// soft shafts of light from the floodlights down onto the pitch (night maps)
function beams(group, bowl, off, y, n = 8) {
  const { c, g } = hi(16, 128);
  const lg = g.createLinearGradient(0, 0, 0, 128);
  lg.addColorStop(0, 'rgba(255,255,255,1)'); lg.addColorStop(0.6, 'rgba(255,255,255,0.25)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = lg; g.fillRect(0, 0, 16, 128);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0xbcd8ff, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  for (let i = 0; i < n; i++) {
    const [x, z] = ringPoint(bowl, ((i + 0.5) / n) * Math.PI * 2 + 0.1, off);
    const target = new THREE.Vector3(x * 0.25, 0, z * 0.25);
    const from = new THREE.Vector3(x, y, z), len = from.distanceTo(target);
    const geo = new THREE.ConeGeometry(len * 0.22, len, 20, 1, true);
    geo.translate(0, -len / 2, 0); geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(from); m.lookAt(target); group.add(m);
  }
}

function flareTexture() {
  const { c, g } = hi(256, 32);
  const lg = g.createLinearGradient(0, 0, 256, 0);
  lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,0.9)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = lg;
  const vg = g.createLinearGradient(0, 0, 0, 32);
  vg.addColorStop(0, 'rgba(0,0,0,1)'); vg.addColorStop(0.5, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillRect(0, 0, 256, 32);
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = vg; g.fillRect(0, 0, 256, 32);
  return new THREE.CanvasTexture(c);
}

function glowTexture() {
  const { c, g } = hi(128, 128);
  const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.18, 'rgba(220,235,255,0.8)');
  rg.addColorStop(0.45, 'rgba(150,185,255,0.18)'); rg.addColorStop(1, 'rgba(120,160,255,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// Crowd: rows of tiny supporters. opts: fill (0..1), seat colour, hats (Santa hats), aisles
function crowdTexture({ fill = 0.94, seat = '#1c1f27', hats = false, aisles = true }) {
  const { c, g } = hi(1024, 512);
  g.fillStyle = seat; g.fillRect(0, 0, 1024, 512);
  const shirts = hats ? ['#c0392b', '#d64541', '#1e8449', '#f4f4f2', '#2c3e50', '#c0392b', '#e0a458', '#f1d6c8']
    : ['#e8836f', '#f2a090', '#9cc3e6', '#f1f1ef', '#d98c3a', '#b5a27a', '#7f8c99', '#c94f4f', '#5d7fa8', '#e9c9a5', '#3a3f4a', '#f5f5f5', '#a7c4a0', '#e5b8c8'];
  const legs = ['#2b3442', '#3d4656', '#1f2329', '#5b4a3a', '#6b7280', '#2f3a52'];
  const skins = ['#f1c7a5', '#e0ac85', '#c68863', '#8d5a3b', '#5c3a24'];
  const hair = ['#1a1410', '#3b2a1e', '#6b4a2b', '#c9a56b', '#111', '#8a8a8a'];
  const ROW = 16;
  for (let y = 2; y < 512; y += ROW) {
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, y + ROW - 3, 1024, 3); // step edge
    for (let x = 1; x < 1024; x += 5.4 + Math.random() * 1.2) {
      if (Math.random() > fill) continue;
      const sx = x + (Math.random() - 0.5), sy = y + (Math.random() - 0.5) * 2 - (Math.random() < 0.2 ? 1.5 : 0);
      g.fillStyle = legs[(Math.random() * legs.length) | 0];
      g.fillRect(sx + 0.8, sy + 9, 1.5, 4.5); g.fillRect(sx + 2.6, sy + 9, 1.5, 4.5);       // legs
      g.fillStyle = shirts[(Math.random() * shirts.length) | 0];
      g.fillRect(sx + 0.3, sy + 3.6, 4.4, 5.8);                                               // body
      g.fillRect(sx - 0.4, sy + 3.9, 0.9, 4); g.fillRect(sx + 4.5, sy + 3.9, 0.9, 4);         // arms
      g.fillStyle = skins[(Math.random() * skins.length) | 0];
      g.beginPath(); g.arc(sx + 2.5, sy + 2, 1.7, 0, Math.PI * 2); g.fill();                  // head
      if (hats && Math.random() < 0.65) {
        g.fillStyle = '#dc2626'; g.beginPath(); g.moveTo(sx + 0.7, sy + 0.9); g.lineTo(sx + 4.3, sy + 0.9); g.lineTo(sx + 3.6, sy - 2.2); g.closePath(); g.fill();
        g.fillStyle = '#fff'; g.fillRect(sx + 0.6, sy + 0.5, 3.8, 0.9); g.fillRect(sx + 3.2, sy - 2.7, 1, 1);
      } else { g.fillStyle = hair[(Math.random() * hair.length) | 0]; g.fillRect(sx + 0.9, sy + 0.2, 3.2, 1.1); }
    }
  }
  if (aisles) {
    g.fillStyle = '#5c6068';
    for (const x of [300, 724]) g.fillRect(x, 0, 30, 512);                                    // stairways
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (const x of [300, 724]) for (let y = 0; y < 512; y += ROW / 2) g.fillRect(x, y, 30, 1.2); // steps
  }
  const t = canvasTex(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 16;
  return t;
}

// One row of SEATED supporters, painted with shading so they look real from the pitch:
// seat backs, people sitting with jackets/shirts, scarves, caps, beanies, hair styles,
// trousers and shoes under the seat in front. Transparent above the people.
function crowdStrip({ fill = 0.94, seat = '#1c1f27', hats = false, aisles = true, kit = null, seed = 0, pose = 'sit' }) {
  // seed: the same seed draws the same people, so AWAY fans can swap between
  // pose = 'sit' (normal), 'cheer' (both arms up) and 'mad' (hands on heads / arms crossed)
  let sd = seed || (1 + ((Math.random() * 2147483000) | 0));
  const R = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
  const { c, g } = hi(1024, 48);
  const shade = (hex, k) => { // darken (k<1) or lighten (k>1) a colour
    const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  };
  const tops = hats ? ['#b91c1c', '#c0392b', '#1e7a46', '#f4f4f2', '#243447', '#b91c1c', '#d9a05b', '#e8d5c4', '#7f1d1d']
    : ['#e8836f', '#f2a090', '#9cc3e6', '#f1f1ef', '#d98c3a', '#b5a27a', '#7f8c99', '#c94f4f', '#5d7fa8', '#e9c9a5', '#3a3f4a', '#f5f5f5', '#a7c4a0', '#e5b8c8', '#1f2937', '#2f4f7f'];
  const legs = ['#26303e', '#36404f', '#1d2127', '#4d3f33', '#5f6672', '#2b3550', '#5a7aa6'];
  const skins = ['#f3cfb1', '#e7b48f', '#cc916a', '#9a6444', '#6b4229', '#4a2d1c'];
  const hairs = ['#17120e', '#2e2118', '#5a3c22', '#8b6a3e', '#c9a56b', '#8a8a8a', '#d9d4c8', '#7a2e12'];
  let scarves = ['#b91c1c', '#1d4ed8', '#f8fafc', '#facc15', '#16a34a'];
  let tops2 = tops;
  if (kit) {   // away supporters: (almost) all in their club's shirt and scarf
    tops2 = [kit.c1, kit.c1, kit.c1, kit.c1, kit.c2, kit.c1, '#1f2937', kit.c1];
    scarves = [kit.c1, kit.c2, kit.c1];
  }
  const aisleAt = (x) => aisles && ((x > 296 && x < 334) || (x > 720 && x < 758));
  const SP = 12.5; // seat spacing
  for (let x = 2; x < 1020; x += SP) {
    if (aisleAt(x) || aisleAt(x + 11)) continue;
    const cx = x + 6;
    // the seat: rounded back + seat pan
    g.fillStyle = shade(seat, 0.75); g.fillRect(cx - 5.2, 22, 10.4, 15);
    g.fillStyle = seat; g.beginPath(); g.moveTo(cx - 5, 37); g.lineTo(cx - 5, 24); g.quadraticCurveTo(cx, 19, cx + 5, 24); g.lineTo(cx + 5, 37); g.fill();
    g.fillStyle = shade(seat, 1.25); g.fillRect(cx - 4, 23.5, 1.2, 11);   // highlight
    g.fillStyle = shade(seat, 0.6); g.fillRect(cx - 5.5, 36, 11, 2.5);    // seat front edge
    if (R() > fill) continue;                                  // empty seat
    const kid = R() < 0.08, k = kid ? 0.78 : 0.95 + R() * 0.1;
    const lean = (R() - 0.5) * 1.6, px = cx + lean;
    const top = tops2[(R() * tops2.length) | 0], leg = legs[(R() * legs.length) | 0];
    const skin = skins[(R() * skins.length) | 0], hair = hairs[(R() * hairs.length) | 0];
    // shins + shoes hanging down in front of the seat
    g.fillStyle = leg; g.fillRect(px - 3.6, 38, 2.8, 7.5); g.fillRect(px + 0.8, 38, 2.8, 7.5);
    g.fillStyle = '#111'; g.fillRect(px - 4, 45, 3.4, 2.2); g.fillRect(px + 0.6, 45, 3.4, 2.2);
    // thighs (seen from the front: short, horizontal)
    g.fillStyle = shade(leg, 1.1); g.fillRect(px - 4.2, 34, 8.4, 4.5);
    // torso with side shading
    const ty = 37 - 21 * k, tw = 10.5 * k;
    const tg = g.createLinearGradient(px - tw / 2, 0, px + tw / 2, 0);
    tg.addColorStop(0, shade(top, 0.62)); tg.addColorStop(0.45, shade(top, 1.08)); tg.addColorStop(1, shade(top, 0.7));
    g.fillStyle = tg; g.beginPath(); g.moveTo(px - tw / 2, 36); g.lineTo(px - tw / 2 + 0.6, ty + 2); g.quadraticCurveTo(px, ty - 0.8, px + tw / 2 - 0.6, ty + 2); g.lineTo(px + tw / 2, 36); g.fill();
    if (R() < 0.35) { g.fillStyle = shade(top, 0.55); g.fillRect(px - 0.3, ty + 2, 0.6, 34 - ty); }    // jacket zip
    const madHow = R(), cheering = R() < 0.06;
    if (pose === 'cheer') {
      // both arms straight up
      g.fillStyle = shade(top, 0.85); g.fillRect(px - tw / 2 - 1.6, ty - 10, 1.8, 13); g.fillRect(px + tw / 2 - 0.2, ty - 10, 1.8, 13);
      g.fillStyle = skin; g.fillRect(px - tw / 2 - 1.9, ty - 12, 2.3, 2.3); g.fillRect(px + tw / 2 - 0.4, ty - 12, 2.3, 2.3);
    } else if (pose === 'mad' && madHow < 0.4) {
      // hands on heads (arms bent up beside the head) — drawn after the head, below
    } else if (pose === 'mad' && madHow < 0.7) {
      // arms thrown out wide: "what was that?!"
      g.fillStyle = shade(top, 0.85); g.fillRect(px - tw / 2 - 7, ty + 2, 7.5, 1.8); g.fillRect(px + tw / 2 - 0.5, ty + 2, 7.5, 1.8);
      g.fillStyle = skin; g.fillRect(px - tw / 2 - 8.6, ty + 1.4, 2.2, 2.6); g.fillRect(px + tw / 2 + 6.4, ty + 1.4, 2.2, 2.6);
    } else if (pose === 'mad') {
      // arms crossed over the chest
      g.fillStyle = shade(top, 0.72); g.fillRect(px - tw / 2 - 0.8, ty + 6, tw + 1.6, 2.6); g.fillRect(px - tw / 2 - 0.8, ty + 8.4, tw + 1.6, 1.4);
      g.fillStyle = skin; g.fillRect(px - tw / 2 - 1.2, ty + 6.3, 1.6, 1.8); g.fillRect(px + tw / 2 - 0.4, ty + 6.3, 1.6, 1.8);
    } else {
      // arms resting on the lap
      g.fillStyle = shade(top, 0.8); g.fillRect(px - tw / 2 - 1.4, ty + 3, 1.8, 11); g.fillRect(px + tw / 2 - 0.4, ty + 3, 1.8, 11);
      g.fillStyle = skin; g.fillRect(px - tw / 2 - 0.6, ty + 13.5, 2.4, 2); g.fillRect(px + tw / 2 - 1.6, ty + 13.5, 2.4, 2);  // hands
      if (cheering) { g.fillStyle = shade(top, 0.85); g.fillRect(px + tw / 2 - 0.2, ty - 9, 1.8, 11); g.fillStyle = skin; g.fillRect(px + tw / 2 - 0.4, ty - 11, 2.3, 2.3); }
    }
    // scarf
    if (R() < 0.22) { g.fillStyle = scarves[(R() * scarves.length) | 0]; g.fillRect(px - 3.2, ty + 0.5, 6.4, 2.2); g.fillRect(px + 1, ty + 2, 1.8, 6); }
    // neck + head with a shaded side
    const hr = 3.6 * k, hy = ty - hr + 0.4;
    g.fillStyle = shade(skin, 0.85); g.fillRect(px - 1.1, hy + hr - 0.6, 2.2, 2);
    const hg = g.createRadialGradient(px - hr * 0.35, hy - hr * 0.3, 0.5, px, hy, hr * 1.1);
    hg.addColorStop(0, shade(skin, 1.1)); hg.addColorStop(1, shade(skin, 0.72));
    g.fillStyle = hg; g.beginPath(); g.ellipse(px, hy, hr * 0.88, hr, 0, 0, Math.PI * 2); g.fill();
    // headwear / hair
    const r = R();
    if (hats && r < 0.62) {                                             // Santa hat
      g.fillStyle = '#c81e1e'; g.beginPath(); g.moveTo(px - hr, hy - hr * 0.35); g.lineTo(px + hr, hy - hr * 0.35); g.lineTo(px + hr * 1.4, hy - hr * 2.3); g.closePath(); g.fill();
      g.fillStyle = '#f8fafc'; g.fillRect(px - hr - 0.3, hy - hr * 0.55, hr * 2 + 0.6, 1.6); g.beginPath(); g.arc(px + hr * 1.45, hy - hr * 2.4, 1.2, 0, Math.PI * 2); g.fill();
    } else if (r < 0.12) {                                              // beanie
      g.fillStyle = scarves[(R() * scarves.length) | 0]; g.beginPath(); g.arc(px, hy - hr * 0.2, hr * 0.98, Math.PI, 0); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(px - hr, hy - hr * 0.25, hr * 2, 1.1);
    } else if (r < 0.2) {                                               // cap
      g.fillStyle = tops[(R() * tops.length) | 0]; g.beginPath(); g.arc(px, hy - hr * 0.25, hr * 0.95, Math.PI, 0); g.fill();
      g.fillRect(px - hr * 0.2, hy - hr * 0.35, hr * 1.4, 1.2);
    } else if (r < 0.26) {                                              // bald / shaved: just a highlight
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.arc(px - 0.8, hy - hr * 0.5, 1.2, 0, Math.PI * 2); g.fill();
    } else if (r < 0.5) {                                               // long hair
      g.fillStyle = hair; g.beginPath(); g.arc(px, hy - hr * 0.1, hr * 1.02, Math.PI * 1.05, -0.05); g.fill();
      g.fillRect(px - hr * 1.02, hy - hr * 0.2, 1.7, hr * 1.9); g.fillRect(px + hr * 1.02 - 1.7, hy - hr * 0.2, 1.7, hr * 1.9);
    } else {                                                            // short hair
      g.fillStyle = hair; g.beginPath(); g.arc(px, hy - hr * 0.15, hr * 0.98, Math.PI * 1.08, -0.08); g.fill();
    }
    if (pose === 'mad' && madHow < 0.4) {                               // hands on heads: "NOOO!"
      g.fillStyle = shade(top, 0.8); g.fillRect(px - hr - 2.4, hy - 1, 1.8, 9); g.fillRect(px + hr + 0.6, hy - 1, 1.8, 9);
      g.fillStyle = skin; g.fillRect(px - hr - 1.2, hy - hr * 0.6, 2.6, 2.4); g.fillRect(px + hr - 1.4, hy - hr * 0.6, 2.6, 2.4);
    }
  }
  if (aisles) { // concrete stairway with step edges
    g.fillStyle = '#5c6068'; for (const x of [300, 724]) g.fillRect(x, 30, 30, 18);
    g.fillStyle = 'rgba(0,0,0,0.3)'; for (const x of [300, 724]) g.fillRect(x, 30, 30, 1.5);
  }
  const t = canvasTex(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 16;
  return t;
}

// a long banner in the away club's colours hung on the front of the away end
// (5.0) FANS WAVING FLAGS: every flag is one instance of two shared meshes (cloth + pole) = 2 draw calls in all.
// The flag swings from side to side and the cloth ripples — both in the shader, so nothing is updated per flag.
// After a goal that end waves them faster and bigger.
function crowdFlags(group, spots, team, awayKit) {
  const n = spots.length, white = '#ffffff';
  const two = (a, b) => [a, b === a ? white : b];
  const home = two(team.c1, team.c2), away = awayKit ? two(awayKit.c1, awayKit.c2) : home;
  // big two-colour flags (top half / bottom half) on tall poles, so they stand out over the crowd
  const clothGeo = new THREE.PlaneGeometry(1.9, 1.2, 8, 2); clothGeo.translate(0.95, 1.85, 0);   // (attached to the pole along its left edge)
  const poleGeo = new THREE.CylinderGeometry(0.02, 0.02, 2.5, 5); poleGeo.translate(0, 1.25, 0);
  const colA = new Float32Array(n * 3), colB = new Float32Array(n * 3);
  clothGeo.setAttribute('aColA', new THREE.InstancedBufferAttribute(colA, 3));
  clothGeo.setAttribute('aColB', new THREE.InstancedBufferAttribute(colB, 3));
  const uT = { value: 0 }, uCheer = { value: new THREE.Vector2(0, 0) };
  const wave = (cloth) => (sh) => {
    sh.uniforms.uT = uT; sh.uniforms.uCheer = uCheer;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        uniform float uT; uniform vec2 uCheer;${cloth ? '\n        attribute vec3 aColA; attribute vec3 aColB; varying vec3 vColA; varying vec3 vColB; varying float vFY;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.23;
        float ch = mix(uCheer.x, uCheer.y, step(0.5, fract(ph * 7.31)));   // how hard this end is cheering (home / away)
        ${cloth ? 'vColA = aColA; vColB = aColB; vFY = uv.y; transformed.z += sin(position.x * 3.6 - uT * (6.5 + 5.0 * ch) + ph) * 0.11 * position.x;' : ''}
        float a = sin(uT * (2.0 + 2.5 * ch) + ph * 3.0) * (0.3 + 0.35 * ch);
        float ca = cos(a), sa = sin(a);
        transformed.xy = vec2(transformed.x * ca - transformed.y * sa, transformed.x * sa + transformed.y * ca);`);
    if (cloth) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vColA; varying vec3 vColB; varying float vFY;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n        diffuseColor.rgb = mix(vColB, vColA, step(0.5, vFY));');
  };
  const clothMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  clothMat.onBeforeCompile = wave(true); clothMat.customProgramCacheKey = () => 'vrcm-flag-c';
  const poleMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
  poleMat.onBeforeCompile = wave(false); poleMat.customProgramCacheKey = () => 'vrcm-flag-p';
  const cloth = new THREE.InstancedMesh(clothGeo, clothMat, n), pole = new THREE.InstancedMesh(poleGeo, poleMat, n);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
  // the shader tells the away end's flags apart by their position (fract(ph * 7.31) ≥ 0.5): nudge each flag until it's right
  spots.forEach((sp, i) => {
    let x = sp.x, z = sp.z;
    for (let k = 0; k < 40; k++) { const ph = x * 0.37 + z * 0.23, a = (((ph * 7.31) % 1) + 1) % 1 >= 0.5; if (a === !!sp.away) break; x += 0.013; z += 0.007; }
    P.set(x, sp.y, z); Q.setFromAxisAngle(Y, sp.yaw); M.compose(P, Q, S);
    cloth.setMatrixAt(i, M); pole.setMatrixAt(i, M);
    const cs = sp.away ? away : home, flip = i % 2;   // (half of them the other way up)
    C.set(cs[flip]).toArray(colA, i * 3); C.set(cs[1 - flip]).toArray(colB, i * 3);
  });
  cloth.frustumCulled = pole.frustumCulled = false;   // (they're spread all round the ground)
  group.add(cloth, pole);
  let t = 0, hc = 0, ac = 0;
  return {
    update(dt, homeCheer, awayCheer) {
      t += dt; uT.value = t;
      hc += ((homeCheer ? 1 : 0) - hc) * Math.min(1, dt * 3); ac += ((awayCheer ? 1 : 0) - ac) * Math.min(1, dt * 3);
      uCheer.value.set(hc, ac);
    },
  };
}
// (5.0) where a DERBY-DAY giant banner goes in a bowl: laid over the home end's lower tier (the end the away fans aren't in)
function tifoSpot(bowl, o0, h0, o1, h1, awayEnd) {
  const sx = awayEnd === 1 ? -1 : 1, off = (o0 + o1) / 2 + 0.6, len = Math.hypot(o1 - o0, h1 - h0);
  return { pos: new THREE.Vector3(sx * (bowl.A + off + 0.5), (h0 + h1) / 2 + 2.1, 0), rotY: sx > 0 ? -Math.PI / 2 : Math.PI / 2, tilt: Math.atan2(h1 - h0, o1 - o0), w: Math.min(40, bowl.B * 0.75), h: len * 0.8 };
}
function awayBanner(group, away, len, pos, rotY) {
  const { c, g } = hi(1024, 64);
  g.fillStyle = away.c1; g.fillRect(0, 0, 1024, 64);
  g.fillStyle = away.c2; g.fillRect(0, 0, 1024, 7); g.fillRect(0, 57, 1024, 7);
  g.fillStyle = away.c2; g.font = '900 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(`${away.name.toUpperCase()} · AWAY FANS`, 512, 33);
  const t = canvasTex(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(len, len / 16), new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }));
  m.position.copy(pos); m.rotation.y = rotY; group.add(m);
}

// away supporters: n materials, each with the SAME people drawn three ways (sitting / cheering / upset)
function awayMats(ctx, opts, n) {
  ctx.away = ctx.away || { mats: [] };
  const mats = [];
  for (let i = 0; i < n; i++) {
    const seed = 1000 + ctx.away.mats.length * 7919 + i;
    const o = { ...opts, kit: ctx.awayKit, seed, fill: Math.max(0.8, opts.fill || 0.9) };
    const set = { sit: crowdStrip({ ...o, pose: 'sit' }), cheer: crowdStrip({ ...o, pose: 'cheer' }), mad: crowdStrip({ ...o, pose: 'mad' }) };
    const m = new THREE.MeshLambertMaterial({ map: set.sit, alphaTest: 0.5, side: THREE.DoubleSide });
    ctx.away.mats.push({ m, set });
    mats.push(m);
  }
  return mats;
}

// Tiered seating around the bowl: a dark stepped floor plus one upright row of fans per step.
function crowdTiers(outer, ctx, bowl, o0, h0, o1, h1, rows, opts = {}) {
  const group = new THREE.Group(); outer.add(group);   // (0.8: merged at the end)
  const strips = [0, 1, 2, 3].map(() => crowdStrip(opts));
  ctx.crowdTex.push(...strips);
  const mats = strips.map((t) => new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide }));
  // AWAY END (career matches): a block of the lower tier behind the goal the away team defends,
  // in the away club's colours (t = π is the west end, t = 0 the east end)
  const tc = ctx.awayEnd === 1 ? 0 : Math.PI;
  const A = ctx.awayKit && opts.awayHere ? { t0: tc - 0.34, t1: tc + 0.34, mats: awayMats(ctx, opts, 4) } : null;
  if (A) {
    const p = ringPoint(bowl, tc, o0 + 2);
    ctx.awayFlareAt = new THREE.Vector3(p[0], h0 + 1.2, 0); ctx.awayAlong = new THREE.Vector3(0, 0, 1);
    const f = ringPoint(bowl, tc, -0.15);
    if (ctx.awayTeam) awayBanner(group, ctx.awayTeam, 18, new THREE.Vector3(f[0], 0.8, 0), tc === 0 ? -Math.PI / 2 : Math.PI / 2);
  }
  // (5.0) FLAGS: fans here and there in the lower tier wave flags (home colours; away colours in the away end)
  if (opts.awayHere) {
    ctx.flagSpots = ctx.flagSpots || [];
    const homeT = ctx.awayEnd === 1 ? Math.PI : 0;   // (not in front of the home end's derby banner)
    for (let i = 0; i < 130; i++) {
      const t = Math.random() * Math.PI * 2, d = Math.abs(Math.atan2(Math.sin(t - homeT), Math.cos(t - homeT)));
      if (d < 0.42) continue;
      const r = 1 + Math.floor(Math.random() * Math.max(1, rows - 4)), off = o0 + (o1 - o0) * (r + 0.5) / rows, h = h0 + (h1 - h0) * r / rows + 1.3;
      const [x, z] = ringPoint(bowl, t, off), away = !!(A && Math.abs(Math.atan2(Math.sin(t - (A.t0 + A.t1) / 2), Math.cos(t - (A.t0 + A.t1) / 2))) < (A.t1 - A.t0) / 2);
      ctx.flagSpots.push({ x, y: h, z, yaw: Math.atan2(-x, -z), away });
    }
  }
  const prof = [];
  let perim = 0, prev = ringPoint(bowl, 0, o0);
  for (let i = 1; i <= 200; i++) { const p = ringPoint(bowl, (i / 200) * Math.PI * 2, o0); perim += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; }
  const repeats = Math.round(perim / 40);
  for (let r = 0; r <= rows; r++) {
    const off = o0 + (o1 - o0) * r / rows, h = h0 + (h1 - h0) * r / rows;
    if (r > 0) prof.push([off, h0 + (h1 - h0) * (r - 1) / rows]);
    prof.push([off, h]);
    if (r < rows) {
      const prof2 = [[off + 0.15, h], [off + 0.15, h + 1.15]];
      if (A) {   // home fans everywhere except the away block
        group.add(loft(bowl, prof2, mats[r % 4], 40, repeats * (2 * Math.PI - (A.t1 - A.t0)) / (2 * Math.PI), A.t1, A.t0 + Math.PI * 2));
        group.add(loft(bowl, prof2, A.mats[r % 4], 40, Math.max(1, Math.round(repeats * (A.t1 - A.t0) / (2 * Math.PI))), A.t0, A.t1));
      } else group.add(loft(bowl, prof2, mats[r % 4], 40, repeats));
    }
  }
  group.add(loft(bowl, prof, new THREE.MeshLambertMaterial({ color: opts.floor || 0x2a2d35, side: THREE.DoubleSide })));
  mergeByMaterial(group);   // (0.8) rows that show the same crowd picture become one mesh
}

// Straight stand (club ground): sloped seating, back wall, optional roof
function straightStand(group, len, x, z, rotY, crowdOpts, { rows = 8, roof = true, color = 0x374151, ctx = null }) {
  const grp = new THREE.Group();
  const step = 0.85, rise = 0.5, depth = rows * step, height = rows * rise;
  // stepped concrete + one upright row of fans per step
  const floor = new THREE.MeshLambertMaterial({ color: 0x4b5058 });
  const away = ctx && ctx.awayKit && crowdOpts.awayHere;   // this stand is the AWAY end
  const strips = away ? null : [0, 1, 2].map(() => crowdStrip(crowdOpts));
  if (ctx && strips) ctx.crowdTex.push(...strips);
  const aMats = away ? awayMats(ctx, crowdOpts, 3) : null;
  if (away) for (const m of aMats) for (const t of Object.values(ctx.away.mats.find((a) => a.m === m).set)) t.repeat.set(len / 40, 1);
  // (0.8) one material per crowd picture (not one per row), so the rows can be merged
  const rowMats = away ? null : strips.map((st) => {
    const tex = st.clone(); tex.needsUpdate = true; tex.repeat.set(len / 40, 1);
    if (ctx) ctx.crowdTex.push(tex);
    return new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
  });
  for (let r = 0; r < rows; r++) {
    const zf = -r * step, yb = 1.0 + r * rise;
    const tread = new THREE.Mesh(new THREE.BoxGeometry(len, rise, step), floor);
    tread.position.set(0, yb - rise / 2, zf - step / 2); grp.add(tread);
    const mat = away ? aMats[r % 3] : rowMats[r % 3];
    const fans = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.15), mat);
    fans.position.set(0, yb + 0.575, zf - 0.2); grp.add(fans);
  }
  const wallMat = new THREE.MeshLambertMaterial({ color });
  const front = new THREE.Mesh(new THREE.BoxGeometry(len, 1.0, 0.3), wallMat); front.position.set(0, 0.5, 0.1); grp.add(front);
  const back = new THREE.Mesh(new THREE.BoxGeometry(len, height + 3.5, 0.4), wallMat);
  back.position.set(0, (height + 3.5) / 2, -depth - 0.2); grp.add(back);
  for (const sx of [-1, 1]) {
    const end = new THREE.Mesh(new THREE.BoxGeometry(0.4, height + 3.5, depth), wallMat);
    end.position.set(sx * len / 2, (height + 3.5) / 2, -depth / 2); grp.add(end);
  }
  if (roof) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(len + 1, 0.25, depth + 2), new THREE.MeshLambertMaterial({ color: 0xd1d5db }));
    r.position.set(0, height + 4.2, -depth / 2 + 0.6); r.rotation.x = -0.06; grp.add(r);
    const postMat = new THREE.MeshLambertMaterial({ color: 0x6b7280 });
    for (let px = -len / 2 + 2; px <= len / 2 - 2; px += 12) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, height + 4.2, 8), postMat);
      p.position.set(px, (height + 4.2) / 2, 0.4); grp.add(p);
    }
  }
  mergeByMaterial(grp);   // (0.8) a stand is a handful of meshes, not dozens
  grp.position.set(x, 0, z); grp.rotation.y = rotY;
  group.add(grp);
  // (5.0) a few fans wave flags
  if (ctx) {
    ctx.flagSpots = ctx.flagSpots || [];
    const n = Math.round(len / 5), c = Math.cos(rotY), s = Math.sin(rotY);
    for (let i = 0; i < n; i++) {
      const lx = (Math.random() - 0.5) * (len - 4), r = Math.floor(Math.random() * Math.max(1, rows - 1)), lz = -r * step - 0.35, y = 1.0 + r * rise + 1.3;
      ctx.flagSpots.push({ x: x + lx * c + lz * s, y, z: z - lx * s + lz * c, yaw: rotY, away: !!away });
    }
  }
}

// (0.8) static scenery (trees, pylons, fence posts) goes in one sub-group that is merged at the end
function scenery(group) {
  if (!group.userData.scenery) { const sc = new THREE.Group(); group.add(sc); group.userData.scenery = sc; }
  return group.userData.scenery;
}
const SCENE_MATS = {};
const sceneMat = (key, make) => SCENE_MATS[key] || (SCENE_MATS[key] = make());
function pylon(group, x, z) {
  group = scenery(group);
  const mat = sceneMat('pylon', () => new THREE.MeshLambertMaterial({ color: 0x9ca3af }));
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 24, 6), mat);
  pole.position.set(x, 12, z); group.add(pole);
  const head = new THREE.Mesh(new THREE.BoxGeometry(4, 2.4, 0.5), mat);
  head.position.set(x, 24.5, z); head.lookAt(0, 0, 0); group.add(head);
  const lamps = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2), sceneMat('pylonLamp', () => new THREE.MeshBasicMaterial({ color: 0xf8fafc })));
  lamps.position.set(x, 24.5, z); lamps.lookAt(0, 0, 0); lamps.translateZ(0.3); group.add(lamps);
}

function tree(group, x, z, s, snowy, lights = false) {
  group = scenery(group);
  let bulbMats = [];
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25 * s, 0.35 * s, 2 * s, 6), sceneMat('trunk', () => new THREE.MeshLambertMaterial({ color: 0x5b3a22 })));
  trunk.position.set(x, s, z); group.add(trunk);
  // snowy (night) trees glow faintly so they don't vanish against the dark sky
  const leaf = sceneMat(snowy ? 'leafSnow' : 'leaf', () => new THREE.MeshLambertMaterial({ color: snowy ? 0x1f6e3a : 0x2f6b2a, emissive: snowy ? 0x0c3a1c : 0x000000 }));
  const snow = sceneMat('treeSnow', () => new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
  for (let i = 0; i < 3; i++) {
    const r = (2.4 - i * 0.6) * s, h = 2.6 * s, y = (1.6 + i * 1.5) * s + h / 2;
    const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), leaf); c.position.set(x, y, z); group.add(c);
    if (snowy) { const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.45, h * 0.35, 10), snow); cap.position.set(x, y + h * 0.33, z); group.add(cap); }
  }
  if (lights) {
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.6 * s), new THREE.MeshBasicMaterial({ color: 0xffd34d }));
    star.position.set(x, (1.6 + 3 + 1.3) * s + 1.6 * s, z); group.add(star);
    const cols = [0xff4040, 0xffd34d, 0x40a0ff, 0x40ff80, 0xff4040, 0xffd34d, 0x40a0ff, 0x40ff80];
    const bulbs = cols.map((c) => { const m = new THREE.MeshBasicMaterial({ color: c }); m.userData.base = new THREE.Color(c); return m; });
    bulbMats = bulbs;
    for (let i = 0; i < 70; i++) {
      const t = Math.random(), y = (1.8 + t * 5.5) * s, r = (2.3 - t * 1.9) * s, a = Math.random() * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.12 * s, 6, 4), bulbs[i % bulbs.length]);
      b.position.set(x + Math.cos(a) * r, y, z + Math.sin(a) * r); group.add(b);
    }
  }
  return bulbMats;
}

function snowman(group, x, z) {
  const white = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const coal = new THREE.MeshLambertMaterial({ color: 0x111111 });
  const face = Math.atan2(-x, -z); // look toward the centre spot
  const grp = new THREE.Group();
  [[0.6, 0.6], [0.42, 1.45], [0.3, 2.05]].forEach(([r, y]) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), white); b.position.y = y; grp.add(b);
  });
  for (const ex of [-0.1, 0.1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), coal); e.position.set(ex, 2.12, 0.27); grp.add(e); }
  for (const by of [1.3, 1.5, 1.7]) { const bt = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), coal); bt.position.set(0, by, 0.4); grp.add(bt); }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 8), new THREE.MeshLambertMaterial({ color: 0xf97316 }));
  nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.03, 0.42); grp.add(nose);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 8, 20), new THREE.MeshLambertMaterial({ color: 0xdc2626 }));
  scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.78; grp.add(scarf);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.4, 0.05), scarf.material); tail.position.set(0.18, 1.6, 0.3); grp.add(tail);
  const stickMat = new THREE.MeshLambertMaterial({ color: 0x5b3a22 });
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.8, 5), stickMat);
    arm.position.set(sx * 0.65, 1.6, 0); arm.rotation.z = sx * -1.0; grp.add(arm);
  }
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 16), coal); brim.position.y = 2.32; grp.add(brim);
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.35, 16), coal); hat.position.y = 2.5; grp.add(hat);
  grp.position.set(x, 0, z); grp.rotation.y = face; group.add(grp);
}

// falling snow — a cloud of points that drifts down and wraps around
function snowfall(group) {
  const n = 3500, pos = new Float32Array(n * 3), SX = 150, SY = 40, SZ = 110;
  for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * SX; pos[i * 3 + 1] = Math.random() * SY; pos[i * 3 + 2] = (Math.random() - 0.5) * SZ; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dot = document.createElement('canvas'); dot.width = dot.height = 32;
  const dg = dot.getContext('2d'), rg = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
  rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.5, 'rgba(255,255,255,0.6)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  dg.fillStyle = rg; dg.fillRect(0, 0, 32, 32);
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(dot), color: 0xffffff, size: 0.07, transparent: true, depthWrite: false }));
  group.add(pts);
  let t = 0;
  return (dt) => {
    t += dt;
    for (let i = 0; i < n; i++) {
      let y = pos[i * 3 + 1] - dt * (0.8 + (i % 7) * 0.08);
      if (y < 0) y += SY;
      pos[i * 3 + 1] = y;
      pos[i * 3] += Math.sin(t * 0.7 + i) * dt * 0.25;
    }
    geo.attributes.position.needsUpdate = true;
  };
}

function clubhouse(group, x, z, rotY) {
  const { c, g } = hi(256, 128);
  g.fillStyle = '#9a4a32'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 0; y < 128; y += 6) g.fillRect(0, y, 256, 1);
  g.fillStyle = '#cde3f5';
  for (let i = 0; i < 6; i++) { g.fillRect(14 + i * 40, 22, 24, 30); g.fillRect(14 + i * 40, 74, 24, 30); }
  const grp = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(24, 8, 10), new THREE.MeshLambertMaterial({ map: canvasTex(c) }));
  body.position.y = 4; grp.add(body);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 25, 3, 1), new THREE.MeshLambertMaterial({ color: 0x374151 }));
  roof.rotation.z = Math.PI / 2; roof.rotation.x = Math.PI / 6; roof.scale.set(1, 1, 0.5); roof.position.y = 9.2; grp.add(roof);
  grp.position.set(x, 0, z); grp.rotation.y = rotY; group.add(grp);
}

function trainingBuilding(group, x, z) {
  const { c, g } = hi(512, 128);
  g.fillStyle = '#e5e7eb'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#1e293b'; g.fillRect(0, 40, 512, 52);
  g.fillStyle = '#38bdf8'; for (let i = 0; i < 16; i++) g.fillRect(6 + i * 32, 44, 26, 44);
  g.fillStyle = '#0f172a'; g.font = 'bold 28px sans-serif'; g.fillText('VRCM TRAINING CENTRE', 120, 30);
  const b = new THREE.Mesh(new THREE.BoxGeometry(60, 9, 14), new THREE.MeshLambertMaterial({ map: canvasTex(c) }));
  b.position.set(x, 4.5, z); group.add(b);
}

function fence(group, fx, fz, h) {
  const pts = [], step = 0.5;
  const line = (a, b) => pts.push(...a, ...b);
  const side = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / step);
    for (let i = 0; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; line([x, 0, z], [x, h, z]); }
    for (let y = 0; y <= h; y += step) line([ax, y, az], [bx, y, bz]);
  };
  side(-fx, -fz, fx, -fz); side(-fx, fz, fx, fz); side(-fx, -fz, -fx, fz); side(fx, -fz, fx, fz);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  group.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x14532d, transparent: true, opacity: 0.55 })));
  const postMat = new THREE.MeshLambertMaterial({ color: 0x14532d }), sc = scenery(group);
  for (const [ax, az, bx, bz] of [[-fx, -fz, fx, -fz], [-fx, fz, fx, fz], [-fx, -fz, -fx, fz], [fx, -fz, fx, fz]]) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 5);
    for (let i = 0; i <= n; i++) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, h, 6), postMat);
      p.position.set(ax + (bx - ax) * i / n, h / 2, az + (bz - az) * i / n); sc.add(p);
    }
  }
}

// 3 m × 1.2 m mini goal; rotY = which way it faces (0 = facing +z)
function miniGoal(group, ctx, x, z, rotY) {
  const w = 3, h = 1.2, d = 1, pr = 0.04;
  const grp = new THREE.Group();
  const white = new THREE.MeshLambertMaterial({ color: 0xffffff });
  for (const px of [-w / 2, w / 2]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, h, 8), white); p.position.set(px, h / 2, 0); grp.add(p); }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, w, 8), white); bar.rotation.z = Math.PI / 2; bar.position.y = h; grp.add(bar);
  const pts = [];
  for (let px = -w / 2; px <= w / 2 + 1e-6; px += 0.15) pts.push(px, 0, -d, px, h, -d, px, h, 0, px, h, -d);
  for (let y = 0; y <= h + 1e-6; y += 0.15) pts.push(-w / 2, y, -d, w / 2, y, -d);
  const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  grp.add(new THREE.LineSegments(ng, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 })));
  grp.position.set(x, 0, z); grp.rotation.y = rotY; group.add(grp);
  grp.updateMatrixWorld(true);
  const V = (a, b, c) => new THREE.Vector3(a, b, c).applyMatrix4(grp.matrixWorld);
  ctx.colliders.push({ a: V(-w / 2, 0, 0), b: V(-w / 2, h, 0), r: pr }, { a: V(w / 2, 0, 0), b: V(w / 2, h, 0), r: pr }, { a: V(-w / 2, h, 0), b: V(w / 2, h, 0), r: pr });
  // back of the net stops the ball (as a fat bar along the bottom-back)
  ctx.colliders.push({ a: V(-w / 2, 0.3, -d), b: V(w / 2, 0.3, -d), r: 0.3, soft: true, bounce: 0.1 });
}

// Big screen. screen.show(text, sub) changes it.
function buildScreen(group, x, y, width, text, sub, onPoles = false) {
  const { c, g } = hi(512, 256);
  const tex = canvasTex(c);
  const draw = (t, s) => {
    g.fillStyle = '#04060c'; g.fillRect(0, 0, 512, 256);
    const grd = g.createLinearGradient(0, 0, 512, 256); grd.addColorStop(0, '#0f1c3d'); grd.addColorStop(1, '#09112a');
    g.fillStyle = grd; g.fillRect(8, 8, 496, 240);
    g.fillStyle = '#fff'; g.font = `italic 900 ${t.length > 7 ? 60 : 78}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(t, 256, 112);
    g.fillStyle = '#38bdf8'; g.fillRect(156, 162, 200, 4);
    if (s) { g.fillStyle = '#cbd5e1'; g.font = 'bold 30px sans-serif'; g.fillText(s, 256, 204); }
    tex.needsUpdate = true;
  };
  draw(text, sub);
  const h = width / 2;
  const grp = new THREE.Group();
  grp.add(new THREE.Mesh(new THREE.BoxGeometry(width, h, 0.8), new THREE.MeshLambertMaterial({ color: 0x0b0d12 })));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.95, h * 0.92), new THREE.MeshBasicMaterial({ map: tex, fog: false }));
  face.position.z = 0.41; grp.add(face);
  if (onPoles) for (const px of [-width / 3, width / 3]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, y, 8), new THREE.MeshLambertMaterial({ color: 0x4b5563 }));
    p.position.set(px, -y / 2, -0.2); grp.add(p);
  }
  grp.position.set(x, y, 0); grp.rotation.y = -Math.PI / 2;
  group.add(grp);
  // only redraw when the words change (re-sending the picture every frame made the game lag when you looked at it)
  let lastT = text, lastS = sub ?? '';
  return { group: grp, show: (t, s) => { s = s ?? ''; if (t === lastT && s === lastS) return; lastT = t; lastS = s; draw(t, s); } };
}

// Goals: posts, crossbar, fine white net. Returns ball colliders.
function buildGoal(group, side, nets = null) {
  const { width: gw, height: gh, depth: gd, postRadius: pr } = CONFIG.goal;
  const x = side * (L / 2);
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.05 });
  // soft shadow of the goal frame on the grass
  const shg = new THREE.Mesh(new THREE.PlaneGeometry(gd + 0.8, gw + 0.8), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.18, depthWrite: false }));
  shg.rotation.x = -Math.PI / 2; shg.position.set(x + side * gd / 2, 0.008, 0); group.add(shg);
  const grp = new THREE.Group();
  for (const z of [-gw / 2, gw / 2]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, gh + pr, 14), white);
    p.position.set(x, (gh + pr) / 2, z); grp.add(p);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, gw + pr * 2, 14), white);
  bar.rotation.x = Math.PI / 2; bar.position.set(x, gh, 0); grp.add(bar);
  const xb = x + side * gd;
  // (2.0) thin dark stanchions at the back corners hold the net up
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.5, metalness: 0.3 });
  for (const z of [-gw / 2, gw / 2]) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, gh, 8), dark);
    s.position.set(xb + side * 0.03, gh / 2, z + Math.sign(z) * 0.03); grp.add(s);
  }
  // (2.0) a real-looking net: square mesh, sagging roof, rounded back, bulges when the ball hits it
  const net = buildNet(grp, x, side, gw, gh, gd);
  if (nets) nets.push(net);
  group.add(grp);
  const V = (a, b, c) => new THREE.Vector3(a, b, c);
  return [
    { a: V(x, 0, -gw / 2), b: V(x, gh, -gw / 2), r: pr },
    { a: V(x, 0, gw / 2), b: V(x, gh, gw / 2), r: pr },
    { a: V(x, gh, -gw / 2), b: V(x, gh, gw / 2), r: pr },
  ];
}

// Shooting-practice target rings in the four corners of the goal you attack.
function buildTargets(group, side) {
  const { width: gw, height: gh } = CONFIG.goal;
  const { c, g } = hi(128, 128);
  g.strokeStyle = '#ffffff'; g.lineWidth = 7;
  for (const r of [58, 38]) { g.beginPath(); g.arc(64, 64, r, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = '#38bdf8'; g.beginPath(); g.arc(64, 64, 16, 0, Math.PI * 2); g.fill();
  const tex = canvasTex(c);
  const r = 0.38, x = side * (L / 2 + 0.25), list = [];
  for (const z of [-gw / 2 + 0.5, gw / 2 - 0.5]) for (const y of [0.5, gh - 0.5]) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    m.position.set(x, y, z); m.rotation.y = -side * Math.PI / 2;
    group.add(m); list.push({ mesh: m, y, z, r, flash: 0 });
  }
  return list;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
