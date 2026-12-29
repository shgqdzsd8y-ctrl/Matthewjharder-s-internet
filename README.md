# Matthewjharder-s-internet

**PORTFOLIO.EXE** — the portfolio, as a first-person PS1-style analog-horror game that runs in the browser.

You stand in an octagonal room with a roulette wheel. Each spin opens the next of eight doors, in the same fixed order the old site used (AV → Videography → Photography → Apps → Der Danische → Music → Writing → Running). Behind every door is a room holding that section's content. Anything blue and underlined is a link: click it and a Win98 window opens with the real `<a href>`.

## Run it

It is a static site with no build step. Serve the repository root with anything:

```sh
npx serve .          # or: python3 -m http.server
```

Opening `index.html` straight from disk will not work, because browsers refuse ES modules over `file://`.

## Deploy it

Point Cloudflare Pages (or any static host) at the repository root. No build command, output directory `/`.

## Controls

| | Desktop | Phone |
|---|---|---|
| Walk | `W` `A` `S` `D` / arrows (`Shift` runs) | left thumb (push to the edge to run) |
| Look | mouse — click the view to capture it, `Esc` releases | right thumb |
| Click a link | click, or `E` | tap it |
| Back to the wheel | `Q`, or the "get me outta here" link | the "get me outta here" link |
| Flashlight / sound | `F` / `M` | View menu |

**File → Index** lists every link without the walk. It is also what shows if WebGL is unavailable or JavaScript is off.

## Layout

```
index.html          window chrome, HUD, enter dialog, no-JS fallback
css/game.css        Win98 chrome, tape on-screen display, windows
js/data.js          all site copy, links and media paths — edit content here
js/essay.js         the Writing section's essay
js/main.js          game loop and the director (wheel, doors, alerts, ending)
js/world.js         the hub, the wheel, doors and corridors
js/rooms.js         one builder per section
js/build.js         geometry kit: quads and boxes with baked vertex lighting
js/gfx.js           PS1 material (vertex snap, affine warp) and the VHS pass
js/textures.js      procedural textures and text signs drawn on canvas
js/player.js        movement, collision, mouse / keyboard / touch
js/audio.js         Web Audio bus, beds, stings, synthesized effects
js/ui.js            the Win98 windows that hold the real links
js/state.js         session progress (sessionStorage)
js/net.js           start-up check for sandboxed hosts
js/vendor/          three.js r170 (MIT)
fonts/              VT323 (SIL OFL 1.1)
images/ media/      the site's own photos, audio and video; `images/thumbs` and
                    `images/web` are downsized copies made for the game
```

To change what a room says or links to, edit `js/data.js`. To change what a room looks like, edit its builder in `js/rooms.js`.

Progress lasts for the browser session, as on the original site. **File → Rewind tape** starts over.
