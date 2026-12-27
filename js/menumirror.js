// ============================================================
// menumirror.js — (1.0) the DRESSING-ROOM MIRROR that stands next to the menu.
// A tall free-standing mirror with an arched top, a gold frame with little
// light bulbs round it and a name plate. You see YOUR player in it (the same
// model other players see online), copying your head and boots.
//
// It works like the Hub mirror (world.js): the glass marks its pixels in the
// stencil buffer (here with the number 2, so it never mixes with the Hub mirror,
// which uses 1), a "dressing room" backdrop is painted there, and your model is
// drawn in a flipped "mirror world" only inside those pixels — sharp in both eyes,
// and it only costs anything while the menu is open.
// ============================================================
import * as THREE from 'three';

const REF = 2, ORDER = 950;
const MW = 0.56, MH = 1.12;          // glass size (metres); the top is a half circle
export const MENU_MIRROR_ORDER = ORDER + 3;

// a material that only draws inside this mirror
export function inMenuMirror(m) {
  const c = m.clone();
  c.stencilWrite = true; c.stencilFunc = THREE.EqualStencilFunc; c.stencilRef = REF;
  c.stencilFail = c.stencilZFail = c.stencilZPass = THREE.KeepStencilOp;
  return c;
}

function archShape(w, h, inset = 0) {
  const s = new THREE.Shape(), r = w / 2 - inset, hw = w / 2 - inset;
  s.moveTo(-hw, inset); s.lineTo(hw, inset); s.lineTo(hw, h - w / 2);
  s.absarc(0, h - w / 2, r, 0, Math.PI, false);
  s.lineTo(-hw, inset);
  return s;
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
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#1b2238'); gr.addColorStop(1, '#0b1020');
  g.fillStyle = gr; g.beginPath(); g.roundRect(4, 4, 504, 120, 30); g.fill();
  g.strokeStyle = '#e8b931'; g.lineWidth = 5; g.beginPath(); g.roundRect(6.5, 6.5, 499, 115, 28); g.stroke();
  g.fillStyle = '#fde047'; g.font = '900 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sub, 256, 38);
  let fs = 50; g.font = `italic 900 ${fs}px sans-serif`;
  while (fs > 22 && g.measureText(name).width > 460) { fs -= 2; g.font = `italic 900 ${fs}px sans-serif`; }
  g.fillStyle = '#ffffff'; g.fillText(name, 256, 84);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export class MenuMirror {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root);
    this.y0 = 0.85;   // bottom of the glass (set from your height when it's placed)
    const glassGeo = new THREE.ShapeGeometry(archShape(MW, MH), 24);
    this.glass = new THREE.Group(); this.root.add(this.glass);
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
    const sc = document.createElement('canvas'); sc.width = 64; sc.height = 256; const sg = sc.getContext('2d');
    const sgr = sg.createLinearGradient(0, 256, 64, 0); sgr.addColorStop(0, 'rgba(255,255,255,0.03)'); sgr.addColorStop(0.55, 'rgba(255,255,255,0.03)'); sgr.addColorStop(0.62, 'rgba(255,255,255,0.12)'); sgr.addColorStop(0.7, 'rgba(255,255,255,0.03)'); sgr.addColorStop(1, 'rgba(255,255,255,0.09)');
    sg.fillStyle = sgr; sg.fillRect(0, 0, 64, 256);
    const sheenTex = new THREE.CanvasTexture(sc);
    const sheenGeo = glassGeo.clone(); { const uv = sheenGeo.attributes.uv, p = sheenGeo.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / MW + 0.5, p.getY(i) / MH); }
    this.sheen = new THREE.Mesh(sheenGeo, new THREE.MeshBasicMaterial({ map: sheenTex, transparent: true, depthWrite: false }));
    this.sheen.renderOrder = ORDER + 5; this.sheen.position.z = 0.001; this.glass.add(this.sheen);
    // the gold frame (a tube along the arch) with light bulbs, a back, a stand and a name plate
    const gold = new THREE.MeshStandardMaterial({ color: 0xd4a72c, roughness: 0.3, metalness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x141a2b, roughness: 0.55, metalness: 0.4 });
    const pts = archShape(MW + 0.05, MH + 0.025).getPoints(40).map((p) => new THREE.Vector3(p.x, p.y - 0.0125, 0.012));
    const frameGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.05), 120, 0.022, 8, true);
    this.frame = new THREE.Mesh(frameGeo, gold); this.glass.add(this.frame);
    const backGeo = new THREE.ShapeGeometry(archShape(MW + 0.09, MH + 0.045), 24);
    const backPanel = new THREE.Mesh(backGeo, dark); backPanel.position.set(0, -0.0225, -0.012); backPanel.rotation.y = Math.PI; backPanel.scale.x = -1; this.glass.add(backPanel);
    // bulbs: warm round lights all round the frame (that's the dressing-room look)
    const bulbGeo = new THREE.SphereGeometry(0.016, 10, 8), bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff1c1 });
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, 18);
    const ring = archShape(MW + 0.05, MH + 0.025).getSpacedPoints(18);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 18; i++) { m4.makeTranslation(ring[i].x, ring[i].y - 0.0125, 0.04); bulbs.setMatrixAt(i, m4); }
    bulbs.instanceMatrix.needsUpdate = true;
    this.glass.add(bulbs);
    // a stand: two slim legs to the floor and feet
    this.legs = [];
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 1, 10), gold); leg.userData.sx = sx; this.root.add(leg); this.legs.push(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.32), dark); foot.position.set(sx * (MW / 2 - 0.02), 0.01, -0.04); this.root.add(foot);
    }
    // name plate under the glass
    this.plateMat = new THREE.MeshBasicMaterial({ map: plateTexture('PLAYER', 'LOOKING GOOD'), transparent: true });
    this.plate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.115), this.plateMat); this.root.add(this.plate);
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
    this.plateMat.map = plateTexture(String(name || 'PLAYER').toUpperCase(), sub); this.plateMat.needsUpdate = true;
  }

  // stand it at (x, z) on the floor, facing yaw; headY = your eye height (sets how high the glass is)
  place(x, z, yaw, headY, you) {
    this.y0 = Math.max(0.55, Math.min(1.05, headY * 0.5 + 0.02));   // low enough to see your boots
    this.root.position.set(x, 0, z); this.root.rotation.set(0, yaw, 0);
    this.glass.position.set(0, this.y0, 0);
    for (const leg of this.legs) { leg.scale.y = this.y0; leg.position.set(leg.userData.sx * (MW / 2 - 0.02), this.y0 / 2, -0.02); }
    this.plate.position.set(0, this.y0 - 0.1, 0.03);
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
