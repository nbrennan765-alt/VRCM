// ============================================================
// hud.js — a small panel that floats low in your view:
// speed, the 10 s sprint-with-ball meter, keeper dash cooldown,
// your last kick speed and messages (goal, calibration…).
// ============================================================
import * as THREE from 'three';

export class HUD {
  constructor(camera) {
    this.cv = document.createElement('canvas');
    this.cv.width = 1280; this.cv.height = 480; // 2K-sharp text
    this.g = this.cv.getContext('2d'); this.g.scale(2, 2);
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.48, 0.18),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false })
    );
    this.mesh.renderOrder = 999;
    this.mesh.position.set(0, -0.3, -0.8);
    this.mesh.rotation.x = -0.35;
    camera.add(this.mesh);
    this.t = 0;
  }

  update(dt, s) {
    this.t += dt;
    if (this.t < 0.1) return; // redraw 10× a second — cheap on Quest
    this.t = 0;
    const g = this.g, W = 640, H = 240;
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(8,20,14,0.72)';
    round(g, 0, 0, W, H, 22); g.fill();
    g.fillStyle = '#fff';
    g.font = 'bold 34px sans-serif'; g.textBaseline = 'top';
    g.fillText(`${s.role === 'keeper' ? 'GK' : 'Outfield'} · ${s.state}`, 22, 16);
    g.textAlign = 'right';
    g.fillText(`${(s.speed * 3.6).toFixed(0)} km/h`, W - 22, 16);
    g.textAlign = 'left';

    // sprint-with-ball meter
    g.font = '24px sans-serif';
    g.fillStyle = s.carrying ? '#ffd166' : '#b9c7bf';
    g.fillText(s.ballSprint < 3 && s.state !== 'sprinting' ? 'Sprint recharging…' : 'Sprint · hold GRIP (10 s)', 22, 66);
    bar(g, 22, 98, 380, 16, s.ballSprint / 10, s.ballSprint < 2 ? '#ef4444' : '#ffd166');

    // keeper dash
    if (s.role === 'keeper') {
      g.fillStyle = s.inBox ? '#b9f6ca' : '#8a9a90';
      g.fillText(s.inBox ? (s.dashCool > 0 ? `Dash ${s.dashCool.toFixed(1)}s` : 'Dash ready') : 'Dash: box only', 425, 66);
      bar(g, 425, 98, 193, 16, s.inBox ? 1 - s.dashCool / 5 : 0, '#4ade80');
    } else {
      g.fillStyle = '#b9c7bf';
      g.fillText(`Last kick ${(s.lastKick * 3.6).toFixed(0)} km/h`, 425, 66);
    }

    // message line / calibration progress
    g.font = 'bold 30px sans-serif'; g.fillStyle = '#fff';
    if (s.calibProgress > 0) {
      g.fillText('Calibrating — keep still…', 22, 140);
      bar(g, 22, 186, W - 44, 22, s.calibProgress, '#60a5fa');
    } else if (s.message) {
      g.fillStyle = s.messageColor || '#fff';
      g.fillText(s.message, 22, 150);
    } else {
      g.font = '24px sans-serif'; g.fillStyle = '#9fb3a8';
      g.fillText(s.hint, 22, 156);
    }
    this.tex.needsUpdate = true;
  }
}

function bar(g, x, y, w, h, f, col) {
  g.fillStyle = 'rgba(255,255,255,0.15)'; round(g, x, y, w, h, h / 2); g.fill();
  g.fillStyle = col; round(g, x, y, Math.max(h, w * Math.min(1, Math.max(0, f))), h, h / 2); g.fill();
}
function round(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
