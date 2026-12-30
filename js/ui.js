// ui.js — everything that is HTML rather than world: the Win98 windows that open
// when something is clicked, alerts, menus, and the status bar. Every outbound
// link is a real <a href>, so it works with long-press, middle-click and screen readers.
import { SECTIONS, FINALE, EXIT, SITE_TITLE, AUDIO } from './data.js';
import { ESSAY_HTML } from './essay.js';
import { PAPER_HTML } from './paper.js';
import { IN_PREVIEW, net, readable } from './net.js';

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k);
  return e;
}

export class UI {
  constructor(game) {
    this.game = game;
    this.root = document.getElementById('modal-root');
    this.alertsEl = document.getElementById('alerts');
    this.statusEl = document.getElementById('status-text');
    this.progressEl = document.getElementById('status-progress');
    this.promptEl = document.getElementById('prompt');
    this.captionEl = document.getElementById('caption');
    this.cardEl = document.getElementById('osd-card');
    this.stack = [];
    this.bindMenus();
    this.bindTitleBar();
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.stack.length) { e.preventDefault(); this.closeTop(); }
    });
  }

  get open() { return this.stack.length > 0; }

  // ── status bar, prompt, cards ───────────────────────────────
  /** The status bar shows what is under the cursor, like a browser, and otherwise where you are. */
  setStatus(text) { this.statusBase = text; this.paintStatus(); }
  setHoverStatus(text) { this.statusHover = text; this.paintStatus(); }
  paintStatus() {
    const text = this.statusHover || this.statusBase || '';
    if (this.statusEl.textContent !== text) this.statusEl.textContent = text;
  }
  setProgress(n) { this.progressEl.textContent = `${n}/${SECTIONS.length} completed`; }

  /** What is under the dot: a link's name, underlined; anything else with what a click does to it. */
  setPrompt(text, visited = false, verb = '') {
    if (!text) { this.promptEl.classList.remove('is-on'); return; }
    const key = `${verb}|${text}`;
    if (this.promptKey !== key) {
      this.promptKey = key;
      this.promptEl.replaceChildren(...(verb ? [el('b', { text: verb }), ' '] : []), el('u', { text }));
    }
    this.promptEl.classList.add('is-on');
    this.promptEl.classList.toggle('is-visited', visited);
  }

  /**
   * A line for the player, burned into the picture where it cannot be missed. `hint` is a
   * second, smaller line saying what to do about it. `hold` is seconds on screen; 0 keeps
   * it up until it is replaced or taken down with caption(null).
   */
  caption(text, { hint = '', hold = 4.5 } = {}) {
    clearTimeout(this.captionTimer);
    this.captionKey = text || null;
    if (!text) { this.captionEl.classList.remove('is-on'); return; }
    this.captionEl.firstElementChild.textContent = text;
    this.captionEl.lastElementChild.textContent = hint;
    this.captionEl.classList.add('is-on');
    if (hold > 0) this.captionTimer = setTimeout(() => this.caption(null), hold * 1000);
  }
  /** Take a caption down, but only if it is still the one that was put up. */
  uncaption(text) { if (this.captionKey === text) this.caption(null); }
  /** Something the game has to say: on the picture, and in the status bar as well. */
  note(text, opts) { this.setStatus(text); this.caption(text, opts); }

  /** Section title burned into the tape for a few seconds. */
  card(sec) {
    this.cardEl.replaceChildren(
      el('b', { text: sec.label.toUpperCase() }),
      ...sec.lines.map((l) => el('span', { text: l })),
      el('i', { text: sec.meta }),
    );
    this.cardEl.classList.add('is-on');
    clearTimeout(this.cardTimer);
    this.cardTimer = setTimeout(() => this.cardEl.classList.remove('is-on'), 4200);
  }

  // ── alerts ──────────────────────────────────────────────────
  /** A SYSTEM_ALERT.EXE box that does not stop the game. */
  alert(text, { progress = false, hold = 5200 } = {}) {
    const box = el('div', { class: 'dialog alert', role: 'alert' },
      el('div', { class: 'dialog-titlebar' },
        el('span', { class: 'dialog-titlebar-icon', text: '⚠', 'aria-hidden': 'true' }),
        el('span', { class: 'dialog-titlebar-text', text: 'SYSTEM_ALERT.EXE' })),
      el('div', { class: 'alert-body' },
        el('span', { class: 'alert-icon', text: '⚠', 'aria-hidden': 'true' }),
        el('div', {},
          el('p', { class: 'alert-msg', text }),
          progress ? el('p', { class: 'alert-progress', text: `${this.game.state.count}/${SECTIONS.length} completed` }) : null)),
    );
    const gone = () => { box.classList.add('is-leaving'); setTimeout(() => box.remove(), 420); };
    box.addEventListener('click', gone);
    while (this.alertsEl.children.length > 1) this.alertsEl.firstChild.remove();
    this.cardEl.classList.remove('is-on');
    this.alertsEl.append(box);
    setTimeout(gone, hold);
    this.game.sfx.click();
  }

  // ── windows ─────────────────────────────────────────────────
  window({ title, body, footer = [], status = '', wide = false, tall = false, onClose, focus }) {
    const close = () => this.close(win);
    const backdrop = el('div', { class: 'modal-backdrop' });
    const box = el('div', { class: `dialog modal${wide ? ' modal--wide' : ''}${tall ? ' modal--tall' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      el('div', { class: 'dialog-titlebar' },
        el('span', { class: 'dialog-titlebar-text', text: title }),
        el('div', { class: 'title-bar-controls' },
          el('button', { type: 'button', class: 'title-bar-btn', 'aria-label': 'Close', text: '✕', onclick: close }))),
      el('div', { class: 'modal-body' }, body),
      footer.length ? el('div', { class: 'modal-footer' }, footer) : null,
      status ? el('div', { class: 'modal-status', text: status }) : null,
    );
    backdrop.append(box);
    backdrop.addEventListener('pointerdown', (e) => { if (e.target === backdrop) close(); });
    const win = { backdrop, box, onClose, close, statusEl: box.querySelector('.modal-status') };
    this.root.append(backdrop);
    this.stack.push(win);
    this.game.setModal(true);
    const target = focus || box.querySelector('.big-link, .modal-footer .win98-btn, .title-bar-btn');
    if (target) setTimeout(() => target.focus({ preventScroll: true }), 30);
    return win;
  }

  close(win) {
    const i = this.stack.indexOf(win);
    if (i < 0) return;
    this.stack.splice(i, 1);
    // stop anything still playing inside
    win.box.querySelectorAll('video, audio').forEach((m) => {
      try { m.pause(); m.removeAttribute('src'); m.load(); } catch (e) { /* ignore */ }
    });
    win.box.querySelectorAll('iframe').forEach((f) => f.remove());
    win.backdrop.remove();
    if (!this.stack.length) this.game.setModal(false);
    win.onClose?.();
  }

  closeTop() { if (this.stack.length) this.close(this.stack[this.stack.length - 1]); }

  closeBtn(label = 'Close') {
    return el('button', { type: 'button', class: 'win98-btn', text: label, onclick: () => this.closeTop() });
  }

  /** A real outbound link. Marks itself (and its sign in the world) visited when followed. */
  link(url, text, cls = 'big-link', extra = {}) {
    const st = this.game.state;
    const a = el('a', {
      class: `${cls}${st.isLinkVisited(url) ? ' is-visited' : ''}`,
      href: url, text, ...(extra.download ? { download: true } : { target: '_blank', rel: 'noopener noreferrer' }),
    });
    const mark = () => { st.visitLink(url); a.classList.add('is-visited'); };
    a.addEventListener('click', mark);
    a.addEventListener('auxclick', mark);
    return a;
  }

  header(sec) {
    return [
      ...sec.lines.map((l) => el('p', { class: 'kicker', text: l })),
    ];
  }

  // ── content windows ─────────────────────────────────────────
  openImage(list, index, { onClose } = {}) {
    let i = index;
    const img = el('img', { alt: '' });
    const cap = el('p', { class: 'kicker' });
    const orig = el('a', { class: 'plain-link', target: '_blank', rel: 'noopener noreferrer', text: 'Open original ↗' });
    const view = el('div', { class: 'sunken viewer' }, img);
    const show = () => {
      const p = list[i];
      img.src = p.src; img.alt = p.alt || p.caption;
      cap.textContent = `${p.caption}  (${i + 1}/${list.length})`;
      orig.href = p.full || p.src;
      win.statusEl.textContent = p.alt || p.caption;
    };
    const step = (d) => { i = (i + d + list.length) % list.length; show(); };
    const win = this.window({
      title: 'IMAGE_VIEWER.EXE', wide: true, status: ' ', onClose,
      body: [view, cap, orig],
      footer: [
        list.length > 1 ? el('button', { type: 'button', class: 'win98-btn', text: '◀ Prev', onclick: () => step(-1) }) : null,
        list.length > 1 ? el('button', { type: 'button', class: 'win98-btn', text: 'Next ▶', onclick: () => step(1) }) : null,
        this.closeBtn(),
      ],
    });
    win.box.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1);
    });
    show();
  }

  openVideo(list, index) {
    let i = index;
    const video = readable(el('video', { controls: true, playsinline: true, preload: 'metadata' }));
    // the level the running page played its clips at, through the bus so phones obey it too
    this.game.sound.route(video, AUDIO.clipGain);
    const cap = el('p', { class: 'kicker' });
    const show = (play) => {
      const c = list[i];
      video.src = c.src; video.poster = c.thumb || '';
      cap.textContent = `${c.title}  (${i + 1}/${list.length})`;
      this.game.state.visitLink(c.src);
      if (play) { const p = video.play(); if (p && p.catch) p.catch(() => {}); }
    };
    const step = (d) => { i = (i + d + list.length) % list.length; show(true); };
    this.game.sound.setDuck(true);
    this.window({
      title: 'MEDIA_PLAYER.EXE', wide: true,
      onClose: () => this.game.sound.setDuck(this.game.music.playing >= 0),
      body: [el('div', { class: 'sunken viewer' }, video), cap],
      footer: [
        el('button', { type: 'button', class: 'win98-btn', text: '◀ Prev', onclick: () => step(-1) }),
        el('button', { type: 'button', class: 'win98-btn', text: 'Next ▶', onclick: () => step(1) }),
        this.closeBtn(),
      ],
    });
    show(true);
  }

  /** Videography / Apps: the link, with the embedded preview behind a button. */
  openSite(sec) {
    const s = sec.site;
    const frame = el('div', { class: 'sunken viewer viewer--frame' });
    const note = el('p', { class: 'meta', hidden: true, text: 'If the preview stays blank, that host does not allow embedding — use the link.' });
    const load = el('button', {
      type: 'button', class: 'win98-btn', text: 'Load preview',
      onclick: () => {
        frame.replaceChildren(el('iframe', { src: s.url, title: s.frameTitle, loading: 'lazy', referrerpolicy: 'strict-origin-when-cross-origin', allowfullscreen: true }));
        note.hidden = false; load.disabled = true;
      },
    });
    this.window({
      title: `${sec.label.toUpperCase()} — ${s.host}`, wide: true, status: s.url,
      body: [...this.header(sec), this.link(s.url, `${s.linkText} ↗`), el('p', { class: 'url', text: s.url }), frame, note,
        el('p', { class: 'meta', text: sec.meta })],
      footer: [load, this.closeBtn()],
    });
  }

  /** Der Danische: the video, embedded on request, plus the link. */
  openEmbed(sec) {
    const v = sec.video;
    const frame = el('div', { class: 'sunken viewer viewer--frame' });
    const note = el('p', { class: 'meta', hidden: true, text: 'If the player stays blank, embedding is blocked here — use the link.' });
    const load = el('button', {
      type: 'button', class: 'win98-btn', text: '▶ Play here',
      onclick: () => {
        note.hidden = false;
        frame.replaceChildren(el('iframe', {
          src: v.embed, title: v.frameTitle, referrerpolicy: 'strict-origin-when-cross-origin', allowfullscreen: true,
          allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share',
        }));
        load.disabled = true; this.game.state.visitLink(v.url); this.game.sound.setDuck(true);
      },
    });
    this.window({
      title: `${sec.label.toUpperCase()} — ACCESS LOGGED`, wide: true, status: v.url,
      onClose: () => this.game.sound.setDuck(this.game.music.playing >= 0),
      body: [...this.header(sec), this.link(v.url, `${v.linkText} ↗`), el('p', { class: 'url', text: v.url }), frame, note,
        el('p', { class: 'meta', text: sec.meta })],
      footer: [load, this.closeBtn()],
    });
  }

  openRaw(sec) {
    const r = sec.raw;
    this.window({
      title: 'photo-04.nef', status: r.href,
      body: [
        el('div', { class: 'sunken viewer' }, el('img', { src: r.thumb, alt: 'Embedded preview of the RAW negative', style: 'width:100%;image-rendering:pixelated' })),
        el('p', { text: r.note }),
        IN_PREVIEW
          ? el('p', { class: 'meta', text: `${r.linkText} — downloads are switched off in this preview; the link works on the published site.` })
          : this.link(r.href, r.linkText, 'big-link', { download: true }),
        el('p', { class: 'meta', text: sec.meta }),
      ],
      footer: [this.closeBtn()],
    });
  }

  openEssay(sec, { onClose } = {}) {
    const paper = el('article', { class: 'paper', html: ESSAY_HTML, tabindex: '0' });
    this.window({
      title: 'WRITING — text logs', wide: true, tall: true, status: sec.meta, onClose, focus: paper,
      body: [el('p', { class: 'kicker', text: sec.lines[0] }), paper],
      footer: [this.closeBtn()],
    });
  }

  /** The long paper. Its notes link both ways inside the window. */
  openPaper(sec, { onClose } = {}) {
    const p = sec.paper;
    const paper = el('article', { class: 'paper paper--ms', html: PAPER_HTML, tabindex: '0' });
    const jump = el('select', { class: 'win98-select', 'aria-label': 'Jump to a section' }, el('option', { value: '', text: 'Jump to…' }),
      [...paper.querySelectorAll('h2')].map((h) => el('option', { value: h.id, text: h.textContent })));
    const show = (id, where = 0) => {
      const t = id && paper.querySelector(`[id="${id}"]`);
      if (!t) return null;
      const box = paper.getBoundingClientRect(), r = t.getBoundingClientRect();
      paper.scrollTop += r.top - box.top - 12 - (box.height - r.height) * where;
      return t;
    };
    jump.addEventListener('change', () => { show(jump.value); jump.value = ''; paper.focus({ preventScroll: true }); });
    // a note and its way back move inside the window; they are not addresses of the page
    paper.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      e.preventDefault();
      const t = show(a.getAttribute('href').slice(1), 0.3);
      if (!t) return;
      const mark = t.closest('li') || t;
      mark.classList.remove('is-target'); void mark.offsetWidth; mark.classList.add('is-target');
    });
    this.window({
      title: 'WRITING — text logs', wide: true, tall: true, status: sec.meta, onClose, focus: paper,
      body: [el('p', { class: 'kicker', text: sec.lines[0] }), paper],
      // the preview cannot open a file of its own in a new tab; a normal host can
      footer: [jump, IN_PREVIEW ? null : this.link(p.pdf, 'PDF ↗', 'win98-btn'), this.closeBtn()],
    });
  }

  /** The ending's way out. */
  openFinaleLink() {
    this.window({
      title: 'SYSTEM_ALERT.EXE', status: FINALE.url,
      body: [el('p', { text: FINALE.text }), this.link(FINALE.url, `${FINALE.linkText} ↗`), el('p', { class: 'url', text: FINALE.url })],
      footer: [this.closeBtn('Stay')],
    });
  }

  confirm(title, text, yes, onYes) {
    this.window({
      title, body: [el('p', { text })],
      footer: [
        el('button', { type: 'button', class: 'win98-btn', text: yes, onclick: () => { this.closeTop(); onYes(); } }),
        this.closeBtn('Cancel'),
      ],
    });
  }

  /** Every link in the building, without the walk. Also the no-WebGL fallback. */
  indexList() {
    const item = (sec, links) => el('li', {}, el('b', { text: `${String(sec.index + 1).padStart(2, '0')} — ${sec.label}` }),
      el('span', { class: 'kicker', text: sec.lines.join(' ') }), el('ul', {}, links.map((a) => el('li', {}, a))));
    return el('ul', { class: 'index-list' }, SECTIONS.map((sec) => {
      const L = [];
      if (sec.site) L.push(this.link(sec.site.url, `${sec.site.host} ↗`, 'plain-link'));
      if (sec.video) L.push(this.link(sec.video.url, `${sec.video.linkText} ↗`, 'plain-link'));
      for (const p of sec.photos || []) L.push(this.link(p.full || p.src, p.caption, 'plain-link'));
      if (sec.raw && !IN_PREVIEW) L.push(this.link(sec.raw.href, sec.raw.linkText, 'plain-link', { download: true }));
      for (const t of sec.tracks || []) L.push(this.link(t.src, `${t.title} (mp3)`, 'plain-link'));
      for (const c of sec.clips || []) L.push(this.link(c.src, `${c.title} (mp4)`, 'plain-link'));
      if (sec.essay) {
        L.push(el('a', { class: 'plain-link', href: '#writing', text: `${sec.essay.title}: ${sec.essay.subtitle}`,
          onclick: (e) => { e.preventDefault(); this.openEssay(sec); } }));
      }
      if (sec.paper) {
        L.push(el('a', { class: 'plain-link', href: '#writing', text: `${sec.paper.title}, ${sec.paper.subtitle}`,
          onclick: (e) => { e.preventDefault(); this.openPaper(sec); } }));
        if (!IN_PREVIEW) L.push(this.link(sec.paper.pdf, `${sec.paper.title} (pdf)`, 'plain-link'));
      }
      return item(sec, L);
    }));
  }

  openIndex() {
    this.window({
      title: 'INDEX — every link in the building', wide: true, tall: true,
      body: [el('p', { class: 'kicker', text: '[ for anyone who would rather not walk ]' }), this.indexList()],
      footer: [this.closeBtn()],
    });
  }

  openControls() {
    const rows = this.game.player.touchMode
      ? [['Left thumb', 'walk (push to the edge to run)'], ['Right thumb', 'look around'], ['Tap', 'click what you are looking at'],
         ['get me outta here', 'the link at the top of the screen takes you back to the wheel']]
      : [['W A S D / arrows', 'walk and turn'], ['Mouse', 'look (click the view to capture the mouse, Esc to release it)'],
         ['Shift', 'run'], ['Click / E', 'click what you are looking at'], ['Q', EXIT.text], ['F', 'flashlight'], ['M', 'sound on / off']];
    this.window({
      title: 'Controls',
      body: [el('dl', { class: 'keys' }, rows.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })])),
        el('p', { class: 'meta', text: 'Spin the wheel. Each spin opens the next door. Blue things are links.' })],
      footer: [this.closeBtn('OK')],
    });
  }

  openAbout() {
    this.window({
      title: 'About PORTFOLIO.EXE',
      body: [el('p', { text: SITE_TITLE }),
        el('p', { text: 'Eight sections behind eight doors. The wheel decides the order. Everything on the walls is real.' }),
        el('p', { class: 'meta', text: 'Built with three.js (MIT). On-screen display set in VT323 (SIL OFL 1.1).' }),
        // one line to read back if something sounds or looks wrong on a particular device
        el('p', { class: 'meta', text: `Diagnostics: media ${net.readable ? 'readable, mixed through the audio bus' : 'not readable, plain playback'}; `
          + `${this.game.sound.stings.size} stings loaded; input ${this.game.player.touchMode ? 'touch' : this.game.player.canLock ? 'mouse' : 'mouse (no capture)'}.` })],
      footer: [this.closeBtn('OK')],
    });
  }

  // ── menus ───────────────────────────────────────────────────
  bindMenus() {
    const menus = [...document.querySelectorAll('.menu')];
    const closeAll = () => menus.forEach((m) => {
      m.querySelector('.menu-list').hidden = true;
      m.querySelector('.menu-item').setAttribute('aria-expanded', 'false');
    });
    this.closeMenus = closeAll;
    menus.forEach((m) => {
      const btn = m.querySelector('.menu-item'), list = m.querySelector('.menu-list');
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const was = !list.hidden;
        closeAll();
        if (!was) { list.hidden = false; btn.setAttribute('aria-expanded', 'true'); this.game.player.unlock(); }
      });
      list.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        closeAll();
        this.game.menu(b.dataset.act, b);
      });
    });
    document.addEventListener('click', closeAll);
    addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });
  }

  // ── the title-bar buttons keep their old tricks ─────────────
  bindTitleBar() {
    document.querySelector('#app > .title-bar').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tb]');
      if (!b) return;
      const act = b.dataset.tb;
      this.game.sfx.glitch();
      if (act === 'min') {
        document.documentElement.classList.add('tb-chromatic-tear-on');
        setTimeout(() => document.documentElement.classList.remove('tb-chromatic-tear-on'), 1000);
        this.game.fx.glitch(0.8, 0.9);
      } else if (act === 'max') this.bsod();
      else { this.game.fx.glitch(1, 0.6); this.alert('Close this. While you still can.'); }
    });
    // an occasional twitch in the title, as before
    const title = document.getElementById('title-text');
    const twitch = () => {
      title.classList.add('glitching');
      setTimeout(() => title.classList.remove('glitching'), 80 + Math.random() * 140);
      setTimeout(twitch, 10000 + Math.random() * 20000);
    };
    setTimeout(twitch, 12000);
  }

  bsod() {
    let b = document.getElementById('tb-fake-bsod');
    if (!b) {
      const chant = el('div', { class: 'tb-fake-bsod__chant', 'aria-hidden': 'true' },
        Array.from({ length: 96 }, () => el('p', { text: "Oh boy, you've really done it now!" })));
      const meta = el('div', { class: 'tb-fake-bsod__meta' },
        ['An exception 0E has occurred at 0028:C0011E36 in VXD_PORTFOLIO(01) + 00010E36.',
          'The current application will be terminated.',
          '* Press any key to terminate the current application.',
          '* Press CTRL+ALT+DEL again to restart your computer. You will',
          '  lose any unsaved information in all applications.'].map((t) => el('p', { class: 'tb-fake-bsod__line', text: t })),
        el('p', { class: 'tb-fake-bsod__prompt', text: 'Press any key to continue _' }));
      const guru = el('div', { class: 'tb-fake-bsod__guru', 'aria-hidden': 'true' },
        el('p', { text: 'Software Failure. Press left mouse button to continue.' }),
        el('p', { class: 'tb-fake-bsod__guru-code', text: 'GURU MEDITATION #00000004.484C4544' }));
      b = el('div', { id: 'tb-fake-bsod', role: 'alert' }, el('div', { class: 'tb-fake-bsod__win' }, chant, meta), guru);
      document.body.append(b);
    }
    if (b.classList.contains('is-visible')) return;
    b.classList.add('is-visible');
    const hide = () => { b.classList.remove('is-visible'); removeEventListener('keydown', hide); clearTimeout(t); };
    const t = setTimeout(hide, 5400);
    addEventListener('keydown', hide, { once: true });
    b.addEventListener('click', hide, { once: true });
  }
}
