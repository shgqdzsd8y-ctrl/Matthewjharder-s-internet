// audio.js — one Web Audio graph (mix → compressor → master), as on the original site.
// The two music beds and the page stings are the site's own files at the site's own
// levels; everything else (ticks, doors, footsteps, tape noise) is synthesized.
import { AUDIO, SECTIONS } from './data.js';
import { net, readable } from './net.js';

/** iOS ignores element.volume, so without the bus a quiet bed would play at full level. */
function volumeIsSettable() {
  try { const a = new Audio(); a.volume = 0.5; return a.volume === 0.5; } catch (e) { return false; }
}

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.beds = {};
    this.bed = null;
    this.stings = new Map();
    this.tickTimers = [];
    this.roomScale = 1;         // the mixing desk's ROOM fader
  }

  /** Call from the first click. Builds the graph and unlocks the long streams. */
  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.mix = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -22; comp.knee.value = 28; comp.ratio.value = 3.2;
    comp.attack.value = 0.006; comp.release.value = 0.22;
    this.master = c.createGain();
    this.mix.connect(comp); comp.connect(this.master); this.master.connect(c.destination);
    this.fx = c.createGain(); this.fx.gain.value = 0.5; this.fx.connect(this.mix);
    if (c.state === 'suspended') c.resume().catch(() => {});

    // long streams: play-then-pause inside the gesture so they may start later on their own
    // no bus and no volume control: better no bed than one sixteen times too loud
    this.bedsOff = !net.readable && !volumeIsSettable();
    for (const [name, src] of this.bedsOff ? [] : [['hub', AUDIO.bedHub], ['room', AUDIO.bedRoom]]) {
      const el = readable(new Audio());
      el.loop = true; el.preload = 'auto'; el.src = src;
      const gain = this.route(el, 0);
      this.beds[name] = { el, gain, level: name === 'hub' ? AUDIO.bedHubGain : AUDIO.bedRoomGain };
      const p = el.play();
      if (p && p.then) p.then(() => { if (this.bed !== name) el.pause(); }).catch(() => {});
    }
    // short stings: decoded up front so they can fire the instant a door is crossed
    if (!net.readable) return;
    for (const s of SECTIONS) {
      if (!AUDIO.hasSting(s.slug)) continue;
      fetch(AUDIO.sting(s.slug)).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b))
        .then((buf) => this.stings.set(s.slug, buf)).catch(() => {});
    }
    // the hub's own sting was already downloaded by the start-up probe
    c.decodeAudioData(net.firstSting.slice(0))
      .then((buf) => { this.stings.set('index', buf); this.sting('index'); }).catch(() => {});
  }

  /** A sound file of the site's own, decoded. Resolves to null where it cannot be read or played. */
  load(url) {
    if (!this.ctx || !net.readable) return Promise.resolve(null);
    return fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => this.ctx.decodeAudioData(b)).catch(() => null);
  }

  /** Route a media element through the bus. Returns its gain node (or a stand-in). */
  route(el, level) {
    if (!this.ctx || !net.readable) { el.volume = Math.min(1, level); return { gain: { value: level }, fake: el }; }
    try {
      const src = this.ctx.createMediaElementSource(el);
      const g = this.ctx.createGain();
      g.gain.value = level;
      src.connect(g); g.connect(this.mix);
      return g;
    } catch (e) {
      el.volume = Math.min(1, level);
      return { gain: { value: level }, fake: el };
    }
  }

  ramp(g, to, secs) {
    if (g.fake) { g.fake.volume = Math.max(0, Math.min(1, to)); return; }
    const t = this.ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(to, t + secs);
  }

  /** Cross-fade to a bed: 'hub', 'room' or null for silence. */
  setBed(name, secs = 1.6, delay = 0) {
    if (!this.ctx || this.bed === name) return;
    this.bed = name;
    clearTimeout(this.bedTimer);
    for (const [k, b] of Object.entries(this.beds)) {
      if (k === name) continue;
      this.ramp(b.gain, 0, secs);
      setTimeout(() => { if (this.bed !== k) b.el.pause(); }, secs * 1000 + 80);
    }
    if (!name || !this.beds[name]) return;
    this.bedTimer = setTimeout(() => {
      const b = this.beds[name];
      const p = b.el.play();
      if (p && p.catch) p.catch(() => {});
      this.ramp(b.gain, this.bedLevel(name), secs);
    }, delay * 1000);
  }

  bedLevel(name) {
    return this.beds[name].level * (this.duck ? 0.25 : 1) * (name === 'room' ? this.roomScale : 1);
  }

  /** The desk in the AV room rides the room bed's level while you stand at it. */
  setRoomScale(v) {
    if (v === this.roomScale) return;
    this.roomScale = v;
    const b = this.beds.room;
    if (b && this.bed === 'room' && !b.el.paused) this.ramp(b.gain, this.bedLevel('room'), 0.12);
  }

  /** Pull the bed down while a recording plays. */
  setDuck(on) {
    this.duck = on;
    const b = this.beds[this.bed];
    if (b) this.ramp(b.gain, this.bedLevel(this.bed), 0.8);
  }

  /**
   * A page's intro sting. Returns the seconds it still has to run. Only one plays at
   * a time, and walking back in while it is still going does not start a second copy
   * (the running page's is forty seconds long).
   */
  sting(slug) {
    const buf = this.stings.get(slug);
    if (!buf || !this.ctx) return 0;
    const now = this.ctx.currentTime;
    if (this.live && this.live.slug === slug && this.live.end > now) return this.live.end - now;
    this.stopSting(0.05);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain(); g.gain.value = AUDIO.stingGain;
    src.connect(g); g.connect(this.mix);
    src.start();
    const live = (this.live = { slug, src, g, end: now + buf.duration });
    src.onended = () => { if (this.live === live) this.live = null; };
    return buf.duration;
  }

  /** Seconds into a page's sting, or -1 when it is not the one playing. */
  stingTime(slug) {
    const l = this.live;
    if (!l || l.slug !== slug || !this.ctx) return -1;
    return l.src.buffer.duration - (l.end - this.ctx.currentTime);
  }

  /** Leaving a page cuts its sting off, as navigating away did on the original site. */
  stopSting(secs = 0.4) {
    const l = this.live;
    if (!l || !this.ctx) return;
    this.live = null;
    const t = this.ctx.currentTime;
    l.g.gain.cancelScheduledValues(t);
    l.g.gain.setValueAtTime(l.g.gain.value, t);
    l.g.gain.linearRampToValueAtTime(0, t + secs);
    try { l.src.stop(t + secs + 0.05); } catch (e) { /* already ended */ }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 1;
    return this.muted;
  }

  // ── synthesized one-shots ───────────────────────────────────
  noise(dur) {
    const c = this.ctx, n = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    return src;
  }

  /** Envelope helper: gain node that rises to `peak` then decays over `dur`. */
  env(peak, attack, dur, t = this.ctx.currentTime) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.fx);
    return g;
  }

  osc(type, freq, peak, attack, dur, slideTo) {
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    o.connect(this.env(peak, attack, dur, t)); o.start(t); o.stop(t + dur + 0.02);
  }

  burst(dur, peak, type, freq, q = 0.7) {
    const c = this.ctx, t = c.currentTime;
    const src = this.noise(dur);
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    src.connect(f); f.connect(this.env(peak, 0.004, dur, t)); src.start(t); src.stop(t + dur);
  }

  /** The wheel's peg: low thunk + high click, same recipe as the original spin-audio.js */
  tick() {
    if (!this.ctx) return;
    this.osc('triangle', 95 + Math.random() * 55, 0.22 + Math.random() * 0.08, 0.003, 0.034);
    this.osc('sine', 2200 + Math.random() * 1000, 0.13 + Math.random() * 0.06, 0.002, 0.026);
  }

  /** Ticks bunched early and spreading out as the wheel slows. */
  spinTicks(durationMs) {
    this.tickTimers.forEach(clearTimeout);
    this.tickTimers = [];
    const n = Math.min(95, Math.max(32, Math.floor(durationMs / 52)));
    for (let k = 0; k < n; k++) {
      const delay = durationMs * Math.pow(k / Math.max(n - 1, 1), 1.62);
      this.tickTimers.push(setTimeout(() => this.tick(), delay));
    }
  }

  step(vol = 1, pitch = 1) {
    if (!this.ctx) return;
    this.burst(0.09, 0.16 * vol, 'lowpass', (300 + Math.random() * 160) * pitch, 0.9);
    this.osc('sine', (70 + Math.random() * 20) * pitch, 0.16 * vol, 0.004, 0.08, 45);
  }

  click() {
    if (!this.ctx) return;
    this.burst(0.03, 0.25, 'bandpass', 2600, 1.2);
    this.osc('square', 140, 0.06, 0.002, 0.05);
  }

  thunk() {
    if (!this.ctx) return;
    this.osc('sine', 90, 0.5, 0.005, 0.28, 38);
    this.burst(0.12, 0.2, 'lowpass', 400);
  }

  door() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    // latch, then a long dry creak
    this.burst(0.05, 0.3, 'bandpass', 1400, 2);
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(92, t + 0.1);
    for (let i = 0; i < 14; i++) o.frequency.linearRampToValueAtTime(80 + Math.random() * 70, t + 0.1 + (i + 1) * 0.085);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);
    o.connect(f); f.connect(g); g.connect(this.fx); o.start(t + 0.1); o.stop(t + 1.4);
  }

  slam() {
    if (!this.ctx) return;
    this.osc('sine', 70, 0.9, 0.004, 0.5, 30);
    this.burst(0.3, 0.5, 'lowpass', 700);
    this.burst(0.5, 0.12, 'bandpass', 3200, 4);
  }

  /** Tape tear: the title-bar glitch from the original site. */
  glitch() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'square';
    [220, 410, 180, 520, 290, 380].forEach((fq, i) => o.frequency.setValueAtTime(fq, t + i * 0.022));
    o.connect(this.env(0.2, 0.01, 0.16, t)); o.start(t); o.stop(t + 0.17);
    this.burst(0.14, 0.12, 'highpass', 900);
  }

  buzz() {
    if (!this.ctx) return;
    this.osc('square', 58, 0.22, 0.02, 0.45);
    this.osc('square', 116, 0.08, 0.02, 0.45);
  }

  shutter() {
    if (!this.ctx) return;
    this.burst(0.02, 0.5, 'highpass', 3000);
    setTimeout(() => this.ctx && this.burst(0.05, 0.35, 'bandpass', 1800, 1.5), 70);
    this.osc('sine', 4200, 0.05, 0.3, 1.4, 5200);      // the flash recharging
  }

  /** One goose. A reedy note that cracks upward, through two nasal resonances. */
  honk(vol = 1, pitch = 1) {
    if (!this.ctx) return;
    const c = this.ctx;
    const voice = (t, dur, f0, peak) => {
      const o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0 * 0.8, t);
      o.frequency.linearRampToValueAtTime(f0 * 1.2, t + dur * 0.35);
      o.frequency.linearRampToValueAtTime(f0 * 0.96, t + dur);
      const g = this.env(peak, 0.012, dur, t);
      for (const [fr, q] of [[1050, 5], [2350, 7]]) {
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fr * pitch; f.Q.value = q;
        o.connect(f); f.connect(g);
      }
      o.start(t); o.stop(t + dur + 0.02);
    };
    const t = c.currentTime, f0 = (340 + Math.random() * 80) * pitch, dur = 0.15 + Math.random() * 0.12;
    if (Math.random() < 0.35) { voice(t, 0.07, f0 * 0.8, vol * 0.5); voice(t + 0.09, dur, f0, vol); }     // ha-RONK
    else voice(t, dur, f0, vol);
  }

  /** ...and what one does when it has had enough of you. */
  hiss(vol = 1) {
    if (!this.ctx) return;
    this.burst(0.45, 0.07 * vol, 'highpass', 3800, 0.7);
  }

  /** Many small feet: a handful of dry ticks, very short and very high. */
  skitter(vol = 1) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, n = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const at = t + Math.random() * 0.09;
      const src = this.noise(0.014);
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3400 + Math.random() * 3600; f.Q.value = 3;
      src.connect(f); f.connect(this.env(0.11 * vol, 0.001, 0.013, at)); src.start(at); src.stop(at + 0.016);
    }
  }

  /** Somebody drinking: three swallows. */
  gulp() {
    if (!this.ctx) return;
    const c = this.ctx;
    for (let i = 0; i < 3; i++) {
      const t = c.currentTime + 0.05 + i * 0.34;
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(210, t);
      o.frequency.exponentialRampToValueAtTime(470 - i * 40, t + 0.075);
      o.frequency.exponentialRampToValueAtTime(170, t + 0.17);
      o.connect(this.env(0.26, 0.02, 0.18, t)); o.start(t); o.stop(t + 0.2);
    }
  }

  /** Something throwing itself at bars. */
  /**
   * One key of a toy piano. The note is a struck metal rod, not a string: a plain tone
   * with a glassy ring on top that is gone at once, and the knock of the key under it.
   */
  toy(freq, vol = 1) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const part = (mul, peak, dur) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = freq * mul;
      o.connect(this.env(peak * vol, 0.003, dur, t)); o.start(t); o.stop(t + dur + 0.02);
    };
    part(1, 0.4, 1.3);
    part(2, 0.09, 0.55);
    part(5.4, 0.07, 0.17);
    part(8.93, 0.03, 0.07);
    this.burst(0.03, 0.11 * vol, 'bandpass', 1500, 1.5);     // the hammer
    this.osc('sine', 170, 0.09 * vol, 0.002, 0.05, 90);      // the key reaching the bottom
  }

  /** A typewriter key: the lever's rattle, the slug hitting the paper, the frame taking it. */
  typeKey(space = false) {
    if (!this.ctx) return;
    const v = 0.85 + Math.random() * 0.3;
    if (space) {                                              // the space bar: wood on felt, nothing strikes
      this.burst(0.05, 0.22 * v, 'lowpass', 750, 0.8);
      this.osc('sine', 115, 0.2 * v, 0.003, 0.07, 62);
      return;
    }
    this.burst(0.024, 0.5 * v, 'bandpass', 2300 + Math.random() * 900, 0.9);
    this.burst(0.06, 0.15 * v, 'highpass', 4300, 0.7);
    this.osc('sine', 150 + Math.random() * 30, 0.3 * v, 0.002, 0.06, 72);
  }

  /** The margin bell. */
  typeBell() {
    if (!this.ctx) return;
    this.osc('sine', 2093, 0.2, 0.002, 1.3);
    this.osc('sine', 2093 * 2.76, 0.06, 0.002, 0.5);
    this.osc('sine', 2093 * 5.4, 0.025, 0.002, 0.18);
  }

  /** The carriage thrown back: the ratchet running under it, then the stop at the margin. */
  typeReturn() {
    if (!this.ctx) return;
    const c = this.ctx, t0 = c.currentTime, N = 15, GAP = 0.026;
    for (let i = 0; i < N; i++) {
      const t = t0 + i * GAP * (1 - i * 0.012);                // it gathers speed
      const src = this.noise(0.014);
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1700 + i * 110; f.Q.value = 1.4;
      src.connect(f); f.connect(this.env(0.2, 0.002, 0.014, t)); src.start(t); src.stop(t + 0.016);
    }
    const t = t0 + N * GAP * 0.86;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.12);
    o.connect(this.env(0.42, 0.004, 0.13, t)); o.start(t); o.stop(t + 0.15);
    const th = this.noise(0.08);
    const lf = c.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 520;
    th.connect(lf); lf.connect(this.env(0.3, 0.004, 0.08, t)); th.start(t); th.stop(t + 0.09);
  }

  rattle(vol = 1) {
    if (!this.ctx) return;
    this.osc('sine', 84, 0.55 * vol, 0.004, 0.32, 40);
    this.burst(0.34, 0.2 * vol, 'bandpass', 2500, 6);
    this.burst(0.22, 0.13 * vol, 'bandpass', 4200, 8);
  }

  /** A barred gate rolling back along its track, and stopping. */
  roll(dur = 1.6) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const src = this.noise(dur);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 240;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.12);
    g.gain.setValueAtTime(0.5, t + dur - 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.fx); src.start(t); src.stop(t + dur);
    for (let k = 0; k < dur / 0.11; k++) {            // the wheels over the joints in the track
      const at = t + 0.1 + k * 0.11;
      const tick = this.noise(0.02);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 5;
      tick.connect(bp); bp.connect(this.env(0.1, 0.002, 0.03, at)); tick.start(at); tick.stop(at + 0.03);
    }
    setTimeout(() => this.thunk(), dur * 1000);
  }

  /** A low swell under something you should not be looking at. */
  drone(dur = 2) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    for (const fq of [55, 58.3, 82.4]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fq;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(120, t);
      f.frequency.linearRampToValueAtTime(520, t + dur * 0.8);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.11, t + dur * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f); f.connect(g); g.connect(this.fx); o.start(t); o.stop(t + dur + 0.05);
    }
  }

  /** Hard hit for the few moments that earn one. */
  stinger() {
    if (!this.ctx) return;
    for (const fq of [311, 330, 466, 494]) this.osc('sawtooth', fq, 0.1, 0.01, 1.3, fq * 0.94);
    this.burst(0.6, 0.3, 'bandpass', 2400, 0.8);
    this.osc('sine', 48, 0.7, 0.01, 0.9, 30);
  }

  static(dur = 0.5, vol = 0.3) {
    if (!this.ctx) return;
    this.burst(dur, vol, 'highpass', 1200);
  }
}

