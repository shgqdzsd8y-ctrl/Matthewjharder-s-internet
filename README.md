# Matthewjharder-s-internet

**PORTFOLIO.EXE** — the portfolio, as a first-person PS1-style analog-horror game that runs in the browser.

You stand in an octagonal room with a roulette wheel. Each spin opens the next of eight doors, in the same fixed order the old site used (AV → Videography → Photography → Apps → Der Danische → Music → Writing → Running). Behind every door is a room holding that section's content. Anything blue and underlined is a link: click it and a Win98 window opens with the real `<a href>`.

Once all eight rooms have been visited, going back to the wheel puts you in a cell instead. The ending tape plays there, the purple guest from it stands in the corridor as a flat sprite that always faces you, and the gate shuts when the tape says so. The "Unless..." link is on a note on the bars. Tap the guest to play the tape again. The tape is the old site's ending video with one line taken out ("You'll have to come with me": you are already in the cell); the 1.6 seconds are gone from picture and sound alike, and `js/jail.js` notes where.

There are two endings, and the Running room decides which. When the voice there says "walk and drink some water", a dark figure steps out ahead of you holding a glass. Take it or walk past.

- **You did not take it:** the cell is where it ends, as above.
- **You took it:** the same figure is in the cell opposite yours. Once the joke on the note has had time to land (a few seconds after you have opened it, or about half a minute after the tape if you never do), it shakes its bars down, walks to your gate, unlocks it and stands aside. The prompt reads "Sometimes it pays to accept the hospitality of shadows." The door under the EXIT sign at the end of the block leads back to the wheel, and you are not put back in the cell again.

Whatever the game has to tell you is written large on the picture, as a caption near the bottom, with a smaller yellow line under it when there is something to do about it ("It is holding out a glass of water." / "Tap the glass to take it, or walk on."). The status bar still gets the same words, but it is small, and a phone on its side does not show it at all. The label under the centre dot says what a tap would do ("TAKE Water", "PLAY Frost"); a link's label is its name alone, underlined.

On a desktop the building's passing remarks ("This session is being logged.") arrive as `SYSTEM_ALERT.EXE` boxes. On a touch screen a box covers too much of the picture, so there the same words are captions and no box is drawn. The windows that hold links, and the first dialog, are the same everywhere.

The front-of-house desk in the AV room works: nine channels and a main fader. Drag a fader cap (or tap its slot) and tap `MUTE`. Six channels are a small synthesized loop, `ROOM` is the room's own sound, and channel 8 is not labelled.

The ninth channel, `SPEAKER`, is the lectern microphone, and its fader is the one that has been left up: a few seconds after you walk in, a synthesized voice starts on a short address about corporate synergy, and goes round again for as long as the fader is up (`media/mixer/speaker.mp3`). Pull it down to stop it; push it up and it starts from the top. Above that strip is the desk's one effect, a button taped `SURPRISE PING PONG DELAY`: it throws the speaker's channel, and nothing else, from the left of the room to the right and back.

The speaker is on the stage: the dark figure, pacing from one side to the other. The camera on the tripod follows it, not you. Walk up to the stage and it stops and faces you.

Beside the desk is a video switcher for the screen behind the stage. It has two sources, the camera (`CAM`) and a slide (`PPT`: "How to make incredible insurance profits", "- probably an LLM"), a red `PGM` button and a green `PVW` button for each, a `CUT` button that swaps the two, and a small multiview monitor showing preview framed in green and program framed in red.

The Writing room holds two pieces: the essay behind the mirror, and the paper *El Elyon / Yahweh / Logos* on the lectern to its right, with its notes linked both ways and the original PDF one click away.

You have a body, though you only ever see it in the Writing room's mirror and in the print the darkroom takes of you: a thin, bone-pale figure, close to a stick drawing, whose eyes are open all the way round the iris and look straight ahead. The mirror is a true reflection, so it stands where you stand and walks when you walk.

Coming back from the fourth room, the dark figure takes the far side of the wheel and keeps it: where you are at twelve o'clock it is at six, at three it is at nine. The wheel sits exactly on that line, so where it would hide the figure, the figure leans out past the rim just far enough to keep its eyes on you. It stays until you leave the hub.

