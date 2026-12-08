/** What the track lists in tracks.ts and styles.ts are made of. */

export type Style = 'drive' | 'deep' | 'warm' | 'acid' | 'minimal';

/** How the synthesizer voices a track. */
export interface Timbre {
  /** Loudness, to keep the styles level with each other. */
  level: number;
  leadCut: number;
  /** Lengths are in sixteenths. */
  leadHold: number;
  stabCut: number;
  stabHold: number;
  bassCut: number;
  /** Extra weight for a bass that would otherwise sit behind the tune; 1 if left out. */
  bassLevel?: number;
  bassHold: number;
  /** Resonance of the bass filter: high gives the acid squelch. */
  bassQ: number;
  hatLevel: number;
  hatCut: number;
}

/** The first thirty-one tracks. */
export const CLASSIC: Timbre = { level: 1, leadCut: 5000, leadHold: 1.6, stabCut: 2600, stabHold: 1.6, bassCut: 900, bassHold: 0.9, bassQ: 1, hatLevel: 0.12, hatCut: 7500 };

export const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
};

export interface Track {
  name: string;
  /** MIDI note of the key, in the bass register. */
  root: number;
  scale: number[];
  /** Scale degree of the chord in each of four bars. */
  chords: number[];
  bass: string;
  drums: { kick: string; snare: string; hat: string };
  stabs: string;
  arp: number[];
  leadWave: OscillatorType | 'bell';
  bassWave: OscillatorType;
  /** Eight bars of tune: scale degrees above the chord, null is a rest. */
  tune: (number | null)[];
  /**
   * A short figure of scale degrees that loops over and over in place of the
   * tune and arpeggio: one hypnotic line over the machine.
   */
  riff?: (number | null)[];
  /** Absent for the first thirty-one. */
  style?: Style;
  timbre?: Timbre;
}

/** Small repeatable random numbers, so a track sounds the same every time. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
