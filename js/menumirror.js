// ============================================================
// menumirror.js — (1.0) the DRESSING-ROOM MIRROR, part of the menu.
// A tall menu card on the right of the menu: a mirror with a gold rim and little
// dressing-room light bulbs down both sides, "MIRROR" at the top and your name
// at the bottom. You see YOUR player in it (the same model other players see
// online), copying your head and boots.
//
// It works like the Hub mirror (world.js): the glass marks its pixels in the
// stencil buffer (here with the number 2, so it never mixes with the Hub mirror,
// which uses 1), a "dressing room" backdrop is painted there, and your model is
// drawn in a flipped "mirror world" only inside those pixels — sharp in both eyes,
// and it only costs anything while the menu is open.
// ============================================================
import * as THREE from 'three';

const REF = 2, ORDER = 950;
const MW = 0.5, MH = 1.08, MR = 0.05;   // glass size (metres) and corner radius
export const MENU_MIRROR_ORDER = ORDER + 3;

// a material that only draws inside this mirror
export function inMenuMirror(m) {
  const c = m.clone();
  c.stencilWrite = true; c.stencilFunc = THREE.EqualStencilFunc; c.stencilRef = REF;
  c.stencilFail = c.stencilZFail = c.stencilZPass = THREE.KeepStencilOp;
  return c;
}