The Videography room's screen runs a film on a loop (`media/videography/reel.mp4`) for as long as you are in the room. You hear it only between the seats and the screen. The link to matthewjharder.com is a card on the wall to the left of the screen.

In the darkroom, look at the prints and then turn to leave: the sitter from the second print is standing in front of you with his hands up, and behind him the dark figure has a camera raised. The flash goes off, they are gone, and the picture it took of you develops in the last tray.

The Running room is a long corridor. Go far enough in and turn round, and dozens of small spiders come out of the far end after you, over the floor, the walls and the ceiling. They are a little slower than a run and a little faster than a walk. Reach the door end and they go back; stand among them for a couple of seconds and you are put back at the wheel.

In the Music room the tapes do not stay clean. A few seconds into a track it starts to stutter, skip, sag in pitch, crush and drown in its own echo, more often and for longer the more you listen, and after about three quarters of a minute of play the tape gives out and the lights go with it. Pressing play again starts it clean. Somebody's dog has the listening chair and the headphones: a flat cut-out of 48 × 74 pixels in sixteen colours, legs too long, eyes open all the way round the iris. It nods to whatever is playing.

Against the left wall of the Music room is a toy piano: one octave, C to C, eight white keys and five black, every one a few cents out. Tap a key to play it, or hold and slide along them. Leave it alone and turn your back, and now and then it plays a few notes by itself.

On a desk by the door of the Writing room is a typewriter: an open-framed black office machine of about 1910, with round glass keys and gold lining. Every tap is one keystroke, with the bell near the end of the line and the carriage thrown back after it. Whichever key you press, it types what it was going to type; the page is too small to read from where you stand, so the line is captioned as it goes.

The television in Der Danische's cell has one tape, *Autobahn*, and plays it round and round, letterboxed. It is heard in the cell and not down the corridor. Tap the set to watch it properly in a window; the set stops while the window is open. The file is `media/der-danische/autobahn.mp4`, a 480×270 copy of the original at about 3 MB (`film.src` in `js/data.js`). The tape opens with its own warning about flashing light, and means it.

Der Danische is full of geese, wall to wall, about a hundred and eighty of them. They give way only as far as they must, so you wade: walking speed drops to under a third. They close up again behind you, every head follows you, and they go quiet if you stand still.

Every chair in the Apps room is taken by a robot, hands on the keys, facing its screen. Their heads turn to wherever you are and keep turning: past the shoulder and on round the back, up to three quarters of a turn either way, as an owl's does. Now and then one puts its head on one side.

Each room's spoken line is the original site's recording, with one exception: on the site, `media/page-audio/photography.wav` is a byte-for-byte copy of `videography.wav`, so the Photography page announces the videos. Here that file is a new line, "This is where the photos are", from a different synthesizer (see below), matched to the others in format, pitch, length and level. If the voice the other lines were made with is to hand, a new recording saved over that file replaces it.

## Run it

It is a static site with no build step. Serve the repository root with anything:

```sh
npx serve .          # or: python3 -m http.server
```

Opening `index.html` straight from disk will not work, because browsers refuse ES modules over `file://`.

## Deploy it

Any static host works: serve the repository root, with no build command.

