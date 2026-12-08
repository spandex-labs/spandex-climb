import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Sound, type SoundSettings } from '../src/audio/chiptune';
import { BPM } from '../src/audio/tracks';
import { parseSettings } from '../src/storage/settings';

/** Enough of WebAudio to see which volume control each sound goes through. */
function fakeAudio() {
  const gains: { gain: { value: number } }[] = [];
  const played: unknown[] = [];
  const param = () => ({ value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
  const node = (extra: object = {}) => ({ connect: vi.fn((to: unknown) => to), start: vi.fn(), stop: vi.fn(), ...extra });
  class Context {
    state = 'running';
    currentTime = 0;
    sampleRate = 8000;
    destination = node();
    createGain() {
      const made = node({ gain: param() });
      gains.push(made as unknown as { gain: { value: number } });
      return made;
    }
    createDynamicsCompressor = () => node({ threshold: param(), ratio: param() });
    createBuffer = () => ({ getChannelData: () => new Float32Array(10) });
    createOscillator = () => node({ frequency: param() });
    createBiquadFilter = () => node({ frequency: param(), Q: param() });
    createBufferSource = () => {
      const made = node();
      played.push(made);
      return made;
    };
  }
  vi.stubGlobal('AudioContext', Context);
  return { gains };
}

const settings = (over: Partial<SoundSettings> = {}): SoundSettings => ({ musicVolume: 80, effectsVolume: 40, ownMusic: false, muted: false, bpm: BPM, ...over });

describe('my own music', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('silences the soundtrack and leaves the effects', () => {
    const { gains } = fakeAudio();
    const sound = new Sound(settings({ ownMusic: true }));
    sound.unlock();
    const [music, effects] = gains;
    expect(music.gain.value).toBe(0);
    expect(effects.gain.value).toBeCloseTo(0.2);
    sound.music(true, 3);
    expect(sound.playing).toBe(false);
    gains.length = 0;
    for (const kind of ['blip', 'beep', 'go', 'finish', 'bell'] as const) sound.effect(kind);
    expect(gains.length).toBeGreaterThan(5);
  });

  it('has a volume each for music and effects', () => {
    const { gains } = fakeAudio();
    const sound = new Sound(settings());
    sound.unlock();
    const [music, effects] = gains;
    expect([music.gain.value, effects.gain.value]).toEqual([0.4, 0.2]);
    sound.settings.muted = true;
    sound.apply();
    expect([music.gain.value, effects.gain.value]).toEqual([0, 0]);
  });

  it('remembers the choice and both volumes, and carries old settings over', () => {
    const saved = parseSettings({ sound: { musicVolume: 10, effectsVolume: 90, ownMusic: true }, musicHintSeen: true });
    expect(parseSettings(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(saved.sound).toMatchObject({ musicVolume: 10, effectsVolume: 90, ownMusic: true });
    expect(parseSettings({}).sound).toMatchObject({ musicVolume: 50, effectsVolume: 50, ownMusic: false });
    expect(parseSettings({}).musicHintSeen).toBe(false);
    expect(parseSettings({ sound: { volume: 70, music: false, sfx: false } }).sound).toMatchObject({ musicVolume: 70, effectsVolume: 0, ownMusic: true });
  });

  it('never asks for the media keys', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
    for (const file of [...files('src'), ...files('electron')]) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/mediaSession|globalShortcut|MediaPlayPause|MediaTrack/);
    }
  });
});
