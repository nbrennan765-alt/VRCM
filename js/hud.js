// ============================================================
// hud.js — small text at the top of your view (no box):
// speed, the 10 s sprint-with-ball meter, keeper dash cooldown,
// your last kick speed and messages (goal, calibration…).
// ============================================================
import * as THREE from 'three';

export class HUD {
  constructor(camera) {
    this.cv = document.createElement('canvas');
    this.cv.width = 1024; this.cv.height = 288; // drawn at 2x for sharp text
    this.g = this.cv.getContext('2d'); this.g.scale(2, 2);
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.101),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false })
    );
    this.mesh.renderOrder = 999;
    // small, at the top of your view, tilted slightly toward your eyes
    this.mesh.position.set(0, 0.33, -0.85);
    this.mesh.rotation.x = 0.3;
    camera.add(this.mesh);
    this.t = 0;
  }

  update(dt, s) {
    this.t += dt;
    if (this.t < 0.1) return; // redraw 10x a second, cheap on Quest
    this.t = 0;
    const g = this.g, W = 512, H = 144, cx = W / 2;
    g.clearRect(0, 0, W, H);
    g.textBaseline = 'top'; g.textAlign = 'center';
    // no box: outlined text so it reads on grass, sky or crowd
    const txt = (t, x, y, font, col, align = 'center') => {
      g.font = font; g.textAlign = align;
      g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,0.75)';
      g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y);
    };

    // top line: speed, and keeper dash
    const speed = `${(s.speed * 3.6).toFixed(0)} km/h`;
    if (s.role === 'keeper') {
      txt(speed, cx - 12, 4, 'bold 26px sans-serif', '#fff', 'right');
      txt(s.inBox ? (s.dashCool > 0 ? `Dash ${s.dashCool.toFixed(1)}s` : 'Dash ready') : 'Dash: box only',
        cx + 12, 8, 'bold 19px sans-serif', s.inBox ? '#b9f6ca' : '#a3b1a9', 'left');
    } else {
      txt(speed, cx, 4, 'bold 26px sans-serif', '#fff');
    }

    // sprint bar (10 s)
    const low = s.ballSprint < 3 && s.state !== 'sprinting';
    bar(g, cx - 120, 40, 240, 10, s.ballSprint / 10, s.ballSprint < 2 ? '#ef4444' : low ? '#9ca3af' : '#ffd166');
    txt(low ? 'Sprint recharging' : 'Sprint', cx, 56, 'bold 16px sans-serif', low ? '#d1d5db' : '#ffe8a3');

    // message line / calibration progress / match info
    if (s.calibProgress > 0) {
      txt('Calibrating, keep still', cx, 84, 'bold 22px sans-serif', '#fff');
      bar(g, cx - 160, 116, 320, 12, s.calibProgress, '#60a5fa');
    } else if (s.message) {
      txt(s.message, cx, 86, 'bold 24px sans-serif', s.messageColor || '#fff');
    } else if (s.hint) {
      txt(s.hint, cx, 90, 'bold 17px sans-serif', '#e5e7eb');
    }
    this.tex.needsUpdate = true;
  }
}

function bar(g, x, y, w, h, f, col) {
  g.fillStyle = 'rgba(0,0,0,0.45)'; round(g, x, y, w, h, h / 2); g.fill();
  g.fillStyle = col; round(g, x, y, Math.max(h, w * Math.min(1, Math.max(0, f))), h, h / 2); g.fill();
}
function round(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
