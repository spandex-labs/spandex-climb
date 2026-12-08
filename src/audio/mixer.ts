/**
 * The DJ. Without a playlist it picks at random: nothing comes back for sixty songs, hard and
 * mellow tracks take turns and neighbours sit in related keys. With a playlist it goes in order.
 *
 * Synthesized tracks share one clock and tempo, so they are mixed the way a DJ does it, bar on bar:
 * the new track's hats come in first, then its chords and tune over the old bass; on a downbeat the
 * kick and bass change hands; then the old track's drums fade away. On a ride this takes eight bars,
 * in the menus a couple of seconds.
 */
import { BAR, BPM, bright, LENGTH, TRACKS, voices, type Voice } from './tracks';

/** Where the tune starts. */
const TUNE = 16 * BAR;

export interface Blend {
  /** Sixteenths the whole blend takes. */
  length: number;
  /** The sixteenth on which kick and bass change hands. */
  swap: number;
  /** Where in the new track it starts. */
  entry: number;
}

/** A ride gets 12 to 15 seconds, the menus 2 to 3. */
export function blendFor(bpm: number, riding: boolean): Blend {
  if (!riding) {
    const length = bpm >= 116 ? 24 : 16;
    return { length, swap: length - 8, entry: TUNE };
  }
  const bars = bpm >= 128 ? 8 : 6;
  // The new tune arrives halfway through, while the old bass is still playing.
  return { length: bars * BAR, swap: (bars === 8 ? 5 : 4) * BAR, entry: TUNE - (bars / 2) * BAR };
}

/** 0 before `from`, 1 after `to`, straight in between. */
const ramp = (at: number, from: number, to: number) => Math.min(1, Math.max(0, (at - from) / (to - from)));

/** How loud one part of each track is, `at` sixteenths into a blend. */
export function mixGains(part: Voice['part'], at: number, { length, swap }: Blend): { out: number; in: number } {
  const swapped = at >= swap;
  if (part === 'kick' || part === 'bass') return { out: swapped ? 0 : 1, in: swapped ? 1 : 0 };
  if (part === 'hat') return { out: 1 - ramp(at, swap, length), in: 0.3 + 0.7 * ramp(at, 0, length * 0.3) };
  if (part === 'snare' || part === 'crash') return { out: swapped ? 1 - ramp(at, swap, length) : 1, in: swapped ? 1 : 0 };
  // Chords and tunes cross over before the bass does.
  return { out: 1 - ramp(at, length * 0.25, swap + (length - swap) * 0.5), in: ramp(at, length * 0.1, swap) };
}
/** Tracks that must pass before one may come round again. */
export const MEMORY = 60;
/** Each thumbs down halves how often a track comes up, down to one in sixty-four. */
const MOST_DOWNS = 6;

interface Deck {
  track: number;
  step: number;
}

export interface Note extends Voice {
  /** 0..1 share of the blend. */
  gain: number;
  track: number;
}

/** Steps apart on the circle of fifths: small means the keys sit well together. */
const distance = (a: number, b: number) => {
  const fifths = ((((TRACKS[a].root - TRACKS[b].root) * 7) % 12) + 12) % 12;
  return Math.min(fifths, 12 - fifths);
};

const trackNumber = (key: string) => TRACKS.findIndex((t) => t.name === key);

