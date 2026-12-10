/** Screen flow and the glue between trainer, ride session and renderer. */
import type { HeartRateSensor } from './ble/heartRate';
import { TrainerControl } from './ble/control';
import { MockTrainer } from './ble/mock';
import type { CommandOutcome, Reading, StatusEvent, Trainer } from './ble/types';
import { drawConfetti } from './game/confetti';
import { drawText } from './game/font';
import type { Ctx } from './game/pixel';
import { H, W } from './game/pixel';
import { menuFinale, MENU_LAP, RUN_IN, runInAt, SPRINT_SPEED, sprinters } from './game/finale';
import { SceneRenderer } from './game/renderer';
import { setRoadName } from './game/roadPaint';
import { getScenery, SCENERY_LIST } from './game/scenery';
import { Sound } from './audio/chiptune';
import { BPM_STEP, MAX_BPM, MIN_BPM } from './audio/tracks';
import { nextButton, paintSpeaker, playlistButton, speakerButton, tempoControl } from './ui/speaker';
import { musicScreen } from './ui/screens/music';
import { nowPlaying } from './ui/nowPlaying';
import { isFav, rate } from './storage/taste';
import { ridePictures } from './game/ridePicture';
import type { SceneryId } from './game/scenery/types';
import { RideSession, type RideConfig, type RideMode, type TrainerCommand } from './ride';
import { awardBadges } from './storage/badges';
import { listRides, saveRide } from './storage/db';
import { loadImportedGhost } from './storage/ghosts';
import type { Other } from './game/others';
import { ghostAt, ghostFromRide, ghostGap, pickRide, type Ghost } from './workout/ghost';
import { FIRST_RIDER, loadSettings, saveSettings, setFtp, type Rider, type Settings } from './storage/settings';
import { suggestFtp } from './workout/autoFtp';
import type { FtpResult } from './workout/rampTest';
import { climbAltitude, climbFor, climbGrade, recordKey, type Climb } from './workout/climbs';
import { allPlans } from './storage/plans';
import { planSession } from './workout/plans';
import { button, el } from './ui/dom';
import { drawHud } from './ui/hud';
import { slopeAlong, Trail, type Slope } from './ui/slopeSign';
import { rideControls } from './ui/rideControls';
import { builderScreen } from './ui/screens/builder';
import { calendarScreen } from './ui/screens/calendar';
import { connectScreen } from './ui/screens/connect';
import { aboutScreen } from './ui/screens/about';
import { fitnessScreen } from './ui/screens/fitness';
import { historyScreen, newHistoryState } from './ui/screens/history';
import { boardScreen, type BoardState } from './ui/screens/planBoard';
import { plansScreen } from './ui/screens/plans';
import { ridersScreen } from './ui/screens/riders';
import { startScreen } from './ui/screens/start';
import { welcomeScreen } from './ui/screens/welcome';
import { resultsScreen, type ResultsData } from './ui/screens/results';
import { lockerScreen } from './ui/screens/locker';
import { Dancer } from './game/dancer';
import { drawLockerRoom, WORN } from './game/lockerRoom';
import { completed, lookOf, winItem } from './game/wardrobe';
import { settingsScreen, type SettingsTab } from './ui/screens/settings';
import { plannerScreen, type PlannerState } from './ui/screens/planner';
import { importFiles, setupScreen } from './ui/screens/setup';
import { newLibraryState } from './ui/libraryPanel';
import { prestartScreen } from './ui/screens/prestart';
import { maxHrOf, zonesOf } from './workout/heart';
import { testsScreen } from './ui/screens/tests';
import { titleScreen } from './ui/screens/title';
import { arrowFocus } from './ui/window';
import { glitterOf, glitterTotal, levelAt, levelDuring } from './workout/levels';
import { isTestKind, TESTS } from './workout/rampTest';
import { levelPanel } from './ui/levelPanel';
import type { Ride } from './workout/types';
import { formatTime, summarize, zoneIndex } from './workout/metrics';
import type { MeterInfo } from './ui/levelMeter';
import type { Workout } from './workout/types';

const SCREENS = {
  title: titleScreen,
  locker: lockerScreen,
  connect: connectScreen,
  setup: setupScreen,
  prestart: prestartScreen,
  builder: builderScreen,
  tests: testsScreen,
  history: historyScreen,
  settings: settingsScreen,
  results: resultsScreen,
  riders: ridersScreen,
  plans: plansScreen,
  planner: plannerScreen,
  board: boardScreen,
  fitness: fitnessScreen,
  calendar: calendarScreen,
  start: startScreen,
  music: musicScreen,
  welcome: welcomeScreen,
  about: aboutScreen,
};

export type ScreenName = keyof typeof SCREENS | 'ride';

export interface RideExtra {
  climb?: Climb;
  planKey?: string;
  planName?: string;
}

/** Seconds to dissolve between the road and the locker room. */
const FADE = 1.1;

/** Length of the finish celebration, and how soon a key or click may cut it short. */
const PARTY = 6;
const PARTY_MINIMUM = 1.2;

const NO_READING: Reading = { power: null, cadence: null, heartRate: null };

