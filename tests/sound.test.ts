import { moveSong } from '../src/ui/screens/music';
import { describe, expect, it } from 'vitest';
import { Sound } from '../src/audio/chiptune';
import { blendFor, MEMORY, mixGains, Mixer } from '../src/audio/mixer';
import { BAR, BPM, bright, LENGTH, MAX_BPM, seeded, TRACKS, voices } from '../src/audio/tracks';
import { parseSettings } from '../src/storage/settings';
import { addToPlaylist, FAVS, rate, targets } from '../src/storage/taste';

const whole = (track: number, zone: number) => Array.from({ length: LENGTH }, (_, i) => voices(TRACKS[track], i, zone)).flat();

describe('tracks', () => {
  it('are a hundred different tunes of four and a half minutes at one chosen tempo', () => {
    expect(TRACKS).toHaveLength(100);
    expect(new Set(TRACKS.map((t) => t.name)).size).toBe(100);
    expect(new Set(TRACKS.map((t) => JSON.stringify([t.tune, t.chords, t.bass]))).size).toBe(100);
    const minutes = (LENGTH / 4 / BPM);
    expect(minutes).toBeGreaterThan(4.4);
    expect(minutes).toBeLessThan(4.8);
    // The tempo is the rider's choice: neither the track nor the power changes it.
    const mixer = new Mixer(seeded(4));
    for (const bpm of [BPM, 110]) {
      const lengths = new Set([0, 3, 6].flatMap((zone) => Array.from({ length: 40 }, () => mixer.tick(zone, bpm).seconds)));
      expect([...lengths]).toEqual([60 / bpm / 4]);
    }
    expect(parseSettings({ sound: { bpm: 500 } }).sound.bpm).toBe(MAX_BPM);
    expect(parseSettings({}).sound.bpm).toBe(BPM);
  });

  it('have drums, bass and a tune, and more in harder zones', () => {
    for (let i = 0; i < TRACKS.length; i++) {
      const parts = new Set(whole(i, 3).map((v) => v.part));
      for (const part of ['kick', 'snare', 'hat', 'bass', 'lead', 'stab'] as const) expect(parts).toContain(part);
      expect(whole(i, 6).length).toBeGreaterThan(whole(i, 1).length);
      for (let beat = 0; beat < 64; beat += 4) expect(voices(TRACKS[i], 16 * BAR + beat, 3).some((v) => v.part === 'kick')).toBe(true);
      for (const v of whole(i, 6)) if (v.note) expect(v.note).toBeGreaterThan(20);
    }
  });
});

describe('arrangement', () => {
  const parts = (bar: number) => new Set(Array.from({ length: BAR }, (_, i) => voices(TRACKS[0], bar * BAR + i, 3)).flat().map((v) => v.part));

  it('builds up in layers, breaks twice and thins out at the end', () => {
    expect([...parts(0)].sort()).toEqual(['hat', 'kick']);
    expect(parts(4)).toContain('bass');
    expect(parts(8)).toContain('snare');
    expect(parts(8)).toContain('stab');
    expect(parts(8)).not.toContain('lead');
    expect(parts(16)).toContain('lead');
    for (const bar of [48, 96]) expect(parts(bar)).not.toContain('kick');
    expect(parts(88)).not.toContain('lead');
    expect(parts(104)).toContain('arp');
    expect([...parts(148)].sort()).toEqual(['bass', 'hat', 'kick']);
  });
});