// How a recording goes wrong while it plays (seconds of listening).
const FIRST_FAULT = 7;        // clean until about here
const COLLAPSE = 44;          // by here it has got so bad that the tape gives up
const DEATH = 3.4;            // how long giving up takes

const lerp = (a, b, u) => a + (b - a) * u;
function stair(steps) {
  const n = 1024, a = new Float32Array(n);
  for (let k = 0; k < n; k++) a[k] = Math.round(((k / (n - 1)) * 2 - 1) * steps) / steps;
  return a;
}

/**
 * The four recordings in the listening room. One at a time, as on the music page —
 * but these copies are not well. Each plays clean for a few seconds, then starts to
 * skip, sag, stutter and break up, a little worse every time, until it gives out.
 */
export class Music {
  constructor(sound, tracks, onChange) {
    this.sound = sound; this.tracks = tracks; this.onChange = onChange;
    this.els = []; this.gains = [];
    this.playing = -1;
    this.rate = 1;
    this.heard = 0;          // seconds of this play-through
    this.next = FIRST_FAULT; // when the next fault is due, on that clock
    this.fault = null;       // the one in progress: { kinds, t, dur }
    this.amount = 0;         // 0..1: how wrong it is going right now, for the room to show
    this.deaths = 0;         // times a tape has given out
  }

