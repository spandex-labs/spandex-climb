/**
 * A hundred original tracks, written as note patterns: thirty-one high-energy ones here and the
 * rest in styles.ts. All share one tempo and the same arrangement: intro, build, main, break,
 * drop, outro.
 */
import { SCALES, seeded, type Track } from './base';
import { styledTracks } from './styles';

export { CLASSIC, seeded, type Timbre, type Track } from './base';

/** Every track runs at the rider's chosen tempo, whatever the power. */
export const BPM = 128;
export const MIN_BPM = 100;
export const MAX_BPM = 160;
export const BPM_STEP = 2;
export const BAR = 16;
/** About four and a half minutes at the standard tempo, the overlap with its neighbours included. */
export const BARS = 152;
/** Sixteenths in a whole track. */
export const LENGTH = BARS * BAR;

export interface Voice {
  part: 'bass' | 'stab' | 'pad' | 'arp' | 'lead' | 'kick' | 'snare' | 'hat' | 'crash';
  /** MIDI note; ignored by the drums. */
  note: number;
}

/** x = root, o = octave, 5 = fifth. */
const BASS = [
  'x.xxx.xxx.xxx.xx', // gallop
  'xxoxxxoxxxoxxxo5', // octave kicks
  '.xxo.xxo.xxo.xxo', // off the beat
  'xxxxxxxxxxxxxxxx', // rolling
  'x..x..x.x..x.o5.', // syncopated
  'x.x.x.x.x.x.x.o.', // driving
];

