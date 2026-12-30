// mixer.js — the front-of-house desk in the AV room, as something you can play.
// Nine channels and a main fader. Six channels are a small synthesized loop, one is
// the room's own bed (the site's safecracker-hall recording), one has no label, and
// the last is the speaker's microphone: whoever it is has not stopped talking, and that
// fader is the one somebody left up.
// There is one effect, on one button, for that one channel: SURPRISE PING PONG DELAY.
// Everything goes through the same bus as the rest of the building's sound.

import { AUDIO } from './data.js';

export const CHANNELS = [
  { label: 'KICK', trim: 0.72 },
  { label: 'SNR', trim: 0.6 },
  { label: 'HAT', trim: 0.26 },
  { label: 'BASS', trim: 0.42 },
  { label: 'KEYS', trim: 0.16 },
  { label: 'BELL', trim: 0.3 },
  { label: 'ROOM', trim: 1 },        // not a synth: the room bed's own level
  { label: '', trim: 0.5 },          // whatever this is plugged into
  { label: 'SPEAKER', trim: 0.8 },   // the lectern microphone (media/mixer/speaker.mp3)
];
export const ROOM = 6, UNKNOWN = 7, SPEAKER = 8, MAIN = CHANNELS.length;

const BPM = 84;
const STEP = 60 / BPM / 4;            // one sixteenth
const STEPS = 32;                     // two bars
const OUT = 0.25;                     // the desk's level in the building's mix
const UNITY = 0.75;                   // fader position of 0 dB, as on a real desk
const PONG = 0.31, PONG_BACK = 0.74;  // the ping pong delay: seconds a side, and how much of each bounce comes back
const SETTLE = 3.2;                   // seconds in the room before the speaker starts: the room's own line comes first

/** Fader position (0..1) to gain: silent at the bottom, unity three quarters up. */
export const faderGain = (v) => (v <= 0.005 ? 0 : (v / UNITY) ** 2);

// D minor, half-time
const KICK = [0, 6, 16, 19, 22];
const SNARE = [8, 24];
const BASS = { 0: 73.42, 3: 73.42, 6: 87.31, 10: 73.42, 16: 58.27, 19: 58.27, 22: 65.41, 26: 55 };
const KEYS = { 0: [146.83, 174.61, 220], 16: [116.54, 146.83, 174.61] };
const BELL = { 4: 440, 12: 587.33, 20: 698.46, 27: 659.25, 30: 587.33 };

