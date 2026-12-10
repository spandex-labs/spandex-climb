import type { App } from '../../app';
import { SCENERY_LIST } from '../../game/scenery';
import { listWorkouts, saveWorkout } from '../../storage/db';
import { loadImportedGhost, saveImportedGhost } from '../../storage/ghosts';
import { parseGhost, type GhostChoice } from '../../workout/ghost';
import { climbFor, climbStats, recordKey } from '../../workout/climbs';
import { BUILT_IN, designOf, GROUPS, variants } from '../../workout/catalog';
import { estimateWorkout, formatTime } from '../../workout/metrics';
import { buildTimeline } from '../../workout/segments';
import { STARTERS } from '../../workout/starters';
import type { Workout } from '../../workout/types';
import { parseZwo } from '../../workout/zwo';
import { button, el } from '../dom';
import { climbCanvas, profileCanvas } from '../profile';
import { sceneThumbnail } from '../sceneThumbnail';
import { frame } from './frame';

export async function importFiles(app: App, files: Iterable<File>): Promise<void> {
  const problems: string[] = [];
  let imported: Workout | null = null;
  for (const file of files) {
    try {
      const { workout, warnings } = parseZwo(await file.text());
      await saveWorkout(workout);
      imported = workout;
      problems.push(...warnings.map((w) => `${file.name}: ${w}`));
    } catch (e) {
      problems.push(`${file.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (imported) app.selected = imported;
  if (problems.length) app.toast(problems.join('\n'));
  else if (imported) app.toast(`Imported "${imported.name}"`);
  if (imported && !app.session) app.go('setup');
}

/** Which ghost to race in one workout or climb, plus importing a friend's. */
function ghostPicker(app: App, id: string, name: string): HTMLElement {
  const row = el('div', { class: 'row ghosts' });
  const file = el('input', {
    type: 'file',
    accept: '.json',
    hidden: true,
    onchange: async () => {
      const chosen = file.files?.[0];
      if (!chosen) return;
      try {
        const ghost = parseGhost(await chosen.text());
        saveImportedGhost(id, ghost);
        app.rider.ghosts[id] = 'file';
        app.persist();
        app.toast(
          ghost.workoutName === name
            ? `${ghost.rider}'s ghost is ready`
            : `${ghost.rider}'s ghost is ready. Note: it was ridden in "${ghost.workoutName}".`,
        );
      } catch (e) {
        app.toast(e instanceof Error ? e.message : String(e));
      }
      show();
    },
  });
  const show = () => {
    const current = app.rider.ghosts[id] ?? 'off';
    const imported = loadImportedGhost(id);
    const choice = (value: GhostChoice, label: string) => {
      const b = button(label, () => {
        app.rider.ghosts[id] = value;
        app.persist();
        show();
      }, 'small');
      b.classList.toggle('on', current === value);
      return b;
    };
    row.replaceChildren(
      el('span', { class: 'status' }, 'GHOST'),
      choice('off', 'OFF'),
      choice('best', 'MY BEST'),
      choice('last', 'MY LAST'),
      ...(imported ? [choice('file', imported.rider.toUpperCase().slice(0, 14))] : []),
      button('IMPORT GHOST', () => file.click(), 'small'),
      file,
    );
  };
  show();
  return row;
}

