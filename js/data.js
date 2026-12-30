// data.js — every piece of portfolio content the world is built from.
// Change copy, links and media here; the rooms read from this file.

export const SITE_TITLE = 'MATTHEW HARDER — PORTFOLIO.EXE';

// Index 0–7, clockwise from 12 o'clock — same order as the wheel.
export const SECTIONS = [
  {
    index: 0, slug: 'av', label: 'AV', wheelLabel: 'AV',
    lines: ['[ audio/visual documentation ]', 'moving image and sound work.'],
    meta: 'CATEGORY :: MEDIA — INDEX_01',
    photos: [
      { src: 'images/av/mixer-console.png', thumb: 'images/thumbs/mixer-console.jpg', w: 3, h: 4,
        caption: 'FOH — live mix, labeled channels',
        alt: 'Allen & Heath digital mixer with handwritten channel labels for mics, playback, and sends' },
      { src: 'images/av/live-production.png', thumb: 'images/thumbs/live-production.jpg', w: 4, h: 3,
        caption: 'floor camera — room & stage',
        alt: 'Broadcast camera on tripod covering a large ballroom event with stage screens and audience' },
    ],
  },
  {
    index: 1, slug: 'videography', label: 'Videography', wheelLabel: 'Video',
    lines: ['[ motion picture archive ]', 'footage, edits, and moving records.'],
    meta: 'CATEGORY :: MOTION — INDEX_02',
    site: { url: 'https://matthewjharder.com/', host: 'matthewjharder.com',
            linkText: 'Open matthewjharder.com in a new tab', frameTitle: 'Matthew J Harder — embedded site preview' },
    reel: { src: 'media/videography/reel.mp4' },      // loops on the screen; 4:3
  },
  {
    index: 2, slug: 'photography', label: 'Photography', wheelLabel: 'Photo',
    lines: ['[ still image record ]', 'light captured, held in place.'],
    meta: 'CATEGORY :: STILL — INDEX_03',
    photos: [
      { src: 'images/web/photo-01.jpg', full: 'images/photography/photo-01.jpg', thumb: 'images/thumbs/photo-01.jpg', w: 3, h: 2,
        caption: 'photo-01.jpg', alt: 'Photograph 1 of 3' },
      { src: 'images/web/photo-02.jpg', full: 'images/photography/photo-02.jpg', thumb: 'images/thumbs/photo-02.jpg', w: 2, h: 3,
        caption: 'photo-02.jpg', alt: 'Photograph 2 of 3' },
      { src: 'images/photography/photo-03.jpg', thumb: 'images/thumbs/photo-03.jpg', w: 7, h: 9,
        caption: 'photo-03.jpg', alt: 'Photograph 3 of 3' },
    ],
    raw: { href: 'images/photography/photo-04.nef', thumb: 'images/thumbs/photo-04.jpg',
           note: 'RAW negative (Nikon .nef — won’t display in a browser):', linkText: 'download photo-04.nef' },
  },
  {
    index: 3, slug: 'apps', label: 'Apps', wheelLabel: 'Apps',
    lines: ['[ software artifacts ]', 'tools built and released.'],
    meta: 'CATEGORY :: CODE — INDEX_04',
    site: { url: 'https://getfriction.app/', host: 'getfriction.app',
            linkText: 'Open getfriction.app in a new tab', frameTitle: 'Friction — embedded site preview' },
  },
  {
    index: 4, slug: 'der-danische', label: 'Der Danische', wheelLabel: 'Der\nDanische',
    lines: ['[ restricted ]', 'access logged.'],
    meta: 'ACCESS :: LEVEL 04 — INDEX_05',
    video: { embed: 'https://www.youtube-nocookie.com/embed/05p_Z1_ZIGM?si=DbRmewaVUsBzSMio',
             url: 'https://www.youtube.com/watch?v=05p_Z1_ZIGM', host: 'youtube.com',
             linkText: 'Watch on YouTube', frameTitle: 'YouTube video player' },
  },
  {
    index: 5, slug: 'music', label: 'Music', wheelLabel: 'Music',
    lines: ['[ acoustic transmissions ]', 'recorded and released work.'],
    kicker: '[ recordings ]',
    meta: 'CATEGORY :: AUDIO — INDEX_06',
    tracks: [
      { title: 'Frost', src: 'media/music/frost.mp3' },
      { title: 'Transience', src: 'media/music/transience.mp3' },
      { title: 'Wandering', src: 'media/music/wandering.mp3' },
      { title: 'White Noise', src: 'media/music/white-noise.mp3' },
    ],
  },
  {
    index: 6, slug: 'writing', label: 'Writing', wheelLabel: 'Writing',
    lines: ['[ text logs ]', 'The Black Mirror in Your Home'],
    meta: 'CATEGORY :: TEXT — INDEX_07',
    essay: { title: 'The Black Mirror in Your Home', subtitle: 'Scrying in the Modern World' },
    paper: {
      title: 'El Elyon / Yahweh / Logos',
      subtitle: 'the Development of the Concept of God Throughout the Christian Bible...',
      pdf: 'media/writing/el-elyon-yahweh-logos.pdf',
    },
  },
  {
    index: 7, slug: 'running', label: 'Running', wheelLabel: 'Running',
    lines: ['[ movement data ]', 'distance, pace, time elapsed.'],
    meta: 'CATEGORY :: PHYSICAL — INDEX_08',
    photos: [1, 2, 3, 4, 5, 6].map((n) => ({
      src: `images/running/run-photo-0${n}.jpg`, thumb: `images/thumbs/run-photo-0${n}.jpg`,
      w: n === 4 ? 4 : 1, h: n === 4 ? 5 : 1,
      caption: `run-photo-0${n}.jpg`, alt: `Running photo ${n} of 6`,
    })),
    clips: [1, 2, 3].map((n) => ({
      src: `media/running/run-0${n}.mp4`, thumb: `images/thumbs/run-0${n}.jpg`, title: `Running clip ${n}`,
    })),
  },
];

