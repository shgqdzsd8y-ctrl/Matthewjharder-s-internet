// state.js — progress for this browser session (sessionStorage, like the original
// site): which doors the wheel has opened, which sections were visited, which links
// were followed, whether the ending has played, whether the water was accepted in the
// Running room, and whether that got you let out afterwards.
import { SECTIONS } from './data.js';

const KEY = 'portfolio_game_v1';

export class State {
  /** `saved` is an earlier toJSON(), if the host kept one; otherwise sessionStorage is read. */
  constructor(saved) {
    this.opened = 0;              // doors opened so far, always in wheel order
    this.visited = new Set();     // section slugs
    this.links = new Set();       // urls followed
    this.finale = false;
    this.water = false;           // the shadow's water was taken
    this.free = false;            // ...and it came back for you
    this.watchers = new Map();
    if (saved && typeof saved === 'object' && 'opened' in saved) this.apply(saved);
    else this.load();
  }

  apply(o) {
    this.opened = Math.max(0, Math.min(SECTIONS.length, o.opened | 0));
    this.visited = new Set((Array.isArray(o.visited) ? o.visited : []).filter((s) => SECTIONS.some((x) => x.slug === s)));
    this.links = new Set(Array.isArray(o.links) ? o.links : []);
    this.finale = !!o.finale;
    this.water = !!o.water;
    this.free = !!o.free;
  }

  load() {
    try {
      const o = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      if (o) this.apply(o);
    } catch (e) { /* private mode, or nothing saved */ }
  }

  toJSON() {
    return {
      opened: this.opened, visited: [...this.visited], links: [...this.links],
      finale: this.finale, water: this.water, free: this.free,
    };
  }

  save() {
    try { sessionStorage.setItem(KEY, JSON.stringify(this.toJSON())); } catch (e) { /* private mode / quota */ }
  }

  reset() {
    try { sessionStorage.removeItem(KEY); } catch (e) { /* ignore */ }
  }

  get count() { return this.visited.size; }
  get complete() { return this.visited.size === SECTIONS.length; }

  /** Returns true the first time a section is visited. */
  visit(slug) {
    if (this.visited.has(slug)) return false;
    this.visited.add(slug);
    this.save();
    return true;
  }

  isLinkVisited(url) { return this.links.has(url); }

  visitLink(url) {
    if (this.links.has(url)) return;
    this.links.add(url);
    this.save();
    for (const fn of this.watchers.get(url) || []) fn(true);
  }

  /** Call fn(visited) now if already visited, and again when the link is followed. */
  watchLink(url, fn) {
    if (!this.watchers.has(url)) this.watchers.set(url, []);
    this.watchers.get(url).push(fn);
    if (this.links.has(url)) fn(true);
  }
}
