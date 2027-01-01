// ============================================================
// commentary.js — (0.9) a MATCH COMMENTATOR
//   A voice that reacts to the match: kick-off, goals (yours above all), saves, near misses,
//   the post, fouls, cards, penalties, half-time and full-time — plus a little chatter when
//   it's quiet. It uses the headset's own text-to-speech (speechSynthesis), so it costs no
//   downloads and no frames. If there's no voice on the device, the line shows as a caption.
//   All names are VRCM's own (clubs, you). Settings › Commentary turns it off.
// ============================================================
const pick = (a) => a[(Math.random() * a.length) | 0];

// {you} = your name · {us} / {them} = the clubs · {score} = "2–1" · {ground} = the stadium
const LINES = {
  derby: ['It\'s derby day! {us} against {them}, and this crowd is bouncing!', 'A derby! Bragging rights on the line between {us} and {them}!', 'Listen to this noise. It\'s {us} against {them}, and nobody wants to lose this one!'],   // (5.0)
  kickoff: ['And we\'re under way! {us} against {them}.', 'The referee blows, and we\'re off!', 'Here we go! {us} take on {them}.', 'Kick-off! A big game for {you} today.'],
  secondHalf: ['The second half is under way.', 'We\'re back for the second half. {score}.', 'Off we go again. Forty-five minutes to play.'],
  goalYou: ['GOAL! {you} scores! What a finish!', 'GOAL! It\'s {you}! Absolutely brilliant!', 'He\'s done it! {you} with a superb goal!', 'GOAL! {you} buries it! The fans are on their feet!', 'What a strike from {you}! GOAL!'],
  goalAssist: ['GOAL for {us}! And what a ball from {you}!', 'They score! {you} set that one up beautifully.', 'GOAL! Great vision from {you} for the assist!'],
  goalUs: ['GOAL for {us}!', 'They\'ve scored! {us} lead the way!', 'GOAL! {us} find the net!', 'In it goes! GOAL for {us}!'],
  goalThem: ['Oh no. {them} have scored.', '{them} score. That\'s a blow for {us}.', 'Goal to {them}. {us} need to respond.', 'And {them} make it count. {score}.'],
  equaliser: ['And that\'s the equaliser! {score}!', 'All square! {score}!'],
  late: ['Late drama here!', 'Right at the end! Unbelievable!', 'What a time to score!'],
  saveThem: ['Great save by the keeper!', 'Denied! What a stop!', 'The keeper gets down well!', 'Kept out! Brilliant goalkeeping!', 'Saved! So close for {us}!'],
  saveUs: ['Super save from the {us} keeper!', 'What a stop! {us} survive!', 'The keeper comes to the rescue!'],
  saveYou: ['What a save from {you}!', 'Brilliant from {you}! Kept it out!', '{you} with a fantastic stop!'],
  wideUs: ['Just wide!', 'Inches away!', 'Oh, that was so close!', 'Not far off at all!'],
  overUs: ['Over the bar!', 'That one flies over.', 'Just over the top!'],
  missThem: ['{them} go close, but it\'s wide.', 'Off target from {them}. A let-off for {us}.', 'Wide! {us} breathe again.'],
  post: ['Off the post!', 'It hits the woodwork!', 'Oh! The post saves them!', 'Rattled the frame of the goal!'],
  foul: ['Free kick. That was a foul.', 'The referee blows for a foul.', 'That\'s a clumsy challenge.'],
  fouledYou: ['{you} is brought down! Free kick.', 'Foul on {you}!'],
  yellow: ['Yellow card!', 'He goes into the book.', 'That\'s a booking.'],
  red: ['Red card! He\'s off!', 'Sent off! Down to ten men!', 'That\'s a red card! Big moment!'],
  penalty: ['PENALTY!', 'The referee points to the spot! Penalty!', 'It\'s a penalty!'],
  halftime: ['That\'s half-time. {score}.', 'The referee blows for half-time. {score}.'],
  winFull: ['Full-time! {us} win it, {score}!', 'It\'s all over! A great win for {us}!', 'Full-time, and {us} take all three points!'],
  loseFull: ['Full-time. {us} lose this one, {score}.', 'It\'s over. A tough day for {us}.'],
  drawFull: ['Full-time, and it finishes all square. {score}.', 'That\'s the final whistle. A draw, {score}.'],
  skill: ['Lovely skill from {you}!', 'Oh, that\'s tasty from {you}!', 'Look at that! {you} leaves him behind!', 'Beautiful footwork from {you}!'],
  idle: ['{us} keeping the ball well here.', 'The fans are making some noise tonight.', 'A tight game so far.', '{them} are looking dangerous.', '{you} has been busy today.', 'Lovely evening for football.', 'Plenty of time left in this one.'],
  rain: ['The rain is pouring down. That ball will skid off the wet grass.', 'Wet conditions tonight. Watch the ball zip off the surface.'],
  wind: ['It\'s really windy out there. Long balls will be hard to judge.', 'The wind is blowing hard tonight. That will bend some shots.'],
};