/** Techno throughout: the kick is on every beat, the rest varies. */
const KICK = 'x...x...x...x...';
const DRUMS = [
  { kick: KICK, snare: '....x.......x...', hat: '..x...x...x...x.' }, // plain
  { kick: KICK, snare: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx' }, // rush
  { kick: KICK, snare: '....x..x....x...', hat: '..x...x...x...x.' }, // skip
  { kick: KICK, snare: '....x.......x..x', hat: 'xxxxxxxxxxxxxxxx' }, // sixteenths
  { kick: KICK, snare: '....x.......x.x.', hat: '..x...x...x...xx' }, // stomp
];

const STABS = ['x..x..x...x.....', '..x...x...x...x.', 'x.......x..x....', 'x.x..x..x.x..x..'];

const ARPS = [
  [0, 7, 12, 7],
  [0, 12, 7, 19],
  [19, 12, 7, 0],
  [0, 7, 12, 19, 24, 19, 12, 7],
];

/** Rhythms a one-bar motif of the tune can take. */
const RHYTHMS = [
  'x..x..x.x.x..x..',
  'x.x..x.x..x.x...',
  'x...x.x.x...x.xx',
  'xx..x..xx..x..x.',
  '..x.x.xx..x.x.x.',
  'x.....x.x.x.xx..',
];

/** High, bright leads and arpeggios: the mixer spaces these out. */
export const bright = (track: Track): boolean => !track.style || track.style === 'drive';

/** Twelve sixteenths against a bar of sixteen, so it keeps turning over against the kick. */
const CHIMES = [7, null, null, 4, null, null, 8, null, 4, null, 2, null];

function motif(random: () => number): (number | null)[] {
  const rhythm = RHYTHMS[Math.floor(random() * RHYTHMS.length)];
  const home = [0, 2, 4, 7];
  let at = home[Math.floor(random() * home.length)];
  return [...rhythm].map((mark, i) => {
    if (mark !== 'x') return null;
    // Downbeats land on the chord; between them the line walks.
    if (i % 8 === 0) at = home[Math.floor(random() * home.length)];
    else at = Math.max(-3, Math.min(9, at + [-2, -1, 1, 1, 2, 3, -3][Math.floor(random() * 7)]));
    return at;
  });
}

function compose(
  seed: number,
  name: string,
  root: number,
  scale: keyof typeof SCALES,
  chords: number[],
  bass: number,
  drums: number,
): Track {
  const random = seeded(seed * 7919);
  const [a, b, c, d] = [motif(random), motif(random), motif(random), motif(random)];
  return {
    name,
    root,
    scale: SCALES[scale],
    chords,
    bass: BASS[bass],
    drums: DRUMS[drums],
    stabs: STABS[Math.floor(random() * STABS.length)],
    arp: ARPS[Math.floor(random() * ARPS.length)],
    leadWave: random() < 0.6 ? 'square' : 'sawtooth',
    bassWave: random() < 0.75 ? 'sawtooth' : 'square',
    tune: [a, b, a, c, a, b, a, d].flat(),
  };
}

const FIRST: Track[] = [
  compose(1, 'Redline Switchback', 40, 'minor', [0, 0, 5, 6], 0, 0),
  compose(2, 'Neon Breakaway', 45, 'minor', [0, 5, 2, 6], 1, 1),
  compose(3, 'Chrome Cadence', 38, 'dorian', [0, 3, 0, 4], 3, 0),
  compose(4, 'Lactate Highway', 43, 'phrygian', [0, 1, 0, 6], 0, 4),
  compose(5, 'Last Thousand', 36, 'harmonic', [0, 3, 4, 4], 5, 3),
  compose(6, 'Big Ring', 41, 'minor', [0, 6, 5, 6], 4, 4),
  compose(7, 'Echelon', 47, 'dorian', [0, 0, 3, 4], 2, 1),
  compose(8, 'Kilometre Zero', 40, 'mixolydian', [0, 6, 3, 0], 5, 0),
  compose(9, 'Off The Chart', 42, 'harmonic', [0, 5, 3, 4], 1, 2),
  compose(10, 'Cobble Crusher', 38, 'phrygian', [0, 0, 1, 0], 4, 2),
  compose(11, 'Sprint Lane', 45, 'minor', [0, 5, 6, 4], 3, 3),
  compose(12, 'Summit Surge', 43, 'dorian', [0, 2, 3, 4], 0, 1),
  compose(13, 'Tailwind Turbo', 36, 'mixolydian', [0, 3, 6, 3], 2, 0),
  compose(14, 'Watt Bomb', 41, 'phrygian', [0, 1, 6, 1], 1, 4),
  compose(15, 'Domestique Dash', 47, 'minor', [0, 3, 5, 6], 5, 1),
  compose(16, 'Night Time Trial', 40, 'harmonic', [0, 0, 5, 4], 3, 0),
  compose(17, 'Crosswind', 42, 'minor', [0, 6, 0, 5], 4, 3),
  compose(18, 'Red Zone', 38, 'phrygian', [0, 0, 6, 5], 0, 3),
  compose(19, 'Dark Room', 36, 'harmonic', [0, 4, 0, 5], 1, 4),
  compose(20, 'Attack Mode', 45, 'dorian', [0, 6, 3, 4], 2, 2),
  compose(21, 'Descent Rush', 43, 'mixolydian', [0, 4, 3, 6], 5, 3),
  compose(22, 'Bunch Pulse', 40, 'minor', [0, 2, 5, 6], 2, 0),
  compose(23, 'Lead-Out Train', 47, 'harmonic', [0, 3, 5, 4], 3, 1),
  compose(24, 'Final Corner', 41, 'dorian', [0, 4, 2, 3], 4, 1),
  compose(25, 'Voltage Climb', 38, 'minor', [0, 5, 0, 6], 0, 2),
  compose(26, 'Gravel Storm', 42, 'phrygian', [0, 6, 1, 0], 1, 2),
  compose(27, 'Overdrive Col', 36, 'minor', [0, 3, 6, 5], 3, 4),
  compose(28, 'Last Man Standing', 45, 'harmonic', [0, 5, 4, 4], 5, 4),
  compose(29, 'Ramp Rocket', 40, 'mixolydian', [0, 0, 3, 6], 2, 3),
  compose(30, 'Photo Finish', 43, 'minor', [0, 5, 6, 6], 4, 0),
  // Stripped-down machine techno carried by struck bells.
  { ...compose(31, 'Iron Chimes', 40, 'minor', [0, 0, 0, 0], 5, 1), leadWave: 'bell', riff: CHIMES },
];

export const TRACKS: Track[] = [...FIRST, ...styledTracks()];

/** Semitones above the key of a scale degree, which may reach past the octave. */
const degree = (scale: number[], d: number) => scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);

