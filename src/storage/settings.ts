import type { SoundSettings } from '../audio/chiptune';
import { BPM, MAX_BPM, MIN_BPM } from '../audio/tracks';
import type { SceneryId } from '../game/scenery/types';
import { parseWardrobe, type Wardrobe } from '../game/wardrobe';
import { newSceneryId, newWorkoutId, renameKeys } from './legacyIds';
import { isDateKey, type CalendarEntry } from '../workout/calendar';
import type { GhostChoice } from '../workout/ghost';
import type { Control } from '../workout/scoring';

export interface PlanProgress {
  id: string;
  /** Sessions ridden or ticked off, as "week-session" counted from 0. */
  done: string[];
}

export interface FtpChange {
  from: number;
  to: number;
  date: number;
  source: 'test' | 'heart rate' | 'recent power';
}

export interface Rider {
  id: string;
  name: string;
  ftp: number;
  /** When the FTP was last set, epoch milliseconds; 0 if unknown. */
  ftpDate: number;
  /** The last change the app made by itself, so that it can be undone. */
  ftpChange: FtpChange | null;
  /** Every FTP the rider has had, oldest first. */
  ftpLog: { date: number; ftp: number }[];
  /** A suggested FTP the rider turned down; only a higher one is offered again. */
  ftpDeclined: number;
  /** Let heart rate nudge the FTP over time. */
  autoFtp: boolean;
  restingHr: number;
  riderKg: number;
  bikeKg: number;
  rampStart: '100w' | 'ftp50';
  /** Percent of a climb's gradient sent to the trainer. 100 is the real road. */
  difficulty: number;
  /** Fastest time up each climb, seconds. */
  /** Best climb times in seconds, filed under `recordKey`. */
  bests: Record<string, number>;
  plan: PlanProgress | null;
  /** The ride mode chosen last time. */
  control: Control;
  /** Seconds over which ERG eases into a new target. */
  smoothing: number;
  /** Hard mode resistance, percent. */
  calibration: number;
  /** Default cadence window for ERG scoring. */
  cadenceLow: number;
  cadenceHigh: number;
  /** Planned training days. */
  calendar: CalendarEntry[];
  /** Which ghost to race, per workout. */
  ghosts: Record<string, GhostChoice>;
  /** Badge id to the time it was earned. */
  badges: Record<string, number>;
  /** Glitter earned by riding; null until the rides so far have been counted. */
  glitter: number | null;
  /** What has been won in the locker room, and what is worn. */
  wardrobe: Wardrobe;
  /** Years; 0 when not given. */
  age: number;
  /** Measured maximum heart rate; 0 to estimate it from age. */
  maxHr: number;
  /** The rider's own tops of heart-rate zones 1 to 4; null to work them out. */
  hrZones: number[] | null;
  /** Take power away as the heart nears the limit. Off unless asked for. */
  hrGuard: boolean;
  /** The limit is the maximum heart rate plus this. */
  hrMargin: number;
  /** The level whose medal has been presented; null until first counted. */
  medalSeen: number | null;
}

export interface Arcade {
  badges: boolean;
  levels: boolean;
}

export interface Settings {
  riders: Rider[];
  riderId: string;
  scanlines: boolean;
  debug: boolean;
  scenery: SceneryId;
  /** Pick a scene by lot for each ride. */
  randomScenery: boolean;
  sound: SoundSettings;
  arcade: Arcade;
  playlists: Playlist[];
  /** The playlist that is playing, or '' for random. */
  playlist: string;
  /** Thumbs down given to each track, by name. */
  dislikes: Record<string, number>;
  /** The tip about playing your own music has been read. */
  musicHintSeen: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  /** Track names. */
  songs: string[];
}

function parsePlaylists(value: unknown): Playlist[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.songs))
    .map((p) => ({ id: p.id, name: p.name.slice(0, 40), songs: p.songs.filter((s: unknown) => typeof s === 'string' && s !== 'Call Me On').slice(0, 500) }));
}

export const FIRST_RIDER = 'rider-1';

const KEY = 'spandex-climb.settings';

const clamp = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;