export class Commentator {
  // h: { enabled() → bool, vars() → { you, us, them, score }, caption(text) }
  constructor(h) {
    this.h = h;
    this.ok = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
    this.voice = null; this.last = -99; this.quiet = 0; this.lastKey = ''; this.recent = [];
    if (this.ok) {
      const choose = () => {
        try {
          const vs = speechSynthesis.getVoices() || [];
          this.voice = vs.find((v) => /en[-_]GB/i.test(v.lang) && /daniel|george|arthur|ryan|male/i.test(v.name)) || vs.find((v) => /en[-_]GB/i.test(v.lang))
            || vs.find((v) => /^en/i.test(v.lang)) || vs[0] || null;
        } catch (e) { this.voice = null; }
      };
      choose();
      try { speechSynthesis.addEventListener ? speechSynthesis.addEventListener('voiceschanged', choose) : (speechSynthesis.onvoiceschanged = choose); } catch (e) { /* old browser */ }
    }
  }
  get talking() { try { return this.ok && speechSynthesis.speaking; } catch (e) { return false; } }
  // say a line of this kind. pri: 1 = chatter, 2 = normal, 3 = big moment (cuts in over anything)
  say(key, pri = 2, extra = {}) {
    if (!this.h.enabled() || !LINES[key]) return;
    const now = performance.now() / 1000;
    if (pri < 3 && (now - this.last < 3.2 || this.talking)) return;   // don't talk over itself
    if (pri === 1 && now - this.last < 14) return;
    let line = pick(LINES[key]);
    for (let i = 0; i < 3 && this.recent.includes(line); i++) line = pick(LINES[key]);   // (try not to repeat a line)
    this.recent = [line, ...this.recent].slice(0, 8);
    const v = { ...this.h.vars(), ...extra };
    const text = line.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? '');
    this.speak(text, pri);
    this.last = now; this.quiet = 0; this.lastKey = key;
  }
  speak(text, pri) {
    const hasVoice = this.ok && (this.voice || (speechSynthesis.getVoices() || []).length);
    if (!hasVoice) { this.h.caption(text); return; }
    try {
      if (pri >= 3) speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      if (this.voice) { u.voice = this.voice; u.lang = this.voice.lang; } else u.lang = 'en-GB';
      u.rate = pri >= 3 ? 1.12 : 1.04; u.pitch = pri >= 3 ? 1.08 : 0.98; u.volume = 1;
      speechSynthesis.speak(u);
    } catch (e) { this.h.caption(text); }
  }
  // every frame in a match: a little chatter when nothing has happened for a while
  tick(dt, live) {
    if (!live) return;
    this.quiet += dt;
    if (this.quiet > 32 + Math.random() * 20) { this.quiet = 0; this.say('idle', 1); }
  }
  stop() { try { if (this.ok) speechSynthesis.cancel(); } catch (e) { /* nothing to stop */ } this.quiet = 0; }
}