export class App {
  readonly settings: Settings = loadSettings();
  trainer: Trainer | null = null;
  heartRate: HeartRateSensor | null = null;
  /** Last pairing error, shown on the connect screen. */
  connectError = '';
  /** Plan shown on the plans screen, and whether it is being edited. */
  planOpen = { id: '', editing: false };
  /** Where BACK on the trainer screen leads. */
  connectBack: 'title' | 'settings' = 'settings';
  session: RideSession | null = null;
  /** The mouse, in the picture's pixels. */
  private pointer: [number, number] | null = null;
  /** What the ride under way has earned so far. */
  private meter: { began: number; rides: Pick<Ride, 'id' | 'startTime' | 'summary'>[]; at: number; earned: number; rose: number | null; level: number } = { began: 0, rides: [], at: -1, earned: 0, rose: null, level: 0 };
  /** Past slope of a free ride. */
  private trail: { ride: RideSession | null; line: Trail } = { ride: null, line: new Trail() };
  screen: ScreenName = 'title';
  settingsTab: SettingsTab = 'connect';
  /** Where BACK on the fitness screen leads: it opens from the menu and from the history. */
  fitnessFrom: 'title' | 'history' = 'title';
  selected: Workout | null = null;
  /** Workout open in the builder; survives leaving the screen. */
  draft: Workout | null = null;
  draftDirty = false;
  /** Search and filters of the workout library in the builder. */
  readonly library = newLibraryState();
  readonly history = newHistoryState();
  /** The plan being made. */
  planner: PlannerState | null = null;
  /** Your own plan being laid out. */
  board: BoardState | null = null;
  /** Which half of the locker room is open. */
  lockerTab: 'wear' | 'level' = 'wear';
  results: ResultsData | null = null;
  /** The ride waiting for START, and the screen it was asked for on. */
  pending: { workout: Workout; mode: RideMode; extra: RideExtra; back: ScreenName } | null = null;
  /** Connection problem to show on screen. */
  alert = '';
  /** The day last looked at in the calendar. */
  calendarDay = '';
  /** Set while building a workout for a calendar day: saving it puts it there. */
  scheduleDay = '';
  /** The calendar session being edited, which the saved workout replaces. */
  scheduleEntry = '';
  readonly sound = new Sound(this.settings.sound);
  /** What the sound effects have already reacted to. */
  private heard = { count: 0 };