// The alert lines from the original enter gate.
export const MESSAGES = [
  'Are you sure you want to enter?',
  "Do they know you're here?",
  "I know you're here.",
  "You weren't supposed to find this.",
  'Please. Turn back.',
  'This session is being logged.',
  'Someone is already watching.',
  'They can see your screen.',
  'This file has been accessed before.',
  'You are not the first.',
  'Are you alone?',
  'Close this. While you still can.',
  "We've been waiting.",
  "Don't you recognize this place?",
  'Your cursor moved before you did.',
  "You've been here longer than you think.",
];

export const FINALE = {
  video: 'media/final.mp4',
  text: "You're here forever now (:",
  // ...unless you took the water in the Running room: then, once the joke has landed, you are let out
  release: 'Sometimes it pays to accept the hospitality of shadows.',
  linkText: 'Unless...',
  url: 'https://pay.bluevine.com/p/fd4a390e8734468eaefc4e886cf914cb',
};

export const EXIT = { text: 'get me outta here', video: 'media/exit.mp4' };

// Levels tuned on the original site.
export const AUDIO = {
  bedHub: 'media/drownedgod.mp3',
  bedRoom: 'media/safecracker-hall.mp3',
  bedHubGain: 0.0588,
  bedRoomGain: 0.36,
  stingGain: 0.234,
  musicGain: 0.3,
  finalVideoVolume: 0.2,
  reelGain: 0.18,            // the film in the Videography room, level with the music room
  speaker: 'media/mixer/speaker.mp3',   // the desk's SPEAKER channel (synthesized; see README)
  clipGain: 0.03,            // the running page's videos
  exitVideoGain: 0.005,
  sting: (slug) => `media/page-audio/${slug}.wav`,
  // music has no intro sting on the original site
  hasSting: (slug) => slug !== 'music',
};
