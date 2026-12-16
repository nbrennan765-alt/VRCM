// ============================================================
// tunnel.js — THE PLAYERS' TUNNEL (0.6)
// Before every career match both teams line up in the home club's
// tunnel (a covered walkway from the main stand out onto the pitch,
// in the home club's colours), the referees at the front. You walk
// out with your team, the crowd roars and the teams line up.
// The tunnel runs along +z: the back wall is at z = 0 (against the
// stand), the mouth (onto the pitch) at z = TUNNEL.len.
// ============================================================
import * as THREE from 'three';

const LEN = 8.2, WID = 3.4, WALL_H = 2.25, ARCH = 0.75, T = 0.08;
export const TUNNEL = { len: LEN, wid: WID, wallH: WALL_H };

function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, g: c.getContext('2d') }; }
function tex(c, rx = 1) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rx !== 1) { t.wrapS = THREE.RepeatWrapping; t.repeat.set(rx, 1); }
  return t;
}
const light = (hex) => { const c = new THREE.Color(hex); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.62; };
// a colour that shows up on the club colour
const ink = (team) => (light(team.c1) ? (light(team.c2) ? '#111827' : team.c2) : '#ffffff');
function fitText(g, t, x, y, maxW, size, weight = '900') {
  let s = size; g.font = `${weight} ${s}px sans-serif`;
  while (g.measureText(t).width > maxW && s > 10) { s -= 2; g.font = `${weight} ${s}px sans-serif`; }
  g.fillText(t, x, y);
}

