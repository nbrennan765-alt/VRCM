// ============================================================
// menu.js — the VR menu.
// A deep-blue panel floats in front of you. Point at a button
// with either controller (a laser comes out of it) and press the
// TRIGGER. In Test mode, tap/click the panel instead.
//
// Screens: Main · Career mode · Maps · Customise player · Settings
// The menu doesn't change the game itself — it calls the
// `actions` that main.js gives it.
// ============================================================
import * as THREE from 'three';
import { TEAMS, badgeCanvas, teamById } from './teams.js';
import { drawHatIcon } from './hats.js';
import { VERSION, NEWS } from './news.js';
const teamObj = (id) => teamById(id);
const teamName = (id) => (teamById(id) || { name: id }).name;
import { POSITIONS, ATTRS } from './career.js';

const CW = 1024, CH = 704;              // canvas pixels
const PW = 1.5, PH = PW * CH / CW;      // panel size in metres
const BLUE = '#0a1f5c', BLUE2 = '#06143d', ACCENT = '#fde047';

export const BOOT_COLOURS = [['Turquoise', 0x19c6d0], ['Red', 0xe11d48], ['Black', 0x16181d], ['White', 0xf1f5f9], ['Gold', 0xf2b705], ['Green', 0x22c55e], ['Pink', 0xf472b6]];
export const SOCK_COLOURS = [['Black', 0x17181c], ['Purple', 0x5b2bb5], ['Grey', 0x2d2f34], ['White', 0xf1f5f9], ['Red', 0xb91c1c], ['Blue', 0x1d4ed8], ['Yellow', 0xfacc15]];

// little side-on picture of a boot in a design (Store cards)
function drawBootIcon(g, d, cx, cy, s) {
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');
  g.save(); g.translate(cx, cy); g.scale(s / 100, s / 100);
  g.fillStyle = hex(d.upper);
  g.beginPath(); g.moveTo(-48, 14); g.quadraticCurveTo(-52, -6, -30, -10); g.lineTo(10, -18);
  g.quadraticCurveTo(26, -44, 42, -34); g.lineTo(46, 14); g.closePath(); g.fill();
  g.fillStyle = hex(d.panel); g.beginPath(); g.moveTo(-6, -15); g.lineTo(14, -20); g.lineTo(18, -10); g.lineTo(-4, -6); g.closePath(); g.fill();
  g.strokeStyle = hex(d.accent); g.lineWidth = 4; g.beginPath(); g.moveTo(-34, 4); g.quadraticCurveTo(0, -4, 40, -8); g.stroke();
  g.lineWidth = 2.5; g.beginPath(); g.moveTo(-30, 9); g.quadraticCurveTo(0, 2, 41, -1); g.stroke();
  g.fillStyle = hex(d.plate); g.fillRect(-50, 14, 98, 7);
  g.fillStyle = '#facc15'; for (let i = 0; i < 5; i++) g.fillRect(-42 + i * 20, 21, 7, 5);
  g.restore();
}

// little picture of a ball for the Locker: shaded sphere with its panel colours
function drawBallIcon(g, b, cx, cy, r) {
  g.save();
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
  g.fillStyle = b.base; g.fillRect(cx - r, cy - r, r * 2, r * 2);
  const spot = (x, y, rr, col) => {
    g.fillStyle = col; g.beginPath();
    for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * Math.PI * 2 / 5; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.closePath(); g.fill();
  };
  spot(cx, cy, r * 0.3, b.panel);
  for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * Math.PI * 2 / 5; spot(cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.85, r * 0.26, b.panel); }
  if (b.accent) for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k + 0.5) * Math.PI * 2 / 5; spot(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, r * 0.13, b.accent); }
  const sh = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  sh.addColorStop(0, 'rgba(255,255,255,0.35)'); sh.addColorStop(0.6, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.45)');
  g.fillStyle = sh; g.fillRect(cx - r, cy - r, r * 2, r * 2);
  g.restore();
}