  el(i) {
    if (!this.els[i]) {
      const a = readable(new Audio());
      a.preload = 'none';
      a.src = this.tracks[i].src;
      a.addEventListener('ended', () => { if (this.playing === i) this.stop(); });
      this.els[i] = a;
      const g = (this.gains[i] = this.sound.route(a, AUDIO.musicGain));
      if (!g.fake) { g.disconnect(); g.connect(this.chain()); }
    }
    return this.els[i];
  }

  /** What every deck plays through: a crusher, a filter, and a short loop that can be closed on itself. */
  chain() {
    if (this.fxIn) return this.fxIn;
    const c = this.sound.ctx;
    const boost = c.createGain(); boost.gain.value = 1 / AUDIO.musicGain;      // crush it at full scale...
    this.crusher = c.createWaveShaper();
    const cut = c.createGain(); cut.gain.value = AUDIO.musicGain;              // ...then back to its own level
    this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 20000;
    this.dry = c.createGain();
    this.send = c.createGain();
    this.loop = c.createDelay(1); this.loop.delayTime.value = 0.12;
    this.again = c.createGain(); this.again.gain.value = 0;
    this.wet = c.createGain(); this.wet.gain.value = 0;
    boost.connect(this.crusher); this.crusher.connect(cut); cut.connect(this.tone);
    this.tone.connect(this.dry); this.dry.connect(this.sound.mix);
    this.tone.connect(this.send); this.send.connect(this.loop);
    this.loop.connect(this.again); this.again.connect(this.loop);
    this.loop.connect(this.wet); this.wet.connect(this.sound.mix);
    this.fxIn = boost;
    return boost;
  }