/** The sound itself. Works on any audio context, so it can be rendered offline and measured. */
export class Engine {
  constructor(ctx, dest, voiceBuffer = null) {
    this.ctx = ctx;
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    this.main = ctx.createGain(); this.main.connect(this.out);
    this.ch = CHANNELS.map((c) => {
      const input = ctx.createGain(); input.gain.value = c.trim;
      const fader = ctx.createGain(); fader.gain.value = 0;
      input.connect(fader); fader.connect(this.main);
      return { input, fader };
    });
    // the one effect on the desk: the speaker's channel thrown from one side of the room
    // to the other and back, a little quieter each time. Off until its button is pressed.
    const send = (this.pongSend = ctx.createGain()); send.gain.value = 0;
    const left = ctx.createDelay(1), right = ctx.createDelay(1), across = ctx.createGain(), back = ctx.createGain();
    const sides = ctx.createChannelMerger(2), ret = ctx.createGain();
    left.delayTime.value = right.delayTime.value = PONG;
    across.gain.value = back.gain.value = PONG_BACK;
    ret.gain.value = 0.9;
    this.ch[SPEAKER].fader.connect(send); send.connect(left);
    left.connect(across); across.connect(right); right.connect(back); back.connect(left);
    left.connect(sides, 0, 0); right.connect(sides, 0, 1);
    sides.connect(ret); ret.connect(this.main);
    this.pongOut = ret;
    const n = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, n, n);
    const d = this.noise.getChannelData(0);
    let seed = 12345;                              // the same hiss every time
    for (let i = 0; i < n; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; d[i] = seed / 0x3fffffff - 1; }
    this.voiceBuffer = voiceBuffer ? this.reversed(voiceBuffer) : null;
    this.speech = null;                            // the speaker's address, once it has loaded
    this.step = 0;
    this.next = 0;
  }

  reversed(buf) {
    const out = this.ctx.createBuffer(1, buf.length, buf.sampleRate);
    const a = buf.getChannelData(0), b = out.getChannelData(0);
    for (let i = 0; i < a.length; i++) b[i] = a[a.length - 1 - i];
    return out;
  }

  env(dest, t, peak, attack, decay) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(dest);
    return g;
  }

  tone(dest, type, f, t, peak, attack, decay, slideTo) {
    const o = this.ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + attack + decay * 0.6);
    o.connect(this.env(dest, t, peak, attack, decay));
    o.start(t); o.stop(t + attack + decay + 0.03);
    return o;
  }

  hiss(dest, t, type, freq, q, peak, decay) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    s.connect(f); f.connect(this.env(dest, t, peak, 0.002, decay));
    s.start(t, (t * 7.3) % 0.9); s.stop(t + decay + 0.03);
  }

  /** Everything that sounds on sixteenth `s` of the loop, starting at time `t`. */
  play(s, t) {
    const c = this.ch, ctx = this.ctx;
    if (KICK.includes(s)) this.tone(c[0].input, 'sine', 150, t, 1, 0.004, 0.33, 44);
    if (SNARE.includes(s)) {
      this.hiss(c[1].input, t, 'bandpass', 1900, 0.8, 0.8, 0.17);
      this.tone(c[1].input, 'triangle', 190, t, 0.5, 0.003, 0.09, 140);
    }
    if (s % 2 === 0) {
      const open = s === 14 || s === 30;
      this.hiss(c[2].input, t, 'highpass', 7200, 0.7, s % 4 === 0 ? 0.7 : 0.4, open ? 0.24 : 0.045);
    }
    if (BASS[s]) {
      const len = STEP * 2.6;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 5;
      f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(190, t + len);
      f.connect(this.env(c[3].input, t, 0.9, 0.008, len));
      for (const [type, mul] of [['sawtooth', 1], ['square', 2]]) {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = BASS[s] * mul;
        o.connect(f); o.start(t); o.stop(t + len + 0.05);
      }
    }
    if (KEYS[s]) {
      const len = STEP * 15;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 850; f.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.5, t + 0.5);
      g.gain.setValueAtTime(0.5, t + len - 0.9);
      g.gain.linearRampToValueAtTime(0.0001, t + len);
      f.connect(g); g.connect(c[4].input);
      for (const fq of KEYS[s]) {
        for (const cents of [-7, 7]) {
          const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fq; o.detune.value = cents;
          o.connect(f); o.start(t); o.stop(t + len + 0.05);
        }
      }
    }
    if (BELL[s]) {
      const f = BELL[s];
      this.tone(c[5].input, 'sine', f, t, 0.6, 0.004, 1.6);
      this.tone(c[5].input, 'sine', f * 2.76, t, 0.22, 0.004, 0.5);
      this.tone(c[5].input, 'sine', f * 5.4, t, 0.07, 0.003, 0.18);
    }
  }

  /** Queue every step that starts before `until` (context time). */
  schedule(until) {
    const now = this.ctx.currentTime;
    if (this.next < now) this.next = now + 0.03;      // woke up late: do not replay the gap
    while (this.next < until) {
      this.play(this.step % STEPS, this.next);
      this.next += STEP;
      this.step++;
    }
  }

  /** Channel 8: the site's own opening sting, backwards and very slow, or a drone if it never loaded. */
  startVoice() {
    if (this.voice) return;
    const ctx = this.ctx, t = ctx.currentTime, dest = this.ch[UNKNOWN].input;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 0.9;
    const delay = ctx.createDelay(1); delay.delayTime.value = 0.37;
    const fb = ctx.createGain(); fb.gain.value = 0.45;
    f.connect(dest); f.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(dest);
    const srcs = [];
    if (this.voiceBuffer) {
      const s = ctx.createBufferSource(); s.buffer = this.voiceBuffer; s.loop = true; s.playbackRate.value = 0.34;
      const g = ctx.createGain(); g.gain.value = 2.2;
      s.connect(g); g.connect(f); s.start(t); srcs.push(s);
    } else {
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.23;
      const depth = ctx.createGain(); depth.gain.value = 160;
      lfo.connect(depth); depth.connect(f.frequency); lfo.start(t); srcs.push(lfo);
      for (const fq of [110, 116.54, 164.81]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fq;
        const g = ctx.createGain(); g.gain.value = 0.22;
        o.connect(g); g.connect(f); o.start(t); srcs.push(o);
      }
    }
    this.voice = { srcs, nodes: [f, delay, fb] };
  }

  stopVoice() {
    if (!this.voice) return;
    for (const s of this.voice.srcs) { try { s.stop(); } catch (e) { /* never started */ } }
    for (const n of this.voice.nodes) n.disconnect();
    this.voice = null;
  }

  /** The speaker's channel: the address from its first word, round and round, for as long as the fader is up. */
  startSpeech() {
    if (this.talk || !this.speech) return;
    const s = this.ctx.createBufferSource(); s.buffer = this.speech; s.loop = true;
    s.connect(this.ch[SPEAKER].input);
    s.start();
    this.talk = s;
  }

  stopSpeech() {
    const s = this.talk;
    if (!s) return;
    this.talk = null;
    // the fader is already on its way down: let it get there before the tape stops
    try { s.stop(this.ctx.currentTime + 0.2); } catch (e) { /* never started */ }
    s.onended = () => s.disconnect();
  }
}