describe('mixer', () => {
  const run = (mixer: Mixer, ticks: number, riding = false) => Array.from({ length: ticks }, () => mixer.tick(3, BPM, riding));

  it('takes 12 to 15 seconds on a ride and 2 to 3 in the menus, at any tempo', () => {
    for (let bpm = 100; bpm <= MAX_BPM; bpm += 4) {
      const seconds = (riding: boolean) => (blendFor(bpm, riding).length * 60) / bpm / 4;
      expect(seconds(true)).toBeGreaterThanOrEqual(11.5);
      expect(seconds(true)).toBeLessThanOrEqual(15.1);
      expect(seconds(false)).toBeGreaterThanOrEqual(2);
      expect(seconds(false)).toBeLessThanOrEqual(3.2);
      for (const riding of [true, false]) expect(blendFor(bpm, riding).swap % 8).toBe(0);
    }
  });

  it('brings the new tune in over the old bass, then hands the bass over', () => {
    const blend = blendFor(BPM, true);
    const before = mixGains('lead', blend.swap - 1, blend);
    expect(before.in).toBeGreaterThan(0.9);
    expect(mixGains('bass', blend.swap - 1, blend)).toEqual({ out: 1, in: 0 });
    expect(mixGains('bass', blend.swap, blend)).toEqual({ out: 0, in: 1 });
    expect(mixGains('kick', blend.swap, blend)).toEqual({ out: 0, in: 1 });
    expect(mixGains('hat', 0, blend).in).toBeGreaterThan(0);
    expect(mixGains('hat', blend.length, blend).out).toBe(0);
    expect(mixGains('lead', blend.length, blend).out).toBe(0);
  });

  it('mixes into another track at the end of one, on the bar', () => {
    const mixer = new Mixer(seeded(1));
    const first = mixer.deck.track;
    const { length } = blendFor(BPM, true);
    run(mixer, LENGTH - length, true);
    expect(mixer.incoming).toBeNull();
    const blend = run(mixer, length - 1, true);
    expect(mixer.incoming!.step % BAR).toBe(mixer.deck.step % BAR);
    // One kick and bass at a time.
    for (const { notes } of blend) {
      expect(new Set(notes.filter((n) => n.part === 'kick' || n.part === 'bass').map((n) => n.track)).size).toBeLessThanOrEqual(1);
    }
    // The new tune sounds while the old track still has the bass.
    expect(blend.some(({ notes }) => {
      const bass = notes.find((n) => n.part === 'bass');
      return bass?.track === first && notes.some((n) => n.part === 'lead' && n.track !== first);
    })).toBe(true);
    run(mixer, 1, true);
    expect(mixer.incoming).toBeNull();
    expect(mixer.deck.track).not.toBe(first);
  });

  it('skips quickly in the menus from the next beat, and over eight bars from the next bar on a ride', () => {
    for (const [riding, wait] of [[false, 4], [true, BAR]] as const) {
      const mixer = new Mixer(seeded(2));
      run(mixer, 1, riding);
      const name = mixer.skip();
      run(mixer, wait - 1, riding);
      expect(mixer.incoming).toBeNull();
      run(mixer, 1, riding);
      expect(mixer.incoming).not.toBeNull();
      run(mixer, blendFor(BPM, riding).length - 1, riding);
      expect(mixer.incoming).toBeNull();
      expect(TRACKS[mixer.deck.track].name).toBe(name);
    }
  });

  const skips = (mixer: Mixer, count: number) => {
    const names = [mixer.current];
    for (let i = 0; i < count; i++) {
      names.push(mixer.skip());
      run(mixer, blendFor(BPM, false).length + 4);
    }
    return names;
  };

  it('at random does not repeat for sixty songs, and takes turns between hard and mellow', () => {
    const names = skips(new Mixer(seeded(3)), 150);
    for (let i = MEMORY; i < names.length; i++) expect(names.slice(i - MEMORY + 1, i)).not.toContain(names[i]);
    expect(new Set(names).size).toBeGreaterThan(80);
    const hard = names.map((name) => bright(TRACKS.find((t) => t.name === name)!));
    for (let i = 2; i < hard.length; i++) expect(hard[i] === hard[i - 1] && hard[i] === hard[i - 2]).toBe(false);
  });

  it('offers a thumbed-down track less often, the more thumbs the rarer', () => {
    const heard = (downs: number) => {
      const mixer = new Mixer(seeded(8));
      mixer.setDislikes(downs ? { 'Blue Hour': downs } : {});
      return skips(mixer, 1500).filter((name) => name === 'Blue Hour').length;
    };
    const [liked, once, often] = [heard(0), heard(1), heard(5)];
    expect(once).toBeLessThan(liked);
    expect(often).toBeLessThan(once / 3);
  });

  it('plays a playlist in order, round and round, and random again without one', () => {
    const mixer = new Mixer(seeded(5));
    const list = ['Blue Hour', 'Iron Chimes', 'Metronome'];
    mixer.setList(list);
    expect(skips(mixer, 4)).toEqual([...list, ...list.slice(0, 2)]);
    mixer.setList([]);
    expect(new Set(skips(mixer, 8)).size).toBeGreaterThan(5);
  });
});