// team = the HOME club (its tunnel) · ground = its ground's name · badge = its badge canvas
export function buildTunnel({ team, ground, badge }) {
  const grp = new THREE.Group();
  const own = [];   // geometries / materials / textures to free afterwards
  const keep = (x) => { own.push(x); return x; };
  const clubMat = keep(new THREE.MeshLambertMaterial({ color: team.c1 }));
  const trimCol = team.c2 === team.c1 ? '#ffffff' : team.c2;
  const trimMat = keep(new THREE.MeshLambertMaterial({ color: trimCol }));

  // inside walls: dark, a club-colour stripe and the club's name along them
  const wall = cv(1024, 256), wg = wall.g;
  const wgr = wg.createLinearGradient(0, 0, 0, 256); wgr.addColorStop(0, '#3a4357'); wgr.addColorStop(1, '#262d3c');
  wg.fillStyle = wgr; wg.fillRect(0, 0, 1024, 256);
  wg.fillStyle = team.c1; wg.fillRect(0, 150, 1024, 22);
  wg.fillStyle = trimCol; wg.fillRect(0, 176, 1024, 6);
  wg.fillStyle = 'rgba(255,255,255,0.85)'; wg.textAlign = 'center'; wg.textBaseline = 'middle';
  fitText(wg, team.name.toUpperCase(), 512, 92, 900, 64, 'italic 900');
  const inner = keep(new THREE.MeshBasicMaterial({ map: keep(tex(wall.c, 2)), color: 0xd8dde8 }));   // lit by the tunnel lights
  // outside walls: the club colour with the name big on it
  const out = cv(1024, 256), og = out.g;
  og.fillStyle = team.c1; og.fillRect(0, 0, 1024, 256);
  og.fillStyle = trimCol; og.fillRect(0, 0, 1024, 14); og.fillRect(0, 242, 1024, 14);
  og.fillStyle = ink(team); og.textAlign = 'center'; og.textBaseline = 'middle';
  fitText(og, team.name.toUpperCase(), 512, 128, 960, 120, 'italic 900');
  const outer = keep(new THREE.MeshLambertMaterial({ map: keep(tex(out.c)) }));
  const wallGeo = keep(new THREE.BoxGeometry(T, WALL_H, LEN));
  // box faces: +x, -x, +y, -y, +z, -z
  const left = new THREE.Mesh(wallGeo, [inner, outer, clubMat, clubMat, clubMat, clubMat]);
  left.position.set(-WID / 2, WALL_H / 2, LEN / 2);
  const right = new THREE.Mesh(wallGeo, [outer, inner, clubMat, clubMat, clubMat, clubMat]);
  right.position.set(WID / 2, WALL_H / 2, LEN / 2);
  grp.add(left, right);

  // curved roof: club colour outside, dark inside with two strips of light
  const roofGeo = keep(new THREE.CylinderGeometry(WID / 2 + T / 2, WID / 2 + T / 2, LEN, 28, 1, true, -Math.PI / 2, Math.PI));
  roofGeo.rotateX(-Math.PI / 2); roofGeo.scale(1, ARCH / (WID / 2), 1); roofGeo.translate(0, WALL_H, LEN / 2);
  grp.add(new THREE.Mesh(roofGeo, clubMat));
  grp.add(new THREE.Mesh(roofGeo, keep(new THREE.MeshBasicMaterial({ color: 0x2c3446, side: THREE.BackSide }))));
  const stripGeo = keep(new THREE.BoxGeometry(0.09, 0.03, LEN - 0.5)), stripMat = keep(new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));
  for (const sx of [-0.55, 0.55]) { const s = new THREE.Mesh(stripGeo, stripMat); s.position.set(sx, WALL_H + ARCH * Math.sqrt(1 - (sx / (WID / 2)) ** 2) - 0.05, LEN / 2); grp.add(s); }

  // floor: a dark rubber mat with a lane stripe for each team
  const fl = cv(256, 512), fg = fl.g;
  fg.fillStyle = '#2a3141'; fg.fillRect(0, 0, 256, 512);
  fg.fillStyle = team.c1; fg.fillRect(0, 0, 14, 512); fg.fillRect(242, 0, 14, 512);
  fg.fillStyle = 'rgba(255,255,255,0.18)'; fg.fillRect(124, 0, 8, 512);
  const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(WID, LEN)), keep(new THREE.MeshBasicMaterial({ map: keep(tex(fl.c)), color: 0xcfd5e0 })));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.012, LEN / 2); grp.add(floor);

  // back wall: the club badge, lit up
  const bw = cv(1024, 768), bg = bw.g;
  const grad = bg.createLinearGradient(0, 0, 0, 768); grad.addColorStop(0, '#0b0f18'); grad.addColorStop(1, '#1d2433');
  bg.fillStyle = grad; bg.fillRect(0, 0, 1024, 768);
  bg.fillStyle = team.c1; bg.fillRect(0, 700, 1024, 30);
  if (badge) bg.drawImage(badge, 512 - 190, 70, 380, 380);
  bg.fillStyle = '#ffffff'; bg.textAlign = 'center'; bg.textBaseline = 'middle';
  fitText(bg, team.name.toUpperCase(), 512, 520, 940, 86, 'italic 900');
  bg.fillStyle = '#93c5fd'; fitText(bg, (ground || 'PLAYERS TUNNEL').toUpperCase(), 512, 612, 940, 44, '700');
  const back = new THREE.Mesh(keep(new THREE.PlaneGeometry(WID, WALL_H + ARCH)), keep(new THREE.MeshBasicMaterial({ map: keep(tex(bw.c)) })));
  back.position.set(0, (WALL_H + ARCH) / 2, 0.02); grp.add(back);

  // the mouth: a frame in the trim colour
  const postGeo = keep(new THREE.BoxGeometry(0.16, WALL_H, 0.16));
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(postGeo, trimMat); p.position.set(sx * (WID / 2 + 0.02), WALL_H / 2, LEN); grp.add(p); }
  const archGeo = keep(new THREE.TorusGeometry(WID / 2 + 0.02, 0.08, 8, 28, Math.PI));
  archGeo.scale(1, ARCH / (WID / 2), 1);
  const arch = new THREE.Mesh(archGeo, trimMat); arch.position.set(0, WALL_H, LEN); grp.add(arch);
  // inside, over the way out: "THIS IS <GROUND>"
  const sg = cv(1024, 160), sgg = sg.g;
  sgg.fillStyle = team.c1; sgg.fillRect(0, 0, 1024, 160);
  sgg.fillStyle = trimCol; sgg.fillRect(0, 0, 1024, 8); sgg.fillRect(0, 152, 1024, 8);
  sgg.fillStyle = ink(team); sgg.textAlign = 'center'; sgg.textBaseline = 'middle';
  fitText(sgg, `THIS IS ${(ground || team.name).toUpperCase()}`, 512, 82, 980, 76, 'italic 900');
  const sign = new THREE.Mesh(keep(new THREE.PlaneGeometry(WID - 0.5, 0.42)), keep(new THREE.MeshBasicMaterial({ map: keep(tex(sg.c)) })));
  sign.rotation.y = Math.PI; sign.position.set(0, WALL_H - 0.05, LEN - 0.7); grp.add(sign);
  // outside, over the mouth: the club name (seen from the pitch)
  const top = new THREE.Mesh(keep(new THREE.PlaneGeometry(WID + 0.4, 0.5)), keep(new THREE.MeshBasicMaterial({ map: keep(tex(out.c)) })));
  top.position.set(0, WALL_H + ARCH + 0.3, LEN + 0.05); grp.add(top);

  return {
    group: grp, len: LEN, wid: WID,
    dispose() { grp.parent?.remove(grp); for (const o of own) o.dispose?.(); },
  };
}