  toggle(i) {
    if (this.playing === i) { this.stop(); return; }
    if (this.playing >= 0) { this.clearFault(); this.els[this.playing].pause(); }
    clearInterval(this.bend);
    const a = this.el(i);
    a.preservesPitch = false; a.webkitPreservesPitch = false; a.mozPreservesPitch = false;   // it sags like tape
    a.playbackRate = 1; a.muted = false; this.rate = 1;
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
    this.playing = i;
    this.heard = 0; this.next = FIRST_FAULT + Math.random() * 2;
    this.sound.setDuck(true);
    this.sound.click();
    this.onChange?.(i);
  }

  stop() {
    if (this.playing < 0) return;
    this.clearFault();
    this.els[this.playing].pause();
    this.playing = -1; this.rate = 1;
    this.sound.setDuck(false);
    this.onChange?.(-1);
  }

  /** Louder up close, as if it came from the deck. */
  setDistance(d) {
    if (this.playing < 0) return;
    const g = this.gains[this.playing];
    const level = AUDIO.musicGain * Math.max(0.25, 1 / (1 + (d / 5) ** 2));
    if (g.fake) g.fake.volume = level; else g.gain.value = level;
  }

  /** Walk out mid-song and the tape winds down behind you. */
  tapeStop() {
    if (this.playing < 0) return;
    this.clearFault();
    const a = this.els[this.playing];
    clearInterval(this.bend);
    this.bend = setInterval(() => {
      this.rate -= 0.045;
      if (this.rate <= 0.3) { clearInterval(this.bend); this.stop(); a.playbackRate = 1; return; }
      try { a.playbackRate = this.rate; } catch (e) { clearInterval(this.bend); this.stop(); }
    }, 60);
  }

