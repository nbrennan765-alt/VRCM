// ============================================================
// managers.js — every club's MANAGER (0.6)
// Each club has its own made-up manager (the same one all season):
// a name that fits the club's country, a smart suit or the club's
// tracksuit, and grey or dark hair. On match day he stands in front
// of his DUGOUT by the halfway line, follows the play, shouts
// instructions and reacts to goals, fouls and you. Before the match
// he gives the team talk in the locker room.
// All names are invented, not real managers.
// ============================================================
import * as THREE from 'three';
import { mergeByMaterial } from './merge.js';
import { badgeCanvas } from './teams.js';

const NAMES = {
  eng: [['Steve', 'Gary', 'Paul', 'Mark', 'Neil', 'Graham', 'Darren', 'Ian', 'Shaun', 'Martin', 'Rob', 'Tony', 'Phil', 'Craig', 'Dean', 'Wayne'],
    ['Ashworth', 'Bramley', 'Coulson', 'Dawlish', 'Everett', 'Fenwick', 'Garside', 'Hartley', 'Kirkby', 'Lacey', 'Mercer', 'Pryce', 'Rowley', 'Stanton', 'Tilling', 'Holroyd', 'Brierley', 'Yeadon']],
  esp: [['Javier', 'Iñigo', 'Álvaro', 'Rubén', 'Sergio', 'Óscar', 'Raúl', 'Marcos', 'Diego', 'Pablo', 'Andrés', 'Jorge'],
    ['Arriaga', 'Belmonte', 'Calvete', 'Durán', 'Escobedo', 'Ferrándiz', 'Galindo', 'Herrador', 'Iriarte', 'Lozano', 'Montalbán', 'Navascués', 'Olabarri', 'Peñalver', 'Quintanar', 'Robledo', 'Salcedo', 'Urquiza']],
  ger: [['Matthias', 'Stefan', 'Thomas', 'Andreas', 'Holger', 'Uwe', 'Dirk', 'Markus', 'Frank', 'Ralf', 'Sven', 'Tobias'],
    ['Brückner', 'Dahlke', 'Eckhardt', 'Falkner', 'Grothe', 'Hennig', 'Ilgner', 'Kästner', 'Lindemann', 'Mertens', 'Nolte', 'Ostermann', 'Pohl', 'Reinholz', 'Sommerfeld', 'Thiele', 'Vogler', 'Wendt']],
  ita: [['Massimo', 'Stefano', 'Roberto', 'Giorgio', 'Luca', 'Paolo', 'Fabio', 'Marco', 'Sandro', 'Davide', 'Enrico', 'Vittorio'],
    ['Bellandi', 'Carrozza', 'Ferrigno', 'Galletti', 'Lanzoni', 'Marchetto', 'Nardella', 'Pellegatti', 'Quaranta', 'Rinaldelli', 'Sabatelli', 'Tosatti', 'Ubaldi', 'Vannucci', 'Zaccheo', 'Bertolazzi']],
  fra: [['Laurent', 'Olivier', 'Philippe', 'Christophe', 'Frédéric', 'Sébastien', 'Pascal', 'Nicolas', 'Julien', 'Yannick', 'Bruno', 'Hervé'],
    ['Aubertin', 'Barrière', 'Chauvel', 'Delorme', 'Fauvel', 'Guérin', 'Hébrard', 'Jolivet', 'Lemaire', 'Marchal', 'Noirot', 'Perrault', 'Roussel', 'Sauvage', 'Thibault', 'Vasseur']],
};
const COUNTRY = { 1: 'eng', 2: 'eng', 3: 'esp', 4: 'esp', 5: 'ger', 6: 'ger', 7: 'ita', 8: 'ita', 9: 'fra', 10: 'fra' };
const SUITS = ['#111827', '#1e293b', '#374151', '#1c1917'];
const HAIR = ['#9ca3af', '#d1d5db', '#1f2937', '#4b2e1f', '#6b7280'];
function hashS(str) { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }

// the club's manager: { name, short, suit (true) or tracksuit, colours, hair }
const CACHE = new Map();
export function managerOf(team) {
  if (CACHE.has(team.id)) return CACHE.get(team.id);
  const h = hashS(team.id + ':manager'), [F, L] = NAMES[COUNTRY[team.div] || 'eng'];
  const first = F[h % F.length], last = L[(h >>> 7) % L.length];
  const suit = ((h >>> 13) % 10) < 6;
  const M = { name: `${first} ${last}`, short: last, suit, colour: suit ? SUITS[(h >>> 17) % SUITS.length] : team.c1, hair: HAIR[(h >>> 21) % HAIR.length] };
  CACHE.set(team.id, M);
  return M;
}
// his clothes as a "kit" for the player model (plus long trousers and sleeves, see buildManager)
export function managerKit(team) {
  const M = managerOf(team);
  if (M.suit) return { shirt: M.colour, shorts: M.colour, socks: M.colour, trim: '#e5e7eb', second: M.colour, pattern: 'plain', badge: badgeCanvas(team, 128) };
  const dark = '#111827';
  return { shirt: team.c1, shorts: dark, socks: dark, trim: team.c2, second: team.c2, pattern: 'plain', badge: badgeCanvas(team, 128) };
}
// build him with the match's player builder: long trousers, long sleeves, black shoes, no number
export function buildManager(H, team) {
  const M = managerOf(team), kit = managerKit(team), mats = H.kitMats(kit);
  const cloth = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, envMapIntensity: 0.3 });
  const mesh = H.buildPlayer(mats, 0, false, {
    noNumber: true, boot: 0x0b0b0b, hair: new THREE.MeshStandardMaterial({ color: M.hair, roughness: 0.9 }),
    trousers: cloth(M.suit ? M.colour : '#111827'), jacket: cloth(M.suit ? M.colour : team.c1),
  });
  mesh.userData.manager = M;
  return mesh;
}

// a DUGOUT: a bench with club-coloured seats under a see-through curved roof
export function buildDugout(team, width = 6) {
  const g = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.5, metalness: 0.4 });
  const seat = new THREE.MeshStandardMaterial({ color: team.c1, roughness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xbfd9ff, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
  const D = 1.5, Hh = 2.0;
  // floor plate + back wall
  const floor = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, D), frame); floor.position.set(0, 0.03, 0); g.add(floor);
  const back = new THREE.Mesh(new THREE.BoxGeometry(width, Hh, 0.06), glass); back.position.set(0, Hh / 2, -D / 2); g.add(back);
  // roof: a glass panel sloping down towards the pitch
  const roof = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, D + 0.2), glass); roof.position.set(0, Hh - 0.12, 0.05); roof.rotation.x = 0.16; g.add(roof);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.06), frame); rim.position.set(0, Hh - 0.25, D / 2 + 0.1); g.add(rim);
  // side panels + frame posts
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.05, Hh, D), glass); side.position.set(sx * width / 2, Hh / 2, 0); g.add(side);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, Hh + 0.2, 0.08), frame); post.position.set(sx * width / 2, (Hh + 0.2) / 2, -D / 2); g.add(post);
  }
  // the bench: a row of club-coloured bucket seats
  const n = Math.floor(width / 0.62);
  for (let i = 0; i < n; i++) {
    const x = -width / 2 + 0.31 + i * ((width - 0.62) / Math.max(1, n - 1));
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.45), seat); s.position.set(x, 0.48, -D / 2 + 0.38); g.add(s);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.07), seat); b.position.set(x, 0.78, -D / 2 + 0.15); g.add(b);
  }
  const bench = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.42, 0.5), frame); bench.position.set(0, 0.23, -D / 2 + 0.38); g.add(bench);
  g.userData.seatX = (i) => -width / 2 + 0.31 + i * ((width - 0.62) / Math.max(1, n - 1));
  g.userData.seatZ = -D / 2 + 0.42;
  mergeByMaterial(g);   // (0.8) ~25 pieces → 3 meshes (frame, glass, seats)
  return g;
}

