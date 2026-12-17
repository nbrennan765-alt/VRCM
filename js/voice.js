// ============================================================
// voice.js — VOICE CHAT for online play (matches, public practice,
// private rooms). Only used online: never in career or free play.
//   • Your microphone goes straight to the other players' headsets
//     (WebRTC, the same direct connection as the game), no server.
//   • Their voices come from where their head is (3D sound).
//   • Mute anyone (remembered by their player ID), mute everyone,
//     or turn your own mic off. Settings › Voice chat turns it all off.
// ============================================================
const MUTE_KEY = 'vrcm.muted';

export class Voice {
  // getCtx(): the game's AudioContext (or null before the first tap)
  constructor(getCtx) {
    this.getCtx = getCtx;
    this.enabled = true;       // Settings › Voice chat
    this.micOn = true;         // your mic (in-room button)
    this.muteAll = false;      // "Mute everyone"
    this.mic = null; this.asking = false; this.micError = '';
    this.peers = new Map();    // peerId → { stream, el, src, gain, pan, an, data, key, level }
    this.muted = new Set();
    try { for (const k of JSON.parse(localStorage.getItem(MUTE_KEY)) || []) this.muted.add(String(k)); } catch (e) { /* none saved */ }
  }

  // ---------- your microphone ----------
  async startMic() {
    if (!this.enabled || this.mic || this.asking) return this.mic;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { this.micError = 'No microphone here'; return null; }
    this.asking = true;
    try {
      this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      this.micError = '';
    } catch (e) {
      this.mic = null;
      this.micError = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'Microphone blocked · allow VRCM in Quest Settings › Privacy & safety › App permissions › Microphone' : `No microphone found (${(e && e.name) || 'error'})`;
    }
    this.asking = false;
    this.applyMic();
    return this.mic;
  }
  stopMic() { if (this.mic) { this.mic.getTracks().forEach((t) => t.stop()); this.mic = null; } }
  applyMic() { if (this.mic) this.mic.getAudioTracks().forEach((t) => { t.enabled = this.enabled && this.micOn; }); }
  setMic(on) { this.micOn = !!on; this.applyMic(); }
  setEnabled(on) { this.enabled = !!on; this.applyMic(); this.applyGains(); if (!on) this.stopMic(); }

  // ---------- other players' voices ----------
  // key = their player ID (so a mute is remembered next time), or their peer id if they have none
  addPeer(peerId, stream, key) {
    const ac = this.getCtx();
    this.removePeer(peerId);
    const p = { stream, key: key || peerId, level: 0, talking: false };
    // Chrome only plays a WebRTC stream through Web Audio if it is also attached to a (muted) audio element
    try { p.el = new Audio(); p.el.srcObject = stream; p.el.muted = true; p.el.play().catch(() => {}); } catch (e) { p.el = null; }
    if (ac) {
      try {
        p.src = ac.createMediaStreamSource(stream);
        p.an = ac.createAnalyser(); p.an.fftSize = 512; p.data = new Uint8Array(p.an.fftSize);
        p.gain = ac.createGain();
        p.pan = ac.createPanner();
        Object.assign(p.pan, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 2.5, maxDistance: 80, rolloffFactor: 0.5 });
        p.src.connect(p.an); p.src.connect(p.gain); p.gain.connect(p.pan); p.pan.connect(ac.destination);
      } catch (e) { p.src = null; }
    }
    if (!p.src && p.el) { p.el.muted = false; }   // no Web Audio: plain (not 3D) playback
    this.peers.set(peerId, p);
    this.applyGains();
  }
  setKey(peerId, key) { const p = this.peers.get(peerId); if (p && key && p.key !== key) { p.key = key; this.applyGains(); } }
  removePeer(peerId) {
    const p = this.peers.get(peerId); if (!p) return;
    try { p.src && p.src.disconnect(); p.gain && p.gain.disconnect(); p.pan && p.pan.disconnect(); } catch (e) { /* gone */ }
    if (p.el) { p.el.srcObject = null; }
    this.peers.delete(peerId);
  }
  clear() { for (const id of [...this.peers.keys()]) this.removePeer(id); }

  isMuted(key) { return this.muted.has(String(key)); }
  toggleMute(key) {
    key = String(key);
    if (this.muted.has(key)) this.muted.delete(key); else this.muted.add(key);
    try { localStorage.setItem(MUTE_KEY, JSON.stringify([...this.muted].slice(-200))); } catch (e) { /* ignore */ }
    this.applyGains();
  }
  setMuteAll(on) { this.muteAll = !!on; this.applyGains(); }
  audible(p) { return this.enabled && !this.muteAll && !this.muted.has(String(p.key)); }
  applyGains() {
    for (const p of this.peers.values()) {
      const on = this.audible(p);
      if (p.gain) p.gain.gain.value = on ? 1.6 : 0;
      else if (p.el) p.el.muted = !on;
    }
  }

  // every frame: put each voice at that player's head, your ears at yours
  // heads: Map peerId → Vector3 ; ear: { pos, fwd, up } in world space
  update(heads, ear) {
    const ac = this.getCtx(); if (!ac) return;
    const L = ac.listener, t = ac.currentTime;
    if (ear) {
      if (L.positionX) {
        L.positionX.setValueAtTime(ear.pos.x, t); L.positionY.setValueAtTime(ear.pos.y, t); L.positionZ.setValueAtTime(ear.pos.z, t);
        L.forwardX.setValueAtTime(ear.fwd.x, t); L.forwardY.setValueAtTime(ear.fwd.y, t); L.forwardZ.setValueAtTime(ear.fwd.z, t);
        L.upX.setValueAtTime(ear.up.x, t); L.upY.setValueAtTime(ear.up.y, t); L.upZ.setValueAtTime(ear.up.z, t);
      } else if (L.setPosition) { L.setPosition(ear.pos.x, ear.pos.y, ear.pos.z); L.setOrientation(ear.fwd.x, ear.fwd.y, ear.fwd.z, ear.up.x, ear.up.y, ear.up.z); }
    }
    for (const [id, p] of this.peers) {
      const h = heads.get(id);
      if (h && p.pan) {
        if (p.pan.positionX) { p.pan.positionX.setValueAtTime(h.x, t); p.pan.positionY.setValueAtTime(h.y, t); p.pan.positionZ.setValueAtTime(h.z, t); }
        else if (p.pan.setPosition) p.pan.setPosition(h.x, h.y, h.z);
      }
      // talking light above their name
      if (p.an) {
        p.an.getByteTimeDomainData(p.data);
        let s = 0; for (let i = 0; i < p.data.length; i += 4) { const v = (p.data[i] - 128) / 128; s += v * v; }
        const rms = Math.sqrt(s / (p.data.length / 4));
        p.level = Math.max(rms, p.level * 0.9);
        p.talking = p.level > 0.035;
      }
    }
  }
  talking(peerId) { const p = this.peers.get(peerId); return !!(p && p.talking && this.audible(p)); }
}