For Cloudflare Workers the repository carries its own settings. `wrangler.jsonc` serves the root as static assets under the Worker named `matthewjharder-s-internet2` (the name has to match the Worker's name in the dashboard), and `.assetsignore` keeps this README, the git folder and the settings file out of what is served. Connect the Worker to this repository under Settings → Builds, with the deploy command left as `npx wrangler deploy`, and set the branch it builds to whichever one holds the game.

## Controls

| | Desktop | Phone |
|---|---|---|
| Walk | `W` `A` `S` `D` / arrows (`Shift` runs) | left thumb (push to the edge to run) |
| Look | mouse — click the view to capture it, `Esc` releases | right thumb |
| Click a link | click, or `E` | tap it |
| Move a fader | hold the cap and move | hold the cap and drag |
| Piano | click a key, or hold and slide | tap a key, or hold and slide |
| Typewriter | click it, once a keystroke | tap it, once a keystroke |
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
js/jail.js          the ending: the cell block, the guest, the tape that drives it, and being let out
js/geese.js         the flock in Der Danische: one goose drawn many times, and how they behave
js/robots.js        the robots at the terminals in the Apps room, and how their heads follow you
js/spiders.js       the spiders in the Running room
js/lowpoly.js       what those three are modelled with: quads, boxes, limbs, instancing
js/switcher.js      the AV room's video switcher and the slide it puts on the screen
js/piano.js         the toy piano in the Music room
js/typewriter.js    the typewriter in the Writing room, and what it types
js/reel.js          the looping film on the Videography room's screen, and the tape on Der Danische's television
js/body.js          the player's own figure, seen only in the mirror and in the darkroom print
js/desk.js          the mixing desk as an object: panel, meters, what a click lands on
js/mixer.js         the mixing desk as sound: channels, faders, the loop
js/build.js         geometry kit: quads and boxes with baked vertex lighting
js/gfx.js           PS1 material (vertex snap, affine warp) and the VHS pass
js/textures.js      procedural textures and text signs drawn on canvas
js/player.js        movement, collision, mouse / keyboard / touch
js/audio.js         Web Audio bus, beds, stings, synthesized effects, the music tapes and their faults
js/ui.js            the Win98 windows that hold the real links; captions, prompts and alerts
js/state.js         session progress (sessionStorage), including whether the water was taken
js/net.js           start-up check for sandboxed hosts
js/vendor/          three.js r170 (MIT)
fonts/              VT323 (SIL OFL 1.1)
images/ media/      the site's own photos, audio and video; `images/thumbs` and
                    `images/web` are downsized copies made for the game;
                    `images/ending/guest.png` is cut from `media/final.mp4`;
                    `images/photography/photo-02-figure.png` is cut from `photo-02.jpg`;
                    `images/music/dog.png` is cut from a photograph and reworked for the game;
                    `media/mixer/speaker.mp3` and `media/page-audio/photography.wav`
                    are synthesized speech, made for the game
```

To replace the looping film, put a new file at `media/videography/reel.mp4` (or change `reel.src` in `js/data.js`). The one there is a 4:3, 480×360, 30 fps copy of the original, about 6 MB; Cloudflare Pages refuses files over 25 MB. This makes one from a 16:9 file with a 4:3 picture in the middle:

```sh
ffmpeg -i in.mp4 -vf "crop=ih*4/3:ih,scale=480:360,fps=30" -c:v libx264 -profile:v main -crf 25 \
  -maxrate 1400k -bufsize 2800k -c:a aac -b:a 112k -movflags +faststart media/videography/reel.mp4
```

The two synthesized voice files were made with [Flite](http://www.festvox.org/flite/) (CMU, BSD-style licence), which runs offline:

```sh
# the Photography room's line: the "kal16" voice, raised to the pitch of the site's other lines
flite -voice kal16 --setf int_f0_target_mean=172 --setf int_f0_target_stddev=60 --setf duration_stretch=1.12 \
  -t "This is where the photos are." line.wav        # then 11025 Hz mono, 16-bit, about -20 dB RMS

# the speaker's address: the "rms" voice, then band-limited and given a short echo, as through a hall's PA
# (address.txt: "We have to promote corporate synergy, people! / Here's the Earth. The Sun. And the Moon, people! /
#  We have to become more efficient, and deliver more value than our competitor. / Being an insurance agent is
#  hard work. But you know what's more difficult? / Being a real estate agent!" — one sentence group per paragraph)
flite -voice rms -f address.txt speech.wav
ffmpeg -i speech.wav -af "highpass=f=170,lowpass=f=4600,acompressor=threshold=-22dB:ratio=4:attack=5:release=120:makeup=4,aecho=0.9:0.9:105:0.2,apad=pad_dur=1.1" \
  -ar 22050 -ac 1 -c:a libmp3lame -b:a 48k media/mixer/speaker.mp3   # after trimming to the first word and normalising the peak
```

To change what a room says or links to, edit `js/data.js`. To change what a room looks like, edit its builder in `js/rooms.js`.

Progress lasts for the browser session, as on the original site. **File → Rewind tape** starts over.

Not listed anywhere in the game: `⌘1` … `⌘8` (`Ctrl` on keyboards without `⌘`) jumps straight into that room, as though every room before it had been seen. It also works from the cell.
