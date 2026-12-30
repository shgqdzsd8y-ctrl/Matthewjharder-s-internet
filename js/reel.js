// reel.js — the film on the Videography room's screen. It runs on a loop while you
// are in the room; its sound carries only as far as the seats.
import * as THREE from './vendor/three.module.min.js';
import { net, readable } from './net.js';

export class Reel {
  constructor(game, src, level) {
    this.game = game; this.src = src; this.level = level;
    this.on = false; this.heard = 0; this.video = null; this.gain = null; this.texture = null;
  }

  /** Load it and wire its sound into the bus. Needs the audio context to exist. */
  prepare() {
    if (this.video) return;
    const v = (this.video = readable(document.createElement('video')));
    v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'metadata';
    v.src = this.src;
    this.gain = this.game.sound.route(v, 0);           // through the bus: iOS ignores video.volume
    if (net.readable) {
      this.texture = new THREE.VideoTexture(v);
      this.texture.minFilter = this.texture.magFilter = THREE.NearestFilter;
      this.texture.generateMipmaps = false;
    }
  }

  /**
   * Phones only let a recording start from a tap. The reel starts when you walk in,
   * so it is started silently and paused again inside an earlier tap.
   */
  unlock() {
    if (this.unlocked || !this.game.sound.ctx) return;
    this.unlocked = true;
    if (this.on) return;                               // already running
    this.prepare();
    const v = this.video;
    v.muted = !!this.gain.fake;                        // no bus to hold it at zero: unlock it muted
    const p = v.play();
    const stop = () => { if (!this.on) v.pause(); };
    if (p && p.then) p.then(stop).catch(() => {}); else stop();
  }

  play() {
    if (this.on || !this.game.sound.ctx) return;
    this.on = true;
    this.prepare();
    const v = this.video;
    v.muted = !!this.gain.fake;                        // no bus to hold it at zero: hear() unmutes it
    const p = v.play();
    if (p && p.catch) p.catch(() => { this.on = false; });      // refused: try again on the next frame after a tap
  }

  pause() {
    this.on = false;
    this.hear(0);
    if (this.video) this.video.pause();
  }

  /** How much of it reaches you, 0 to 1. */
  hear(k) {
    if (!this.gain || Math.abs(k - this.heard) < 0.01) return;
    this.heard = k;
    if (this.gain.fake) this.video.muted = k < 0.5;
    this.game.sound.ramp(this.gain, k * this.level, 0.12);
  }

  /** There is a picture to put on the screen. */
  get showing() {
    const v = this.video;
    return !!(this.on && this.texture && v && v.readyState >= 2 && !v.paused);
  }
}