/** The desk's state, its link to the building's sound, and its meters. */
export class Mixer {
  constructor(sound) {
    this.sound = sound;
    // the channel faders, then the main: the room and the speaker are up, the band is down
    this.levels = CHANNELS.map((c, i) => (i === ROOM || i === SPEAKER ? UNITY : 0)).concat(0.8);
    this.age = 0;                                     // seconds since walking in
    this.touched = false;                             // a hand has been on the desk this visit
    this.mutes = new Array(MAIN + 1).fill(false);
    this.meters = new Float32Array(MAIN + 1);         // 0..1, what the LED columns show
    this.present = false;
    this.pong = false;                                // SURPRISE PING PONG DELAY, on the speaker
    this.unknownTime = 0;                             // seconds channel 8 has been audible
    this.version = 0;                                 // bumps when a fader or mute changes
  }

  build() {
    const s = this.sound;
    if (this.engine || !s.ctx) return !!this.engine;
    const ctx = s.ctx;
    const e = (this.engine = new Engine(ctx, s.mix, s.stings.get('index') || null));
    const tap = (node) => { const a = ctx.createAnalyser(); a.fftSize = 256; node.connect(a); return a; };
    this.taps = e.ch.map((c, i) => (i === UNKNOWN ? tap(c.input) : tap(c.fader)));   // channel 8 meters before its fader
    const bed = s.beds.room;
    this.taps[ROOM] = bed && !bed.gain.fake ? tap(bed.gain) : null;
    this.taps[MAIN] = tap(e.main);
    this.scope = new Uint8Array(256);
    s.load(AUDIO.speaker).then((buf) => { e.speech = buf; });
    this.apply();
    return true;
  }

  gain(i) { return this.mutes[i] ? 0 : faderGain(this.levels[i]); }

  /** Something on the desk other than the room bed is turned up. */
  get playing() {
    if (this.gain(MAIN) === 0) return false;
    for (let i = 0; i < MAIN; i++) if (i !== ROOM && this.gain(i) > 0) return true;
    return false;
  }

