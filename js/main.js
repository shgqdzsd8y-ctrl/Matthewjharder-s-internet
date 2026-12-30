// main.js — the game: boot, the frame loop, and the director that decides what
// happens when you cross a threshold, spin the wheel, or come back to the hub.
import * as THREE from './vendor/three.module.min.js';
import { Gfx, G, REDUCED_MOTION } from './gfx.js';
import { World, COR_L } from './world.js';
import { Player, Picker } from './player.js';
import { Sound, Music } from './audio.js';
import { Mixer } from './mixer.js';
import { State } from './state.js';
import { UI } from './ui.js';
import { SECTIONS, MESSAGES, FINALE, EXIT, AUDIO } from './data.js';
import { probe, readable } from './net.js';

const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;
const SPAWN = { x: 0, z: 4.6, yaw: 0 };
// The thing that stands opposite you in the hub stays in the lit ring round the wheel.
const OPPOSITE = { near: 3.0, far: 4.4 };
// The wheel from above: the strip of floor a line of sight cannot cross at head height.
const WHEEL_SHADOW = { x: 1.72, z: 0.26 };
const FIRST_DIALOG_KEY = 'portfolio_enter_first_dialog_done';

class Game {
  constructor(saved) {
    this.stage = $('stage');
    this.app = $('app');
    this.state = new State(saved);
    this.sound = new Sound();
    this.sfx = this.sound;
    this.t = 0;
    this.last = performance.now();
    this.zone = 'hub';
    this.inRoom = false;
    this.loc = null;
    this.timers = [];
    this.fired = new Set();
    this.started = false;
    this.flashOn = true;
    this.hubLight = 1;
    this.ambientT = 14;

    const f = (this.fxs = { glitch: 0, rate: 1, flash: 0, static: 0, staticRate: 1, fade: 0 });
    this.fx = {
      glitch: (amount, secs) => { f.glitch = Math.max(f.glitch, amount * (REDUCED_MOTION ? 0.35 : 1)); f.rate = amount / Math.max(0.05, secs); },
      flash: () => { f.flash = REDUCED_MOTION ? 0.3 : 1; },
      static: (secs) => { f.static = 1; f.staticRate = 1 / secs; },
    };
    this.hud = { run: (time, dist) => this.showRun(time, dist) };

    this.ui = new UI(this);
    this.gfx = new Gfx($('view'));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.08, 90);
    this.camera.layers.enable(2);          // screens that in-world cameras must not film
    this.music = new Music(this.sound, SECTIONS[5].tracks, (i) => {
      if (i >= 0) this.ui.note(`Now playing: ${SECTIONS[5].tracks[i].title}`, { hold: 3 });
      else this.ui.setStatus(SECTIONS[5].meta);
    });
    this.mixer = new Mixer(this.sound);
    this.world = new World(this.scene, this);
    this.player = new Player(this.camera, this.world, this.stage, {
      onClick: (x, y, locked) => this.click(x, y, locked),
      onGrab: (x, y, locked) => this.grabAt(x, y, locked),
      onGrabMove: (x, y) => { if (this.grab) { this.grab.x = x; this.grab.y = y; } },
      onGrabEnd: () => { this.grab = null; },
      onStep: (run) => this.sound.step(run ? 1.1 : 0.8, 0.9 + Math.random() * 0.2),
      onKey: (code) => this.key(code),
      onLock: (locked) => this.stage.classList.toggle('is-locked', locked),
    });
    this.picker = new Picker(this.world, this.camera);
    this.player.teleport(SPAWN.x, SPAWN.z, SPAWN.yaw);

    this.restore();
    this.bindExitLink();
    this.bindSkip();
    this.enterGate();
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  // ── boot ────────────────────────────────────────────────────
  restore() {
    const s = this.state, w = this.world;
    for (let k = 0; k < s.opened; k++) w.openDoor(k, true);
    this.syncWheel();
    // everything seen: there is no hub to come back to any more
    if ((s.complete || s.finale) && !s.free) this.goJail(true);
  }

  /** Signs, wheel and counter as the saved progress has them. */
  syncWheel() {
    const s = this.state, w = this.world;
    for (let k = 0; k < 8; k++) w.refreshSign(k);
    if (s.opened > 0) {
      const last = s.opened - 1;
      w.setWheelAngle((last * Math.PI) / 4);
      w.wheelFace.draw(last);
      w.setReadout('▶ ' + SECTIONS[last].label.toUpperCase());
    }
    this.ui.setProgress(s.count);
  }

