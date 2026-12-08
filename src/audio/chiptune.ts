/**
 * Sound made on the spot with WebAudio: the mixed music (tracks.ts, mixer.ts)
 * and the effects.
 */
import { Mixer, type Note } from './mixer';
import { CLASSIC, TRACKS } from './tracks';

export type Effect = 'blip' | 'beep' | 'go' | 'finish' | 'bell';

export interface SoundSettings {
  /** 0..100 */
  musicVolume: number;
  /** 0..100 */
  effectsVolume: number;
  /** The rider plays music from somewhere else: no soundtrack, only the effects. */
  ownMusic: boolean;
  muted: boolean;
  /** Tempo of the music. */
  bpm: number;
  /** The rider has switched sound on or off themselves; until then it is on. */
  chosen?: boolean;
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export class Sound {
  settings: SoundSettings;
  private context: AudioContext | null = null;
  private tunes: GainNode | null = null;
  private effects: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer = 0;
  readonly mixer = new Mixer();
  private next = 0;
  private zone = 0;
  /** On a ride the blends are long. */
  private riding = false;

  constructor(settings: SoundSettings) {
    this.settings = settings;
  }

  /** Browsers only allow sound after the user has done something. Call this from a click or key. */
  unlock(): void {
    if (typeof AudioContext === 'undefined') return;
    if (!this.context) {
      this.context = new AudioContext();
      this.tunes = this.context.createGain();
      this.effects = this.context.createGain();
      // Glues the drums and bass together and keeps the peaks from crackling.
      const punch = this.context.createDynamicsCompressor();
      punch.threshold.value = -18;
      punch.ratio.value = 6;
      this.tunes.connect(punch).connect(this.context.destination);
      this.effects.connect(punch);
      this.noise = this.context.createBuffer(1, this.context.sampleRate / 4, this.context.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.apply();
    }
    if (this.context.state === 'suspended') void this.context.resume();
  }

  /** Takes over changed settings. */
  apply(): void {
    const level = (percent: number) => (this.settings.muted ? 0 : (percent / 100) * 0.5);
    // Notes already planned ahead are silenced too.
    if (this.tunes) this.tunes.gain.value = this.settings.ownMusic ? 0 : level(this.settings.musicVolume);
    if (this.effects) this.effects.gain.value = level(this.settings.effectsVolume);
  }

  get playing(): boolean {
    return this.timer !== 0;
  }

  /** Starts or stops the music, and sets how hard it goes. */
  music(on: boolean, zone: number, riding = false): void {
    this.zone = zone;
    this.riding = riding;
    const wanted = on && !this.settings.ownMusic && !this.settings.muted && this.context?.state === 'running';
    if (wanted && !this.timer) {
      this.next = this.context!.currentTime + 0.05;
      this.timer = window.setInterval(() => this.schedule(), 25);
    } else if (!wanted && this.timer) {
      clearInterval(this.timer);
      this.timer = 0;
    }
  }

  /** Where in the bar the listener is, counted in beats; null while there is no music. */
  beat(): number | null {
    if (!this.timer || !this.context) return null;
    // The mixer runs a little ahead of what can be heard.
    const ahead = (this.next - this.context.currentTime) / (60 / this.settings.bpm / 4);
    return (this.mixer.deck.step - ahead) / 4;
  }

  /** Quick-mixes into another track. Returns its name. */
  skip(): string {
    return this.mixer.skip();
  }

  private schedule(): void {
    const context = this.context!;
    // After a stall, skip ahead instead of playing the backlog at once.
    if (this.next < context.currentTime - 0.2) this.next = context.currentTime;
    // Hidden browser tabs run timers once a second, so plan further ahead there.
    const ahead = document.hidden ? 1.5 : 0.2;
    while (this.next < context.currentTime + ahead) {
      const { notes, seconds } = this.mixer.tick(this.zone, this.settings.bpm, this.riding);
      for (const note of notes) this.play(note, this.next, seconds);
      this.next += seconds;
    }
  }

  private play(v: Note, at: number, length: number): void {
    const { leadWave, bassWave, timbre: t = CLASSIC } = TRACKS[v.track];
    const gain = v.gain * t.level;
    const tone = (type: OscillatorType, from: number, lasts: number, level: number, to = from, cut = 0, q = 1) =>
      this.tone(type, from, at, lasts, Math.max(0.002, level * gain), to, cut, q);
    switch (v.part) {
      case 'bass':
        return tone(bassWave, hz(v.note), length * t.bassHold, (t.bassQ > 4 ? 0.3 : 0.42) * (t.bassLevel ?? 1), hz(v.note), t.bassCut, t.bassQ);
      case 'stab':
        // Root and fifth, a hair out of tune, for weight.
        tone('sawtooth', hz(v.note), length * t.stabHold, 0.15, hz(v.note), t.stabCut);
        return tone('sawtooth', hz(v.note + 7) * 1.004, length * t.stabHold, 0.13, hz(v.note + 7), t.stabCut);
      case 'pad':
        return tone('triangle', hz(v.note), length * 15, 0.07, hz(v.note), 1200);
      case 'arp':
        return t === CLASSIC ? tone('square', hz(v.note), length * 0.6, 0.05) : tone('triangle', hz(v.note), length * 1.2, 0.09);
      case 'lead':
        if (leadWave === 'bell') {
          // A struck bell: the note, plus two partials that are deliberately out of tune with it.
          // A pure ringing note carries a long way, so it is struck softly.
          tone('sine', hz(v.note), length * 6, 0.17);
          tone('sine', hz(v.note) * 2.76, length * 3, 0.055);
          return tone('sine', hz(v.note) * 5.4, length * 1.5, 0.028);
        }
        {
          const level = leadWave === 'square' ? 0.18 : leadWave === 'sawtooth' ? 0.22 : 0.3;
          return tone(leadWave, hz(v.note), length * t.leadHold, level, hz(v.note), t.leadCut);
        }
      case 'kick':
        return tone('sine', 170, 0.13, 1, 38);
      case 'snare':
        tone('triangle', 220, 0.08, 0.35, 110);
        return this.hiss(at, 0.14, 0.45 * gain, 1200);
      case 'hat':
        return this.hiss(at, 0.03, t.hatLevel * gain, t.hatCut);
      case 'crash':
        return this.hiss(at, 0.6, (t === CLASSIC ? 0.22 : 0.12) * gain, 4000);
    }
  }

  private tone(type: OscillatorType, from: number, at: number, length: number, level: number, to = from, cut = 0, q = 1, out = this.tunes!): void {
    const context = this.context!;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, at);
    if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    if (cut) {
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cut;
      filter.Q.value = q;
      oscillator.connect(filter).connect(gain);
    } else oscillator.connect(gain);
    gain.connect(out);
    oscillator.start(at);
    oscillator.stop(at + length);
  }

  private hiss(at: number, length: number, level: number, cut: number): void {
    const context = this.context!;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = this.noise;
    filter.type = 'highpass';
    filter.frequency.value = cut;
    gain.gain.setValueAtTime(Math.max(0.002, level), at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    source.connect(filter).connect(gain).connect(this.tunes!);
    source.start(at);
    source.stop(at + length);
  }

  effect(kind: Effect): void {
    if (!this.settings.effectsVolume || this.settings.muted || this.context?.state !== 'running') return;
    const now = this.context.currentTime;
    const notes = (list: number[], gap: number, length: number, level = 0.25) =>
      list.forEach((n, i) => this.tone('square', hz(n), now + i * gap, length, level, hz(n), 0, 1, this.effects!));
    if (kind === 'blip') notes([83, 88], 0.06, 0.12, 0.15);
    else if (kind === 'beep') notes([72], 0, 0.12);
    else if (kind === 'go') notes([84], 0, 0.4);
    else if (kind === 'finish') notes([67, 72, 76, 79, 76, 79, 84], 0.13, 0.22);
    else notes([96, 96], 0.14, 0.25, 0.18);
  }
}