// a rounded rectangle from (−w/2, y0) to (w/2, y0 + h)
function roundRect(w, h, r, y0 = 0) {
  const s = new THREE.Shape(), x0 = -w / 2, x1 = w / 2, y1 = y0 + h;
  s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.quadraticCurveTo(x1, y0, x1, y0 + r);
  s.lineTo(x1, y1 - r); s.quadraticCurveTo(x1, y1, x1 - r, y1); s.lineTo(x0 + r, y1);
  s.quadraticCurveTo(x0, y1, x0, y1 - r); s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
  return s;
}
function labelTexture(draw, w = 512, h = 128) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// the dressing room behind you, worked out for each eye's angle (so it has depth)
function backdropMat(n) {
  return new THREE.ShaderMaterial({
    uniforms: { uN: { value: n.clone() } },
    vertexShader: `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
      vec4 p = projectionMatrix * viewMatrix * w; gl_Position = vec4(p.xy, p.w * 0.99999, p.w); }`,
    fragmentShader: `uniform vec3 uN; varying vec3 vW;
      void main() {
        vec3 d = normalize(vW - cameraPosition), r = reflect(d, uN);
        float el = r.y;
        // graphite walls, darker up high, a warm gold light strip and a soft glow behind you
        vec3 c = mix(vec3(0.10, 0.11, 0.15), vec3(0.035, 0.04, 0.06), smoothstep(0.0, 0.8, el));
        c += vec3(1.0, 0.78, 0.25) * exp(-pow((el - 0.42) * 26.0, 2.0)) * 0.55;
        float face = max(0.0, dot(normalize(vec3(r.x, 0.0, r.z)), -uN));
        c += vec3(0.95, 0.7, 0.25) * pow(face, 8.0) * 0.12 * smoothstep(-0.1, 0.4, el);
        // floor below the horizon (the floor round your feet is real 3D in the mirror world)
        c = mix(c, vec3(0.05, 0.05, 0.07), step(el, -0.02));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth,
    stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: REF, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp,
  });
}

function plateTexture(name, sub) {
  return labelTexture((g, w, h) => {
    g.fillStyle = '#94a3b8'; g.font = '900 24px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sub, w / 2, 36);
    let fs = 52; g.font = `italic 900 ${fs}px sans-serif`;
    while (fs > 22 && g.measureText(name).width > 470) { fs -= 2; g.font = `italic 900 ${fs}px sans-serif`; }
    g.fillStyle = '#ffffff'; g.fillText(name, w / 2, 86);
  });
}

export class MenuMirror {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root);
    this.y0 = 0.85;   // bottom of the glass (set from your height when it's placed)
    const glassGeo = new THREE.ShapeGeometry(roundRect(MW, MH, MR), 6);
    this.glass = new THREE.Group(); this.root.add(this.glass);
    // the menu card it sits in: dark like the other menu panels, with a band for the title and one for your name
    const card = new THREE.Mesh(new THREE.ShapeGeometry(roundRect(MW + 0.1, MH + 0.27, 0.05, -0.17), 6), new THREE.MeshBasicMaterial({ color: 0x0b101f }));
    card.position.z = -0.006; this.glass.add(card);
    const cardEdge = new THREE.Mesh(new THREE.ShapeGeometry(roundRect(MW + 0.108, MH + 0.278, 0.054, -0.174), 6), new THREE.MeshBasicMaterial({ color: 0x2a3350 }));
    cardEdge.position.z = -0.008; this.glass.add(cardEdge);
    // 1) mark the glass's pixels (only where nothing is in front of it)
    this.mask = new THREE.Mesh(glassGeo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false,
      stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilRef: REF, stencilZPass: THREE.ReplaceStencilOp }));
    this.mask.renderOrder = ORDER; this.glass.add(this.mask);
    // 2) the dressing room painted there (depth pushed back so the mirror world can draw)
    this.backMat = backdropMat(new THREE.Vector3(0, 0, 1));
    this.back = new THREE.Mesh(glassGeo, this.backMat); this.back.renderOrder = ORDER + 1; this.glass.add(this.back);
    // 3b) put the glass's depth back afterwards (so the menu's dark backdrop doesn't cover it)
    this.seal = new THREE.Mesh(glassGeo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, depthFunc: THREE.AlwaysDepth,
      stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: REF, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp }));
    this.seal.renderOrder = ORDER + 4; this.glass.add(this.seal);
    // 4) a faint sheen on the glass
    const sheenTex = labelTexture((sg) => {
      const sgr = sg.createLinearGradient(0, 256, 64, 0); sgr.addColorStop(0, 'rgba(255,255,255,0.03)'); sgr.addColorStop(0.55, 'rgba(255,255,255,0.03)'); sgr.addColorStop(0.62, 'rgba(255,255,255,0.11)'); sgr.addColorStop(0.7, 'rgba(255,255,255,0.03)'); sgr.addColorStop(1, 'rgba(255,255,255,0.08)');
      sg.fillStyle = sgr; sg.fillRect(0, 0, 64, 256);
    }, 64, 256);
    const sheenGeo = glassGeo.clone(); { const uv = sheenGeo.attributes.uv, p = sheenGeo.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / MW + 0.5, p.getY(i) / MH); }
    this.sheen = new THREE.Mesh(sheenGeo, new THREE.MeshBasicMaterial({ map: sheenTex, transparent: true, depthWrite: false }));
    this.sheen.renderOrder = ORDER + 5; this.sheen.position.z = 0.001; this.glass.add(this.sheen);
    // a thin gold rim round the glass
    const gold = new THREE.MeshStandardMaterial({ color: 0xd4a72c, roughness: 0.3, metalness: 0.85 });
    const rimPts = roundRect(MW + 0.012, MH + 0.012, MR + 0.006, -0.006).getPoints(16).map((p) => new THREE.Vector3(p.x, p.y, 0.004));
    this.glass.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts, true, 'centripetal'), 160, 0.006, 6, true), gold));
    // dressing-room light bulbs down both sides of the glass
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0115, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff1c1 }), 14);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 7; i++) for (const sx of [-1, 1]) { m4.makeTranslation(sx * (MW / 2 + 0.027), 0.09 + i * (MH - 0.18) / 6, 0.008); bulbs.setMatrixAt(i * 2 + (sx > 0 ? 1 : 0), m4); }
    bulbs.instanceMatrix.needsUpdate = true;
    this.glass.add(bulbs);
    // "MIRROR" at the top of the card
    const title = new THREE.Mesh(new THREE.PlaneGeometry(MW, 0.08), new THREE.MeshBasicMaterial({ transparent: true, map: labelTexture((g, w, h) => {
      g.fillStyle = '#fde047'; g.font = 'italic 900 64px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('MIRROR', 8, h / 2 + 2);
      g.fillStyle = '#94a3b8'; g.font = '800 30px sans-serif'; g.textAlign = 'right'; g.fillText('this is you', w - 8, h / 2 + 4);
    }) }));
    title.position.set(0, MH + 0.052, 0.002); this.glass.add(title);
    // your name at the bottom of the card
    this.plateMat = new THREE.MeshBasicMaterial({ map: plateTexture('PLAYER', 'LOOKING GOOD'), transparent: true });
    this.plate = new THREE.Mesh(new THREE.PlaneGeometry(MW, 0.125), this.plateMat); this.plate.position.set(0, -0.09, 0.002); this.glass.add(this.plate);
    // 3) the mirror world (flipped through the glass); main.js puts your model in it
    this.world = new THREE.Group(); this.world.matrixAutoUpdate = false; scene.add(this.world);
    // a floor round your feet in the mirror world, with a gold ring under you
    const fc = document.createElement('canvas'); fc.width = fc.height = 256; const fg = fc.getContext('2d');
    const fr = fg.createRadialGradient(128, 128, 10, 128, 128, 128); fr.addColorStop(0, '#2a2f3d'); fr.addColorStop(0.6, '#161a24'); fr.addColorStop(1, '#0c0e14');
    fg.fillStyle = fr; fg.fillRect(0, 0, 256, 256);
    fg.strokeStyle = 'rgba(250,204,21,0.85)'; fg.lineWidth = 5; fg.beginPath(); fg.arc(128, 128, 62, 0, Math.PI * 2); fg.stroke();
    fg.strokeStyle = 'rgba(250,204,21,0.25)'; fg.lineWidth = 14; fg.beginPath(); fg.arc(128, 128, 62, 0, Math.PI * 2); fg.stroke();
    const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace;
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(2.4, 40), inMenuMirror(new THREE.MeshBasicMaterial({ map: ft })));
    this.floor.rotation.x = -Math.PI / 2; this.floor.renderOrder = ORDER + 2; this.world.add(this.floor);
    this.parts = [this.mask, this.back, this.seal, this.sheen, this.world];
    this.on = false;
  }

  setName(name, sub = 'LOOKING GOOD') {
    const key = name + '|' + sub;
    if (key === this.plateKey) return;
    this.plateKey = key;
    if (this.plateMat.map) this.plateMat.map.dispose();
    this.plateMat.map = plateTexture(String(name || 'Player'), sub); this.plateMat.needsUpdate = true;   // (2.0: your name exactly as you typed it, capitals and all)
  }

  // put the card at (x, z) facing yaw, next to the menu; headY = your eye height (sets how high the glass is)
  place(x, z, yaw, headY, you) {
    this.y0 = Math.max(0.55, Math.min(1.05, headY * 0.5 + 0.05));   // low enough to see your boots
    this.root.position.set(x, 0, z); this.root.rotation.set(0, yaw, 0);
    this.glass.position.set(0, this.y0, 0);
    this.root.updateMatrixWorld(true);
    // the reflection: flip the world through the glass
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion).normalize();
    const o = new THREE.Vector3(0, this.y0, 0).applyMatrix4(this.root.matrixWorld);
    this.backMat.uniforms.uN.value.copy(n);
    const R = new THREE.Matrix4().set(
      1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, 0,
      -2 * n.y * n.x, 1 - 2 * n.y * n.y, -2 * n.y * n.z, 0,
      -2 * n.z * n.x, -2 * n.z * n.y, 1 - 2 * n.z * n.z, 0,
      0, 0, 0, 1);
    this.world.matrix.copy(new THREE.Matrix4().makeTranslation(o.x, o.y, o.z).multiply(R).multiply(new THREE.Matrix4().makeTranslation(-o.x, -o.y, -o.z)));
    this.world.updateMatrixWorld(true);
    if (you) this.floor.position.set(you.x, 0.002, you.z);
  }

  show(on) {
    this.on = !!on;
    this.root.visible = this.on;
    for (const p of this.parts) p.visible = this.on;
  }
}
