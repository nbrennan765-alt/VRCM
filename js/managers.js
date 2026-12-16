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
  return g;
}

// the team talk in the locker room
export function teamTalk({ opp, shape, you, line, big }) {
  const me = you || 'You';
  const job = line === 'GK' ? `${me}, keep us in it!` : line === 'DEF' ? `${me}, keep it tight at the back!` : line === 'MID' ? `${me}, run the midfield!` : `${me}, get us a goal!`;
  return ['Right, lads, listen up!', `It's ${opp} today.${big ? ' Big game!' : ''}`, `We play ${shape}.`, job, 'Win your battles!', 'Pass and move!', 'Go out and enjoy it!'];
}
