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

const CW = 1024, CH = 704;              // canvas pixels
const PW = 1.5, PH = PW * CH / CW;      // panel size in metres
const BLUE = '#0a1f5c', BLUE2 = '#06143d', ACCENT = '#fde047';

export const BOOT_COLOURS = [['Turquoise', 0x19c6d0], ['Red', 0xe11d48], ['Black', 0x16181d], ['White', 0xf1f5f9], ['Gold', 0xf2b705], ['Green', 0x22c55e], ['Pink', 0xf472b6]];
export const SOCK_COLOURS = [['Grey', 0x2d2f34], ['White', 0xf1f5f9], ['Black', 0x0f1115], ['Red', 0xb91c1c], ['Blue', 0x1d4ed8], ['Yellow', 0xfacc15]];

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

    if (this.screen === 'main') {
      title('VRCM', 'Virtual Reality Career Mode');
      const bw = 440, bh = 112, x1 = 56, x2 = CW - 56 - bw;
      btn('Career mode', x1, 196, bw, bh, () => this.go('career'), { sub: 'Work your way to the top' });
      btn('Free play', x2, 196, bw, bh, () => A.freePlay(), { primary: true, sub: `${st.mapName} · ${st.roleName}` });
      btn('Maps', x1, 330, bw, bh, () => this.go('maps'), { sub: st.mapName });
      btn('Customise player', x2, 330, bw, bh, () => this.go('custom'), { sub: 'Boots, socks, position' });
      btn('Settings', x1, 464, bw, bh, () => this.go('settings'), { sub: 'Calibrate, turning, speed' });
      btn(st.inVR ? 'Exit VR' : 'Exit test mode', x2, 464, bw, bh, () => A.exit(), { sub: 'Back to start screen' });
      g.fillStyle = '#93c5fd'; g.font = '24px sans-serif'; g.textAlign = 'center';
      g.fillText(st.inVR ? 'Point with a controller and pull the trigger · Hold B to open this menu' : 'Tap a button · Menu button opens this again', CW / 2, CH - 50);
    }

    if (this.screen === 'career') {
      title('Career mode', 'Coming in a later stage');
      g.fillStyle = '#e0e7ff'; g.font = '30px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      ['Start at a youth academy or a National League club,', 'earn ratings from 60 up to 99, get transferred,', 'win promotion all the way to the top division.', '', 'It isn’t built yet. Use Free play to practise for now.']
        .forEach((l, i) => g.fillText(l, 58, 240 + i * 48));
      btn('Free play', CW - 56 - 300, CH - 104, 300, 72, () => A.freePlay(), { primary: true, size: 30 });
      back();
    }

    if (this.screen === 'maps') {
      title('Maps', 'Choose where to play');
      const bw = 440, bh = 92;
      st.maps.forEach((m, i) => {
        const x = 56 + (i % 2) * (bw + 32), y = 176 + Math.floor(i / 2) * (bh + 14);
        btn(m.name, x, y, bw, bh, () => { A.setMap(m.id); this.draw(); }, { selected: m.id === st.mapId, sub: m.desc, size: 30 });
      });
      btn('Play here', CW - 56 - 300, CH - 104, 300, 72, () => A.freePlay(), { primary: true, size: 30 });
      back();
    }

    if (this.screen === 'custom') {
      title('Customise player');
      label('Boots', 58, 214);
      BOOT_COLOURS.forEach(([n, c], i) => btn(n, 220 + i * 104, 176, 88, 76, () => A.setBoot(i), { swatch: c, selected: st.boot === i }));
      label('Socks', 58, 330);
      SOCK_COLOURS.forEach(([n, c], i) => btn(n, 220 + i * 104, 292, 88, 76, () => A.setSock(i), { swatch: c, selected: st.sock === i }));
      label('Position', 58, 446);
      btn('Outfield', 220, 408, 300, 76, () => A.setRole('outfield'), { selected: st.role === 'outfield', size: 30 });
      btn('Goalkeeper', 540, 408, 300, 76, () => A.setRole('keeper'), { selected: st.role === 'keeper', size: 30 });
      g.fillStyle = '#93c5fd'; g.font = '24px sans-serif'; g.textAlign = 'left';
      g.fillText('Player name and kits come with career mode.', 220, 540);
      back();
    }

    if (this.screen === 'settings') {
      title('Settings');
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
      btn(st.sound ? 'On' : 'Off', 460, 490, 160, 68, () => A.adjust('sound', 0), { selected: st.sound, size: 30 });
      label('Graphics', 640, 524);
      btn(st.quality === '2k' ? '2K' : 'Normal', 780, 490, 190, 68, () => A.adjust('quality', 0), { selected: st.quality === '2k', size: 30 });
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