export class Mixer {
  /** The track in front. */
  deck: Deck;
  incoming: (Deck & { at: number; blend: Blend }) | null = null;
  /** A skip waiting for the next beat. */
  private skipTo: string | null = null;
  private list: string[] = [];
  private at = -1;
  private started = false;
  private dislikes: Record<string, number> = {};
  private readonly played: string[] = [];
  private readonly random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
    this.deck = { track: Math.floor(random() * TRACKS.length), step: 0 };
    this.remember(TRACKS[this.deck.track].name);
  }

  /** What is in front now, not counting anything still to come. */
  get playing(): string {
    return TRACKS[this.incoming?.track ?? this.deck.track].name;
  }

  /** The name of the track that is, or is about to be, in front. */
  get current(): string {
    return this.skipTo ?? this.playing;
  }

  /** The track a listener hears as the main one: in a blend, the old one until the bass changes. */
  get heard(): string {
    const mix = this.incoming;
    return TRACKS[mix && mix.at >= mix.blend.swap ? mix.track : this.deck.track].name;
  }

  private remember(key: string): void {
    this.played.push(key);
    while (this.played.length > MEMORY) this.played.shift();
  }

  /** Thumbs down by track name. They count only in random play. */
  setDislikes(dislikes: Record<string, number>): void {
    this.dislikes = dislikes;
  }

  /** Plays these in order from now on; an empty list means random. */
  setList(keys: string[]): void {
    this.list = keys.filter((key) => trackNumber(key) >= 0);
    this.skipTo = null;
    if (!this.list.length) return;
    this.at = this.list.indexOf(this.playing);
    if (this.at >= 0) return;
    // Nothing heard yet: start at the top. Otherwise change over now.
    if (!this.started) this.deck = { track: trackNumber(this.pick()), step: 0 };
    else this.skipTo = this.pick();
  }

  /** Asks for this track now. Returns its name. */
  play(key: string): string {
    if (trackNumber(key) < 0) return this.current;
    if (this.list.includes(key)) this.at = this.list.indexOf(key);
    this.remember(key);
    this.skipTo = key;
    return key;
  }

  /** Asks for the next track now. Returns its name. */
  skip(): string {
    // Pressed again before it began: take another.
    this.skipTo = this.pick();
    return this.skipTo;
  }

  private pick(): string {
    if (this.list.length) {
      this.at = (this.at + 1) % this.list.length;
      return this.list[this.at];
    }
    const recent = new Set(this.played);
    let pool = TRACKS.map((_, i) => i).filter((i) => !recent.has(TRACKS[i].name));
    // A disliked track is only in the running now and then.
    const wanted = pool.filter((i) => {
      const downs = Math.min(MOST_DOWNS, this.dislikes[TRACKS[i].name] ?? 0);
      return !downs || this.random() < 0.5 ** downs;
    });
    if (wanted.length) pool = wanted;
    // No more than two hard or two mellow tracks in a row.
    const [before, last] = this.played.slice(-2).map((key) => bright(TRACKS[trackNumber(key)]));
    if (last !== undefined && before === last) pool = pool.filter((i) => bright(TRACKS[i]) !== last);
    const from = this.incoming?.track ?? this.deck.track;
    const close = pool.filter((i) => distance(i, from) <= 2);
    const choices = close.length ? close : pool;
    const key = TRACKS[choices[Math.floor(this.random() * choices.length)]].name;
    this.remember(key);
    return key;
  }

  /** Moves on by one sixteenth: what to play, and how long that sixteenth lasts. */
  tick(zone: number, bpm = BPM, riding = false): { notes: Note[]; seconds: number } {
    this.started = true;
    const seconds = 60 / bpm / 4;
    const blend = blendFor(bpm, riding);
    const join = (key: string) => {
      this.incoming = { track: trackNumber(key), step: blend.entry + (this.deck.step % BAR), at: 0, blend };
    };
    // On a ride a change starts on the next bar, in the menus on the next beat.
    if (this.skipTo !== null && this.deck.step % (riding ? BAR : 4) === 0) {
      const key = this.skipTo;
      this.skipTo = null;
      // A blend already running is cut over to its new track first.
      if (this.incoming) this.land();
      join(key);
    } else if (!this.incoming && this.deck.step % BAR === 0 && this.deck.step >= LENGTH - Math.ceil(blend.length / BAR) * BAR) {
      join(this.pick());
    }

    const mix = this.incoming;
    const notes: Note[] = [];
    const play = (deck: Deck, gain: (part: Voice['part']) => number) => {
      for (const v of voices(TRACKS[deck.track], deck.step, zone)) {
        const level = gain(v.part);
        if (level > 0.02) notes.push({ ...v, gain: level, track: deck.track });
      }
    };
    if (!mix) play(this.deck, () => 1);
    else {
      play(this.deck, (part) => mixGains(part, mix.at, mix.blend).out);
      play(mix, (part) => mixGains(part, mix.at, mix.blend).in);
    }

    this.deck.step++;
    if (mix) {
      mix.step++;
      if (++mix.at >= mix.blend.length) this.land();
    }
    return { notes, seconds };
  }

  private land(): void {
    const mix = this.incoming!;
    this.deck = { track: mix.track, step: mix.step % LENGTH };
    this.incoming = null;
  }
}