// ---------- TEAM TALKS (0.6) ----------
// Each line is { t: text, m: '' | 'good' | 'mad' } (good = green bubble, mad = red bubble and
// arms out). Lots of different lines, picked from what's going on: the opponent, the table,
// last week's result, derbies, cup ties, home or away, how they play, and you.
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const L = (t, m = '') => ({ t, m });
const STYLE_TIP = {
  possession: ['They love to pass. Press them!', 'They keep the ball. Hunt it!'],
  direct: ['They go long. Win the headers!', 'Long balls coming. Be ready!'],
  shooter: ['They shoot from anywhere. Block it!', 'Close them down. They love a shot!'],
  counter: ["They counter fast. Don't lose it!", 'Watch the counter-attack!'],
  wings: ['They go down the wings. Stop the crosses!', 'Watch their wingers!'],
};
const TRAIT_TIP = {
  highPress: ['They press high. Move it quick!', 'They press. Play one-touch!'],
  quick: ['They play fast. Stay switched on!'],
  patient: ['They are patient. Stay focused!'],
  physical: ["They're big lads. Be brave!", "They're physical. Stand up to them!"],
  deep: ['They sit deep. Be patient!', 'They defend deep. Shoot from range!'],
  flair: ['They have skill. Stay on your feet!'],
  aerial: ["They're strong in the air. Keep it on the floor!"],
  clinical: ["They don't miss chances. Give them nothing!"],
};
const JOBS = {
  GK: ['keep us in it!', 'command your box!', 'keep a clean sheet!', 'start our attacks!'],
  DEF: ['keep it tight!', 'win every header!', 'no silly fouls!', 'talk to the back line!', 'stop their striker!'],
  MID: ['run the midfield!', 'get on the ball!', 'find the strikers!', 'win it back for us!', 'make things happen!'],
  ATT: ['get us a goal!', 'be in the box!', 'shoot when you can!', 'make their keeper work!', 'run in behind!'],
};
const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th');

// before the match. c = { opp, shape, you, line, big: {kind, label} | null, cup: {name, final} | null,
//   home, ourPos, oppPos, week, last: 'W' | 'D' | 'L' | null, diff (our rating − theirs),
//   style, trait, danger (their best player's surname), goals (your league goals), apps }
export function teamTalk(c) {
  const me = c.you || 'You', out = [];
  out.push(L(pick(['Right, lads, listen up!', 'Gather round, lads!', 'Okay, eyes on me!', 'Quiet! Listen in.', 'Right, boys. Big one today.'])));
  // what kind of game it is
  const B = c.big && c.big.kind;
  if (c.cup && c.cup.final) out.push(L("It's a final, lads!"), L(pick(['Win this and we lift the cup!', 'Nobody remembers the losers!'])));
  else if (c.cup) out.push(L(`It's the ${c.cup.name}!`), L(pick(['Win or go home!', 'Get us into the next round!'])));
  else if (B === 'derby') out.push(L("It's derby day!"), L(pick(['This one is for the fans!', 'The whole city is watching!'])));
  else if (B === 'title') out.push(L(`It's ${c.opp}. Top of the table!`), L(pick(['Win this and the title is ours!', 'This is the big one!'])));
  else if (c.diff <= -6) out.push(L(`It's ${c.opp} today.`), L(pick(['Nobody thinks we can win.', "They think it's an easy game."])), L("Let's prove them wrong!", 'good'));
  else if (c.diff >= 6) out.push(L(`It's ${c.opp} today.`), L(pick(['We should beat this lot.', 'We are the better team.'])), L(pick(["But don't take them lightly!", 'So show it!'])));
  else out.push(L(pick([`It's ${c.opp} today.`, `We've got ${c.opp}.`, `Today it's ${c.opp}.`])));
  // the table
  if (c.week >= 4 && c.ourPos && !c.cup && B !== 'title') {
    if (c.ourPos === 1) out.push(L(pick(["We're top. Let's stay there!", 'Top of the league. Keep it up!'])));
    else if (c.ourPos <= 4) out.push(L(`We're ${ord(c.ourPos)}. Keep pushing!`));
    else if (c.ourPos >= 17) out.push(L(pick(["We're in trouble down there.", "We need points. Now!"]), 'mad'));
    if (c.oppPos === 1 && c.ourPos !== 1) out.push(L("They're top. Knock them off!"));
  }
  // last week
  if (c.week === 0 && !c.cup) out.push(L(pick(['First game of the season!', 'New season, lads!'])));
  else if (c.last === 'W') out.push(L(pick(['Great win last week. Same again!', 'Good win last time. Keep it going!'])));
  else if (c.last === 'L') out.push(L(pick(['We lost last week. Put it right!', 'Last week was not good enough!']), 'mad'));
  else if (c.last === 'D') out.push(L(pick(['A draw last week. Today we want three!', 'One point last week. Not enough!'])));
  // home or away
  if (c.home) out.push(L(pick(['Our fans are here. Give them something!', 'Home game. Make it a fortress!', 'Get the crowd going!'])));
  else out.push(L(pick(['Away from home. Shut their fans up!', "It's loud here. Stay calm!", 'Our fans travelled. Do it for them!'])));
  // the plan
  // (0.8) the shape changes with the opponent
  if (c.usual && c.usual !== c.shape) out.push(L(pick([`New plan today: ${c.shape}, not our usual ${c.usual}.`, `They play ${c.theirs}. So we go ${c.shape}!`, `We change it up: ${c.shape} against their ${c.theirs}.`])));
  else out.push(L(pick([`We play ${c.shape}.`, `${c.shape} today. Keep your shape!`, c.theirs ? `Our ${c.shape} against their ${c.theirs}.` : `Same shape: ${c.shape}.`])));
  const tips = [...(STYLE_TIP[c.style] || []), ...(TRAIT_TIP[c.trait] || [])];
  if (tips.length) out.push(L(pick(tips)));
  if (c.danger && Math.random() < 0.6) out.push(L(pick([`Watch ${c.danger}. He's their best!`, `Don't give ${c.danger} any space!`])));
  // injuries + fitness (0.8)
  if (c.mateOut) out.push(L(pick([`${c.mateOut} is injured. Someone step up!`, `No ${c.mateOut} today. Next man up!`])));
  if (c.back) out.push(L(pick([`${me}, good to have you back!`, `${me}, welcome back. Show them what we missed!`]), 'good'));
  else if (c.fit && c.fit < 65) out.push(L(pick([`${me}, you look tired. Pace yourself.`, `${me}, you're not fully fit. Be smart.`])));
  // you
  if (c.rumour) out.push(L(pick([`${me}, ignore the ${c.rumour} rumours!`, `${me}, forget ${c.rumour}. Focus on today!`, `I read the rumours, ${me}. Show them today!`])));
  const line = c.line === 'GK' || c.line === 'DEF' || c.line === 'MID' ? c.line : 'ATT';
  if (line === 'ATT' && c.goals >= 3) out.push(L(`${me}, ${c.goals} goals so far. Get another!`, 'good'));
  else if (line === 'ATT' && c.apps >= 3 && c.goals === 0) out.push(L(`${me}, your goal is coming!`, 'good'));
  else out.push(L(`${me}, ${pick(JOBS[line])}`));
  out.push(L(pick(['Win your battles!', 'Pass and move!', 'Work for each other!', 'Stay compact!', 'Be brave on the ball!', 'First tackle wins it!', 'Talk to each other!', 'Keep the ball moving!'])));
  out.push(L(pick(['Go out and enjoy it!', 'Make the fans proud!', "Let's go, lads!", 'Leave it all out there!', 'Come on!', 'Now go and win it!']), 'good'));
  return out;
}