  /** The SYSTEM_ALERT.EXE gate from the original site: it also unlocks audio. */
  enterGate() {
    const overlay = $('enter-overlay');
    const msg = $('enter-msg'), btn = overlay.querySelector('.enter-confirm-btn');
    let first = true;
    try { first = sessionStorage.getItem(FIRST_DIALOG_KEY) !== '1'; } catch (e) { /* ignore */ }
    const text = first ? 'Are you alone?' : MESSAGES[Math.floor(Math.random() * MESSAGES.length)];
    const doubleConfirm = text === 'Are you alone?';
    let step = 0;
    msg.textContent = text;
    $('enter-progress').textContent = `${this.state.count}/${SECTIONS.length} completed`;
    const coarse = matchMedia('(pointer: coarse)').matches;
    $('enter-hint').textContent = coarse
      ? 'LEFT THUMB WALKS · RIGHT THUMB LOOKS\nTAP THE BLUE LINKS · SOUND ON'
      : 'W A S D + MOUSE · CLICK THE BLUE LINKS\nSOUND ON';
    btn.disabled = false;
    if (document.hasFocus()) btn.focus();     // an embedded frame may not take focus unasked

    const go = () => {
      if (doubleConfirm && step === 0) {
        step = 1; msg.textContent = 'Are you sure?'; btn.textContent = 'No...';
        return;
      }
      try { sessionStorage.setItem(FIRST_DIALOG_KEY, '1'); } catch (e) { /* ignore */ }
      overlay.classList.add('is-leaving');
      setTimeout(() => overlay.remove(), 400);
      this.start(coarse);
    };
    btn.addEventListener('click', go);
    overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') { step = 1; go(); } });
  }

  start(coarse) {
    this.sound.start();
    this.started = true;
    this.player.enabled = true;
    if (coarse) { this.player.touchMode = true; this.stage.classList.add('is-touch'); }
    else this.player.lock();
    if (!this.state.complete || this.state.finale) this.sound.setBed('hub', 2.5, 2.6);
    this.fxs.static = 1; this.fxs.staticRate = 0.9;
    this.ui.setStatus(!this.jailed ? 'Ready.' : this.state.finale ? FINALE.text : '…');
    if (this.zone === 'hub' && this.state.opened === 0) {
      this.later(2.2, () => { if (this.zone === 'hub' && !this.spin && this.state.opened === 0) this.ui.caption('Spin the wheel.', { hint: `${this.tap} SPIN.`, hold: 7 }); });
    }
    this.unlockTape();
  }

  /** The word for it on this device, for the hints under a caption. */
  get tap() { return this.player.touchMode ? 'Tap' : 'Click'; }

  /** The ending's tape starts on its own, which phones only allow once a tap has started it. */
  unlockTape() {
    if (!this.sound.ctx) return;
    if (this.state.opened >= 1) this.world.reel.unlock();          // the Videography room's film, the same way
    if (this.state.opened >= 4) this.world.tv.unlock();            // and the television in Der Danische
    if (this.state.opened >= SECTIONS.length - 1) this.world.jail.unlock();
  }

  // ── input ───────────────────────────────────────────────────
  click(x, y, locked) {
    if (this.ui.open || this.exiting) return;
    this.unlockTape();
    const hit = this.picker.pick(locked ? 0 : x, locked ? 0 : y, this.zone);
    if (hit) { hit.onUse(this.picker.ray.ray); return; }
    if (!locked && !this.player.touchMode) this.player.lock();
  }

  /** The pointer went down. If it is on something that drags (a fader), hold on to it. */
  grabAt(x, y, locked) {
    if (this.ui.open || this.exiting || !this.started) return false;
    const hit = this.picker.pick(locked ? 0 : x, locked ? 0 : y, this.zone);
    if (!hit || !hit.onDrag || (hit.canGrab && !hit.canGrab(this.picker.ray.ray))) return false;
    this.grab = { hit, x, y, locked };
    hit.onDrag(this.picker.ray.ray);
    return true;
  }

  key(code) {
    if (this.ui.open) return;
    if (code === 'KeyE' || code === 'Enter' || code === 'Space') {
      const c = this.player.cursor;
      const free = !this.player.locked && c.inside;
      this.click(free ? c.x : 0, free ? c.y : 0, !free);
    } else if (code === 'KeyQ') this.exitToHub();
    else if (code === 'KeyF') this.menu('flashlight');
    else if (code === 'KeyM') this.menu('mute');
  }