describe('sound', () => {
  it('stays silent, without errors, where there is no audio', () => {
    const sound = new Sound({ musicVolume: 50, effectsVolume: 50, ownMusic: false, muted: false, bpm: BPM });
    sound.unlock();
    sound.music(true, 3);
    sound.effect('blip');
    expect(sound.playing).toBe(false);
  });

  it('is on until the rider switches it off, also over older saved settings', () => {
    const read = (sound: object | undefined) => parseSettings({ sound }).sound.muted;
    expect(read(undefined)).toBe(false);
    expect(read({ muted: true })).toBe(false);
    expect(read({ muted: true, chosen: true })).toBe(true);
  });
});

describe('thumbs', () => {
  it('up fills the Favs playlist, down counts and takes it out again, and both say so', () => {
    const settings = parseSettings({});
    expect(rate(settings, 'Blue Hour', true)).toBe('Added to your Favs playlist.');
    expect(rate(settings, 'Blue Hour', true)).toBe('Already in your Favs playlist.');
    expect(settings.playlists.find((p) => p.id === FAVS)!.songs).toEqual(['Blue Hour']);
    expect(rate(settings, 'Blue Hour', false)).toBe('Random play will offer it about half as often. Taken out of Favs.');
    expect(rate(settings, 'Blue Hour', false)).toBe('Random play will offer it about a quarter as often.');
    expect(settings.dislikes).toEqual({ 'Blue Hour': 2 });
    expect(parseSettings(JSON.parse(JSON.stringify(settings))).dislikes).toEqual({ 'Blue Hour': 2 });
    expect(rate(settings, 'Blue Hour', true)).toBe('Added to your Favs playlist. Back to normal in random play.');
    expect(settings.dislikes).toEqual({});
  });
});

describe('reordering a playlist', () => {
  it('puts a dragged song before the one it was dropped on, in either direction', () => {
    const moved = (from: number, to: number) => {
      const songs = ['a', 'b', 'c', 'd'];
      moveSong(songs, from, to);
      return songs.join('');
    };
    expect(moved(0, 3)).toBe('bcad');
    expect(moved(0, 4)).toBe('bcda');
    expect(moved(3, 0)).toBe('dabc');
    expect(moved(2, 2)).toBe('abcd');
    expect(moved(2, 3)).toBe('abcd');
    expect(moved(9, 0)).toBe('abcd');
  });
});

describe('putting a song into a playlist', () => {
  it('offers Favs even before it exists, and fills any list or a new one', () => {
    const settings = parseSettings({});
    expect(targets(settings).map((p) => p.name)).toEqual(['Favs']);
    expect(addToPlaylist(settings, FAVS, 'Blue Hour')).toBe('Added to your Favs playlist.');
    expect(addToPlaylist(settings, 'list-a', 'Blue Hour')).toBe('Added to Playlist 2.');
    expect(addToPlaylist(settings, 'list-a', 'Blue Hour')).toBe('Already in Playlist 2.');
    expect(targets(settings).map((p) => p.songs)).toEqual([['Blue Hour'], ['Blue Hour']]);
  });
});
