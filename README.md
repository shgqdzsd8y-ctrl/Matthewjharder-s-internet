# Matthewjharder-s-internet

**PORTFOLIO.EXE** — the portfolio, as a first-person PS1-style analog-horror game that runs in the browser.

You stand in an octagonal room with a roulette wheel. Each spin opens the next of eight doors, in the same fixed order the old site used (AV → Videography → Photography → Apps → Der Danische → Music → Writing → Running). Behind every door is a room holding that section's content. Anything blue and underlined is a link: click it and a Win98 window opens with the real `<a href>`.

Once all eight rooms have been visited, going back to the wheel puts you in a cell instead. The ending tape plays there, the purple guest from it stands in the corridor as a flat sprite that always faces you, and the gate shuts when the tape says so. The "Unless..." link is on a note on the bars. Tap the guest to play the tape again.

The front-of-house desk in the AV room works: eight channels and a main fader. Drag a fader cap (or tap its slot) and tap `MUTE`. Six channels are a small synthesized loop, `ROOM` is the room's own sound, and channel 8 is not labelled.

The Writing room holds two pieces: the essay behind the mirror, and the paper *El Elyon / Yahweh / Logos* on the lectern to its right, with its notes linked both ways and the original PDF one click away.

You have a body, though you only ever see it in the Writing room's mirror and in the print the darkroom takes of you: a thin, bone-pale figure, close to a stick drawing, whose eyes are open all the way round the iris and look straight ahead. The mirror is a true reflection, so it stands where you stand and walks when you walk.

Coming back from the fourth room, the dark figure takes the far side of the wheel and keeps it: where you are at twelve o'clock it is at six, at three it is at nine. The wheel sits exactly on that line, so where it would hide the figure, the figure leans out past the rim just far enough to keep its eyes on you. It stays until you leave the hub.

The Videography room's screen runs a film on a loop (`media/videography/reel.mp4`) for as long as you are in the room. You hear it only between the seats and the screen. The link to matthewjharder.com is a card on the wall to the left of the screen.

In the darkroom, look at the prints and then turn to leave: the sitter from the second print is standing in front of you with his hands up, and behind him the dark figure has a camera raised. The flash goes off, they are gone, and the picture it took of you develops in the last tray.

Der Danische is full of geese, wall to wall, about a hundred and eighty of them. They give way only as far as they must, so you wade: walking speed drops to under a third. They close up again behind you, every head follows you, and they go quiet if you stand still.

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
| Move a fader | hold the cap and move | hold the cap and drag |
| Back to the wheel | `Q`, or the "get me outta here" link | the "get me outta here" link |
| Flashlight / sound | `F` / `M` | View menu |

**File → Index** lists every link without the walk. It is also what shows if WebGL is unavailable or JavaScript is off.

## Layout

```
index.html          window chrome, HUD, enter dialog, no-JS fallback
css/game.css        Win98 chrome, tape on-screen display, windows
js/data.js          all site copy, links and media paths — edit content here
js/essay.js         the Writing section's essay
js/paper.js         the Writing section's paper, generated from its PDF
js/main.js          game loop and the director (wheel, doors, alerts, ending)
js/world.js         the hub, the wheel, doors and corridors
js/rooms.js         one builder per section
js/jail.js          the ending: the cell block, the guest, the tape that drives it
js/geese.js         the flock in Der Danische: one goose drawn many times, and how they behave
js/reel.js          the looping film on the Videography room's screen
js/body.js          the player's own figure, seen only in the mirror and in the darkroom print
js/desk.js          the mixing desk as an object: panel, meters, what a click lands on
js/mixer.js         the mixing desk as sound: channels, faders, the loop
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
                    `images/web` are downsized copies made for the game;
                    `images/ending/guest.png` is cut from `media/final.mp4`;
                    `images/photography/photo-02-figure.png` is cut from `photo-02.jpg`
```

To replace the looping film, put a new file at `media/videography/reel.mp4` (or change `reel.src` in `js/data.js`). The one there is a 4:3, 480×360, 30 fps copy of the original, about 6 MB; Cloudflare Pages refuses files over 25 MB. This makes one from a 16:9 file with a 4:3 picture in the middle:

```sh
ffmpeg -i in.mp4 -vf "crop=ih*4/3:ih,scale=480:360,fps=30" -c:v libx264 -profile:v main -crf 25 \
  -maxrate 1400k -bufsize 2800k -c:a aac -b:a 112k -movflags +faststart media/videography/reel.mp4
```

To change what a room says or links to, edit `js/data.js`. To change what a room looks like, edit its builder in `js/rooms.js`.

Progress lasts for the browser session, as on the original site. **File → Rewind tape** starts over.

Not listed anywhere in the game: `⌘1` … `⌘8` (`Ctrl` on keyboards without `⌘`) jumps straight into that room, as though every room before it had been seen. It also works from the cell.