type Section = 'intro' | 'build' | 'main' | 'break' | 'drop' | 'groove' | 'outro';

/** Where each part of a track begins, in bars. */
const ARRANGEMENT: [number, Section][] = [
  [0, 'intro'], // kick and hats, bass from bar 4
  [8, 'build'], // snare and chords
  [16, 'main'], // the tune
  [48, 'break'],
  [56, 'drop'],
  [80, 'groove'], // the tune steps back
  [96, 'break'],
  [104, 'drop'],
  [136, 'outro'], // its last eight bars are drums and bass only, to mix out over
];

export function section(bar: number): Section {
  return ARRANGEMENT.filter(([from]) => bar >= from).pop()![1];
}

/** Everything a track sounds on one sixteenth. The power zone, 0 to 6, adds parts. */
export function voices(track: Track, step: number, zone: number): Voice[] {
  const s = ((step % LENGTH) + LENGTH) % LENGTH;
  const bar = Math.floor(s / BAR);
  const beat = s % BAR;
  const part = section(bar);
  const chord = track.chords[bar % track.chords.length];
  const root = track.root + degree(track.scale, chord);
  const out: Voice[] = [];

  const bass = track.bass[beat];
  if (bass !== '.' && bar >= 4) out.push({ part: 'bass', note: root + (bass === 'o' ? 12 : bass === '5' ? 7 : 0) });
  // The last two bars of a break, where a snare roll leads into the drop.
  const roll = part === 'break' && section(bar + 2) === 'drop';
  if (part !== 'break') {
    if (track.drums.kick[beat] === 'x') out.push({ part: 'kick', note: 0 });
    if (track.drums.snare[beat] === 'x' && bar >= 8 && bar < 144) out.push({ part: 'snare', note: 0 });
  } else if (roll && (section(bar + 1) === 'drop' || beat % 2 === 0)) {
    out.push({ part: 'snare', note: 0 });
  }
  const style = track.style;
  const loud = !style || style === 'drive';
  if (track.drums.hat[beat] === 'x' || (zone >= 4 && part === 'drop' && style !== 'deep')) out.push({ part: 'hat', note: 0 });
  if (zone >= 2 && bar >= 8 && bar < 144 && track.stabs[beat] === 'x') out.push({ part: 'stab', note: root + 12 });
  if (loud && !track.riff && ((zone >= 4 && part !== 'intro') || part === 'break' || part === 'drop')) {
    out.push({ part: 'arp', note: root + 24 + track.arp[beat % track.arp.length] });
  }
  // The warm tracks have soft chords under them, and a low arpeggio in the break and drop.
  if (style === 'warm') {
    if (beat === 0 && part !== 'intro' && part !== 'build') {
      for (const d of [0, 2, 4]) out.push({ part: 'pad', note: track.root + 12 + degree(track.scale, chord + d) });
    }
    if ((part === 'break' || part === 'drop') && beat % 2 === 0) out.push({ part: 'arp', note: root + 12 + track.arp[(beat / 2) % track.arp.length] });
  }
  const line = track.riff ?? track.tune;
  const tune = line[s % line.length];
  // A tune waits for the main part; a riff rings from the build to the end, break included.
  if (tune !== null && (track.riff ? part !== 'intro' : part === 'main' || part === 'drop')) {
    const octave = style === 'deep' || style === 'acid' ? 12 : 24;
    out.push({ part: 'lead', note: track.root + octave + degree(track.scale, chord + tune) + (zone >= 5 && loud && !track.riff ? 12 : 0) });
  }
  if (beat === 0 && (bar === 16 || bar === 56 || bar === 104)) out.push({ part: 'crash', note: 0 });
  return out;
}
