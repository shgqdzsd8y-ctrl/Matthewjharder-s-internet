// net.js — one question, asked once before anything loads: can this page read its
// own files with fetch()? Web Audio routing, WebGL textures and video textures all
// need the answer. On a normal static host it is always yes. Inside a sandboxed
// preview frame the page's files can count as another origin, and then media has
// to be requested with CORS — or, if that is refused too, played the plain way.
import { AUDIO } from './data.js';

export const net = { readable: false, firstSting: null };

export async function probe() {
  try {
    const res = await Promise.race([
      fetch(AUDIO.sting('index')),
      new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 5000)),
    ]);
    if (!res.ok) return;
    net.firstSting = await res.arrayBuffer();
    net.readable = true;
  } catch (e) { /* stay in the plain-playback fallback */ }
}

/** Mark an <img>, <audio> or <video> so its pixels and samples stay readable. */
export function readable(el) {
  if (net.readable) el.crossOrigin = 'anonymous';
  return el;
}

/** Whether script may run inside a hosted preview that blocks downloads and embeds. */
export const IN_PREVIEW = typeof self !== 'undefined' && !!self.claude;