  private readonly corner: HTMLElement;
  private readonly nowPlaying = nowPlaying((track, up) => this.rateTrack(track, up), (track) => isFav(this.settings, track));
  /** Where BACK on the music screen leads. */
  musicBack: ScreenName = 'title';
  private readonly scene: SceneRenderer;
  private readonly dancer = new Dancer();
  /** A medal being presented in the locker room. */
  private medal: { level: number; age: number } | null = null;
  /** The picture being faded out on the way in or out of the locker room, and how much is left. */
  private before: HTMLCanvasElement | null = null;
  private fade = 0;
  /** What the ride just finished won for the locker room, as an item id. */
  private won = '';
  private readonly ctx: Ctx;
  private readonly ui: HTMLElement;
  private controls: { refresh: () => void } | null = null;
  private readonly resistance = new TrainerControl((command) => this.sendToTrainer(command));
  /** Shown while a ride has ended but the trainer may still be holding on. */
  private releaseWarning: HTMLElement | null = null;
  /** The finish celebration between the last pedal stroke and the results. */
  /** The ghost as last seen on the road, kept for the finish. */
  private finishers: Other[] = [];
  private party: {
    /** Seconds into the ride to the velodrome that comes before the celebration; null once there. */
    runIn: number | null;
    age: number;
    speed: number;
    title: string;
    name: string;
    line: string;
  } | null = null;
  /** True while the rider is driving the menus with the keyboard. */
  private keyboard = false;
  private autosaved = 0;
  /** The ghost raced in the ride in progress. */
  private ghost: Ghost | null = null;
  /** Seconds into the menu backdrop's Roubaix loop. */
  private lap = 0;
  private wakeLock: WakeLockSentinel | null = null;
  /** Rider of the session in progress, and the plan session it belongs to. */
  private riding: { rider: Rider; planKey: string; planName: string } | null = null;

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    this.ctx = canvas.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;
    this.ui = ui;
    this.scene = new SceneRenderer(getScenery(this.settings.scenery));
    this.scene.reset(this.scene.scenery.previewAt);
    this.countMedals();
    this.persist();
    this.corner = el('div', { class: 'sound-corner' }, tempoControl((by) => this.changeTempo(by)), nextButton(() => this.nextTrack()), speakerButton(() => this.toggleMute()), playlistButton(() => this.openMusic()));
    document.body.append(this.corner, this.nowPlaying.root);
    this.sound.mixer.setDislikes(this.settings.dislikes);
    this.applyPlaylist();
    this.paintSound();
    this.listen();
    // The desktop app may play at once; a browser holds the sound until the first click or key.
    this.sound.unlock();
    void this.countGlitter().catch(() => undefined);
  }

  get rider(): Rider {
    return this.settings.riders.find((r) => r.id === this.settings.riderId) ?? this.settings.riders[0];
  }

  setRider(id: string): void {
    this.settings.riderId = id;
    // Anything showing the previous rider's data is out of date.
    this.results = null;
    this.persist();
  }

  /** Levels reached before medals were handed out are simply hung up. */
  private countMedals(): void {
    for (const rider of this.settings.riders) if (rider.glitter !== null) rider.medalSeen ??= levelAt(rider.glitter).level;
  }

  /** A level was reached whose medal is still waiting in the locker room. */
  get medalWaiting(): boolean {
    const { glitter, medalSeen } = this.rider;
    return this.settings.arcade.levels && glitter !== null && medalSeen !== null && levelAt(glitter).level > medalSeen;
  }

  get trainerReady(): boolean {
    return this.trainer?.state === 'connected';
  }

  persist(): void {
    saveSettings(this.settings);
    document.querySelector('#scanlines')?.classList.toggle('on', this.settings.scanlines);
  }

  setScenery(id: SceneryId): void {
    this.settings.scenery = id;
    this.settings.randomScenery = false;
    this.scene.scenery = getScenery(id);
    // Show off a good spot behind the menus.
    this.scene.reset(this.scene.scenery.previewAt);
    this.persist();
  }

  openTrainer(back: 'title' | 'settings'): void {
    this.connectBack = back;
    if (back === 'settings') this.settingsTab = 'connect';
    this.go('connect');
  }

  go(screen: ScreenName): void {
    if (screen !== 'locker') this.medal = null;
    else if (this.medalWaiting) {
      const rider = this.rider;
      rider.medalSeen = levelAt(rider.glitter!).level;
      this.medal = { level: rider.medalSeen, age: 0 };
      this.persist();
      this.sound.effect('finish');
    }
    if ((screen === 'locker') !== (this.screen === 'locker')) this.holdPicture();
    const refocus = this.keyboard && screen !== 'ride';
    this.screen = screen;
    this.controls = null;
    if (screen !== 'builder') this.scheduleDay = this.scheduleEntry = '';
    setRoadName(this.rider.name);
    this.scene.look = lookOf(this.rider.wardrobe);
    // After a ride on a drawn-by-lot scene, the menu shows the chosen one again.
    if (screen === 'title' && !this.session && this.scene.scenery.id !== this.settings.scenery) {
      this.scene.scenery = getScenery(this.settings.scenery);
      this.scene.reset(this.scene.scenery.previewAt);
    }
    if (screen === 'ride') {
      const controls = rideControls(this);
      this.controls = controls;
      this.ui.replaceChildren(controls.root);
    } else {
      this.ui.replaceChildren(SCREENS[screen](this));
    }
    // On the road the speaker sits with the ride buttons, clear of the HUD.
    this.corner.hidden = screen === 'ride';
    this.paintSound();
    // Keyboard riders land on a control, so the arrows work straight away.
    if (refocus) arrowFocus(this.ui, 'ArrowDown');
  }

  /** Re-renders screens that show connection state. Others keep what you are editing. */
  refreshScreen(): void {
    if (this.screen === 'title' || this.screen === 'connect') this.go(this.screen);
  }

  toast(message: string): void {
    const node = el('div', { class: 'toast', role: 'status' }, message);
    document.body.append(node);
    setTimeout(() => node.remove(), 6000);
  }

  setTrainer(trainer: Trainer): void {
    if (this.trainer && this.trainer !== trainer) {
      this.trainer.onStatus = null;
      this.trainer.disconnect();
      this.resistance.reset();
      this.resistance.held = false;
      this.clearReleaseWarning();
    }
    this.trainer = trainer;
    trainer.onStatus = (e) => this.onTrainerStatus(e);
  }

  setHeartRate(sensor: HeartRateSensor): void {
    if (this.heartRate) {
      this.heartRate.onStatus = null;
      this.heartRate.disconnect();
    }
    this.heartRate = sensor;
    // A missing strap never pauses the ride.
    sensor.onStatus = (e) => {
      if (e.state !== 'connecting') this.toast(e.message);
      this.refreshScreen();
    };
  }

  /** Trainer data, with the strap's heart rate taking priority. */
  read(): Reading {
    const reading = this.trainer?.read() ?? NO_READING;
    const strap = this.heartRate?.read() ?? null;
    return strap === null ? reading : { ...reading, heartRate: strap };
  }

  async useMockTrainer(): Promise<void> {
    const mock = new MockTrainer();
    this.setTrainer(mock);
    await mock.connect();
  }

  /** Gradient of the mountain on screen where the rider is now; flat elsewhere. */
  /** The slope of the road in the picture, for the sign on the ride screen. */
  private slopeOf(ride: RideSession): Slope {
    const { climb, mode } = ride.config;
    if (climb) return slopeAlong((m) => climbGrade(climb, Math.max(0, Math.min(climb.length, ride.distance + m))));
    if (mode === 'free' || ride.engine.targetFraction() === null) {
      // Set by hand, so only what has been is known.
      if (this.trail.ride !== ride) this.trail = { ride, line: new Trail() };
      const { line } = this.trail;
      line.add(ride.distance, ride.roadGrade());
      return slopeAlong((m) => line.at(ride.distance + m), 0);
    }
    // A workout on a mountain: the mountain's own road, as far as the ride itself has come.
    const road = climbFor(this.scene.scenery.id);
    if (!road) return slopeAlong(() => ride.roadGrade());
    return slopeAlong((m) => climbGrade(road, (((ride.distance + m) % road.length) + road.length) % road.length));
  }

  private sceneryGrade(): number {
    const climb = climbFor(this.scene.scenery.id);
    return climb ? climbGrade(climb, this.scene.travelled % climb.length) : 0;
  }

  private onTrainerStatus(e: StatusEvent): void {
    if (e.state === 'connected') {
      this.alert = '';
      // Targets must be written again after a reconnect.
      this.resistance.reset();
      if (this.session) this.toast(`${e.message}. Press space to resume.`);
      // A ride ended while the trainer was away: let go of it now.
      else if (this.resistance.held) void this.releaseTrainer();
    } else if (e.state !== 'connecting') {
      this.alert = e.message;
      this.session?.pause('TRAINER DISCONNECTED');
    }
    this.refreshScreen();
  }

  startFreeRide(extra: { planKey?: string; planName?: string } = {}): void {
    this.startRide(
      { id: 'free', name: 'Free ride', description: '', blocks: [{ type: 'freeride', duration: 8 * 3600 }] },
      'free',
      extra,
    );
  }

  startClimb(climb: Climb, extra: { planKey?: string; planName?: string } = {}): void {
    this.setScenery(climb.id);
    this.startRide(
      {
        id: `climb-${climb.id}`,
        name: `${climb.summit} from ${climb.from}`,
        description: '',
        blocks: [{ type: 'freeride', duration: 8 * 3600 }],
      },
      'climb',
      { ...extra, climb },
    );
  }

  /** Rides one session of the rider's training plan and ticks it off afterwards. */
  startPlanSession(planId: string, key: string): void {
    const workout = planSession(allPlans().find((p) => p.id === planId), key);
    const planName = allPlans().find((p) => p.id === planId)?.name;
    if (workout) this.startRide(workout, 'workout', { planKey: key, planName });
  }

  /** Every way into a ride comes through here: first the choice of ERG and scene. */
  startRide(workout: Workout, mode: RideMode, extra: RideExtra = {}): void {
    if (!this.trainerReady) {
      this.toast('Connect a trainer first');
      this.openTrainer('title');
      return;
    }
    const back = this.screen === 'prestart' || this.screen === 'ride' ? 'title' : this.screen;
    this.pending = { workout, mode, extra, back };
    this.go('prestart');
  }

  /** Starts the ride that was set up. */
  launch(): void {
    if (!this.pending || !this.trainerReady) return;
    const { workout, mode, extra } = this.pending;
    this.pending = null;
    // A climb is ridden on its own mountain; otherwise the pick, or the luck of the draw.
    const lot = SCENERY_LIST[Math.floor(Math.random() * SCENERY_LIST.length)].id;
    const scenery = getScenery(extra.climb?.id ?? (this.settings.randomScenery ? lot : this.settings.scenery));
    this.scene.scenery = scenery;
    this.heard = { count: 0 };
    this.won = '';
    this.sound.unlock();
    // The first-run tip about music is not for riders who have already ridden.
    this.settings.musicHintSeen = true;
    this.persist();
    this.scene.reset(0);
    const rider = this.rider;
    const road = extra.climb ? undefined : climbFor(scenery.id);
    const maxHr = maxHrOf(rider);
    const config: RideConfig = {
      // An ERG workout on a mountain rides the mountain's own road.
      scenicGrade: road && ((distance) => climbGrade(road, distance % road.length)),
      scenicStart: road && climbAltitude(road, 0),
      hrLimit: rider.hrGuard && maxHr ? maxHr + rider.hrMargin : undefined,
      workout,
      mode,
      ftp: rider.ftp,
      mass: rider.riderKg + rider.bikeKg,
      crr: scenery.crr,
      climb: extra.climb,
      difficulty: rider.difficulty / 100,
      control: rider.control,
      smoothing: rider.smoothing,
      calibration: rider.calibration,
      cadenceWindow: [Math.min(rider.cadenceLow, rider.cadenceHigh), Math.max(rider.cadenceLow, rider.cadenceHigh)],
    };
    this.session = new RideSession(config);
    this.meter = { began: Date.now(), rides: [], at: -1, earned: 0, rose: null, level: 0 };
    this.lookUpRides(this.session, rider);
    this.riding = { rider, planKey: extra.planKey ?? '', planName: extra.planName ?? '' };
    this.resistance.reset();
    this.clearReleaseWarning();
    this.autosaved = 0;
    this.alert = '';
    this.ghost = null;
    if (mode === 'workout' || mode === 'free' || mode === 'climb') void this.loadGhost(this.session, rider);
    void this.keepAwake();
    this.go('ride');
  }

  private async loadGhost(ride: RideSession, rider: Rider): Promise<void> {
    const id = ride.config.workout.id;
    const choice = rider.ghosts[id] ?? 'off';
    if (choice === 'off') return;
    let ghost: Ghost | null;
    if (choice === 'file') ghost = loadImportedGhost(id);
    else {
      const mine = (await listRides().catch(() => [])).filter((r) => (r.riderId ?? FIRST_RIDER) === rider.id);
      const past = pickRide(mine, id, choice);
      ghost = past ? ghostFromRide(past, choice === 'best' ? 'BEST' : 'LAST') : null;
    }
    if (this.session !== ride) return;
    this.ghost = ghost;
    if (!ghost) this.toast(choice === 'file' ? 'No ghost file imported for this ride' : 'No earlier ride to race yet');
  }

  /** The ghost, placed on the road relative to the rider. */
  private others(ride: RideSession): Other[] {
    if (!this.ghost) return [];
    const ghost = ghostAt(this.ghost, ride.elapsed);
    return [{
      id: 'ghost',
      ahead: ghost.distance - ride.distance,
      speed: ride.phase === 'riding' ? ghost.speed : 0,
      label: this.ghost.rider.toUpperCase().slice(0, 12),
      kind: 'ghost',
    }];
  }

  /** Effects follow what just happened. */
  private soundtrack(ride: RideSession): void {
    const heard = this.heard;
    const count = ride.phase === 'countdown' ? Math.ceil(ride.countdown) : 0;
    if (count !== heard.count) {
      if (count) this.sound.effect('beep');
      else if (heard.count) this.sound.effect('go');
      heard.count = count;
    }
  }

  openMusic(): void {
    if (this.screen !== 'music') this.musicBack = this.screen;
    this.go('music');
  }

  /** Gives the chosen playlist, or none for random, to the mixer. */
  applyPlaylist(): void {
    this.sound.mixer.setList(this.settings.playlists.find((p) => p.id === this.settings.playlist)?.songs ?? []);
  }

  /** Switches the sound and the game's music on, for buttons that ask to hear something. */
  soundOn(): void {
    this.sound.unlock();
    if (this.settings.sound.ownMusic) this.setOwnMusic(false);
    if (this.settings.sound.muted) this.toggleMute();
  }

  /** On: the soundtrack is silent and only the effects are heard. */
  setOwnMusic(on: boolean): void {
    this.sound.unlock();
    this.settings.sound.ownMusic = on;
    this.sound.apply();
    this.persist();
    this.paintSound();
  }

  private rateTrack(track: string, up: boolean): string {
    const said = rate(this.settings, track, up);
    this.persist();
    this.sound.mixer.setDislikes(this.settings.dislikes);
    this.applyPlaylist();
    return said;
  }

  playSong(key: string): void {
    const own = this.settings.sound.ownMusic;
    this.soundOn();
    this.toast(`♪ ${this.sound.mixer.play(key)}${own ? ' (My own music is now off)' : ''}`);
  }

  /** The speaker icons, in the corner and on the ride screen, and the next-track buttons beside them. */
  paintSound(): void {
    const { muted, ownMusic } = this.settings.sound;
    for (const node of document.querySelectorAll<HTMLElement>('.sound-toggle')) paintSpeaker(node, !muted);
    for (const node of document.querySelectorAll<HTMLElement>('.next-track, .tempo')) node.hidden = muted || ownMusic;
    for (const node of document.querySelectorAll<HTMLElement>('.tempo .bpm')) node.textContent = `${this.settings.sound.bpm} BPM`;
  }

  changeTempo(steps: number): void {
    const sound = this.settings.sound;
    sound.bpm = Math.max(MIN_BPM, Math.min(MAX_BPM, sound.bpm + steps * BPM_STEP));
    this.persist();
    this.paintSound();
  }

  nextTrack(): void {
    if (this.settings.sound.muted || this.settings.sound.ownMusic) return;
    this.sound.unlock();
    this.toast(`♪ ${this.sound.skip()}`);
  }

  toggleMute(): void {
    this.sound.unlock();
    this.settings.sound.muted = !this.settings.sound.muted;
    this.settings.sound.chosen = true;
    this.sound.apply();
    this.persist();
    this.paintSound();
    this.sound.effect('blip');
    this.toast(this.settings.sound.muted ? 'Sound off (M)' : 'Sound on (M)');
  }

  private async keepAwake(): Promise<void> {
    try {
      this.wakeLock = await navigator.wakeLock?.request('screen');
    } catch {
      // Not fatal: the screen may just dim.
    }
  }

  private sendToTrainer(command: TrainerCommand): Promise<CommandOutcome> {
    const trainer = this.trainer;
    if (!trainer?.canControl || !this.trainerReady) return Promise.resolve('failed');
    if (command.type === 'erg') return trainer.setTargetPower(command.watts);
    return trainer.setSimulation(command.grade, this.scene.scenery.crr, this.rider.riderKg + this.rider.bikeKg, command.expected);
  }

  /** Takes the resistance off after a ride, and says so plainly if the trainer would not. */
  private async releaseTrainer(): Promise<void> {
    this.clearReleaseWarning();
    if (!this.resistance.held) return;
    // False: refused. Null: a new ride or trainer has taken over, which needs no warning.
    if ((await this.resistance.release()) !== false || this.session) return;
    this.clearReleaseWarning();
    const retry = button('TRY AGAIN', () => void this.releaseTrainer(), 'small');
    const close = button('OK', () => this.clearReleaseWarning(), 'small');
    this.releaseWarning = el(
      'div',
      { class: 'release-warning', role: 'alert' },
      el('p', {}, 'The trainer did not confirm that it let go of the resistance. If it still feels hard, switch it off and on.'),
      el('div', { class: 'row' }, retry, close),
    );
    document.body.append(this.releaseWarning);
  }

  private clearReleaseWarning(): void {
    this.releaseWarning?.remove();
    this.releaseWarning = null;
  }

  update(dt: number): void {
    // Music plays everywhere while sound is on; on the road it follows the power zone.
    const now = this.session;
    this.sound.music(true, now?.phase === 'riding' ? zoneIndex(now.smoothPower / now.config.ftp) : 3, this.screen === 'ride');
    // On the main menu and in the locker room (a ride has no room for it), and only while there is something to hear.
    this.nowPlaying.show(this.sound.playing && (this.screen === 'title' || this.screen === 'locker') ? this.sound.mixer.heard : null);
    document.body.classList.toggle('in-locker', this.screen === 'locker');
    if (this.screen === 'locker') this.dancer.update(dt, this.settings.sound.bpm, this.sound.beat());
    if (this.medal && (this.medal.age += dt) > WORN) this.medal = null;
    this.fade = Math.max(0, this.fade - dt / FADE);
    this.trainer?.update(dt);
    const reading = this.read();
    const ride = this.session;
    if (this.party && this.party.runIn !== null) {
      this.runIn(dt, this.party, reading.cadence ?? 0);
      return;
    }
    if (this.party) {
      const party = this.party;
      party.age += dt;
      party.speed += (4 - party.speed) * Math.min(1, dt / 3);
      // A Roubaix finish is celebrated inside the velodrome, rolling on past the line.
      const finale = this.scene.scenery.id === 'cobbles' ? { toLine: -4 - party.age * party.speed } : null;
      // Whoever was there at the line is still there after it.
      const others = finale ? sprinters(finale.toLine) : this.finishers;
      this.scene.update(dt, { speed: party.speed, cadence: 0, ftpFraction: 0, grade: 0, cheer: true, finale, others });
      if (party.age >= PARTY) this.endParty();
      return;
    }
    if (!ride) {
      // Attract mode behind the menus.
      // With Roubaix picked, the backdrop rides into the velodrome and sprints, over and over.
      const roubaix = this.scene.scenery.id === 'cobbles';
      this.lap = roubaix ? this.lap + dt : 0;
      if (this.lap >= MENU_LAP) {
        // Round again, on another day.
        this.lap -= MENU_LAP;
        this.scene.weather.reset();
      }
      const finale = roubaix ? menuFinale(this.lap) : null;
      const toLine = finale?.toLine;
      const sprinting = toLine !== undefined && toLine > 0;
      this.scene.update(dt, {
        speed: toLine === undefined ? 7 : sprinting ? SPRINT_SPEED : 8,
        cadence: sprinting ? 115 : 72,
        ftpFraction: sprinting ? 1.5 : 0.6,
        grade: toLine === undefined ? this.sceneryGrade() : 0,
        cheer: toLine !== undefined && !sprinting,
        antics: !finale || (finale.toGate ?? 0) > 60,
        showcase: true,
        others: toLine === undefined ? [] : sprinters(toLine),
        finale,
      });
      return;
    }
    ride.update(dt, reading);

    const command = ride.command();
    // While paused, ease off so that restarting is not a leg press.
    if (this.trainer?.canControl && this.trainerReady) {
      this.resistance.want(
        ride.phase === 'paused' && command.type === 'erg' ? { type: 'erg', watts: Math.min(command.watts, 100) } : command,
        dt,
      );
    }

    const moving = ride.phase === 'riding';
    this.finishers = this.others(ride);
    this.scene.update(dt, {
      speed: moving ? ride.speed : 0,
      cadence: moving ? (ride.cadence ?? 0) : 0,
      ftpFraction: ride.smoothPower / ride.config.ftp,
      grade: ride.roadGrade(),
      antics: moving && !ride.isTest,
      others: this.finishers,
    });
    this.soundtrack(ride);

    if (ride.samples.length >= this.autosaved + 30) {
      this.autosaved = ride.samples.length;
      void saveRide(this.record(ride)).catch(() => {});
    }
    if (ride.phase === 'finished') this.endRide(ride);
  }

  /** The planned training is done and saved; now the velodrome comes into sight. */
  private runIn(dt: number, party: NonNullable<App['party']>, cadence: number): void {
    const finale = runInAt((party.runIn! += dt));
    const toLine = finale.toLine;
    const sprinting = toLine !== undefined;
    party.speed = sprinting ? SPRINT_SPEED : 8;
    this.scene.update(dt, {
      speed: party.speed,
      cadence: sprinting ? Math.max(110, cadence) : cadence || 85,
      ftpFraction: sprinting ? 1.5 : 0.7,
      grade: 0,
      others: sprinting ? sprinters(toLine) : [],
      finale,
    });
    if (party.runIn! >= RUN_IN) {
      party.runIn = null;
      this.sound.effect('finish');
    }
  }

  private record(ride: RideSession) {
    const planName = this.riding?.planName;
    return { ...ride.toRide(), riderId: this.riding?.rider.id, scenery: this.scene.scenery.id, ...(planName ? { planName } : {}), ...(this.won ? { won: this.won } : {}) };
  }

  /** Climb record and plan progress for the rider who just finished. */
  private reward(ride: RideSession): void {
    const rider = this.riding?.rider;
    if (!rider) return;
    const climb = ride.config.climb;
    if (climb && ride.endReason === 'complete') {
      const time = Math.round(ride.elapsed);
      const best = rider.bests[recordKey(climb.id)];
      if (best === undefined || time < best) {
        rider.bests[recordKey(climb.id)] = time;
        this.toast(best === undefined ? `You made it up ${climb.summit}!` : `New best up ${climb.summit}!`);
      }
    }
    const key = this.riding?.planKey;
    // Stopping near the end still counts as having done the session.
    if (key && rider.plan && ride.elapsed >= ride.engine.timeline.total * 0.8 && !rider.plan.done.includes(key)) {
      rider.plan.done.push(key);
    }
    // Every completed ride wins something for the locker room.
    const { mode } = ride.config;
    const done = completed({
      complete: ride.endReason !== 'stopped' || (mode === 'ramp' && ride.elapsed >= 360),
      open: mode === 'free' && !climb,
      elapsed: ride.elapsed,
      planned: climb || mode === 'ramp' ? 0 : ride.engine.timeline.total,
    });
    const item = done ? winItem(rider.wardrobe) : null;
    this.won = item?.id ?? '';
    if (item) this.toast(`NEW IN THE LOCKER ROOM: ${item.name}`);
    this.persist();
  }

  /** Riders from before there were levels get theirs from the rides they have. */
  private async countGlitter(): Promise<void> {
    const missing = this.settings.riders.filter((r) => r.glitter === null);
    if (!missing.length) return;
    const all = await listRides();
    for (const rider of missing) rider.glitter ??= glitterTotal(all.filter((r) => (r.riderId ?? FIRST_RIDER) === rider.id));
    this.countMedals();
    this.persist();
    if (this.screen === 'title') this.refreshScreen();
  }

  /** The week's rides so far, which the bonus for riding today hangs on. */
  private lookUpRides(ride: RideSession, rider: Rider): void {
    listRides().then((all) => {
      if (this.session !== ride) return;
      this.meter.rides = all.filter((r) => (r.riderId ?? FIRST_RIDER) === rider.id).map(({ id, startTime, summary }) => ({ id, startTime, summary }));
    }, () => undefined);
  }

  /** The level as this ride would leave it, worked out again every few seconds. */
  private levelNow(ride: RideSession): MeterInfo | null {
    const rider = this.riding?.rider;
    if (!this.settings.arcade.levels || !rider || rider.glitter === null) return null;
    const { meter } = this;
    const due = Math.floor(ride.samples.length / 5);
    if (due !== meter.at) {
      meter.at = due;
      meter.earned = glitterOf({ id: 'now', startTime: meter.began, summary: summarize(ride.samples, ride.config.ftp) }, meter.rides).total;
    }
    const { now, began, risen } = levelDuring(rider.glitter, meter.earned);
    if (risen && now.level > meter.level) meter.rose = ride.elapsed;
    meter.level = now.level;
    return { now, began, since: meter.rose === null ? null : ride.elapsed - meter.rose };
  }

  /** Glitter for a ride just saved; every new level wins something for the locker room. */
  private async giveGlitter(rider: Rider, ride: Ride): Promise<void> {
    if (!this.settings.arcade.levels) return;
    const rides = (await listRides()).filter((r) => (r.riderId ?? FIRST_RIDER) === rider.id);
    const earned = glitterOf(ride, rides);
    const before = rider.glitter ?? glitterTotal(rides.filter((r) => r.id !== ride.id));
    rider.glitter = before + earned.total;
    rider.medalSeen ??= levelAt(before).level;
    const prizes: string[] = [];
    for (let l = levelAt(before).level; l < levelAt(rider.glitter).level; l++) {
      const item = winItem(rider.wardrobe);
      if (item) prizes.push(item.name);
    }
    this.persist();
    const results: ResultsData | null = this.results;
    if (results?.ride.id !== ride.id) return;
    results.level = { before, earned, prizes };
    this.ui.querySelector('.level-slot')?.replaceChildren(levelPanel(before, earned, prizes));
  }

  private async giveBadges(rider: Rider, deeds: { ftpRaised: boolean; rampFinished: boolean; summit: boolean }): Promise<void> {
    if (!this.settings.arcade.badges) return;
    const rides = (await listRides()).filter((r) => (r.riderId ?? FIRST_RIDER) === rider.id);
    const fresh = awardBadges(rider.badges, { rides, ...deeds });
    if (!fresh.length) return;
    this.persist();
    this.toast(fresh.map((b) => `BADGE: ${b.name} — ${b.how}`).join('\n'));
  }

  /** Saves a test result straight to the rider, unless the test was clearly cut short. */
  private applyTest(ride: RideSession, result: FtpResult | null): boolean {
    const rider = this.riding?.rider;
    if (!rider || !result) return false;
    // A ramp ended by hand in the first minutes says nothing about threshold.
    if (ride.config.mode === 'ramp' && ride.endReason === 'stopped' && ride.elapsed < 360) return false;
    setFtp(rider, result.ftp, 'test');
    this.persist();
    return true;
  }

  private async adjustFtp(rider: Rider): Promise<boolean> {
    const rides = (await listRides()).filter((r) => (r.riderId ?? FIRST_RIDER) === rider.id);
    const suggestion = suggestFtp(rides, rider.ftp, rider.ftpDate, rider.restingHr, Date.now());
    if (!suggestion) return false;
    const from = rider.ftp;
    setFtp(rider, suggestion.ftp, 'heart rate');
    this.persist();
    this.toast(`FTP ${from} → ${rider.ftp} W from your heart rate. Undo it in Settings.`);
    return rider.ftp > from;
  }

  private endRide(ride: RideSession): void {
    this.session = null;
    // On Roubaix a planned training that ran its full time still has the velodrome to come.
    const { mode } = ride.config;
    const velodrome = ride.endReason === 'complete' && this.scene.scenery.id === 'cobbles' && (mode === 'workout' || (isTestKind(mode) && mode !== 'ramp'));
    if (ride.endReason !== 'stopped' && !velodrome) this.sound.effect('finish');
    void this.releaseTrainer();
    void this.wakeLock?.release();
    this.wakeLock = null;
    if (ride.samples.length < 5) {
      this.go('title');
      return;
    }
    this.reward(ride);
    const record = this.record(ride);
    const rider = this.riding?.rider;
    const result = ride.isTest ? ride.ftpResult() : null;
    const ftpBefore = rider?.ftp ?? 0;
    const applied = this.applyTest(ride, result);
    try {
      record.pictures = ridePictures(record);
    } catch {
      // The results screen tries again; the ride itself matters more.
    }
    saveRide(record)
      .then(async () => {
        if (!rider) return;
        const raised = rider.autoFtp && !ride.isTest ? await this.adjustFtp(rider) : false;
        await this.giveGlitter(rider, record);
        await this.giveBadges(rider, {
          ftpRaised: raised || (applied && rider.ftp > ftpBefore),
          rampFinished: ride.config.mode === 'ramp' && applied,
          summit: !!ride.config.climb && ride.endReason === 'complete',
        });
      })
      .catch(() => this.toast('The ride could not be saved to history'));
    this.results = {
      ride: record,
      back: 'title',
      test: ride.isTest
        ? {
            result,
            applied,
            label: mode === 'ramp' || !isTestKind(mode) ? '75 % of best 1 minute' : TESTS[mode].label,
          }
        : null,
    };
    // Reaching the end is worth a celebration; stopping early goes straight to the numbers.
    if (ride.endReason === 'stopped') {
      this.go('results');
      return;
    }
    const climb = ride.config.climb;
    this.party = {
      runIn: velodrome ? 0 : null,
      age: 0,
      speed: Math.max(4, ride.speed),
      title: climb ? 'SUMMIT!' : ride.isTest ? 'TEST DONE!' : 'FINISH!',
      name: climb ? climb.name : ride.config.workout.name,
      line: `${formatTime(record.summary.duration)}   ${Math.round(record.summary.avgPower)} W AVG`,
    };
    this.ui.replaceChildren();
    this.controls = null;
  }

  /** Long enough on screen that a stray key or click will not cut it off. */
  private partySeen(): boolean {
    return !!this.party && (this.party.runIn ?? this.party.age) > PARTY_MINIMUM;
  }

  private endParty(): void {
    this.party = null;
    this.go('results');
  }

  /** Keeps a copy of what is on screen, to dissolve out of. */
  private holdPicture(): void {
    this.before ??= document.createElement('canvas');
    this.before.width = W;
    this.before.height = H;
    this.before.getContext('2d')?.drawImage(this.ctx.canvas, 0, 0);
    this.fade = 1;
  }

  render(fps: number): void {
    this.paint(fps);
    if (this.fade <= 0 || !this.before) return;
    const ctx = this.ctx;
    ctx.save();
    // Eases away: most of it goes in the middle.
    ctx.globalAlpha = this.fade * this.fade * (3 - 2 * this.fade);
    ctx.drawImage(this.before, 0, 0);
    ctx.restore();
  }

  private paint(fps: number): void {
    const ctx = this.ctx;
    if (this.screen === 'locker') {
      const upTo = this.settings.arcade.levels ? (this.rider.medalSeen ?? 1) : 1;
      drawLockerRoom(ctx, this.dancer, lookOf(this.rider.wardrobe), { upTo, wearing: this.medal });
      return;
    }
    this.scene.draw(ctx);
    if (this.party && this.party.runIn !== null) {
      drawText(ctx, 'TRAINING DONE', W / 2, 14, { scale: 3, align: 'center', color: '#14d9c4', outline: 2 });
      if (this.scene.inside) {
        if (Math.floor(this.party.runIn * 4) % 4 < 3) {
          drawText(ctx, 'SPRINT!', W / 2, 96, { scale: 3, align: 'center', color: '#ffe14d', shadow: '#ff3fa4', outline: 2 });
        }
      } else {
        drawText(ctx, 'ON TO THE VELODROME', W / 2, 42, { align: 'center', color: '#ffe14d' });
      }
      if (this.party.runIn > PARTY_MINIMUM) drawText(ctx, 'PRESS ANY KEY TO SKIP', W / 2, H - 14, { align: 'center', color: '#f4ecff' });
      return;
    }
    if (this.party) {
      const { age, title, name, line } = this.party;
      drawConfetti(ctx, age);
      drawText(ctx, title, W / 2, 20, { scale: 6, align: 'center', color: '#ffe14d', shadow: '#ff3fa4' });
      drawText(ctx, name, W / 2, 70, { scale: 2, align: 'center', color: '#14d9c4', outline: 2 });
      drawText(ctx, line, W / 2, 92, { align: 'center', outline: 2 });
      if (age > PARTY_MINIMUM) drawText(ctx, 'PRESS ANY KEY', W / 2, H - 14, { align: 'center', color: '#b6a4e0' });
      return;
    }
    if (this.session) {
      drawHud(ctx, this.session, {
        fps,
        debug: this.settings.debug,
        alert: this.alert || this.resistance.fault,
        control: this.trainer?.canControl ?? false,
        slope: this.slopeOf(this.session),
        kg: (this.riding?.rider ?? this.rider).riderKg,
        hrZones: zonesOf(this.riding?.rider ?? this.rider),
        pointer: this.pointer,
        level: this.levelNow(this.session),
        ghost: this.ghost
          ? { ...ghostGap(this.ghost, this.session.elapsed, this.session.distance), name: this.ghost.rider, watts: ghostAt(this.ghost, this.session.elapsed).power }
          : null,
      });
      this.controls?.refresh();
      return;
    }
    if (this.screen === 'title') {
      drawText(ctx, 'SPANDEX', W / 2, 18, { scale: 6, align: 'center', color: '#ffe14d', shadow: '#ff3fa4', outline: 4 });
      drawText(ctx, 'CLIMB', W / 2, 66, { scale: 6, align: 'center', color: '#14d9c4', shadow: '#6a2ee0', outline: 4 });
    }
    if (this.settings.debug) drawText(ctx, `FPS ${fps.toFixed(0)}`, 4, 4, { color: '#14d9c4' });
  }

  /** Closes the window on screen, as its BACK button would. */
  private close(): void {
    this.ui.querySelector<HTMLButtonElement>('.screen button.back')?.click();
  }

  private listen(): void {
    addEventListener('keydown', (e) => this.onKey(e));
    addEventListener('pointerdown', (e) => {
      this.keyboard = false;
      this.sound.unlock();
      if (this.party) {
        if (this.partySeen()) this.endParty();
        return;
      }
      if (e.button !== 0 || !(e.target instanceof Element)) return;
      // Easter egg: click the rider, at home or on the road.
      if (e.target === this.ctx.canvas && (this.session || this.screen === 'title')) {
        const box = this.ctx.canvas.getBoundingClientRect();
        const x = ((e.clientX - box.left) / box.width) * W;
        const y = ((e.clientY - box.top) / box.height) * H;
        if (this.scene.hitsRider(x, y)) {
          this.sound.effect('bell');
          this.scene.poke(!this.session);
        }
        return;
      }
      // In the locker room a click on the dancer asks for another move.
      if (this.screen === 'locker' && e.target === this.ctx.canvas) {
        this.dancer.next();
        return;
      }
      if (this.session) return;
      if (e.target.closest('.screen, .menu, .toast, .release-warning, .sound-corner, .picker, .now-playing')) return;
      // An FTP result that has not been saved yet should not vanish on a stray click.
      if (this.screen === 'results' && this.ui.querySelector('.ftp button.primary')) return;
      this.close();
    }, true); // capture, before anything redraws what was clicked
    // For the slope shown when pointing at the climb during a ride.
    addEventListener('pointermove', (e) => {
      const box = this.ctx.canvas.getBoundingClientRect();
      const { width, height } = this.ctx.canvas;
      this.pointer = [((e.clientX - box.left) / box.width) * width, ((e.clientY - box.top) / box.height) * height];
    });
    document.documentElement.addEventListener('pointerleave', () => {
      this.pointer = null;
    });
    addEventListener('beforeunload', (e) => {
      if (this.session) e.preventDefault();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.session) void this.keepAwake();
    });
    addEventListener('dragover', (e) => e.preventDefault());
    addEventListener('drop', (e) => {
      e.preventDefault();
      // Things dragged about inside the app are not files.
      if (!e.dataTransfer?.types.includes('Files')) return;
      const files = Array.from(e.dataTransfer?.files ?? []).filter((f) => /\.(zwo|xml)$/i.test(f.name));
      if (files.length) void importFiles(this, files);
      else this.toast('Drop a .zwo workout file');
    });
  }

  private onKey(e: KeyboardEvent): void {
    // Media and volume keys belong to whatever is playing the rider's music.
    if (/^(Media|AudioVolume)/.test(e.code)) return;
    this.sound.unlock();
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.defaultPrevented) return;
    if (this.party) {
      e.preventDefault();
      if (this.partySeen() && !e.repeat) this.endParty();
      return;
    }
    if (!this.session) {
      if (e.code.startsWith('Arrow') && !e.shiftKey) {
        this.keyboard = true;
        if (arrowFocus(this.ui, e.code as 'ArrowUp')) e.preventDefault();
        return;
      }
      if (e.code === 'Enter' || e.code === 'Tab') this.keyboard = true;
      if (e.code === 'Escape') {
        e.preventDefault();
        // First Esc leaves a text field, the next one closes the window.
        const field = e.target instanceof Element ? e.target.closest<HTMLElement | SVGElement>('input, textarea, select, svg') : null;
        if (field && this.ui.contains(field)) field.blur();
        else this.close();
        return;
      }
    }
    if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
    if (e.code === 'F3' || e.code === 'Backquote') {
      this.settings.debug = !this.settings.debug;
      this.persist();
      e.preventDefault();
      return;
    }
    if (e.code === 'KeyL') {
      this.settings.scanlines = !this.settings.scanlines;
      this.persist();
      return;
    }
    if (e.code === 'KeyM') {
      this.toggleMute();
      return;
    }
    if (e.code === 'Period') {
      this.nextTrack();
      return;
    }
    if (this.trainer instanceof MockTrainer && this.trainer.handleKey(e.code)) return;
    const ride = this.session;
    if (!ride) return;
    const actions: Record<string, () => void> = {
      Space: () => ride.togglePause(),
      KeyP: () => ride.togglePause(),
      Escape: () => ride.pause(),
      KeyN: () => ride.skip(),
      ArrowUp: () => ride.adjustFlex(1),
      Equal: () => ride.adjustFlex(1),
      NumpadAdd: () => ride.adjustFlex(1),
      ArrowDown: () => ride.adjustFlex(-1),
      Minus: () => ride.adjustFlex(-1),
      NumpadSubtract: () => ride.adjustFlex(-1),
      ArrowRight: () => ride.setSlope(ride.slope + 0.5),
      ArrowLeft: () => ride.setSlope(ride.slope - 0.5),
    };
    const action = actions[e.code];
    if (action) {
      e.preventDefault();
      if (!e.repeat || e.code.startsWith('Arrow')) action();
    }
  }
}