export class Menu {
  constructor(scene, actions) {
    this.actions = actions;
    this.screen = 'main';
    this.isOpen = false;
    this.hover = -1;
    this.items = [];

    this.cv = document.createElement('canvas'); this.cv.width = CW * 2; this.cv.height = CH * 2; // drawn at 2K
    this.g = this.cv.getContext('2d'); this.g.scale(2, 2);
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, fog: false }));
    this.root = new THREE.Group();
    this.root.add(this.panel);
    // deep-blue backdrop all around you while the menu is open
    this.backdrop = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 12),
      new THREE.MeshBasicMaterial({ color: 0x071a52, side: THREE.BackSide, transparent: true, opacity: 0.9, fog: false, depthWrite: false }));
    this.root.add(this.backdrop);
    this.root.visible = false;
    scene.add(this.root);

    // laser pointers (attached to controllers when available)
    const lgeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
    this.lasers = { left: makeLaser(lgeo), right: makeLaser(lgeo) };
    this.dot = new THREE.Mesh(new THREE.CircleGeometry(0.012, 16), new THREE.MeshBasicMaterial({ color: ACCENT, fog: false, depthTest: false }));
    this.dot.renderOrder = 1000; this.dot.visible = false;
    this.root.add(this.dot);

    this.ray = new THREE.Raycaster();
    this._m = new THREE.Matrix4(); this._o = new THREE.Vector3(); this._d = new THREE.Vector3();
  }

  // ---------- open / close ----------
  open(screen = 'main', headWorld, yaw) {
    this.screen = screen; this.isOpen = true; this.hover = -1;
    if (headWorld) {
      // float 1.3 m in front of your eyes, facing you
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      this.root.position.set(headWorld.x, 0, headWorld.z);
      this.panel.position.set(fx * 1.3, headWorld.y - 0.05, fz * 1.3);
      this.panel.rotation.set(0, yaw, 0);
      this.backdrop.position.set(0, headWorld.y, 0);
    }
    this.root.visible = true;
    this.draw();
  }
  close() {
    this.isOpen = false; this.root.visible = false;
    for (const l of Object.values(this.lasers)) l.visible = false;
  }
  go(screen) { this.screen = screen; this.hover = -1; this.draw(); }

  // ---------- VR: lasers + trigger ----------
  update(input) {
    if (!this.isOpen) return;
    let best = null;
    for (const side of ['left', 'right']) {
      const h = input[side], laser = this.lasers[side];
      if (!h.ray || !h.connected) { laser.visible = false; continue; }
      if (laser.parent !== h.ray) h.ray.add(laser);
      laser.visible = true;
      this._m.identity().extractRotation(h.ray.matrixWorld);
      this._o.setFromMatrixPosition(h.ray.matrixWorld);
      this._d.set(0, 0, -1).applyMatrix4(this._m);
      this.ray.set(this._o, this._d);
      const hit = this.ray.intersectObject(this.panel)[0];
      laser.scale.z = hit ? hit.distance : 3;
      if (hit && (!best || side === input.lastPointer)) best = { hit, side };
      if (hit && h.pressed(0)) { input.lastPointer = side; this.clickUV(hit.uv); }
    }
    this.dot.visible = !!best;
    if (best) {
      this.dot.position.copy(best.hit.point).sub(this.root.position);
      this.dot.quaternion.copy(this.panel.quaternion);
      this.dot.position.addScaledVector(this._d.set(0, 0, 1).applyQuaternion(this.panel.quaternion), 0.002);
      this.setHover(this.itemAt(best.hit.uv));
    } else this.setHover(-1);
  }

  // ---------- Test mode: click with a mouse / tap ----------
  clickFromCamera(ndcX, ndcY, camera) {
    if (!this.isOpen) return false;
    this.ray.setFromCamera({ x: ndcX, y: ndcY }, camera);
    const hit = this.ray.intersectObject(this.panel)[0];
    if (hit) this.clickUV(hit.uv);
    return !!hit;
  }

  itemAt(uv) {
    const x = uv.x * CW, y = (1 - uv.y) * CH;
    return this.items.findIndex((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  }
  setHover(i) { if (i !== this.hover) { this.hover = i; this.draw(); } }
  clickUV(uv) {
    const i = this.itemAt(uv);
    if (i < 0) return;
    const b = this.items[i];
    this.actions.click?.();
    b.do();
    if (this.isOpen) this.draw();
  }

  // ---------- drawing ----------
  draw() {
    const g = this.g, A = this.actions, st = A.state();
    this.items = [];
    // background: deep blue card
    g.clearRect(0, 0, CW, CH);
    const grd = g.createLinearGradient(0, 0, 0, CH);
    grd.addColorStop(0, BLUE); grd.addColorStop(1, BLUE2);
    g.fillStyle = grd; round(g, 0, 0, CW, CH, 36); g.fill();
    g.fillStyle = ACCENT; g.fillRect(36, 0, CW - 72, 8);

    const title = (t, sub) => {
      g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.font = 'italic 900 64px sans-serif'; g.fillText(t, 56, 104);
      if (sub) { g.fillStyle = '#93c5fd'; g.font = '600 28px sans-serif'; g.fillText(sub, 58, 146); }
    };
    const btn = (label, x, y, w, h, onClick, opts = {}) => {
      const i = this.items.length, hov = i === this.hover;
      this.items.push({ x, y, w, h, do: onClick });
      g.fillStyle = opts.primary ? (hov ? '#fff27a' : ACCENT) : hov ? '#2a5bd7' : 'rgba(255,255,255,0.1)';
      round(g, x, y, w, h, 18); g.fill();
      if (opts.selected) { g.strokeStyle = ACCENT; g.lineWidth = 6; round(g, x + 3, y + 3, w - 6, h - 6, 16); g.stroke(); }
      if (opts.swatch !== undefined) {
        g.fillStyle = '#' + opts.swatch.toString(16).padStart(6, '0');
        round(g, x + 10, y + 10, w - 20, h - 20, 12); g.fill();
        return;
      }
      g.fillStyle = opts.primary ? '#0a1f5c' : '#fff';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `bold ${opts.size || 34}px sans-serif`;
      g.fillText(label, x + w / 2, y + h / 2 - (opts.sub ? 12 : 0));
      if (opts.sub) { g.font = '22px sans-serif'; g.fillStyle = opts.primary ? '#0a1f5c' : '#bfdbfe'; g.fillText(opts.sub, x + w / 2, y + h / 2 + 22); }
    };
    const back = () => btn('‹ Back', 56, CH - 104, 200, 72, () => this.go('main'), { size: 30 });
    const label = (t, x, y) => { g.fillStyle = '#bfdbfe'; g.font = '600 28px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(t, x, y); };

    const ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
    const badge = (team, x, y, s) => g.drawImage(badgeCanvas(team, 256), x, y, s, s);
    const text = (t, x, y, size = 28, col = '#e0e7ff', align = 'left', weight = '600') => {
      g.fillStyle = col; g.font = `${weight} ${size}px sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, x, y);
    };
    const textFit = (t, x, y, maxW, size, col, align = 'left', weight = '700') => {
      g.font = `${weight} ${size}px sans-serif`;
      while (size > 11 && g.measureText(t).width > maxW) { size--; g.font = `${weight} ${size}px sans-serif`; }
      text(t, x, y, size, col, align, weight);
    };
    const backTo = (scr) => btn('‹ Back', 56, CH - 104, 200, 72, () => this.go(scr), { size: 30 });
    const C = st.career;

    if (this.screen === 'main' && st.inMatch) {
      title('Match paused', `${st.inMatch}`);
      btn('Resume match', 56, 200, 440, 112, () => A.resume(), { primary: true });
      btn('Settings', CW - 56 - 440, 200, 440, 112, () => this.go('settings'));
      btn('Quit match', 56, 340, 440, 112, () => this.go('quitconfirm'), { sub: 'The result won\'t count' });
      text('A = call for the ball · Grip = sprint · Hold Y = this menu', CW / 2, CH - 60, 24, '#93c5fd', 'center', '400');
    } else if (this.screen === 'main') {
      title('VRCM', `Virtual Reality Career Mode · Version ${VERSION}`);
      btn("What's new", CW - 56 - 230, 48, 230, 64, () => this.go('news'), { size: 26, primary: false, selected: true });
      const bw = 440, bh = 96, x1 = 56, x2 = CW - 56 - bw;
      btn('Career mode', x1, 172, bw, bh, () => A.openCareer(), { primary: true, sub: C ? `${C.clubName} · Season ${C.season}` : 'Prem, Championship & FC Cup' });
      btn('Free play', x2, 172, bw, bh, () => A.freePlay(), { sub: `${st.mapName} · ${st.roleName}` });
      btn('Maps', x1, 280, bw, bh, () => this.go('maps'), { sub: st.mapName });
      btn('Locker', x2, 280, bw, bh, () => this.go('locker'), { sub: 'Your balls · ' + (st.balls.find((b) => b.id === st.ball) || st.balls[0]).name });
      btn('Customise player', x1, 388, bw, bh, () => this.go('custom'), { sub: 'Boots, socks, position' });
      btn('Settings', x2, 388, bw, bh, () => this.go('settings'), { sub: 'Calibrate, turning, speed' });
      btn('Store', x1, 496, bw, 84, () => { this.shopTab = this.shopTab || 'boots'; this.go('shop'); }, { sub: `🪙 ${st.coins} coins · boots & balls`, size: 30 });
      btn(st.inVR ? 'Exit VR' : 'Exit test mode', x2, 496, bw, 84, () => A.exit(), { sub: 'Back to start screen', size: 30 });
      g.fillStyle = '#93c5fd'; g.font = '24px sans-serif'; g.textAlign = 'center';
      g.fillText(st.inVR ? 'Point with a controller and pull the trigger · Hold Y to open this menu' : 'Tap a button · Menu button opens this again', CW / 2, CH - 40);
    }

    if (this.screen === 'quitconfirm') {
      title('Quit this match?', 'It won\'t count — you can play it again');
      btn('Yes, quit', 56, 220, 440, 112, () => A.quitMatch());
      btn('No, keep playing', CW - 56 - 440, 220, 440, 112, () => A.resume(), { primary: true });
    }

    // ---------- career: new player ----------
    if (this.screen === 'newlevel') {
      title('New career', 'Step 1 of 3 · Choose your difficulty');
      const LV = st.levels;
      ['beginner', 'intermediate', 'expert'].forEach((id, i) => {
        btn(LV[id].name, 56, 176 + i * 128, CW - 112, 112, () => { A.pickLevel(id); this.go('newpos'); }, { sub: LV[id].desc, size: 38, primary: id === 'intermediate' });
      });
      text('You can change this later in your career hub.', 58, 590, 22, '#93c5fd', 'left', '400');
      backTo('main');
    }
    if (this.screen === 'newpos') {
      title('New career', 'Step 2 of 3 · Choose your position');
      POSITIONS.forEach((p, i) => {
        const x = 56 + (i % 3) * 312, y = 180 + Math.floor(i / 3) * 128;
        btn(p.id, x, y, 288, 108, () => { A.pickPos(p.id); this.go('newclub'); }, { sub: p.name, size: 40 });
      });
      text('You start at 60 overall. Your AI teammates play every other position.', 58, 590, 22, '#93c5fd', 'left', '400');
      backTo('newlevel');
    }
    if (this.screen === 'newclub') {
      title('New career', 'Step 3 of 3 · Choose your club');
      const cdiv = this.clubDiv || 1;
      btn('Prem', CW - 56 - 420, 60, 200, 60, () => { this.clubDiv = 1; this.draw(); }, { selected: cdiv === 1, size: 26 });
      btn('Championship', CW - 56 - 210, 60, 210, 60, () => { this.clubDiv = 2; this.draw(); }, { selected: cdiv === 2, size: 24 });
      TEAMS.filter((t) => t.div === cdiv).forEach((t, i) => {
        const x = 40 + (i % 5) * 190, y = 160 + Math.floor(i / 5) * 108;
        const hovered = this.items.length === this.hover;
        btn('', x, y, 176, 104, () => A.startCareer(t.id), { size: 1 });
        badge(t, x + 4, y + 4, 76);
        const words = t.name.split(' ');
        const l1 = words.slice(0, Math.ceil(words.length / 2)).join(' '), l2 = words.slice(Math.ceil(words.length / 2)).join(' ');
        textFit(l1, x + 82, y + 28, 90, 17, hovered ? '#fff' : '#e0e7ff');
        textFit(l2, x + 82, y + 50, 90, 17, hovered ? '#fff' : '#e0e7ff');
        text('★ ' + t.strength, x + 82, y + 78, 16, '#facc15', 'left', '700');
      });
      backTo('newpos');
    }

    // ---------- career hub ----------
    if (this.screen === 'hub' && C) {
      badge(C.club, 40, 20, 136);
      text(C.clubName, 186, 64, 44, '#fff', 'left', '900');
      text(`${C.divName} · Season ${C.season} · GW ${Math.min(38, C.week + 1)}/38 · ${ord(C.position)}${C.goingUp ? ' (promotion zone)' : C.goingDown ? ' (relegation zone)' : ''}`, 188, 112, 24, C.goingUp ? '#86efac' : C.goingDown ? '#fca5a5' : '#93c5fd');
      text(`${st.name || 'Player'} · ${C.posName} · ${C.overall} overall · ${C.points} upgrade point${C.points === 1 ? '' : 's'}`, 188, 146, 24, '#e0e7ff');
      if (C.next || C.cupTie) {
        const nx = 56, ny = 186, N = C.cupTie || C.next;
        g.fillStyle = C.cupTie ? 'rgba(250,204,21,0.16)' : 'rgba(255,255,255,0.08)'; round(g, nx, ny, CW - 112, 150, 18); g.fill();
        text(C.cupTie ? `FC CUP · ${C.cupTie.round}${C.cupTie.final ? ' at Blue City Arena' : ` · ${N.isHome ? 'Home' : 'Away'}`}` : `Gameweek ${C.next.week} · ${C.next.isHome ? 'Home' : 'Away'}`, nx + 24, ny + 28, 22, C.cupTie ? '#facc15' : '#93c5fd', 'left', C.cupTie ? '900' : '600');
        const home = N.isHome ? C.club : N.opponent, away = N.isHome ? N.opponent : C.club;
        badge(home, nx + 30, ny + 40, 104); text(home.name, nx + 146, ny + 92, 26, '#fff', 'left', '800');
        text('v', CW / 2, ny + 92, 34, '#facc15', 'center', '900');
        badge(away, CW - nx - 134, ny + 40, 104); text(away.name, CW - nx - 146, ny + 92, 26, '#fff', 'right', '800');
        btn('Play match', 56, 356, 440, 100, () => A.playMatch(), { primary: true, sub: `3 min halves · 11 v 11 · A = call for the ball` });
      } else {
        g.fillStyle = 'rgba(255,255,255,0.08)'; round(g, 56, 186, CW - 112, 150, 18); g.fill();
        const head = C.position === 1 ? (C.div === 1 ? 'CHAMPIONS!' : 'CHAMPIONS — PROMOTED!') : C.goingUp ? `PROMOTED! You finished ${ord(C.position)}` : C.goingDown ? `Relegated — you finished ${ord(C.position)}` : `Season over — you finished ${ord(C.position)}`;
        text(head, CW / 2, 240, 38, C.position === 1 || C.goingUp ? '#facc15' : C.goingDown ? '#fca5a5' : '#fff', 'center', '900');
        text(`${C.stats.goals} goals · ${C.stats.assists} assists in ${C.stats.apps} games`, CW / 2, 292, 26, '#93c5fd', 'center');
        btn(`Start season ${C.season + 1}`, 56, 356, 440, 100, () => A.newSeason(), { primary: true, sub: C.goingUp ? 'in the Premier Division' : C.goingDown ? 'in the Championship' : '' });
      }
      btn('League table', CW - 56 - 440, 356, 440, 100, () => { this.tableDiv = C.div; this.go('table'); }, { sub: `${ord(C.position)} · ${C.row.pts} pts` });
      btn('Upgrade stats', 56, 470, 440, 100, () => this.go('upgrade'), { sub: `${C.points} point${C.points === 1 ? '' : 's'} to spend` });
      btn('Fixtures & results', CW - 56 - 440, 470, 440, 100, () => { this.page = Math.floor(Math.min(37, C.week) / 10); this.go('fixtures'); }, { sub: `${C.stats.goals} goals · ${C.stats.assists} assists` });
      backTo('main');
      btn(`Difficulty: ${C.levels[C.difficulty].name}`, 272, CH - 104, 290, 72, () => {
        const order = ['beginner', 'intermediate', 'expert'];
        A.setDifficulty(order[(order.indexOf(C.difficulty) + 1) % 3]); this.draw();
      }, { size: 22 });
      btn(C.inCup ? 'FC Cup ★' : 'FC Cup', 578, CH - 104, 180, 72, () => { this.cupRound = C.cup ? C.cup.round : 0; this.go('cup'); }, { size: 24, selected: !!C.cupTie });
      btn('New career', CW - 56 - 190, CH - 104, 190, 72, () => this.go('resetconfirm'), { size: 22 });
    }
    if (this.screen === 'resetconfirm') {
      title('Start a new career?', 'Your current career will be deleted');
      btn('Yes, delete it', 56, 220, 440, 112, () => A.resetCareer());
      btn('No, keep it', CW - 56 - 440, 220, 440, 112, () => this.go('hub'), { primary: true });
    }

    // ---------- league table ----------
    if (this.screen === 'table' && C) {
      const td = this.tableDiv || C.div, T = C.tables[td], dn = td === 1 ? 'Premier Division' : 'Championship';
      text(`${dn} · Season ${C.season}`, 56, 44, 34, '#fff', 'left', '900');
      text(td === 1 ? `Top = champions · bottom ${C.upDown} go down` : `Top ${C.upDown} go up · they swap with the Prem's bottom ${C.upDown}`, 58, 78, 17, '#93c5fd', 'left', '500');
      const cols = [['P', 640], ['W', 690], ['D', 740], ['L', 790], ['GD', 860], ['Pts', 950]];
      cols.forEach(([h, x]) => text(h, x, 98, 20, '#93c5fd', 'right', '700'));
      T.forEach((r, i) => {
        const y = 114 + i * 24, me = r.team.id === C.club.id;
        if (me) { g.fillStyle = 'rgba(253,224,71,0.25)'; g.fillRect(40, y - 2, CW - 80, 23); }
        if ((td === 1 && i === 0) || (td === 2 && i < C.upDown)) { g.fillStyle = 'rgba(34,197,94,0.7)'; g.fillRect(40, y - 2, 8, 23); }
        if (td === 1 && i >= T.length - C.upDown) { g.fillStyle = 'rgba(239,68,68,0.7)'; g.fillRect(40, y - 2, 8, 23); }
        text(String(i + 1), 84, y + 10, 18, '#fff', 'right', '700');
        badge(r.team, 94, y - 2, 25);
        text(r.team.name, 128, y + 10, 18, me ? '#fde047' : '#fff', 'left', me ? '800' : '500');
        [r.p, r.w, r.d, r.l, (r.gd > 0 ? '+' : '') + r.gd, r.pts].forEach((v, k) => text(String(v), cols[k][1], y + 10, 18, k === 5 ? '#fff' : '#cbd5e1', 'right', k === 5 ? '800' : '500'));
      });
      btn(td === 1 ? 'View Championship ›' : 'View Prem ›', CW - 56 - 300, CH - 96, 300, 64, () => { this.tableDiv = td === 1 ? 2 : 1; this.draw(); }, { size: 24 });
      backTo('hub');
    }

    // ---------- fixtures & results ----------
    if (this.screen === 'fixtures' && C) {
      const pg = this.page || 0;
      text(`Fixtures & results · GW ${pg * 10 + 1}–${Math.min(38, pg * 10 + 10)}`, 56, 50, 32, '#fff', 'left', '900');
      C.fixtures.slice(pg * 10, pg * 10 + 10).forEach((f, i) => {
        const y = 96 + i * 46, gw = pg * 10 + i + 1;
        if (gw === C.week + 1) { g.fillStyle = 'rgba(253,224,71,0.2)'; g.fillRect(40, y - 4, CW - 80, 42); }
        text(`GW${gw}`, 60, y + 17, 20, '#93c5fd', 'left', '700');
        text(f.isHome ? 'H' : 'A', 150, y + 17, 20, '#93c5fd', 'left', '700');
        badge(f.opponent, 186, y, 34);
        text(f.opponent.name, 232, y + 17, 22, '#fff', 'left', '600');
        if (f.result) {
          const col = f.result.outcome === 'W' ? '#22c55e' : f.result.outcome === 'L' ? '#ef4444' : '#e5e7eb';
          text(`${f.result.mine} – ${f.result.theirs}`, 800, y + 17, 24, '#fff', 'right', '800');
          g.fillStyle = col; round(g, 820, y + 4, 34, 28, 6); g.fill();
          text(f.result.outcome, 837, y + 18, 18, '#0a1f5c', 'center', '900');
        } else text('–', 800, y + 17, 24, '#64748b', 'right', '800');
      });
      if (pg > 0) btn('‹ Prev', CW - 56 - 420, CH - 104, 200, 72, () => { this.page = pg - 1; this.draw(); }, { size: 26 });
      if (pg < 3) btn('Next ›', CW - 56 - 200, CH - 104, 200, 72, () => { this.page = pg + 1; this.draw(); }, { size: 26 });
      backTo('hub');
    }

    // ---------- upgrades ----------
    if (this.screen === 'upgrade' && C) {
      title('Upgrade stats', `${C.points} point${C.points === 1 ? '' : 's'} to spend · ${C.overall} overall (${C.posName})`);
      ATTRS.forEach((a, i) => {
        const y = 158 + i * 66, v = C.attrs[a.id];
        text(a.name, 58, y + 20, 28, '#fff', 'left', '800');
        text(a.what, 58, y + 50, 18, '#93c5fd', 'left', '400');
        g.fillStyle = 'rgba(255,255,255,0.12)'; round(g, 380, y + 14, 420, 22, 11); g.fill();
        g.fillStyle = v >= 85 ? '#22c55e' : v >= 70 ? '#facc15' : '#60a5fa'; round(g, 380, y + 14, Math.max(22, 420 * v / 99), 22, 11); g.fill();
        text(String(v), 840, y + 26, 30, '#fff', 'right', '900');
        btn('+', 870, y + 2, 96, 56, () => A.upgrade(a.id), { size: 40, primary: C.points > 0 && v < 99 });
      });
      text('Earn points: +2 a game, +3 a goal, +2 an assist, +2 a win, +2 a clean sheet.', 280, CH - 68, 17, '#93c5fd', 'left', '400');
      backTo('hub');
    }

    // ---------- FC Cup ----------
    if (this.screen === 'cup' && C) {
      title('FC Cup', !C.cup ? 'Top 8 of the Prem + top 8 of the Championship · drawn after gameweek 2'
        : C.cup.winner ? `Winners: ${teamName(C.cup.winner)}` : C.inCup ? `You're in the ${C.cup.rounds[C.cup.round].name}!` : 'Knockout cup · surprises happen');
      if (C.cup) {
        const R = C.cup.rounds;
        const cr = Math.min(this.cupRound ?? C.cup.round, R.length - 1);
        R.forEach((r, i) => btn(r.name, 56 + i * 232, 172, 216, 56, () => { this.cupRound = i; this.draw(); }, { selected: i === cr, size: 22 }));
        const ties = R[cr].ties;
        text(ties.length ? `Gameweek ${R[cr].week}${R[cr].name === 'Final' ? ' · Blue City Arena' : ''}` : `Gameweek ${R[cr].week} · drawn when the round before is finished`, 58, 254, 20, '#93c5fd', 'left', '600');
        ties.forEach((t, i) => {
          const y = 272 + i * 41, mine = t.h === C.club.id || t.a === C.club.id;
          if (mine) { g.fillStyle = 'rgba(253,224,71,0.22)'; g.fillRect(40, y - 1, CW - 80, 40); }
          const H = teamObj(t.h), Aw = teamObj(t.a);
          badge(H, 300 - 40, y - 1, 39); text(H.name, 300 - 48, y + 18, 19, t.winner === t.h ? '#fff' : '#cbd5e1', 'right', t.winner === t.h ? '800' : '500');
          badge(Aw, 724 + 2, y - 1, 39); text(Aw.name, 724 + 48, y + 18, 19, t.winner === t.a ? '#fff' : '#cbd5e1', 'left', t.winner === t.a ? '800' : '500');
          text(t.winner ? `${t.hg} – ${t.ag}` : 'v', CW / 2, y + 18, 22, '#fff', 'center', '900');
          if (t.pens) text(`(${t.pens[0]}–${t.pens[1]} pens)`, CW / 2 + 70, y + 18, 15, '#facc15', 'left', '700');
        });
      }
      backTo('hub');
    }

    // ---------- full time ----------
    if (this.screen === 'fulltime' && st.fulltime) {
      const F = st.fulltime;
      text('FULL TIME', CW / 2, 52, 40, '#facc15', 'center', '900');
      badge(F.home, 105, 80, 150); badge(F.away, CW - 255, 80, 150);
      text(`${F.hg} – ${F.ag}`, CW / 2, 160, 96, '#fff', 'center', '900');
      text(F.home.name, 185, 248, 22, '#fff', 'center', '700'); text(F.away.name, CW - 185, 248, 22, '#fff', 'center', '700');
      const col = F.outcome === 'W' ? '#22c55e' : F.outcome === 'L' ? '#ef4444' : '#e5e7eb';
      if (F.cup) {
        const pens = F.cup.pens ? ` (${F.cup.pens[0]}–${F.cup.pens[1]} on penalties)` : '';
        const msg = F.cup.won ? (F.cup.final ? 'FC CUP WINNERS!' : `THROUGH!${pens}`) : `Knocked out${pens}`;
        text(`FC Cup · ${F.cup.round}`, CW / 2, 86, 22, '#facc15', 'center', '800');
        text(msg, CW / 2, 250, 30, F.cup.won ? '#22c55e' : '#ef4444', 'center', '900');
      } else text(F.outcome === 'W' ? 'WIN' : F.outcome === 'L' ? 'LOSS' : 'DRAW', CW / 2, 250, 30, col, 'center', '900');
      g.fillStyle = 'rgba(255,255,255,0.08)'; round(g, 56, 290, CW - 112, 170, 18); g.fill();
      text(`Your rating: ${F.rating.toFixed(1)}`, 90, 330, 32, '#fff', 'left', '900');
      text(`Goals ${F.goals} · Assists ${F.assists}${F.clean ? ' · Clean sheet' : ''}`, 90, 378, 26, '#e0e7ff', 'left', '600');
      text(`+${F.earned} upgrade points${F.coins ? `  ·  +${F.coins} coins` : ''}`, 90, 424, 28, '#facc15', 'left', '800');
      text(`League position: ${ord(F.position)}`, CW - 90, 330, 28, '#fff', 'right', '800');
      btn('Continue', CW - 56 - 300, CH - 104, 300, 72, () => this.go('hub'), { primary: true, size: 30 });
      btn('Upgrade stats', 56, CH - 104, 300, 72, () => this.go('upgrade'), { size: 28 });
    }

    if (this.screen === 'maps') {
      title('Maps', 'Choose where to play');
      const bw = 440, bh = 92;
      st.maps.forEach((m, i) => {
        const x = 56 + (i % 2) * (bw + 32), y = 176 + Math.floor(i / 2) * (bh + 14);
        btn(m.name, x, y, bw, bh, () => { A.setMap(m.id); this.draw(); }, { selected: m.id === st.mapId, sub: m.desc, size: 30 });
      });
      {
        const i = st.maps.length, x = 56 + (i % 2) * (bw + 32), y = 176 + Math.floor(i / 2) * (bh + 14);
        btn('Club stadiums', x, y, bw, bh, () => this.go('stadiums'), { primary: true, selected: st.mapId.startsWith('home:'), sub: 'All 40 Prem + Championship grounds', size: 30 });
      }
      btn('Play here', CW - 56 - 300, CH - 104, 300, 72, () => A.freePlay(), { primary: true, size: 30 });
      back();
    }

    if (this.screen === 'stadiums') {
      title('Club stadiums', 'Every club\'s home ground');
      const sdiv = this.stadDiv || 1;
      btn('Prem', CW - 56 - 420, 60, 200, 60, () => { this.stadDiv = 1; this.draw(); }, { selected: sdiv === 1, size: 26 });
      btn('Championship', CW - 56 - 210, 60, 210, 60, () => { this.stadDiv = 2; this.draw(); }, { selected: sdiv === 2, size: 24 });
      st.teams.filter((t) => t.div === sdiv).forEach((t, i) => {
        const x = 40 + (i % 5) * 190, y = 164 + Math.floor(i / 5) * 104;
        const hovered = this.items.length === this.hover;
        btn('', x, y, 176, 96, () => { A.setVenue(t.id); this.draw(); }, { size: 1, selected: st.mapId === 'home:' + t.id });
        badge(t, x + 4, y + 4, 72);
        const words = t.name.split(' ');
        const l1 = words.slice(0, Math.ceil(words.length / 2)).join(' '), l2 = words.slice(Math.ceil(words.length / 2)).join(' ');
        textFit(l1, x + 80, y + 26, 92, 16, hovered ? '#fff' : '#e0e7ff');
        textFit(l2, x + 80, y + 48, 92, 16, hovered ? '#fff' : '#e0e7ff');
        text(t.venue === 'elite' ? '★★★' : t.div === 2 ? (t.strength >= 71 ? 'small ground' : t.strength >= 68 ? 'medium ground' : 'little ground') : t.strength >= 80 ? '★★' : t.strength >= 74 ? '★' : 'small ground', x + 80, y + 74, 14, '#facc15', 'left', '700');
      });
      btn('Play here', CW - 56 - 300, CH - 104, 300, 72, () => A.freePlay(), { primary: true, size: 30 });
      backTo('maps');
    }

    if (this.screen === 'locker') {
      title('Locker', 'Your balls · pick one to play with');
      st.balls.forEach((b, i) => {
        const x = 56 + i * 184, y = 200, w = 168, h = 300;
        const hovered = this.items.length === this.hover;
        btn('', x, y, w, h, () => { A.setBall(b.id); this.draw(); }, { size: 1, selected: st.ball === b.id });
        drawBallIcon(g, b, x + w / 2, y + 110, 62);
        text(b.name, x + w / 2, y + 210, 26, hovered ? '#fff' : '#e0e7ff', 'center', '800');
        text(b.desc, x + w / 2, y + 244, 19, '#93c5fd', 'center', '500');
        if (st.ball === b.id) text('In use', x + w / 2, y + 276, 18, ACCENT, 'center', '800');
      });
      text('More balls and boots are coming to the shop.', 58, 560, 22, '#93c5fd', 'left', '400');
      back();
    }

    // ---------- What's new ----------
    if (this.screen === 'news') {
      const N = NEWS[0];
      title("What's new", `${N.title} · the latest changes in VRCM`);
      N.items.forEach((t, i) => {
        const y = 180 + i * 26;
        g.fillStyle = ACCENT; g.beginPath(); g.arc(70, y, 5, 0, Math.PI * 2); g.fill();
        text(t, 88, y, 19, t.startsWith('COMING') ? '#facc15' : '#e0e7ff', 'left', t.startsWith('COMING') ? '900' : '500');
      });
      back();
    }

    // ---------- VRCM Store ----------
    if (this.screen === 'shop') {
      title('VRCM Store', 'Original VRCM boots & balls');
      text(st.owner ? 'OWNER' : `🪙 ${st.coins}`, CW - 60, 70, 40, '#facc15', 'right', '900');
      text(st.owner ? 'every item is yours, free' : 'coins', CW - 60, 108, 20, '#93c5fd', 'right', '600');
      const tab = this.shopTab || 'boots';
      btn('Boots', 56, 168, 200, 56, () => { this.shopTab = 'boots'; this.shopMsg = ''; this.draw(); }, { selected: tab === 'boots', size: 26 });
      btn('Balls', 270, 168, 200, 56, () => { this.shopTab = 'balls'; this.shopMsg = ''; this.draw(); }, { selected: tab === 'balls', size: 26 });
      btn('Hats', 484, 168, 200, 56, () => { this.shopTab = 'hats'; this.shopMsg = ''; this.draw(); }, { selected: tab === 'hats', size: 26 });
      if (this.shopMsg) text(this.shopMsg, CW - 60, 198, 22, this.shopMsgOk ? '#86efac' : '#fca5a5', 'right', '800');
      const items = tab === 'boots' ? st.shopBoots : tab === 'hats' ? st.shopHats : st.shopBalls;
      items.forEach((it, i) => {
        const cols = 4, x = 56 + (i % cols) * 232, y = 244 + Math.floor(i / cols) * 168, w = 216, h = 156;
        const owned = st.owned[tab].includes(it.id);
        const using = tab === 'boots' ? st.bootDesign === it.id : tab === 'hats' ? st.hat === it.id : st.ball === it.id;
        btn('', x, y, w, h, () => {
          if (owned && tab === 'hats' && using) { A.equipHat(null); this.shopMsg = 'Hat off'; this.shopMsgOk = true; this.draw(); return; }
          if (owned) { if (tab === 'boots') A.equipBoot(it.id); else if (tab === 'hats') A.equipHat(it.id); else A.setBall(it.id); this.shopMsg = `Now using ${it.name}`; this.shopMsgOk = true; this.draw(); return; }
          this.buyItem = { kind: tab, it }; this.go('buy');
        }, { size: 1, selected: using });
        if (tab === 'boots') drawBootIcon(g, it, x + w / 2, y + 62, 150); else if (tab === 'hats') drawHatIcon(g, it.id, x + w / 2, y + 60, 120); else drawBallIcon(g, it, x + w / 2, y + 58, 40);
        text(it.name, x + w / 2, y + 114, 22, '#fff', 'center', '800');
        const soldOut = !owned && it.until && st.playerId && !st.owner && st.idIndex(st.playerId) >= st.idIndex(it.until);
        text(using ? 'In use' : owned ? 'Owned · tap to use' : soldOut ? 'Sold out' : `🪙 ${it.price}`, x + w / 2, y + 140, 19, using ? ACCENT : owned ? '#86efac' : soldOut ? '#fca5a5' : '#facc15', 'center', '800');
        if (it.until) { g.fillStyle = '#dc2626'; round(g, x + w - 92, y + 8, 84, 24, 8); g.fill(); text('LIMITED', x + w - 50, y + 21, 14, '#fff', 'center', '900'); }
      });
      text('Earn coins in career matches: playing, goals, assists, wins and cup runs.', 58, CH - 130, 19, '#93c5fd', 'left', '400');
      back();
    }
    if (this.screen === 'buy' && this.buyItem) {
      const { kind, it } = this.buyItem;
      title(`Buy ${it.name}?`, `🪙 ${it.price} coins · you have ${st.coins}`);
      if (kind === 'boots') drawBootIcon(g, it, CW / 2, 300, 360); else if (kind === 'hats') drawHatIcon(g, it.id, CW / 2, 320, 300); else drawBallIcon(g, it, CW / 2, 300, 100);
      if (kind === 'hats') text('Other players will see it on you in multiplayer · try it on in the Hub mirror', CW / 2, 470, 21, '#93c5fd', 'center', '500');
      if (it.until) text(`LIMITED · only for players with an ID before ${it.until}`, CW / 2, 505, 21, '#fca5a5', 'center', '800');
      btn('Buy', CW - 56 - 300, CH - 104, 300, 72, () => {
        const r = A.buy(kind, it.id);
        this.shopMsg = r.ok ? `Bought ${it.name}!` : r.reason; this.shopMsgOk = r.ok;
        this.go('shop');
      }, { primary: true, size: 32 });
      btn('‹ Back', 56, CH - 104, 220, 72, () => this.go('shop'), { size: 30 });
    }

    if (this.screen === 'custom') {
      title('Customise player');
      label('Name', 58, 150);
      text(st.name || 'Player', 220, 150, 34, '#fff', 'left', '800');
      btn('Change name', CW - 56 - 260, 112, 260, 54, () => { this.kbMode = 'name'; this.nameDraft = st.name || ''; this.nameMsg = ''; this.go('name'); }, { size: 28 });
      label('Boots', 58, 214);
      BOOT_COLOURS.forEach(([n, c], i) => btn(n, 220 + i * 104, 176, 88, 76, () => A.setBoot(i), { swatch: c, selected: !st.bootDesign && st.boot === i }));
      if (st.owned.boots.length) {
        label('Store boots', 58, 524);
        st.shopBoots.filter((b) => st.owned.boots.includes(b.id)).forEach((b, i) => {
          btn('', 220 + i * 92, 498, 84, 54, () => A.equipBoot(b.id), { size: 1, selected: st.bootDesign === b.id });
          drawBootIcon(g, b, 220 + i * 92 + 42, 522, 70);
        });
      }
      label('Socks', 58, 330);
      SOCK_COLOURS.forEach(([n, c], i) => btn(n, 220 + i * 104, 292, 88, 76, () => A.setSock(i), { swatch: c, selected: st.sock === i }));
      label('Position', 58, 446);
      btn('Outfield', 220, 408, 300, 76, () => A.setRole('outfield'), { selected: st.role === 'outfield', size: 30 });
      btn('Goalkeeper', 540, 408, 300, 76, () => A.setRole('keeper'), { selected: st.role === 'keeper', size: 30 });
      g.fillStyle = '#93c5fd'; g.font = '24px sans-serif'; g.textAlign = 'left';
      g.fillText('Your name shows in career mode (and in multiplayer later).', 290, 644);
      back();
    }

    // ---------- change your name (on-screen keyboard) ----------
    if (this.screen === 'name') {
      const owner = this.kbMode === 'owner';
      title(owner ? 'Owner code' : 'Your name', owner ? 'Only the owner has this code' : '2–16 letters or numbers · no swear words');
      const draft = this.nameDraft || '';
      g.fillStyle = 'rgba(255,255,255,0.12)'; round(g, 56, 168, CW - 112, 76, 16); g.fill();
      text((owner ? draft.replace(/./g, '•') : draft) + '|', 80, 206, 40, '#fff', 'left', '800');
      text(`${draft.length}/16`, CW - 80, 206, 22, '#93c5fd', 'right', '600');
      const rows = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
      const kw = 84, kh = 62, gap = 8;
      rows.forEach((r, ri) => {
        const x0 = (CW - (r.length * (kw + gap) - gap)) / 2;
        [...r].forEach((ch, ci) => btn(ch, x0 + ci * (kw + gap), 262 + ri * (kh + gap), kw, kh, () => {
          if ((this.nameDraft || '').length < 16) this.nameDraft = (this.nameDraft || '') + (owner || !draft.length || draft.slice(-1) === ' ' ? ch : ch.toLowerCase());
          this.nameMsg = '';
        }, { size: 30 }));
      });
      const y = 262 + 4 * (kh + gap);
      btn('Space', 200, y, 300, kh, () => { if (draft && !draft.endsWith(' ') && draft.length < 16) this.nameDraft = draft + ' '; }, { size: 26 });
      btn('⌫ Delete', 520, y, 300, kh, () => { this.nameDraft = draft.slice(0, -1); this.nameMsg = ''; }, { size: 26 });
      if (this.nameMsg) text(this.nameMsg, CW - 60, 104, 24, this.nameMsgOk ? '#86efac' : '#fca5a5', 'right', '800');
      btn(owner ? 'Enter' : 'Save', CW - 56 - 260, CH - 96, 260, 68, () => {
        if (owner) {
          A.claimOwner(this.nameDraft || '').then((ok) => {
            if (ok) { this.kbMode = ''; this.go('settings'); } else { this.nameMsg = 'That code isn\'t right'; this.nameMsgOk = false; this.draw(); }
          });
          return;
        }
        const res = A.setName(this.nameDraft || '');
        if (res.ok) { this.nameMsg = ''; this.go('custom'); } else { this.nameMsg = res.reason; this.nameMsgOk = false; }
      }, { primary: true, size: 30 });
      btn('‹ Cancel', 56, CH - 96, 220, 68, () => { const back = owner ? 'settings' : 'custom'; this.kbMode = ''; this.go(back); }, { size: 28 });
    }

    // ---------- loading screen (shown when you enter VR) ----------
    if (this.screen === 'loading') {
      const L = st.loading || { p: 0, text: 'Loading…' };
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.font = 'italic 900 150px sans-serif'; g.fillText('VRCM', CW / 2, 250);
      g.fillStyle = '#93c5fd'; g.font = '600 32px sans-serif'; g.fillText('Virtual Reality Career Mode', CW / 2, 300);
      g.fillStyle = 'rgba(255,255,255,0.14)'; round(g, 162, 370, 700, 26, 13); g.fill();
      g.fillStyle = ACCENT; round(g, 162, 370, Math.max(26, 700 * L.p), 26, 13); g.fill();
      text(L.text, CW / 2, 440, 28, '#e0e7ff', 'center', '600');
      text('Tip: stand straight, arms by your sides, hold A + X to calibrate your boots', CW / 2, 540, 22, '#93c5fd', 'center', '400');
      text('Hold Y any time to open the menu', CW / 2, 576, 22, '#93c5fd', 'center', '400');
    }

    if (this.screen === 'settings') {
      title('Settings');
      text(`Player ID: ${st.playerId || 'pending'}${st.owner ? ' · Owner' : ''}`, CW - 60, 70, 26, st.owner ? '#facc15' : '#e0e7ff', 'right', '800');
      text(st.playerId ? '' : 'IDs are handed out when multiplayer arrives (0.2)', CW - 60, 104, 17, '#93c5fd', 'right', '400');
      // secret owner entrance: tap the Player ID 5 times quickly (no button, so nobody else knows)
      if (!st.owner) this.items.push({ x: CW - 460, y: 44, w: 410, h: 76, do: () => {
        const now = performance.now();
        this.idTaps = now - (this.idTapT || 0) < 1500 ? (this.idTaps || 0) + 1 : 1; this.idTapT = now;
        if (this.idTaps >= 5) { this.idTaps = 0; this.kbMode = 'owner'; this.nameDraft = ''; this.nameMsg = ''; this.go('name'); }
      } });
      const row = (name, value, y, minus, plus) => {
        label(name, 58, y + 34);
        g.fillStyle = '#fff'; g.font = 'bold 32px sans-serif'; g.textAlign = 'center'; g.fillText(value, 640, y + 36);
        btn('−', 460, y, 80, 68, minus, { size: 44 });
        btn('+', 740, y, 80, 68, plus, { size: 44 });
      };
      row('Snap turn', `${st.snap}°`, 170, () => A.adjust('snap', -1), () => A.adjust('snap', 1));
      row('Run speed', `${Math.round(st.speed * 100)}%`, 250, () => A.adjust('speed', -1), () => A.adjust('speed', 1));
      row('Boot height', `${st.bootHeight > 0 ? '+' : ''}${Math.round(st.bootHeight * 100)} cm`, 330, () => A.adjust('bootHeight', -1), () => A.adjust('bootHeight', 1));
      row('Overhead reach', `${st.reach.toFixed(1)}×`, 410, () => A.adjust('reach', -1), () => A.adjust('reach', 1));
      label('Sound', 58, 524);
      btn(st.sound ? 'On' : 'Off', 170, 490, 130, 68, () => A.adjust('sound', 0), { selected: st.sound, size: 28 });
      label('Crowd noise', 330, 524);
      btn(st.crowd ? 'On' : 'Off', 500, 490, 130, 68, () => A.adjust('crowd', 0), { selected: st.crowd, size: 28 });
      label('Graphics', 660, 524);
      btn(st.quality === '2k' ? '2K' : 'Normal', 790, 490, 180, 68, () => A.adjust('quality', 0), { selected: st.quality === '2k', size: 28 });
      g.fillStyle = '#93c5fd'; g.font = '20px sans-serif'; g.textAlign = 'left';
      g.fillText('2K = sharpest picture · Normal = smoother if it ever lags (next time you enter VR)', 160, 584);
      btn('Recalibrate', CW - 56 - 300, CH - 104, 300, 72, () => A.recalibrate(), { primary: true, size: 30 });
      back();
    }
    this.tex.needsUpdate = true;
  }
}

function makeLaser(geo) {
  const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.8, fog: false }));
  l.visible = false;
  return l;
}

function round(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