  menu(act, button) {
    const item = (a) => button || document.querySelector(`[data-act="${a}"]`);
    switch (act) {
      case 'index': this.ui.openIndex(); break;
      case 'exit': this.exitToHub(); break;
      case 'rewind':
        this.ui.confirm('Rewind tape', 'Start again from the beginning? Everything opened in this session is forgotten.', 'Rewind',
          () => { this.state.reset(); location.reload(); });
        break;
      case 'flashlight': this.flashOn = !this.flashOn; this.sound.click(); break;
      case 'filter': {
        const u = this.gfx.post.uVhs;
        u.value = u.value > 0.7 ? 0.4 : 1;
        item('filter').firstChild.textContent = `Tape filter: ${u.value > 0.7 ? 'full' : 'low'}`;
        break;
      }
      case 'mute': {
        const m = this.sound.toggleMute();
        item('mute').firstChild.textContent = `Sound: ${m ? 'off' : 'on'} `;
        break;
      }
      case 'fullscreen':
        if (document.fullscreenElement) document.exitFullscreen?.();
        else document.documentElement.requestFullscreen?.().catch(() => {});
        break;
      case 'controls': this.ui.openControls(); break;
      case 'about': this.ui.openAbout(); break;
      default: break;
    }
  }

  /** A window opened or the last one closed. */
  setModal(on) {
    if (!this.started) return;
    if (on) {
      this.wasLocked = this.player.locked;
      this.player.enabled = false;
      this.player.keys.clear();
      this.player.unlock();
      this.grab = null;
      this.stage.classList.remove('is-link');
      this.ui.setPrompt(null);
      this.ui.setHoverStatus(null);
      this.hot = null;
    } else {
      this.player.enabled = !this.exiting;
      if (this.wasLocked) this.player.lock();
    }
  }