  setLevel(i, v) {
    v = Math.max(0, Math.min(1, v));
    if (Math.abs(v - this.levels[i]) < 0.004) return;
    this.levels[i] = v; this.version++; this.touched = true;
    this.apply();
  }

  toggleMute(i) {
    this.mutes[i] = !this.mutes[i]; this.version++; this.touched = true;
    this.apply();
    return this.mutes[i];
  }

  togglePong() {
    this.pong = !this.pong; this.version++;
    this.apply();
    return this.pong;
  }

  /** Push the fader and mute positions into the audio graph. */
  apply() {
    const e = this.engine, s = this.sound;
    if (!e) return;
    const t = s.ctx.currentTime;
    const set = (param, v) => param.setTargetAtTime(v, t, 0.03);
    for (let i = 0; i < MAIN; i++) if (i !== ROOM) set(e.ch[i].fader.gain, this.gain(i));
    set(e.main.gain, this.gain(MAIN));
    set(e.pongSend.gain, this.pong ? 1 : 0);
    // the room channel is the bed itself, and the main fader sits above it like everything else
    s.setRoomScale(this.present ? Math.min(1.8, this.gain(ROOM) * this.gain(MAIN) / faderGain(0.8)) : 1);
  }

  /** Called every frame while the player is in the AV room. `dist` = metres from the desk. */
  update(dt, dist) {
    if (!this.build()) return;
    const e = this.engine, ctx = this.sound.ctx;
    if (!this.present) {
      this.present = true; this.age = 0; this.touched = false;
      this.apply();
    }
    this.age += dt;
    const near = Math.max(0.3, 1 / (1 + (dist / 6) ** 2));
    if (Math.abs(near - (this.near || 0)) > 0.01) {
      this.near = near;
      e.out.gain.setTargetAtTime(OUT * near, ctx.currentTime, 0.08);
    }
    if (this.playing) {
      e.schedule(ctx.currentTime + 0.2);
      if (this.gain(UNKNOWN) > 0) e.startVoice(); else e.stopVoice();
      if (this.gain(SPEAKER) > 0 && (this.touched || this.age > SETTLE)) e.startSpeech();
      else if (this.gain(SPEAKER) === 0) e.stopSpeech();
    } else { e.stopVoice(); e.stopSpeech(); }
    this.unknownTime = this.gain(UNKNOWN) > 0.2 && this.gain(MAIN) > 0 ? this.unknownTime + dt : 0;
    this.readMeters(dt);
  }

  readMeters(dt) {
    for (let i = 0; i <= MAIN; i++) {
      let peak = 0;
      const a = this.taps[i];
      if (a) {
        a.getByteTimeDomainData(this.scope);
        for (let k = 0; k < this.scope.length; k += 2) peak = Math.max(peak, Math.abs(this.scope[k] - 128) / 128);
      }
      // -42 dB .. 0 dB across the column
      let v = peak > 0.004 ? Math.max(0, Math.min(1, 1 + (20 * Math.log10(peak)) / 42)) : 0;
      if (i === UNKNOWN && v === 0) v = Math.random() < 0.02 ? 0.3 : 0;     // it twitches when nothing is playing
      this.meters[i] = Math.max(v, this.meters[i] - dt * 1.6);
    }
    if (this.pin > 0) { this.pin -= dt; this.meters.fill(1); }
  }

  /** Walking out: the desk goes quiet behind you and the room bed is the room's again. */
  leave() {
    if (!this.present) return;
    this.present = false;
    this.near = 0;
    const e = this.engine;
    if (!e) return;
    e.out.gain.setTargetAtTime(0, this.sound.ctx.currentTime, 0.12);
    e.stopVoice();
    e.stopSpeech();
    this.sound.setRoomScale(1);
    this.meters.fill(0);
  }
}