  // ── going wrong ─────────────────────────────────────────────
  /** Every frame the listener is in the room. Returns true on the frame a tape gives out. */
  tick(dt) {
    if (this.playing < 0) { this.amount = 0; return false; }
    const a = this.els[this.playing];
    if (a.paused) return false;                      // still loading: the clock has not started
    this.heard += dt;
    const f = this.fault;
    if (f) {
      f.t += dt;
      this.during(f, a, dt);
      if (f.t >= f.dur) {
        const died = f.kinds.includes('death');
        this.clearFault();
        if (died) { this.deaths++; this.stop(); try { a.playbackRate = 1; } catch (e) { /* gone */ } return true; }
      }
      return false;
    }
    this.amount = 0;
    if (this.heard >= COLLAPSE) { this.begin(['death'], DEATH, a); return false; }
    if (this.heard < this.next) return false;
    // a fault: longer, and oftener, the longer it has been playing
    const u = Math.min(1, this.heard / COLLAPSE);
    const kinds = ['stutter', 'stutter', 'skip', 'skip', 'dive', 'dive', 'crush', 'gate', 'drown', 'rush'];
    const pick = () => kinds[Math.floor(Math.random() * kinds.length)];
    const set = [pick()];
    if (Math.random() < u * 0.8) { const k = pick(); if (!set.includes(k)) set.push(k); }
    this.begin(set, lerp(0.35, 1.5, u) * (0.6 + Math.random() * 0.8), a);
    this.next = this.heard + this.fault.dur + lerp(6, 1.2, u) * (0.7 + Math.random() * 0.6);
    return false;
  }

