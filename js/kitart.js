// ============================================================
// kitart.js — (2.0) NICER KITS, drawn the same way for the AI players (match.js) and the online
// players (avatar.js): the club's pattern, darker side panels with piping, a proper collar (V-neck or
// crew) with a neck tape at the back, a soft "sublimated" tonal print, fabric sheen, a double hem
// line, a made-up shirt sponsor and the club badge. All the names and badges are VRCM's own.
// ============================================================
import * as THREE from 'three';

const css = (c) => '#' + new THREE.Color(c).getHexString();
export const kitLum = (c) => { const k = new THREE.Color(c); return 0.299 * k.r + 0.587 * k.g + 0.114 * k.b; };
export const kitInk = (c) => (kitLum(c) > 0.6 ? '#111111' : '#ffffff');
// made-up sponsor words (not real companies)
export const SPONSORS = ['KORVIA', 'LUMARO', 'TAVREX', 'ZENTRAX', 'BRIXTO', 'VOLTANA', 'QUENDA', 'MAVORI', 'TELKARA', 'PELMORA', 'RUVELO', 'SANDRIK'];
export function sponsorFor(id) { let h = 7; for (const ch of String(id || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return SPONSORS[h % SPONSORS.length]; }

// paint a whole shirt body, unrolled round the body. W x H canvas; front = the x of the chest centre;
// options: { badgeAt: [x, y, size] (chest), sponsorY, collar: 'v' | 'crew', print: true }
export function paintShirt(g, W, H, kit, front, o = {}) {
  const s = W / 512, base = css(kit.shirt), two = css(kit.second || kit.shirt), trim = css(kit.trim || kitInk(kit.shirt));
  const X = (x) => (((front + x * s) % W) + W) % W;          // x from the chest centre (in 512-wide units) → canvas
  const span = (x0, x1, y0, y1) => {                          // a rectangle that may wrap round the back
    const a = X(x0), w = (x1 - x0) * s;
    g.fillRect(a, y0, w, y1 - y0); if (a + w > W) g.fillRect(a - W, y0, w, y1 - y0);
  };
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  // the club's pattern
  g.fillStyle = two;
  switch (kit.pattern) {
    case 'stripes': for (let x = -256; x < 256; x += 64) span(x + 16, x + 48, 0, H); break;
    case 'pin': g.globalAlpha = 0.55; for (let x = -256; x < 256; x += 18) span(x, x + 3, 0, H); g.globalAlpha = 1; break;
    case 'hoops': for (let y = 34 * s; y < H; y += 56 * s) g.fillRect(0, y, W, 28 * s); break;
    case 'halves': span(0, 256, 0, H); break;   // one side of the body in each colour
    case 'band': g.fillRect(0, 70 * s, W, 40 * s); break;
    case 'yoke': g.fillRect(0, 0, W, 52 * s); break;
    case 'sash': for (const cx of [0, -256, 256]) {
      const x0 = X(cx); g.beginPath(); g.moveTo(x0 - 70 * s, 0); g.lineTo(x0 - 20 * s, 0); g.lineTo(x0 + 92 * s, H); g.lineTo(x0 + 42 * s, H); g.closePath(); g.fill();
      if (x0 + 92 * s > W) { g.beginPath(); g.moveTo(x0 - W - 70 * s, 0); g.lineTo(x0 - W - 20 * s, 0); g.lineTo(x0 - W + 92 * s, H); g.lineTo(x0 - W + 42 * s, H); g.closePath(); g.fill(); }
    } break;
  }
  // a soft tonal print (thin diagonal chevrons, a few % darker), like modern printed kits
  if (o.print !== false) {
    g.save(); g.globalAlpha = 0.07; g.strokeStyle = kitLum(kit.shirt) > 0.5 ? '#000000' : '#ffffff'; g.lineWidth = 3 * s;
    for (let y = -H; y < H * 2; y += 22 * s) { g.beginPath(); for (let x = 0; x <= W; x += 32 * s) g.lineTo(x, y + ((x / (32 * s)) % 2 ? 10 * s : 0)); g.stroke(); }
    g.restore();
  }
  // side panels under the arms: a bit darker, with piping down both edges
  for (const sx of [-128, 128]) {
    const c = X(sx), gr = g.createLinearGradient(c - 34 * s, 0, c + 34 * s, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.25, 'rgba(0,0,0,0.16)'); gr.addColorStop(0.75, 'rgba(0,0,0,0.16)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(c - 34 * s, 0, 68 * s, H);
    g.fillStyle = trim; g.globalAlpha = 0.9; g.fillRect(c - 22 * s, 0, 3 * s, H); g.fillRect(c + 19 * s, 0, 3 * s, H); g.globalAlpha = 1;
  }
  // things drawn round the chest centre are drawn again one picture-width over, so nothing gets cut in half
  // where the picture wraps round (the online players' shirts have the front at the very edge)
  const cx = X(0), cw = 46 * s, offs = [0, cx < 160 * s ? W : 0, cx > W - 160 * s ? -W : 0].filter((v, i) => i === 0 || v);
  const around = (draw) => { for (const off of offs) { g.save(); g.translate(off, 0); draw(); g.restore(); } };
  // collar: a V-neck (or a crew neck) at the front, a neck tape at the back
  g.fillStyle = trim;
  around(() => {
    if ((o.collar || kit.collar || 'v') === 'v') {
      g.beginPath(); g.moveTo(cx - cw, 0); g.lineTo(cx, 30 * s); g.lineTo(cx + cw, 0); g.lineTo(cx + cw - 9 * s, 0); g.lineTo(cx, 20 * s); g.lineTo(cx - cw + 9 * s, 0); g.closePath(); g.fill();
    } else { g.beginPath(); g.ellipse(cx, 0, cw, 14 * s, 0, 0, Math.PI); g.lineTo(cx - cw + 8 * s, 0); g.ellipse(cx, 0, cw - 8 * s, 7 * s, 0, Math.PI, 0, true); g.fill(); }
  });
  g.fillRect(0, 0, W, 5 * s);                                 // the neckline all round
  g.fillStyle = 'rgba(0,0,0,0.18)'; span(208, 304, 5, 13 * s);  // the neck tape at the back
  // hem: a double line
  g.fillStyle = trim; g.fillRect(0, H - 7 * s, W, 7 * s); g.globalAlpha = 0.7; g.fillRect(0, H - 13 * s, W, 2 * s); g.globalAlpha = 1;
  // fabric: light from above, a soft sheen down the chest and back, and a fine mesh
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(0.55, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.15)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (const sx of [0, 256]) {
    const c = X(sx), sh = g.createLinearGradient(c - 70 * s, 0, c + 70 * s, 0);
    sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.07)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sh; g.fillRect(c - 70 * s, 0, 140 * s, H);
  }
  g.strokeStyle = 'rgba(0,0,0,0.045)'; g.lineWidth = 1;
  for (let x = -H; x < W; x += 6 * s) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.stroke(); }
  // the sponsor across the chest (made-up words)
  if (kit.sponsor && o.sponsorY) around(() => {
    g.translate(cx, o.sponsorY); g.scale(o.sx || 1, 1);
    g.font = `900 italic ${Math.round(26 * s)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = 4 * s; g.strokeStyle = kitLum(kit.shirt) > 0.6 ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.35)';
    g.strokeText(kit.sponsor, 0, 0); g.fillStyle = kit.sponsorInk || kitInk(kit.shirt); g.fillText(kit.sponsor, 0, 0);
  });
  // the club badge on the chest
  if (kit.badge && o.badgeAt) { const [bx, by, bs] = o.badgeAt; g.drawImage(kit.badge, X(bx) - bs / 2, by - bs / 2, bs, bs); }
}

// a sleeve strip: the shirt colour, a tonal shoulder, a double cuff
export function paintSleeve(g, w, h, col, trim) {
  g.fillStyle = css(col); g.fillRect(0, 0, w, h);
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = css(trim); g.fillRect(0, h - 8, w, 8); g.globalAlpha = 0.75; g.fillRect(0, h - 13, w, 2); g.globalAlpha = 1;
}
