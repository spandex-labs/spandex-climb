/**
 * Sixty-nine more tracks in five styles. Most are easier on the ears than the first set:
 * lower leads, darker filters, softer hats. They are built from their own pattern lists,
 * so changing anything here leaves the first thirty-one note for note as they were.
 */
import { SCALES, seeded, type Style, type Timbre, type Track } from './base';

const KICK = 'x...x...x...x...';

const SPARSE = ['x.......x.......', 'x.....x.........', '....x.......x...', 'x...........x.x.', 'x.......x...x...', '..x.....x.......'];
const BUSY = ['x.xx.x..x.xx.x..', 'x..x.xx.x..x.xx.', 'x.x.xx..x.x.xx..', 'xx.x..x.xx.x..x.', '.xx..xx..xx..x.x'];

interface Recipe {
  names: string[];
  scales: (keyof typeof SCALES)[];
  bass: string[];
  drums: [snare: string, hat: string][];
  stabs: string[];
  rhythms: string[];
  leads: Track['leadWave'][];
  basses: OscillatorType[];
  timbre: Timbre;
}

const RECIPES: Record<Style, Recipe> = {
  drive: {
    names: ['Turbo Cassette', 'Maximum Cadence', 'Pink Lightning', 'Anaerobic Disco', 'Carbon Fever', 'Splash And Dash', 'Hot Lap', 'Roller Riot', 'Zone Six', 'Breakneck', 'Overgeared', 'Flat Out', 'Spandex Overload'],
    scales: ['minor', 'dorian', 'phrygian', 'harmonic', 'mixolydian'],
    bass: ['xx.xx.xoxx.xx.x5', 'x.o.x.o.x.o.x.o.', '.x.x.x.x.x.x.x.o', 'xxx.xxx.xxx.x5o.', 'x..x..x..x..x.x.'],
    drums: [['....x.......x...', '..xx..xx..xx..xx'], ['....x..x.x..x...', '..x...x...x...x.'], ['....x.......x.x.', '.x...x...x...x..']],
    stabs: ['.x..x...x..x....', 'x.....x.....x...', '..x..x..........'],
    rhythms: BUSY,
    leads: ['square', 'sawtooth', 'triangle'],
    basses: ['sawtooth', 'square'],
    timbre: { level: 1, leadCut: 3800, leadHold: 1.4, stabCut: 2200, stabHold: 1.4, bassCut: 1000, bassHold: 0.85, bassQ: 2, hatLevel: 0.1, hatCut: 7500 },
  },
  deep: {
    names: ['Blue Hour', 'Slow Burner', 'Tunnel Lights', 'Midnight Tempo', 'Fog On The Col', 'Soft Pedal', 'Low Tide Run', 'Undercurrent', 'After Rain', 'Still Air', 'Deep Zone Two', 'Cellar Door', 'Long Shadow', 'Quiet Watts', 'Lantern Road', 'Subway Spin', 'Harbour Mist', 'Recovery Valley'],
    scales: ['minor', 'dorian', 'minor', 'phrygian'],
    bass: ['x.....x...x.....', '..x...x...x...x.', 'x......xx......o', 'x...x..ox...x.5.', 'x.x...x.x.x...x.', 'x......x..x.....'],
    drums: [['............x...', '..x...x...x...x.'], ['....x.......x...', '..x...x...x...x.'], ['....x.......x...', '..x...x.x.x...x.']],
    stabs: ['..x.......x.....', '......x.......x.', 'x...............', 'x.....x.....x...'],
    rhythms: SPARSE,
    leads: ['sine', 'triangle'],
    basses: ['triangle', 'sine', 'triangle'],
    timbre: { level: 1, leadCut: 1500, leadHold: 3, stabCut: 800, stabHold: 4, bassCut: 500, bassHold: 1.6, bassQ: 1, hatLevel: 0.055, hatCut: 6000 },
  },
  warm: {
    names: ['Sunrise Gradient', 'Golden Spokes', 'Warm Tarmac', 'Evening Bunch', 'Postcard Climb', 'Silk Chain', 'Glide Path', 'Open Valley', 'Amber Mile', 'Cloud Line', 'Home Straight', 'Paper Kites', 'Easy Tailwind', 'Lakeside Loop', 'Velvet Descent', 'First Light'],
    scales: ['major', 'dorian', 'mixolydian', 'lydian', 'minor'],
    bass: ['x.x...x.x.x...x.', 'x...x..ox...x.5.', '..x...x...x...x.', 'x.o.x.o.x.o.x.o.', 'x..x..x..x..x.x.'],
    drums: [['....x.......x...', '..x...x...x...x.'], ['....x.......x...', '..x...x.x.x...x.'], ['............x...', '..x..x..x..x..x.']],
    stabs: ['..x.......x.....', '..x...x...x...x.', 'x.....x.....x...'],
    rhythms: [...SPARSE, 'x..x..x.x.x..x..', 'x.....x.x.x.xx..'],
    leads: ['triangle', 'triangle', 'sine', 'bell'],
    basses: ['triangle', 'sawtooth'],
    timbre: { level: 1, leadCut: 2400, leadHold: 3, stabCut: 1300, stabHold: 2.5, bassCut: 700, bassHold: 1.2, bassQ: 1, hatLevel: 0.07, hatCut: 6500 },
  },
  acid: {
    names: ['Acid Hairpin', 'Squelch Sprint', 'Rubber Road', 'Liquid Legs', 'Corrosive Climb', 'Wobble Wheel', 'Bubble Watts', 'Slime Light', 'Spoke Twister', 'Resonator', 'Green Voltage'],
    scales: ['phrygian', 'minor', 'harmonic'],
    bass: ['xxoxxx5oxxoxx5ox', 'x.xox.x5x.xox.xo', 'xxx.xxo.xx5.xxo.', 'x5xoxx.xx5xoxx.o', '.xxo.xx5.xxo.xxo'],
    drums: [['....x.......x...', '..x...x...x...x.'], ['............x...', '..x...x...x...x.'], ['....x.......x...', '..xx..xx..xx..xx']],
    stabs: ['x...............', '......x.......x.', '..x..x..........'],
    rhythms: SPARSE,
    leads: ['triangle', 'square'],
    basses: ['sawtooth'],
    timbre: { level: 1.1, leadCut: 1600, leadHold: 2, stabCut: 1100, stabHold: 1.6, bassCut: 750, bassHold: 0.8, bassQ: 11, hatLevel: 0.08, hatCut: 7000 },
  },
  minimal: {
    names: ['Metronome', 'Ball Bearing', 'Click Pedal', 'Clockwork Crank', 'Freewheel', 'Steel Rim', 'Tick Over', 'Grey Matter', 'One Gear', 'Hub Dynamo', 'Bare Frame'],
    scales: ['minor', 'phrygian', 'dorian'],
    bass: ['x.....x...x.....', '..x...x...x...x.', 'x......xx......o', 'x..x..x..x..x.x.', 'x...x..ox...x.5.'],
    drums: [['....x.......x...', '..x...x...x...x.'], ['............x...', '..x..x..x..x..x.'], ['....x..x.x..x...', '..x...x...x...x.']],
    stabs: ['x...............', '..x.......x.....', '......x.......x.'],
    rhythms: SPARSE,
    leads: ['sine', 'bell', 'triangle'],
    basses: ['sine', 'triangle', 'sawtooth'],
    timbre: { level: 1.1, leadCut: 2000, leadHold: 1, stabCut: 900, stabHold: 1.2, bassCut: 550, bassLevel: 1.6, bassHold: 1, bassQ: 1, hatLevel: 0.16, hatCut: 8000 },
  },
};