export function setupScreen(app: App): HTMLElement {
  const list = el('div', { class: 'list' });
  const detail = el('div', { class: 'detail' });

  const select = (w: Workout) => {
    app.selected = w;
    for (const item of list.querySelectorAll('button')) item.classList.toggle('on', item.dataset.id === (designOf(w.id)?.slug ?? w.id));
    const timeline = buildTimeline(w);
    const { tss, intensity } = estimateWorkout(w);
    const design = designOf(w.id);
    const lengths = design ? variants(design) : [];
    detail.replaceChildren(
      el('h2', {}, w.name),
      el('p', {}, w.description || 'No description.'),
      profileCanvas(timeline),
      el('p', { class: 'status' }, `${formatTime(timeline.total)}  ·  EFFORT FACTOR ${intensity.toFixed(2)}  ·  LOAD POINTS ${Math.round(tss)}  ·  FTP ${app.rider.ftp} W`),
      lengths.length > 1
        ? el('div', { class: 'row' }, el('span', { class: 'status' }, 'MINUTES'), ...lengths.map((o, i) => {
            const b = button(String(design!.lengths[i]), () => select(o), 'small');
            b.classList.toggle('on', o.id === w.id);
            return b;
          }))
        : '',
      ghostPicker(app, w.id, w.name),
      el(
        'div',
        { class: 'row' },
        button('START', () => app.startRide(w, 'workout'), 'primary'),
        button('EDIT IN BUILDER', () => {
          app.draft = structuredClone(w);
          app.draftDirty = false;
          app.go('builder');
        }),
      ),
    );
  };

  const fill = (saved: Workout[]) => {
    const groups = [
      { name: 'My workouts', workouts: [...saved].sort((a, b) => a.name.localeCompare(b.name)) },
      { name: 'Starters', workouts: STARTERS },
      // One entry for each design; its other lengths are a press away.
      ...GROUPS.map((g) => ({
        name: g.name,
        workouts: g.workouts.filter((w) => !STARTERS.includes(w) && (!designOf(w.id) || w.id.endsWith('-60') || variants(designOf(w.id)!).length === 1)),
      })),
    ].filter((g) => g.workouts.length);
    list.replaceChildren(
      ...groups.flatMap((g) => [
        el('h3', {}, g.name),
        ...g.workouts.map((w) => {
          const b = button(designOf(w.id)?.name ?? w.name, () => select(w));
          b.dataset.id = designOf(w.id)?.slug ?? w.id;
          return b;
        }),
      ]),
    );
    const all = groups.flatMap((g) => g.workouts);
    select([...all, ...BUILT_IN].find((w) => w.id === app.selected?.id) ?? all.find((w) => w.id === STARTERS[0].id)!);
  };
  // Remember the choice before the starter-only list overwrites it.
  const remembered = app.selected;
  fill([]);
  listWorkouts().then(
    (saved) => {
      app.selected = remembered;
      fill(saved);
    },
    () => app.toast('Saved workouts could not be loaded'),
  );

  const picker = el('input', {
    type: 'file',
    accept: '.zwo,.xml',
    multiple: true,
    hidden: true,
    onchange: () => void importFiles(app, Array.from(picker.files ?? [])),
  });

  const card = el('div', {});
  const showClimb = () => {
    const climb = app.settings.randomScenery ? null : climbFor(app.settings.scenery);
    if (!climb) {
      card.replaceChildren();
      return;
    }
    const { gain, average } = climbStats(climb);
    const best = app.rider.bests[recordKey(climb.id)];
    card.className = 'climb-card';
    card.replaceChildren(
      el('h2', {}, `${climb.summit} from ${climb.from}`),
      climbCanvas(climb, 440, 56),
      el(
        'p',
        { class: 'status' },
        `${(climb.length / 1000).toFixed(1)} km  ·  ${Math.round(gain)} m up  ·  ${average.toFixed(1)} % average  ·  ${
          best === undefined ? 'no time yet' : `${app.rider.name}'s best ${formatTime(best)}`
        }`,
      ),
      ghostPicker(app, `climb-${climb.id}`, `${climb.summit} from ${climb.from}`),
      el(
        'div',
        { class: 'row' },
        button('RIDE THE CLIMB', () => app.startClimb(climb), 'primary'),
        el('span', { class: 'status' }, `The trainer follows the climb's ramps (${app.rider.difficulty} % slope feel). Pick a workout below to ride it with power targets instead.`),
      ),
    );
  };

  const scenery = el('div', { class: 'scenes' });
  const showScenes = () => {
    const pick = (label: string, title: string, on: boolean, preview: HTMLElement, choose: () => void) => {
      const b = button('', () => {
        choose();
        card.className = '';
        showScenes();
        showClimb();
      });
      b.append(preview, el('span', {}, label));
      b.title = title;
      b.setAttribute('aria-label', label);
      b.classList.toggle('on', on);
      return b;
    };
    const random = app.settings.randomScenery;
    scenery.replaceChildren(
      ...SCENERY_LIST.map((s) =>
        pick(s.name, s.blurb, !random && app.settings.scenery === s.id, sceneThumbnail(s.id), () => app.setScenery(s.id)),
      ),
      pick('Random', 'A different scene each ride', random, el('div', { class: 'dice' }, '?'), () => {
        app.settings.randomScenery = true;
        app.persist();
      }),
    );
  };
  showScenes();
  showClimb();

  const modes = el('div', { class: 'row modes' });
  const showModes = () => {
    const mode = (control: 'erg' | 'hard', label: string, blurb: string) => {
      const b = button(label, () => {
        app.rider.control = control;
        app.persist();
        showModes();
      });
      b.title = blurb;
      b.classList.toggle('on', app.rider.control === control);
      return b;
    };
    modes.replaceChildren(
      mode('erg', 'ERG: TRAINER SETS POWER', 'On target means your cadence is in the window'),
      mode('hard', 'HARD: YOU HOLD THE WATTS', 'On target means within 5 % of the target power'),
      el(
        'span',
        { class: 'status' },
        app.rider.control === 'erg'
          ? 'Workouts check that your cadence stays in the window.'
          : 'The trainer only sets a resistance. Hold the watts within 5 %.',
      ),
    );
  };
  showModes();

  const music = el('div', { class: 'own-music' });
  const showMusic = () => {
    const on = app.settings.sound.ownMusic;
    const seen = () => {
      app.settings.musicHintSeen = true;
      app.persist();
    };
    const toggle = button(`MY OWN MUSIC: ${on ? 'ON' : 'OFF'}`, () => {
      seen();
      app.setOwnMusic(!on);
      showMusic();
    });
    toggle.setAttribute('aria-pressed', String(on));
    toggle.classList.toggle('on', on);
    const hint = app.settings.musicHintSeen
      ? null
      : el(
          'div',
          { class: 'row hint' },
          el('span', {}, 'Play your own music in any app; use the Effects slider to keep game sounds.'),
          button('GOT IT', () => {
            seen();
            showMusic();
          }, 'small'),
        );
    music.replaceChildren(
      ...(hint ? [hint] : []),
      el(
        'div',
        { class: 'row' },
        toggle,
        el('span', { class: 'status' }, on ? "The game's soundtrack is silent; effects stay on. Volumes are under SETTINGS → SOUND." : "The game plays its own soundtrack. Switch this on to hear yours instead."),
      ),
    );
  };
  showMusic();

  return frame(
    app,
    'PICK YOUR RIDE',
    'title',
    scenery,
    modes,
    music,
    card,
    el(
      'div',
      { class: 'row' },
      button('IMPORT .ZWO', () => picker.click()),
      button('FREE RIDE', () => app.startFreeRide()),
      el('span', { class: 'status' }, 'or drop .zwo files anywhere'),
      picker,
    ),
    el('div', { class: 'columns' }, list, detail),
  );
}
