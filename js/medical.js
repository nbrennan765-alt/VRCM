// ============================================================
// medical.js — the MEDICAL ROOM's fitness board and the physio's lines (0.8)
// (the room is built in world.js, the sessions run in main.js)
// ============================================================
import { SESSIONS, fitColour, daysText } from './injuries.js';

const round = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };

// info = { name, fit, injury: {name, days, out} | null, done: ['ice', …], mates: [{num, name, inj, days}], next: 'v X · in 3 days' | '' }
export function drawMedBoard(canvas, info) {
  const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  g.fillStyle = '#0b1220'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#16a34a'; g.fillRect(0, 0, W, 10);
  const text = (t, x, y, size, col, align = 'left', weight = '800', maxW) => {
    g.fillStyle = col; g.font = `${weight} ${size}px sans-serif`; g.textAlign = align; g.textBaseline = 'middle';
    if (maxW) g.fillText(t, x, y, maxW); else g.fillText(t, x, y);
  };
  // a green cross + the title
  g.fillStyle = '#16a34a'; g.fillRect(52, 40, 22, 66); g.fillRect(30, 62, 66, 22);
  text('MEDICAL ROOM', 120, 62, 46, '#fff', 'left', '900');
  text(info.name, 120, 104, 30, '#93c5fd', 'left', '700', 560);
  // FITNESS: a big bar
  const f = Math.max(0, Math.min(100, info.fit)), col = fitColour(f);
  text('FITNESS', 40, 178, 30, '#cbd5e1', 'left', '800');
  text(`${f}%`, 640, 178, 58, col, 'right', '900');
  g.fillStyle = 'rgba(255,255,255,0.1)'; round(g, 40, 214, 600, 40, 20); g.fill();
  g.fillStyle = col; round(g, 40, 214, Math.max(40, 600 * f / 100), 40, 20); g.fill();
  text(f >= 80 ? 'Sharp and ready' : f >= 60 ? 'A bit tired: slower and more injuries' : 'Very tired: rest, ice bath and bike!', 40, 282, 24, '#e2e8f0', 'left', '600', 600);
  // INJURY
  const I = info.injury;
  g.fillStyle = I ? 'rgba(239,68,68,0.18)' : 'rgba(34,197,94,0.16)'; round(g, 30, 320, 620, 120, 18); g.fill();
  if (I) {
    text(`INJURED: ${I.name}`, 52, 356, 32, '#fca5a5', 'left', '900', 580);
    text(I.out ? `Back in ${daysText(I.days)} · you miss your next match` : `Back in ${daysText(I.days)} · fit for your next match!`, 52, 404, 24, '#fff', 'left', '700', 580);
  } else {
    text('FIT TO PLAY', 52, 360, 40, '#86efac', 'left', '900');
    text('No injuries. Keep it that way!', 52, 406, 24, '#fff', 'left', '600');
  }
  // TODAY'S SESSIONS
  text('SESSIONS (one go each after every match)', 40, 482, 24, '#cbd5e1', 'left', '800', 600);
  ['physio', 'ice', 'bike'].forEach((id, i) => {
    const done = info.done.includes(id), y = 520 + i * 52, S = SESSIONS[id];
    g.fillStyle = done ? 'rgba(34,197,94,0.25)' : 'rgba(255,255,255,0.07)'; round(g, 30, y, 620, 44, 12); g.fill();
    text(done ? '✓' : '○', 56, y + 23, 28, done ? '#86efac' : '#94a3b8', 'center', '900');
    text(S.name, 86, y + 23, 26, '#fff', 'left', '800');
    text(id === 'physio' && !I ? '+5% fitness' : S.what, 630, y + 23, 22, done ? '#86efac' : '#facc15', 'right', '700');
  });
  // right side: the squad's injury list + the next match
  g.fillStyle = 'rgba(255,255,255,0.06)'; round(g, 690, 150, 560, 430, 18); g.fill();
  text('INJURY LIST', 716, 186, 30, '#fff', 'left', '900');
  const list = [...(I ? [{ num: 'YOU', name: info.name, inj: I.name, days: I.days }] : []), ...info.mates];
  if (!list.length) text('Nobody is injured', 716, 240, 26, '#86efac', 'left', '700');
  list.slice(0, 6).forEach((m, i) => {
    const y = 226 + i * 58;
    g.fillStyle = '#ef4444'; round(g, 716, y, 74, 42, 10); g.fill();
    text(String(m.num), 753, y + 22, m.num === 'YOU' ? 20 : 24, '#fff', 'center', '900');
    text(m.name, 806, y + 12, 22, '#fff', 'left', '800', 300);
    text(m.inj, 806, y + 34, 18, '#fca5a5', 'left', '600', 300);
    text(daysText(m.days), 1228, y + 22, 22, '#fde68a', 'right', '800');
  });
  if (info.next) { text('NEXT MATCH', 716, 618, 22, '#93c5fd', 'left', '800'); text(info.next, 716, 656, 28, '#fff', 'left', '800', 520); }
  text('Walk to a green ring and press A', 1250, 690, 20, '#94a3b8', 'right', '600');
}

// what the physio says (one line at a time)
export function physioLines(info) {
  const me = info.short || 'mate', I = info.injury, out = [];
  out.push(`Hi ${me}! How are the legs?`);
  if (I) out.push(`Let's sort out your ${I.name.toLowerCase()}.`, 'Come to the table. I can help.', I.out ? `Back in ${daysText(I.days)}. Keep coming in!` : "You'll be fit for the next match!");
  else if (info.fit < 60) out.push('You look shattered!', 'Ice bath and bike. Now!');
  else if (info.fit < 80) out.push('A bit tired, are we?', 'The ice bath helps you recover.');
  else out.push('You look sharp!', 'Keep looking after your body.');
  if (info.mates.length) out.push(`${info.mates[0].name.split(' ')[0]} is in tomorrow. ${info.mates[0].inj}.`);
  out.push('Rest well and eat well!');
  return out;
}