export function makeRider(id: string, name: string, from: Partial<Rider> = {}): Rider {
  return {
    id,
    name: (typeof from.name === 'string' && from.name.trim()) || name,
    ftp: clamp(from.ftp, 50, 600, 220),
    ftpDate: clamp(from.ftpDate, 0, 1e14, 0),
    ftpChange: from.ftpChange ?? null,
    ftpLog: Array.isArray(from.ftpLog) ? from.ftpLog.filter((p) => Number.isFinite(p?.date) && Number.isFinite(p?.ftp)) : [],
    ftpDeclined: clamp(from.ftpDeclined, 0, 600, 0),
    autoFtp: from.autoFtp === true,
    restingHr: clamp(from.restingHr, 35, 100, 60),
    riderKg: clamp(from.riderKg, 30, 200, 75),
    bikeKg: clamp(from.bikeKg, 5, 30, 8),
    rampStart: from.rampStart === 'ftp50' ? 'ftp50' : '100w',
    difficulty: clamp(from.difficulty, 25, 100, 100),
    bests: renameKeys(from.bests, newSceneryId),
    plan: from.plan && Array.isArray(from.plan.done) ? from.plan : null,
    control: from.control === 'hard' ? 'hard' : 'erg',
    smoothing: clamp(from.smoothing, 3, 10, 5),
    calibration: clamp(from.calibration, 50, 150, 100),
    cadenceLow: clamp(from.cadenceLow, 40, 130, 85),
    cadenceHigh: clamp(from.cadenceHigh, 45, 140, 95),
    calendar: Array.isArray(from.calendar)
      ? from.calendar
          .filter((e) => typeof e?.id === 'string' && isDateKey(e.date))
          .map((e) => (e.workoutId ? { ...e, workoutId: newWorkoutId(e.workoutId) } : e))
      : [],
    ghosts: renameKeys(from.ghosts, newWorkoutId),
    badges: { ...from.badges },
    glitter: typeof from.glitter === 'number' && from.glitter >= 0 ? from.glitter : null,
    wardrobe: parseWardrobe(from.wardrobe),
    age: clamp(from.age, 0, 110, 0),
    maxHr: clamp(from.maxHr, 0, 240, 0),
    hrZones:
      Array.isArray(from.hrZones) && from.hrZones.length === 4 && from.hrZones.every((z, i, all) => Number.isFinite(z) && z > (all[i - 1] ?? 0) && z <= 240)
        ? from.hrZones
        : null,
    hrGuard: from.hrGuard === true,
    hrMargin: clamp(from.hrMargin, -40, 15, 0),
    medalSeen: typeof from.medalSeen === 'number' && from.medalSeen >= 1 ? from.medalSeen : null,
  };
}

/** Accepts anything found in storage, including the single-rider layout of earlier versions. */
/** Earlier versions had one volume, and switches for music and effects. */
type OldSound = Partial<SoundSettings> & { volume?: number; music?: boolean; sfx?: boolean };

export function parseSettings(raw: unknown): Settings {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Partial<Settings> & Partial<Rider>;
  const stored = Array.isArray(data.riders) ? data.riders.filter((r) => /^[a-z0-9-]{1,40}$/.test(r?.id ?? '')) : [];
  // Before profiles, FTP and weights sat at the top level: they become the first rider.
  const riders = stored.length
    ? stored.map((r) => makeRider(r.id, 'Rider', r))
    : [makeRider(FIRST_RIDER, 'Rider 1', { ...data, name: undefined })];
  const sound: OldSound = data.sound ?? {};
  const volume = clamp(sound.volume, 0, 100, 50);
  return {
    riders,
    riderId: riders.some((r) => r.id === data.riderId) ? data.riderId! : riders[0].id,
    scanlines: data.scanlines ?? true,
    debug: data.debug ?? false,
    scenery: newSceneryId(data.scenery ?? 'shore') as SceneryId,
    randomScenery: data.randomScenery === true,
    sound: {
      musicVolume: clamp(sound.musicVolume, 0, 100, volume),
      effectsVolume: clamp(sound.effectsVolume, 0, 100, sound.sfx === false ? 0 : volume),
      ownMusic: sound.ownMusic ?? sound.music === false,
      // On unless this rider has switched it off, also for settings saved earlier.
      muted: data.sound?.chosen ? !!data.sound.muted : false,
      bpm: clamp(data.sound?.bpm, MIN_BPM, MAX_BPM, BPM),
      chosen: !!data.sound?.chosen,
    },
    musicHintSeen: data.musicHintSeen === true,
    playlists: parsePlaylists(data.playlists),
    playlist: typeof data.playlist === 'string' ? data.playlist : '',
    dislikes: Object.fromEntries(
      Object.entries(data.dislikes ?? {}).filter(([, n]) => Number.isInteger(n) && (n as number) > 0),
    ) as Record<string, number>,
    arcade: {
      badges: data.arcade?.badges ?? false,
      levels: data.arcade?.levels ?? true,
    },
  };
}

export function loadSettings(): Settings {
  try {
    return parseSettings(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    // Corrupt or blocked storage falls back to the defaults.
    return parseSettings({});
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Private browsing: settings just do not persist.
  }
}

/** Sets the FTP. Changes made by the app are noted so the rider can see and undo them. */
export function setFtp(rider: Rider, ftp: number, source: FtpChange['source'] | 'manual', now = Date.now()): void {
  const to = Math.round(clamp(ftp, 50, 600, rider.ftp));
  rider.ftpChange = source === 'manual' ? null : { from: rider.ftp, to, date: now, source };
  if (to !== rider.ftp) {
    // The first change also records what was there before.
    if (!rider.ftpLog.length) rider.ftpLog.push({ date: rider.ftpDate || now - 1, ftp: rider.ftp });
    rider.ftpLog.push({ date: now, ftp: to });
  }
  rider.ftp = to;
  rider.ftpDate = now;
}

export function undoFtp(rider: Rider, now = Date.now()): void {
  if (rider.ftpChange) setFtp(rider, rider.ftpChange.from, 'manual', now);
}

/** A new rider with an id that has never been used by one still on the list. */
export function addRider(s: Settings, name: string): Rider {
  const rider = makeRider(`rider-${Date.now().toString(36)}`, name.trim() || `Rider ${s.riders.length + 1}`);
  s.riders.push(rider);
  return rider;
}
