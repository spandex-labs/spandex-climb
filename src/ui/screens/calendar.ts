import type { App } from '../../app';
import { listRides, listWorkouts, saveWorkout } from '../../storage/db';
import { downloadWorkout, intervalsAccount, plannedWorkouts, type PlannedEvent } from '../../storage/intervals';
import { allPlans } from '../../storage/plans';
import { FIRST_RIDER } from '../../storage/settings';
import { addDays, dateKey, keyDate, moveEntry, monthGrid, syncPlan, type CalendarEntry } from '../../workout/calendar';
import { emptyWorkout } from '../../workout/builder';
import { climbFor, CLIMBS } from '../../workout/climbs';
import { generateWorkout, KINDS, type Kind } from '../../workout/generator';
import { LIBRARY } from '../../workout/library';
import { estimateWorkout, formatTime } from '../../workout/metrics';
import { planSession } from '../../workout/plans';
import { buildTimeline } from '../../workout/segments';
import { parseZwo } from '../../workout/zwo';
import { STARTERS } from '../../workout/starters';
import type { Ride, Workout } from '../../workout/types';
import { button, el } from '../dom';
import { intervalsSend } from '../intervalsPanel';
import { profileCanvas } from '../profile';
import { frame } from './frame';

export function calendarScreen(app: App): HTMLElement {
  const rider = app.rider;
  const today = dateKey(new Date());
  const plan = allPlans().find((p) => p.id === rider.plan?.id) ?? null;
  const update = (entries: CalendarEntry[]) => {
    rider.calendar = entries;
    app.persist();
  };
  update(syncPlan(rider.calendar, plan, today));

  let saved: Workout[] = [];
  let rides: Ride[] = [];
  // Rides without a workout can be planned too: they are named, not built.
  const named = (id: string, name: string): Workout => ({ id, name, description: '', blocks: [] });
  const open = [
    named('free', 'Free ride'),
    ...Object.values(CLIMBS).map((c) => named(`climb-${c.id}`, `${c.summit} from ${c.from}`)),
  ];
  const groups = () => [
    { name: 'Free ride and climbs', workouts: open },
    { name: 'My workouts', workouts: saved },
    { name: 'Starters', workouts: STARTERS },
    ...LIBRARY,
  ].filter((g) => g.workouts.length);
  const byId = (id: string) => groups().flatMap((g) => g.workouts).find((w) => w.id === id) ?? null;
  const workoutFor = (entry: CalendarEntry): Workout | null =>
    entry.workoutId ? byId(entry.workoutId) : planSession(plan ?? undefined, entry.planKey ?? '');
  const done = (entry: CalendarEntry) =>
    entry.planKey
      ? !!rider.plan?.done.includes(entry.planKey)
      : rides.some((r) => r.workoutId === entry.workoutId && dateKey(new Date(r.startTime)) === entry.date);
  /** "Back to fitness W1: Easy 30" is just "Easy 30" on a tile. */
  const short = (w: Workout) => w.name.replace(/^.* W\d+: /, '');

  const month = keyDate(app.calendarDay || today);
  let year = month.getFullYear();
  let shown = month.getMonth();
  let picked = app.calendarDay || today;

  const title = el('strong', { class: 'month' });
  const grid = el('div', { class: 'calendar' });
  const day = el('div', { class: 'day-detail' });

  const picker = (label: string, choose: (id: string) => void) => {
    const select = el(
      'select',
      { 'aria-label': label },
      el('option', { value: '' }, label),
      ...groups().map((g) => el('optgroup', { label: g.name }, ...g.workouts.map((w) => el('option', { value: w.id }, w.name)))),
    );
    select.onchange = () => select.value && choose(select.value);
    return select;
  };

  /** The Intervals.icu list takes the place of the day's details until a day is picked. */
  let browsing = false;
  const select = (key: string) => {
    browsing = false;
    picked = app.calendarDay = key;
    draw();
  };

  const add = (workoutId: string) => {
    update([...rider.calendar, { id: `own:${Date.now().toString(36)}`, date: picked, workoutId }]);
    draw();
  };

  /** Imports .zwo files: each is kept under My workouts and planned on the given day. */
  const upload = async (files: File[], date: string) => {
    const problems: string[] = [];
    for (const [i, file] of files.entries()) {
      try {
        const { workout, warnings } = parseZwo(await file.text());
        await saveWorkout(workout);
        saved = [...saved, workout].sort((a, b) => a.name.localeCompare(b.name));
        update([...rider.calendar, { id: `own:${Date.now().toString(36)}-${i}`, date, workoutId: workout.id }]);
        problems.push(...warnings.map((w) => `${file.name}: ${w}`));
      } catch (e) {
        problems.push(`${file.name}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (problems.length) app.toast(problems.join('\n'));
    select(date);
  };
  const chooser = el('input', {
    type: 'file',
    accept: '.zwo,.xml',
    multiple: true,
    hidden: true,
    onchange: () => {
      const files = Array.from(chooser.files ?? []);
      // The same file can be picked again for another day.
      chooser.value = '';
      void upload(files, picked);
    },
  });

  let discardArmed = false;
  /** Opens the builder for this day. With an entry, saving replaces that session. */
  const edit = (workout: Workout, entryId = '') => {
    if (app.draftDirty && !discardArmed) {
      discardArmed = true;
      app.toast('The builder has unsaved changes. Press again to discard them.');
      return;
    }
    app.draft = structuredClone(workout);
    app.draftDirty = false;
    app.scheduleDay = picked;
    app.scheduleEntry = entryId;
    app.go('builder');
  };

  const kind = el('select', { 'aria-label': 'Type' }, ...KINDS.map((k) => el('option', { value: k.id }, k.name)));
  const minutes = el(
    'select',
    { 'aria-label': 'Minutes' },
    ...[30, 45, 60, 75, 90, 105, 120].map((m) => el('option', { value: String(m) }, `${m} min`)),
  );
  minutes.value = '60';
  const generate = async () => {
    const workout = generateWorkout(kind.value as Kind, Number(minutes.value));
    try {
      await saveWorkout(workout);
    } catch {
      app.toast('Saving failed: browser storage is not available');
      return;
    }
    saved = [...saved, workout].sort((a, b) => a.name.localeCompare(b.name));
    add(workout.id);
  };

  const move = (id: string, to: string, andLater: boolean) => {
    update(moveEntry(rider.calendar, id, to, andLater));
    const date = keyDate(to);
    year = date.getFullYear();
    shown = date.getMonth();
    select(to);
  };

  const card = (entry: CalendarEntry): HTMLElement => {
    const workout = workoutFor(entry);
    const change = (patch: Partial<CalendarEntry>) => {
      update(rider.calendar.map((e) => (e.id === entry.id ? { ...e, ...patch } : e)));
      draw();
    };
    const timeline = workout?.blocks.length ? buildTimeline(workout) : null;
    const extra = entry.planKey ? { planKey: entry.planKey, planName: plan?.name } : {};
    const ride = () => {
      const climb = climbFor(workout!.id.replace(/^climb-/, ''));
      if (workout!.id === 'free') app.startFreeRide(extra);
      else if (workout!.id.startsWith('climb-') && climb) app.startClimb(climb, extra);
      else app.startRide(workout!, 'workout', extra);
    };
    const date = el('input', { type: 'date', value: entry.date, 'aria-label': 'Move to date' });
    const later = el('input', { type: 'checkbox' });
    const finished = done(entry);
    // Clicking the profile asks first, so a stray click never leaves the calendar.
    const graph = el('div', { class: 'graph' });
    const showGraph = (focus = false) => {
      if (!workout || !timeline) return;
      const open = button('', ask);
      open.classList.add('profile-button');
      open.title = 'Edit this workout';
      open.setAttribute('aria-label', 'Edit this workout');
      open.append(profileCanvas(timeline));
      graph.replaceChildren(open);
      if (focus) open.focus();
    };
    const ask = () => {
      const yes = button('YES', () => edit(workout!, entry.id), 'primary');
      graph.replaceChildren(el('div', { class: 'row ask' }, el('strong', {}, 'Open editor?'), yes, button('NO', () => showGraph(true))));
      yes.focus();
    };
    showGraph();
    return el(
      'div',
      { class: 'session' },
      el('h2', {}, `${finished ? '✓ ' : ''}${workout?.name ?? 'Workout no longer exists'}${entry.skipped ? ' (skipped)' : ''}`),
      timeline ? graph : null,
      workout && timeline ? el('p', { class: 'status' }, `${formatTime(timeline.total)} · Load Points ${Math.round(estimateWorkout(workout).tss)}`) : null,
      el(
        'div',
        { class: 'row' },
        workout ? button('RIDE IT', ride, 'primary') : null,
        picker('Swap for...', (id) => change({ workoutId: id, skipped: false })),
        entry.planKey && entry.workoutId ? button('BACK TO PLAN', () => change({ workoutId: undefined }), 'small') : null,
      ),
      el(
        'div',
        { class: 'row' },
        el('span', { class: 'status' }, 'Move to'),
        button('-1 DAY', () => move(entry.id, addDays(entry.date, -1), later.checked), 'small'),
        button('+1 DAY', () => move(entry.id, addDays(entry.date, 1), later.checked), 'small'),
        date,
        button('MOVE', () => move(entry.id, date.value, later.checked), 'small'),
        entry.planKey ? el('label', { class: 'status' }, later, ' and all later sessions') : null,
      ),
      el(
        'div',
        { class: 'row' },
        entry.planKey
          ? button(entry.skipped ? 'PUT BACK' : 'SKIP', () => change({ skipped: !entry.skipped }), 'small')
          : button('REMOVE', () => {
              update(rider.calendar.filter((e) => e.id !== entry.id));
              draw();
            }, 'small'),
        entry.planKey
          ? button(finished ? 'NOT DONE' : 'MARK DONE', () => {
              const list = rider.plan!.done;
              rider.plan!.done = finished ? list.filter((k) => k !== entry.planKey) : [...list, entry.planKey!];
              app.persist();
              draw();
            }, 'small')
          : null,
      ),
      timeline && workout ? intervalsSend(app, () => workout, entry.date) : null,
    );
  };

  const browse = async () => {
    const account = intervalsAccount(rider.id);
    if (!account) return;
    browsing = true;
    const status = el('p', { class: 'status', role: 'status' }, 'Asking Intervals.icu...');
    const back = button('BACK TO THIS DAY', () => select(picked), 'small');
    day.replaceChildren(el('h2', {}, 'Intervals.icu, next 14 days'), el('div', { class: 'row' }, back), status);

    /** Fetches the workout, keeps a copy under My workouts, and rides it if asked. */
    const fetchWorkout = async (event: PlannedEvent, rideNow: boolean) => {
      status.textContent = `Downloading "${event.name}"...`;
      try {
        const { workout, warnings } = await downloadWorkout(account, event);
        await saveWorkout(workout);
        saved = [...saved.filter((w) => w.id !== workout.id), workout].sort((a, b) => a.name.localeCompare(b.name));
        for (const warning of warnings) app.toast(warning);
        status.textContent = `"${workout.name}" is under My workouts.`;
        if (rideNow && day.contains(status)) app.startRide(workout, 'workout');
      } catch (e) {
        status.textContent = e instanceof Error ? e.message : String(e);
      }
    };
    try {
      const events = await plannedWorkouts(account, today, addDays(today, 13));
      if (!day.contains(status)) return;
      status.textContent = events.length ? '' : 'No workouts planned in the next 14 days.';
      day.append(
        ...events.map((event) =>
          el(
            'div',
            { class: 'session' },
            el('h2', {}, event.name),
            el('p', { class: 'status' }, `${keyDate(event.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}${event.duration ? ` · ${formatTime(event.duration)}` : ''}`),
            el(
              'div',
              { class: 'row' },
              button('RIDE IT', () => void fetchWorkout(event, true), 'primary'),
              button('SAVE', () => void fetchWorkout(event, false), 'small'),
            ),
          ),
        ),
      );
    } catch (e) {
      status.textContent = e instanceof Error ? e.message : String(e);
    }
  };

  const draw = () => {
    title.textContent = new Date(year, shown, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }).toUpperCase();
    grid.replaceChildren(
      ...['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((name) => el('span', { class: 'weekday' }, name)),
      ...monthGrid(year, shown).map((key) => {
        const entries = rider.calendar.filter((e) => e.date === key);
        const ridden = rides.filter((r) => dateKey(new Date(r.startTime)) === key);
        const tile = button('', () => select(key));
        tile.classList.add('tile-day');
        tile.classList.toggle('other', keyDate(key).getMonth() !== shown);
        tile.classList.toggle('today', key === today);
        tile.classList.toggle('on', key === picked);
        tile.setAttribute('aria-label', key);
        tile.append(el('span', { class: 'number' }, String(keyDate(key).getDate())));
        for (const entry of entries) {
          const workout = workoutFor(entry);
          const state = done(entry) ? 'done' : entry.skipped ? 'skipped' : key < today ? 'missed' : '';
          const chip = el('span', { class: `chip ${state}`, draggable: true }, `${done(entry) ? '✓ ' : ''}${workout ? short(workout) : '?'}`);
          chip.ondragstart = (e) => e.dataTransfer?.setData('text/entry', entry.id);
          tile.append(chip);
        }
        // Rides that were not on the calendar still show up.
        if (!entries.length && ridden.length) {
          tile.append(el('span', { class: 'chip ridden' }, `${Math.round(ridden.reduce((a, r) => a + r.summary.duration, 0) / 60)} min ridden`));
        }
        // Sessions can be dragged from one day to another.
        tile.ondragover = (e) => e.preventDefault();
        tile.ondrop = (e) => {
          e.preventDefault();
          e.stopPropagation();
          const id = e.dataTransfer?.getData('text/entry');
          if (id) return move(id, key, false);
          // A workout file dropped on a day is planned for that day.
          const files = Array.from(e.dataTransfer?.files ?? []).filter((f) => /\.(zwo|xml)$/i.test(f.name));
          if (files.length) void upload(files, key);
        };
        return tile;
      }),
    );

    // Saved workouts arriving late must not wipe the Intervals.icu list.
    if (browsing) return;
    const entries = rider.calendar.filter((e) => e.date === picked);
    const ridden = rides.filter((r) => dateKey(new Date(r.startTime)) === picked);
    const parts: (HTMLElement | null)[] = [
      el('h2', {}, keyDate(picked).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })),
      ...(entries.length ? entries.map(card) : [el('p', { class: 'status' }, 'Rest day. Nothing planned.')]),
      ...ridden.map((r) => el('p', { class: 'status' }, `Ridden: ${r.name}, ${formatTime(r.summary.duration)}, Load Points ${Math.round(r.summary.tss)}`)),
      el('h3', {}, 'Add to this day'),
      el('div', { class: 'row' }, button('+ FREE RIDE', () => add('free'), 'small'), button('+ CUSTOM WORKOUT', () => edit(emptyWorkout()), 'small'), button('+ UPLOAD .ZWO', () => chooser.click(), 'small'), chooser),
      el('div', { class: 'row' }, kind, minutes, button('+ GENERATE', () => void generate(), 'small')),
      el('div', { class: 'row' }, picker('+ Saved, library or climb...', add)),
    ];
    day.replaceChildren(...parts.filter((p): p is HTMLElement => p !== null));
  };

  const turn = (step: number) => {
    const date = new Date(year, shown + step, 1);
    year = date.getFullYear();
    shown = date.getMonth();
    draw();
  };

  draw();
  void Promise.all([listWorkouts(), listRides()]).then(
    ([workouts, history]) => {
      saved = workouts.sort((a, b) => a.name.localeCompare(b.name));
      rides = history.filter((r) => (r.riderId ?? FIRST_RIDER) === rider.id);
      draw();
    },
    () => app.toast('Saved workouts and rides could not be loaded'),
  );

  /** Takes every session of the plan off the calendar; what was added by hand stays. A second press confirms. */
  let removeArmed = false;
  const removePlan = button('REMOVE PLAN', () => {
    if (!removeArmed) {
      removeArmed = true;
      removePlan.textContent = 'REALLY REMOVE?';
      app.toast('Takes all its sessions off the calendar and forgets which are done. Your rides stay in History.');
      return;
    }
    rider.plan = null;
    update(syncPlan(rider.calendar, null, today));
    app.go('calendar');
  }, 'small');

  const view = frame(
    app,
    'CALENDAR',
    'title',
    el(
      'div',
      { class: 'row' },
      button('◀', () => turn(-1), 'small'),
      title,
      button('▶', () => turn(1), 'small'),
      button('TODAY', () => {
        const date = keyDate(today);
        year = date.getFullYear();
        shown = date.getMonth();
        select(today);
      }, 'small'),
      el('span', { class: 'status' }, plan ? `Following: ${plan.name}` : 'No plan chosen.'),
      button(plan ? 'PLANS' : 'CHOOSE A PLAN', () => app.go('plans'), plan ? 'small' : 'primary'),
      plan ? removePlan : null,
      intervalsAccount(rider.id) ? button('BROWSE INTERVALS.ICU CALENDAR', () => void browse(), 'small') : null,
    ),
    el('div', { class: 'calendar-layout' }, grid, day),
  );
  // Fills its window, so the tiles grow and shrink with it.
  view.classList.add('wide', 'calendar-screen');
  view.dataset.drag = 'title';
  return view;
}