// at HALF-TIME: about the score and how you played. h = { us, them, you, line, goals, assists,
//   booked, touches, ourReds, theirReds, cup: {final, knockout} | null }
export function halfTimeTalk(h) {
  const me = h.you || 'You', d = h.us - h.them, out = [];
  const line = h.line === 'GK' || h.line === 'DEF' || h.line === 'MID' ? h.line : 'ATT';
  // the score
  if (d >= 2) out.push(L(pick(['Brilliant, lads!', 'What a half!', 'That was superb!']), 'good'), L(pick(["Don't relax now!", "Let's get another!", "It's not over yet!"])));
  else if (d === 1) out.push(L(pick(['Good half, lads.', "We're winning. Good."]), 'good'), L(pick(['One goal is not enough.', 'Get the second goal!', 'Keep it tight now!'])));
  else if (d === 0 && h.us === 0) out.push(L(pick(["It's 0-0. Too tight.", 'Nothing in it so far.', 'No goals yet.'])), L(pick(['We need more up front!', 'Be braver on the ball!', 'Who wants it more?'])));
  else if (d === 0) out.push(L(`${h.us}-${h.them}. All square.`), L(pick(['Who wants it more?', "Let's go and win it!", 'Stop giving goals away!'])));
  else if (d === -1) out.push(L(pick(['Not good enough!', "That's sloppy, lads!", 'Wake up!']), 'mad'), L(pick(["We're only one down.", 'One goal. We can turn this round!'])));
  else out.push(L(pick(['What was that?!', "That's a disgrace!", 'Shocking, lads!']), 'mad'), L(pick(['I want a reaction!', "You're letting the fans down!", 'Where is the fight?!']), 'mad'));
  // red cards
  if (h.theirReds > h.ourReds) out.push(L("They've got 10 men. Use the ball!"));
  else if (h.ourReds > h.theirReds) out.push(L("We're down to 10. Work harder!"));
  // you
  if (h.goals >= 2) out.push(L(`${me}, what a half! Get the hat-trick!`, 'good'));
  else if (h.goals === 1) out.push(L(pick([`${me}, great goal!`, `${me}, top finish! Get another!`]), 'good'));
  else if (h.assists >= 1) out.push(L(`${me}, great pass for the goal!`, 'good'));
  if (h.booked) out.push(L(`${me}, careful! You're on a yellow.`, 'mad'));
  // (1.0) lots of different lines for YOUR position (it used to always be "keep it tight!" for defenders)
  const T = h.tackles || 0, P = h.passes || 0, S = h.saves || 0, SH = h.shots || 0;
  if (line === 'GK') {
    if (h.them === 0 && S >= 2) out.push(L(pick([`${me}, brilliant saves! Keep that clean sheet!`, `${me}, you're keeping us in it. Great saves!`]), 'good'));
    else if (h.them === 0) out.push(L(pick([`${me}, great job. Keep that clean sheet!`, `${me}, nothing's getting past you. Keep it up!`, `${me}, calm and safe. Perfect.`]), 'good'));
    else if (h.them >= 2) out.push(L(pick([`${me}, we need saves!`, `${me}, organise the defence! Shout at them!`, `${me}, come off your line more!`]), 'mad'));
    else out.push(L(pick([`${me}, stay sharp!`, `${me}, command your box!`, `${me}, quick throws to start attacks!`, `${me}, watch the low shots!`])));
  } else if (line === 'DEF') {
    if (h.them === 0 && T >= 3) out.push(L(pick([`${me}, what tackles! Keep winning it back!`, `${me}, they can't get past you. Brilliant!`]), 'good'));
    else if (h.them === 0) out.push(L(pick([`${me}, solid at the back. Keep the clean sheet!`, `${me}, good defending. More of the same!`, `${me}, great shape at the back!`]), 'good'));
    else if (h.them >= 2) out.push(L(pick([`${me}, we're too open at the back!`, `${me}, stay goal-side of your man!`, `${me}, don't dive in! Stay on your feet!`, `${me}, stop their runners!`]), 'mad'));
    else if (T >= 3) out.push(L(pick([`${me}, great tackles. Keep it up!`, `${me}, you're winning everything. Good!`]), 'good'));
    else if (h.touches < 5) out.push(L(pick([`${me}, get closer to your man!`, `${me}, win the ball back!`, `${me}, be stronger in the tackle!`]), 'mad'));
    else out.push(L(pick([`${me}, keep it tight!`, `${me}, win your headers!`, `${me}, stay close to your man!`, `${me}, don't let them turn!`, `${me}, talk to the back line!`, `${me}, step up when we push!`, `${me}, play it simple out of defence!`, `${me}, watch the runs in behind!`])));
  } else if (!h.goals && !h.assists && h.touches < 5) out.push(L(pick([`${me}, get on the ball more!`, `${me}, show for the ball!`, `${me}, you're hiding! Demand it!`]), 'mad'));
  else if (!h.goals && !h.assists) {
    if (line === 'MID') out.push(L(P >= 8 ? pick([`${me}, great passing. Keep it moving!`, `${me}, lovely passes. Now find the striker!`]) : pick([`${me}, keep it moving!`, `${me}, find the runners!`, `${me}, win the second balls!`, `${me}, get forward and help the attack!`, `${me}, track your runner!`, `${me}, get your head up and look for the pass!`]), P >= 8 ? 'good' : undefined));
    else out.push(L(SH >= 2 ? pick([`${me}, keep shooting. It'll go in!`, `${me}, you're close. Keep going!`]) : pick([`${me}, I need a goal from you!`, `${me}, get in the box!`, `${me}, make runs behind them!`, `${me}, shoot when you see the goal!`, `${me}, press their defenders!`, `${me}, be greedy in front of goal!`])));
  }
  // the second half
  if (h.cup && h.cup.final && d > 0) out.push(L('45 minutes from the cup!', 'good'));
  else if (h.cup && h.cup.knockout && d === 0) out.push(L('Level means penalties. Win it before!'));
  out.push(L(d > 0 ? pick(['Stay compact!', 'Keep the ball!', 'Kill the game!']) : d === 0 ? pick(['More shots!', 'Get in the box!', 'Push up!']) : pick(['Push higher up!', 'Get it forward!', 'Take risks now!'])));
  out.push(d > 0 ? L(pick(['45 more minutes. Come on!', 'Finish the job!']), 'good') : d === 0 ? L(pick(['Go and win it!', 'This half is ours!']), 'good') : L(pick(['Now get out there!', 'Go out and fix it!']), d <= -2 ? 'mad' : 'good'));
  return out;
}