const CHORDS = [
  [0, 0, 0, 0], [0, 0, 5, 5], [0, 5, 3, 4], [0, 3, 0, 6], [0, 6, 5, 4], [0, 2, 3, 6], [0, 4, 5, 3], [0, 0, 3, 3],
  [0, 5, 0, 3], [0, 1, 0, 1], [0, 6, 3, 4], [0, 3, 4, 0], [0, 2, 5, 4], [0, 0, 6, 6], [0, 4, 0, 5],
];

/** Which bar motif goes where in the eight bars of tune. */
const FORMS = [[0, 1, 0, 2, 0, 1, 0, 3], [0, 0, 1, 1, 0, 0, 2, 3], [0, 1, 2, 1, 0, 1, 2, 3], [0, 0, 0, 1, 0, 0, 2, 3]];

function build(style: Style, name: string, index: number): Track {
  const recipe = RECIPES[style];
  const random = seeded(index * 104729 + 17);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
  const motif = (): (number | null)[] => {
    let at = pick([0, 2, 4, 7]);
    return [...pick(recipe.rhythms)].map((mark, i) => {
      if (mark !== 'x') return null;
      at = i % 8 === 0 ? pick([0, 2, 4]) : Math.max(-3, Math.min(8, at + pick([-2, -1, -1, 1, 1, 2, 3])));
      return at;
    });
  };
  const motifs = [motif(), motif(), motif(), motif()];
  const [snare, hat] = pick(recipe.drums);
  const track: Track = {
    name,
    style,
    root: pick([36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47]),
    scale: SCALES[pick(recipe.scales)],
    chords: pick(CHORDS),
    bass: pick(recipe.bass),
    drums: { kick: KICK, snare, hat },
    stabs: pick(recipe.stabs),
    arp: pick([[0, 7, 12, 7], [0, 4, 7, 12], [12, 7, 4, 0], [0, 7, 10, 12, 10, 7]]),
    leadWave: pick(recipe.leads),
    bassWave: pick(recipe.basses),
    tune: pick(FORMS).flatMap((m) => motifs[m]),
    timbre: recipe.timbre,
  };
  if (style === 'minimal') {
    // One short figure that turns over against the bar.
    const length = pick([6, 10, 12, 14]);
    track.riff = Array.from({ length }, (_, i) => (i === 0 || random() < 0.28 ? pick([0, 2, 4, 7, 4]) : null));
  }
  // Metronome has a hook of its own: a bar that asks and a bar that answers, over moving chords.
  if (name === 'Metronome') {
    const _ = null;
    track.scale = SCALES.minor;
    track.chords = [0, 0, -2, -1];
    track.bass = 'x.x...o.x.x...o.';
    track.stabs = '..x...x...x...x.';
    track.riff = [
      4, _, _, 4, _, _, 7, _, _, _, 4, _, 2, _, _, _,
      4, _, _, 4, _, _, 2, _, _, _, 1, _, 0, _, _, _,
    ];
  }
  return track;
}

/** One of each style in turn, so neighbours in a list differ. */
export function styledTracks(): Track[] {
  const styles = Object.keys(RECIPES) as Style[];
  const out: Track[] = [];
  const most = Math.max(...styles.map((s) => RECIPES[s].names.length));
  for (let i = 0; i < most; i++) {
    styles.forEach((style, k) => {
      const name = RECIPES[style].names[i];
      if (name) out.push(build(style, name, i * styles.length + k + 1));
    });
  }
  return out;
}