  bindExitLink() {
    $('exit-link').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); this.exitToHub(); });
  }

  // ── the level skip ──────────────────────────────────────────
  /** ⌘1 … ⌘8, or Ctrl where the keyboard has no ⌘. It is in no menu and no help text. */
  bindSkip() {
    addEventListener('keydown', (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || !this.started) return;
      const m = /^(?:Digit|Numpad)([1-8])$/.exec(e.code);
      if (!m) return;
      e.preventDefault();                    // otherwise the browser changes tab
      if (!e.repeat) this.warp(+m[1] - 1);
    }, true);
  }

  /** Straight into room k, as though every room before it had been seen. */
  warp(k) {
    if (!this.started || this.exiting || this.spin) return;
    const s = this.state, w = this.world;
    while (this.ui.open) this.ui.closeTop();
    if (this.jailed) { w.jail.leave(); w.leaveJail(); this.jailed = false; }
    // whatever was going on where you were, stops
    if (typeof this.zone === 'number') w.rooms[this.zone].onLeave?.();
    this.sound.stopSting(0.2);
    this.music.tapeStop();
    this.mixer.leave();
    w.watcher.visible = false;
    this.watch = null;
    this.grab = null;
    this.zone = 'hub';                       // so that the room is walked into afresh on the next frame
    this.inRoom = false;
    // the rooms before it count as seen, and every door as far as this one stands open
    for (let i = 0; i < k; i++) s.visited.add(SECTIONS[i].slug);
    s.opened = Math.max(s.opened, k + 1);
    s.save();
    for (let i = 0; i < s.opened; i++) w.openDoor(i, true);
    this.syncWheel();
    const f = w.frames[k], at = f.P(0, 0, COR_L + 1.0);
    this.player.keys.clear();                // ⌘ swallows key-up events: nothing may be left held down
    this.player.teleport(at.x, at.z, Math.atan2(-f.ad.x, -f.ad.z));
    this.fx.static(0.5);
    this.sound.static(0.4, 0.18);
    this.unlockTape();
  }

  // ── helpers the rooms use ───────────────────────────────────
  later(secs, fn) { this.timers.push({ at: this.t + secs, fn }); }
  alert(text, opts) { this.ui.alert(text, opts); }

  /** How squarely the camera faces a point: 1 = dead centre, 0 = side-on. */
  lookDot(p) {
    const e = this.player.eye;
    const dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z;
    const l = Math.hypot(dx, dy, dz) || 1;
    const cp = Math.cos(this.player.pitch), yaw = this.player.yaw;
    return (dx * -Math.sin(yaw) * cp + dy * Math.sin(this.player.pitch) + dz * -Math.cos(yaw) * cp) / l;
  }

  logAccess() {
    const d = new Date();
    $('osd-log').textContent = `ACCESS LOGGED ${d.toLocaleTimeString('en-US', { hour12: false })}`;
    clearTimeout(this.logTimer);
    this.logTimer = setTimeout(() => { $('osd-log').textContent = ''; }, 8000);
  }

  showRun(time, dist) {
    const hud = $('run-hud');
    if (time == null) { hud.hidden = true; return; }
    hud.hidden = false;
    const mi = dist / 1609.34;
    const mm = Math.floor(time / 60), ss = time % 60;
    $('run-time').textContent = `${String(mm).padStart(2, '0')}:${ss.toFixed(2).padStart(5, '0')}`;
    $('run-dist').textContent = mi.toFixed(2);
    if (mi > 0.004) {
      const pace = time / 60 / mi;
      $('run-pace').textContent = pace > 99 ? `--'--"` : `${Math.floor(pace)}'${String(Math.floor((pace % 1) * 60)).padStart(2, '0')}"`;
    }
  }

  // ── the wheel ───────────────────────────────────────────────
  useWheel() {
    const s = this.state;
    if (this.spin) return;
    if (s.opened > 0 && !s.visited.has(SECTIONS[s.opened - 1].slug)) {
      this.fx.glitch(0.3, 0.2);
      this.ui.alert('That door is already open.');
      return;
    }
    if (s.opened >= SECTIONS.length) return;
    const target = s.opened;
    const cur = this.world.wheelAngle;
    let delta = (((target * Math.PI) / 4 - cur) % TAU + TAU) % TAU;
    if (delta < 0.09) delta += TAU;
    const dur = REDUCED_MOTION ? 0.05 : 4.2;
    this.spin = { from: cur, to: cur + (REDUCED_MOTION ? 0 : 5 * TAU) + delta, t: 0, dur, target };
    if (!REDUCED_MOTION) this.sound.spinTicks(dur * 1000);
    this.ui.setStatus('Calculating…');
    this.ui.caption(null);
    this.world.wheelFace.draw(-1);
    this.app.classList.add('spinning');
    setTimeout(() => this.app.classList.remove('spinning'), 220);
  }

  updateSpin(dt) {
    const sp = this.spin;
    sp.t += dt;
    const u = Math.min(1, sp.t / sp.dur);
    this.world.setWheelAngle(sp.from + (sp.to - sp.from) * (1 - (1 - u) ** 4));
    if (u < 1) return;
    this.spin = null;
    const sec = SECTIONS[sp.target];
    this.world.wheelFace.draw(sp.target);
    this.world.setReadout('▶ ' + sec.label.toUpperCase());
    this.ui.setStatus(sec.label);
    this.ui.caption(`${sec.label}.`, { hint: 'A door has opened.', hold: 5 });
    this.state.opened = sp.target + 1;
    this.state.save();
    // the same short beat the old site held before sending you through
    this.later(REDUCED_MOTION ? 0.08 : 0.65, () => { this.world.openDoor(sp.target); this.sound.door(); });
  }

  // ── leaving a room the quick way ────────────────────────────
  exitToHub() {
    if (this.zone === 'hub' || this.exiting || !this.started) return;
    if (this.jailed) {                    // not from here
      this.fx.glitch(0.5, 0.3); this.sound.buzz(); this.alert(FINALE.text);
      return;
    }
    this.exiting = true;
    this.player.enabled = false;
    this.music.tapeStop();
    this.mixer.leave();
    this.sound.stopSting(0.3);
    const v = $('exit-video');
    const finish = () => {
      if (!this.exiting) return;
      v.classList.remove('is-playing');
      this.exiting = false;
      this.goHub();
      this.player.enabled = !this.ui.open;
    };
    if (REDUCED_MOTION) { finish(); return; }
    if (!this.exitRouted) {
      readable(v).src = EXIT.video;
      const g = this.sound.route(v, AUDIO.exitVideoGain);
      if (g.fake && v.volume > 0.1) v.muted = true;     // could not be turned down: play it silent
      this.exitRouted = true;
    }
    try { v.currentTime = 0; } catch (e) { /* not loaded yet */ }
    v.classList.add('is-playing');
    v.addEventListener('ended', finish, { once: true });
    v.addEventListener('error', finish, { once: true });
    const p = v.play();
    if (p && p.catch) p.catch(finish);
    setTimeout(finish, 6000);            // never strand anyone behind a stalled clip
  }

  goHub() {
    if (this.state.complete && !this.state.free) { this.goJail(); return; }
    this.fx.static(0.5);
    this.sound.static(0.4, 0.18);
    this.player.teleport(SPAWN.x, SPAWN.z, SPAWN.yaw);
  }

  /** Let out of the block, through the door at the end of it: the building is yours again. */
  walkFree() {
    if (!this.jailed) return;
    const w = this.world;
    w.jail.leave(); w.leaveJail();
    this.jailed = false;
    this.zone = 'jail';                       // so that the hub is walked into afresh
    this.player.teleport(SPAWN.x, SPAWN.z, SPAWN.yaw);
    this.fx.flash(); this.fx.static(0.9);
    this.sound.static(0.6, 0.2);
    this.sound.door();
    this.sound.setBed('hub', 2);
    this.ui.setStatus('Ready.');
  }

  /**
   * Every section has been seen, so the way back does not lead to the wheel.
   * `quiet`: restoring a saved session, before the game has started.
   */
  goJail(quiet = false) {
    if (this.jailed) return;
    this.jailed = true;
    const jail = this.world.jail, at = jail.spawn;
    this.world.enterJail();
    this.watch = null;
    this.player.teleport(at.x, at.z, 0);
    jail.arrive(this.state.finale);
    if (quiet) return;
    this.fx.static(1.1);
    this.sound.static(0.8, 0.22);
    this.sound.thunk();
    this.sound.stopSting(0.2);
    this.music.stop();
    this.mixer.leave();
    this.sound.setBed(null, 0.8);
    this.pendingReturn = false;
    this.ui.setStatus('…');
    this.later(1.3, () => this.alert(MESSAGES[15], { progress: true, hold: 2400 }));
  }

  /** The thing in the long corridor reached you. */
  caught() {
    this.fx.static(1.0);
    this.sound.stinger();
    this.player.teleport(SPAWN.x, SPAWN.z, SPAWN.yaw);
    this.later(1.8, () => this.alert(MESSAGES[9]));
  }

  // ── where you are ───────────────────────────────────────────
  updateZone() {
    const p = this.player.pos;
    let z = 'hub', loc = null;
    for (let k = 0; !this.jailed && k < 8; k++) {
      const l = this.world.frames[k].toLocal(p);
      if (l.d > 0.05 && Math.abs(l.x) < 5.6) { z = k; loc = l; break; }
    }
    // the last door has been walked back out of: what is on the other side is not the hub
    if (z === 'hub' && !this.jailed && this.state.complete && !this.state.free) this.goJail();
    if (this.jailed) { z = 'jail'; loc = this.world.jail.frame.toLocal(this.player.pos); }
    this.loc = loc;
    if (z !== this.zone) this.changeZone(z);
    if (typeof z === 'number') {
      if (!this.inRoom && loc.d > COR_L + 0.4) this.enterRoom(z);
      else if (this.inRoom && loc.d < COR_L - 0.3) this.inRoom = false;
    }
  }

  changeZone(z) {
    const prev = this.zone;
    this.zone = z;
    this.ui.caption(null);                  // whatever was being said was said about the place you just left
    this.player.wade = 0;
    if (typeof prev === 'number') {
      this.world.rooms[prev].onLeave?.();
      this.inRoom = false;
      this.sound.stopSting(0.5);            // a page's sound does not follow you out of it
    }
    const inRoom = typeof z === 'number';
    $('exit-link').hidden = !inRoom;
    this.stage.classList.toggle('has-exit', inRoom);
    $('osd-ch').textContent = inRoom ? `CH 0${z + 1}` : z === 'jail' ? 'CH 09' : 'CH 00';
    if (z === 'hub') this.enterHub(prev);
    else if (inRoom) this.ui.setStatus(SECTIONS[z].label);
  }

  enterRoom(k) {
    this.inRoom = true;
    const sec = SECTIONS[k];
    const first = this.state.visit(sec.slug);
    if (first) { this.pendingReturn = true; this.world.refreshSign(k); this.ui.setProgress(this.state.count); }
    this.ui.card(sec);
    this.ui.setStatus(sec.meta);
    // the page's intro sting first, then the bed once it has finished — the order the pages used
    this.sound.setBed('room', 1.6, this.sound.sting(sec.slug));
    this.world.rooms[k].onEnter?.();
  }

  enterHub(prev) {
    const s = this.state;
    this.ui.setStatus('Ready.');
    this.sound.setBed('hub', 2);
    if (!this.pendingReturn) return;
    this.pendingReturn = false;
    const n = s.count;
    if (n === 4 && !this.fired.has('cursor')) {
      this.fired.add('cursor');
      this.later(1.0, () => {
        this.alert(MESSAGES[14], { progress: true });
        // "Your cursor moved before you did": the view drifts, by itself, onto what is standing across the room
        let kick = 1.4;
        if (this.watch?.opposite) {
          const p = this.player.pos, w = this.world.watcher.position;
          let turn = Math.atan2(-(w.x - p.x), -(w.z - p.z)) - this.player.yaw;
          turn = Math.atan2(Math.sin(turn), Math.cos(turn));
          kick = Math.max(-2.7, Math.min(2.7, turn * 3));       // the kick decays, and adds up to a third of itself
        }
        this.player.yawKick = REDUCED_MOTION ? 0 : kick;
      });
    } else {
      const pool = MESSAGES.filter((m, i) => i !== 0 && i !== 10 && i !== 14);
      this.later(0.9, () => this.alert(pool[Math.floor(Math.random() * pool.length)], { progress: true }));
    }
    if ((n === 2 || n === 5 || n === 7) && typeof prev === 'number') this.glimpse(prev);
    if (n === 4 && !this.fired.has('opposite')) { this.fired.add('opposite'); this.oppose(); }
    if (n === 6) this.blackout();
  }

  /** Something stands across the hub. It is gone if you look, or get close. */
  glimpse(fromDoor) {
    const w = this.world.watcher;
    const ad = this.world.frames[fromDoor].ad;
    w.position.set(-ad.x * 2.8 + ad.z * 2.6, 0, -ad.z * 2.8 - ad.x * 2.6);
    w.visible = true;
    this.watch = { t: 0, seen: 0 };
    this.sound.drone(2.4);
  }

  /**
   * After the fourth room it takes the far side of the wheel and keeps it: where you
   * stand at twelve o'clock it stands at six, at three it stands at nine, as near or as
   * far from the middle as you are. It stays until you leave the hub.
   */
  oppose() {
    this.world.watcher.visible = true;
    this.watch = { opposite: true, t: 0, lean: 0, side: 1 };
    this.sound.drone(2.4);
    this.updateWatch(0);
  }

  /** Could you see its head from where you are, or is the wheel in the way? (Seen from above.) */
  wheelHides(p, x, z) {
    const dx = x - p.x, dz = z - p.z;
    let t0 = 0, t1 = 1;
    for (const [o, d, h] of [[p.x, dx, WHEEL_SHADOW.x], [p.z, dz, WHEEL_SHADOW.z]]) {
      if (Math.abs(d) < 1e-6) { if (Math.abs(o) > h) return false; continue; }
      const a = (-h - o) / d, b = (h - o) / d;
      t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
      if (t0 > t1) return false;
    }
    return true;
  }

  updateOpposite(dt) {
    const w = this.world.watcher, st = this.watch, p = this.player.pos;
    if (this.zone !== 'hub') { w.visible = false; this.watch = null; return; }
    const r = Math.hypot(p.x, p.z);
    if (r < 0.2) return;
    const rc = Math.max(OPPOSITE.near, Math.min(OPPOSITE.far, r));
    const base = Math.atan2(-p.x, -p.z);                 // straight through the middle from you
    // The wheel sits exactly on that line. Where it would hide the thing, it leans out past
    // the rim, by as little as lets it keep its eyes on you, on whichever side is nearer.
    const need = (side) => {
      for (let a = 0; a <= 1.4; a += 0.035) {
        const ang = base + side * a;
        if (!this.wheelHides(p, Math.sin(ang) * rc, Math.cos(ang) * rc)) return a;
      }
      return 1.4;
    };
    let lean = need(st.side);
    const other = need(-st.side);
    if (other < lean - 0.2) { st.side = -st.side; lean = other; }      // it only changes sides when that is clearly shorter
    const want = st.side * lean;
    const step = dt > 0 ? Math.min(1, dt * 5) : 1;
    st.lean += (want - st.lean) * step;
    const ang = base + st.lean;
    w.position.set(Math.sin(ang) * rc, 0, Math.cos(ang) * rc);
    this.world.face(w, p);
  }

  updateWatch(dt) {
    const w = this.world.watcher, st = this.watch;
    st.t += dt;
    if (st.opposite) { this.updateOpposite(dt); return; }
    this.world.face(w, this.player.pos);
    const dist = Math.hypot(w.position.x - this.player.pos.x, w.position.z - this.player.pos.z);
    if (this.lookDot({ x: w.position.x, y: 1.5, z: w.position.z }) > 0.9) st.seen += dt;
    if (st.seen > 0.7 || dist < 4.2 || st.t > 9 || this.zone !== 'hub') {
      w.visible = false;
      this.watch = null;
      if (this.zone === 'hub') { this.fx.glitch(0.6, 0.3); this.sound.glitch(); }
    }
  }

  /** The hub lights fail for a few seconds. */
  blackout() {
    this.later(2.5, () => {
      if (this.zone !== 'hub') return;
      this.hubLight = 0.06; this.sound.thunk(); this.flicker = 3.2;
      this.later(3.4, () => { this.hubLight = 1; this.sound.click(); });
    });
  }

  // ── frame ───────────────────────────────────────────────────
  frame(now) {
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    if (this.gfx.resize()) {
      const a = this.gfx.aspect;
      this.camera.aspect = a;
      // 62° tall by default; on tall phones keep at least 66° across, and on very
      // wide ones no more than 100° across, so nothing fish-eyes
      const rad = Math.PI / 180, base = 62;
      const across = 2 * Math.atan(Math.tan((base / 2) * rad) * a) / rad;
      const want = Math.max(66, Math.min(100, across));
      this.camera.fov = want === across ? base : 2 * Math.atan(Math.tan((want / 2) * rad) / a) / rad;
      this.camera.updateProjectionMatrix();
    }
    this.t += dt;
    G.uTime.value = this.t % 600;
    if (this.started) this.update(dt);
    this.gfx.render(this.scene, this.camera);
  }

  update(dt) {
    const w = this.world, t = this.t;
    const live = !this.ui.open && !this.exiting;
    if (live) {
      this.player.update(dt);
      this.updateZone();
      if (typeof this.zone === 'number') w.rooms[this.zone].tick?.(dt, t, this.loc);
      if (this.grab) {
        // a held fader follows the pointer (or, with the mouse captured, the centre dot)
        const gr = this.grab;
        this.picker.aim(gr.locked ? 0 : gr.x, gr.locked ? 0 : gr.y);
        gr.hit.onDrag(this.picker.ray.ray);
      }
      if (this.watch) this.updateWatch(dt);
      this.hover();
      this.ambient(dt);
    }
    // the tape keeps its own time, whether or not a window is open over it
    if (this.jailed) w.jail.tick(dt, t, live);
    for (let i = this.timers.length - 1; i >= 0; i--) {
      if (this.timers[i].at <= t) { const [tm] = this.timers.splice(i, 1); tm.fn(); }
    }
    if (this.spin) this.updateSpin(dt);
    w.tick(dt, t);

    // light, fog and the flashlight ease toward whatever this place wants
    const hubL = w.hub.light;
    hubL.value += (this.hubLight - hubL.value) * Math.min(1, dt * 6);
    const fog = w.zoneOf(this.zone).fog;
    const k = Math.min(1, dt * 2.5);
    const fc = G.uFogColor.value;
    fc.r += (fog.color[0] - fc.r) * k; fc.g += (fog.color[1] - fc.g) * k; fc.b += (fog.color[2] - fc.b) * k;
    G.uFogNear.value += (fog.near - G.uFogNear.value) * k;
    G.uFogFar.value += (fog.far - G.uFogFar.value) * k;
    let flash = this.flashOn ? 1 : 0;
    if (this.flicker > 0) { this.flicker -= dt; flash *= Math.sin(t * 47) * Math.sin(t * 13) > 0.1 ? 1 : 0.15; }
    G.uFlash.value = flash;

    // tape damage
    const f = this.fxs, post = this.gfx.post;
    f.glitch = Math.max(0, f.glitch - f.rate * dt);
    f.static = Math.max(0, f.static - f.staticRate * dt);
    f.flash = Math.max(0, f.flash - dt * 3.5);
    f.fade = Math.min(1, f.fade + dt * 0.8);
    const wear = this.state.finale ? 0.05 : this.state.count * 0.006;   // the tape degrades as you go
    post.uGlitch.value = Math.min(1, f.glitch + wear);
    post.uStatic.value = f.static * f.static;
    post.uFade.value = f.fade * (1 + f.flash * 3);

    w.renderFeeds(this.gfx.renderer, dt);
    if (Math.floor(t) !== Math.floor(t - dt)) this.clock();
  }

  /** Small unprompted disturbances, so the place never feels safe to stand in. */
  ambient(dt) {
    this.ambientT -= dt;
    if (this.ambientT > 0) return;
    this.ambientT = 16 + Math.random() * 22;
    if (this.state.count === 0 || this.state.finale) return;
    const r = Math.random();
    if (r < 0.45) this.fx.glitch(0.25 + this.state.count * 0.04, 0.25);
    else if (r < 0.75 && this.zone === 'hub') { this.hubLight = 0.3; this.later(0.18, () => { this.hubLight = 1; }); }
    else this.flicker = 0.6;
  }

  /** What is under the cursor (or the centre dot): show it like a browser status bar would. */
  hover() {
    const p = this.player;
    const centre = p.locked || p.touchMode || !p.cursor.inside;
    const hit = this.picker.pick(centre ? 0 : p.cursor.x, centre ? 0 : p.cursor.y, this.zone);
    const key = hit ? (hit.quiet ? '\u0000' : '') + hit.label : null;
    if (hit === this.hot && key === this.hotLabel) return;
    this.hot = hit;
    this.hotLabel = key;
    this.stage.classList.toggle('is-link', !!hit);
    if (!hit) {
      this.ui.setPrompt(null);
      this.ui.setHoverStatus(null);
      return;
    }
    const verb = hit.verb === 'CLICK' && p.touchMode ? 'TAP' : hit.verb;      // nobody clicks a phone
    // a thing being played or typed on keeps its label out of the way
    this.ui.setPrompt(hit.quiet ? null : hit.label, hit.url ? this.state.isLinkVisited(hit.url) : false, hit.url ? '' : verb);
    let shown = `${verb}: ${hit.label}`;
    if (hit.url) { try { shown = new URL(hit.url, location.href).href; } catch (e) { shown = hit.url; } }
    this.ui.setHoverStatus(shown);
  }

  /** Camcorder date stamp: today's date and time, in 1998. */
  clock() {
    const d = new Date();
    const mon = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][d.getMonth()];
    $('osd-date').textContent = `${mon}. ${String(d.getDate()).padStart(2, '0')} 1998`;
    const h = d.getHours();
    $('osd-time').textContent = `${h < 12 ? 'AM' : 'PM'} ${String(h % 12 || 12).padStart(2, ' ')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
  }
}

/** No WebGL: the links still have to be reachable. */
function fallback(err) {
  console.error(err);
  const box = $('plain-index');
  const stub = { state: new State(), sfx: { click() {}, glitch() {} }, fx: { glitch() {} }, player: { unlock() {} }, setModal() {} };
  const ui = new UI(stub);
  const h = document.createElement('h1'); h.textContent = 'MATTHEW HARDER — PORTFOLIO.EXE';
  const p = document.createElement('p'); p.textContent = 'This browser could not start the game (WebGL is unavailable). The links, without the walk:';
  box.append(h, p, ui.indexList());
  box.hidden = false;
  $('enter-overlay')?.remove();
}

async function boot() {
  try {
    // the tape font has to be ready before any sign is drawn with it
    await Promise.race([document.fonts.load('24px VT323'), new Promise((r) => setTimeout(r, 1500))]);
  } catch (e) { /* draw with the fallback face */ }
  await probe();
  // A hosted preview can hand back the state it held before a reload.
  const hot = window.claude?.hot;
  const start = (saved) => {
    try {
      const game = (window.__game = new Game(saved));
      hot?.snapshot?.(() => game.state.toJSON());
    } catch (err) {
      fallback(err);
    }
  };
  if (hot?.ready) hot.ready(start); else start(hot?.data ?? null);
}
boot();