  begin(kinds, dur, a) {
    const bus = !!this.fxIn && !this.gains[this.playing].fake;
    const c = this.sound.ctx, t = c ? c.currentTime : 0;
    const f = (this.fault = { kinds, t: 0, dur, bus, flip: 0 });
    this.amount = kinds.includes('death') ? 1 : 0.35 + 0.5 * Math.min(1, this.heard / COLLAPSE);
    for (const k of kinds) {
      if (k === 'stutter' || k === 'death') {
        f.len = k === 'death' ? 0.17 : 0.05 + Math.random() * 0.13;
        if (bus) {
          this.loop.delayTime.cancelScheduledValues(t); this.loop.delayTime.setValueAtTime(f.len, t);
          this.send.gain.setValueAtTime(0, t); this.again.gain.setValueAtTime(1, t);
          this.wet.gain.setValueAtTime(1, t); this.dry.gain.setValueAtTime(0, t);
          if (k === 'death') {
            // the loop closes up on itself until it is one note, and then that goes too
            this.loop.delayTime.linearRampToValueAtTime(0.011, t + dur * 0.86);
            this.wet.gain.setValueAtTime(1, t + dur * 0.8); this.wet.gain.linearRampToValueAtTime(0, t + dur);
          }
        }
      }
      if ((k === 'crush' || k === 'death') && bus) this.crusher.curve = stair(k === 'death' ? 3 : 3 + Math.floor(Math.random() * 5));
      if (k === 'gate' && bus) {
        const hz = 9 + Math.random() * 10;
        for (let n = 0; n < dur * hz; n++) {
          this.dry.gain.setValueAtTime(0, t + n / hz); this.dry.gain.setValueAtTime(1, t + (n + 0.5) / hz);
        }
      }
      if (k === 'drown' && bus) this.tone.frequency.setTargetAtTime(320, t, 0.04);
      if (k === 'skip') { try { a.currentTime = Math.max(0, a.currentTime - (0.4 + Math.random() * 2.2)); } catch (e) { /* not seekable */ } }
      if (k === 'rush') f.to = 1.45 + Math.random() * 0.3;
      if (k === 'dive') f.to = 0.45 + Math.random() * 0.2;
      if (k === 'death') f.to = 0.4;
    }
  }

  /** The parts of a fault that are driven frame by frame. */
  during(f, a, dt) {
    const u = Math.min(1, f.t / f.dur);
    if (f.to != null) {
      // the motor: a dive sags all the way down, a rush is just suddenly fast
      this.rate = f.to > 1 ? f.to : lerp(1, f.to, Math.min(1, u * 1.4));
      try { a.playbackRate = this.rate; } catch (e) { /* out of range here */ }
    }
    if (!f.bus) {
      // no bus to work in: all there is to do is cut the sound in and out
      const chop = f.kinds.some((k) => k === 'stutter' || k === 'gate' || k === 'crush' || k === 'death');
      f.flip += dt;
      if (chop && f.flip > 0.045) { f.flip = 0; a.muted = !a.muted; }
    }
    if (f.kinds.includes('stutter') || f.kinds.includes('death')) this.rate = Math.sin(f.t * 60) > 0 ? 0.6 : -0.9;   // the reels twitch
  }

  /** Put everything back the way a healthy tape has it. */
  clearFault() {
    const f = this.fault;
    this.fault = null; this.amount = 0;
    if (!f) return;
    if (this.fxIn) {
      const t = this.sound.ctx.currentTime;
      for (const p of [this.dry.gain, this.send.gain, this.again.gain, this.wet.gain, this.loop.delayTime, this.tone.frequency]) p.cancelScheduledValues(t);
      this.dry.gain.setValueAtTime(1, t); this.send.gain.setValueAtTime(1, t);
      this.again.gain.setValueAtTime(0, t); this.wet.gain.setValueAtTime(0, t);
      this.tone.frequency.setTargetAtTime(20000, t, 0.03);
      try { this.crusher.curve = null; } catch (e) { this.crusher.curve = stair(4096); }
    }
    this.rate = 1;
    if (this.playing >= 0) {
      const a = this.els[this.playing];
      a.muted = false;
      try { a.playbackRate = 1; } catch (e) { /* gone */ }
    }
  }
}
