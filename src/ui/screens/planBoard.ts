/** Your own plan as a board: the workout library at the left, the weeks and their days at the right. */
import type { App } from '../../app';
import { listWorkouts, saveWorkout } from '../../storage/db';
import { allPlans, deletePlan, loadPlans, planCopy, savePlan } from '../../storage/plans';
import { blankWorkout } from '../../workout/builder';
import { moveWith } from '../../workout/calendar';
import { categoryName, categoryOf, classify } from '../../workout/classify';
import { estimateWorkout, formatTime, ZONES } from '../../workout/metrics';
import { dayOf, moveSession, place, positions, settle, take, WEEKDAYS, weekNotes, weekTotals, type Note } from '../../workout/planBoard';
import { PLANS, type Plan } from '../../workout/plans';
import { buildTimeline } from '../../workout/segments';
import type { Workout } from '../../workout/types';
import { parseZwo } from '../../workout/zwo';
import { makeSprite } from '../../game/pixel';
import { button, el } from '../dom';
import { libraryPanel } from '../libraryPanel';
import { drawProfile } from '../profile';
import { frame } from './frame';

export interface BoardState {
  plan: Plan;
  /** The day workouts are added to. */
  week: number;
  day: number;
  scroll: number;
  undo: Plan | null;
  /** A workout being built for a day. It joins the plan once it is saved. */
  slot: { id: string; week: number; day: number; keep: boolean } | null;
}

/** Opens one of your own plans, saved or not, on the board. */
export function openBoard(app: App, plan: Plan): void {
  app.board = { plan, week: 0, day: 1, scroll: 0, undo: null, slot: null };
  app.planOpen = { id: plan.id, editing: true };
  app.go('board');
}

/** Saves a plan. Where riders have it on their calendar, sessions move there as they did in the plan. */
function storePlan(app: App, before: Map<string, number>, plan: Plan): boolean {
  if (!savePlan(plan)) return false;
  const after = positions(plan);
  for (const rider of app.settings.riders) {
    if (rider.plan?.id === plan.id) rider.calendar = moveWith(rider.calendar, plan.id, before, after, rider.plan.done);
  }
  app.persist();
  return true;
}

/** Puts a workout built for a day of the board into the plan. Null if it is not one, false if saving failed. */
export function saveIntoBoard(app: App, workout: Workout): boolean | null {
  const board = app.board;
  const slot = board?.slot;
  if (!board || slot?.id !== workout.id) return null;
  const plan = loadPlans().find((p) => p.id === board.plan.id) ?? board.plan;
  settle(plan);
  const before = positions(plan);
  const undo = structuredClone(plan);
  place(plan, structuredClone(workout), Math.min(slot.week, plan.weeks.length - 1), slot.day);
  if (!storePlan(app, before, plan)) return false;
  Object.assign(board, { plan, undo, slot: null });
  // Also kept among the rider's workouts, to use again.
  if (slot.keep) void saveWorkout({ ...structuredClone(workout), id: blankWorkout().id }).catch(() => app.toast('It is in the plan, but could not be added to your workouts'));
  return true;
}

/** Deletes one of your own plans, on the second press. */
export function deleteButton(app: App, plan: Plan, deleted: () => void, cls = ''): HTMLButtonElement {
  let armed = false;
  const remove = button('DELETE PLAN', () => {
    if (!armed) {
      armed = true;
      remove.textContent = 'REALLY DELETE?';
      return;
    }
    deletePlan(plan.id);
    for (const rider of app.settings.riders) if (rider.plan?.id === plan.id) rider.plan = null;
    app.persist();
    deleted();
  }, cls);
  return remove;
}

/** Sessions of the built-in plans, listed once each. */
const FROM_PLANS: Workout[] = [...new Map(PLANS.flatMap((p) => p.weeks.flatMap((w) => w.sessions)).map((s) => [s.name.replace(/^.*? W\d+: /, ''), s])).entries()]
  .map(([name, s]) => ({ ...s, name }));

export function boardScreen(app: App): HTMLElement {
  const state = (app.board ??= { plan: allPlans().find((p) => p.custom)!, week: 0, day: 1, scroll: 0, undo: null, slot: null });
  // The builder may have changed it.
  state.plan = loadPlans().find((p) => p.id === state.plan.id) ?? state.plan;
  settle(state.plan);
  state.week = Math.min(state.week, Math.max(0, state.plan.weeks.length - 1));

  const weeks = el('div', { class: 'board-weeks', onscroll: () => (state.scroll = weeks.scrollTop) });
  const overview = el('p', { class: 'live' });

  /** What is being dragged: a workout from the library, or the id of a session. */
  let dragged: Workout | string | null = null;

  /** Changes the plan, saves it and draws it again. */
  const change = (act: (plan: Plan) => void) => {
    const before = positions(state.plan);
    state.undo = structuredClone(state.plan);
    act(state.plan);
    settle(state.plan);
    if (!storePlan(app, before, state.plan)) app.toast('Saving failed: browser storage is not available');
    draw();
  };

  const add = (workout: Workout, week = state.week, day = state.day) => {
    state.week = week;
    state.day = day;
    change((plan) => place(plan, planCopy(plan.id, workout), week, day));
    if (narrow()) show(false);
  };

  let discardArmed = false;
  const build = (workout: Workout, slot: boolean, keep = false) => {
    if (app.draftDirty && !discardArmed) {
      discardArmed = true;
      app.toast('The builder has unsaved changes. Press again to discard them.');
      return;
    }
    state.slot = slot ? { id: workout.id, week: state.week, day: state.day, keep } : null;
    app.draft = structuredClone(workout);
    app.draftDirty = false;
    app.planOpen = { id: state.plan.id, editing: true };
    app.go('builder');
  };
  const buildNew = () => build(planCopy(state.plan.id, blankWorkout(), 'New workout'), true, true);

  const upload = async (files: File[], week: number, day: number) => {
    const problems: string[] = [];
    const added: Workout[] = [];
    for (const file of files) {
      try {
        const { workout, warnings } = parseZwo(await file.text());
        await saveWorkout(workout);
        added.push(workout);
        problems.push(...warnings.map((w) => `${file.name}: ${w}`));
      } catch (e) {
        problems.push(`${file.name}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    app.toast([added.length ? `Added ${added.length} workout${added.length === 1 ? '' : 's'}` : '', ...problems].filter(Boolean).join('\n'));
    if (added.length) change((plan) => added.forEach((w) => place(plan, planCopy(plan.id, w), week, day)));
    void reload();
  };

  const choose = (week: number, day: number) => {
    state.week = week;
    state.day = day;
    draw();
  };

  const card = (session: Workout, w: number, day: number): HTMLElement => {
    const { duration } = estimateWorkout(session);
    const picture = makeSprite(90, 22, (ctx) => drawProfile(ctx, buildTimeline(session), 0, 0, 90, 22));
    picture.className = 'profile';
    const node = el('button', { type: 'button', class: 'board-card', draggable: true, title: session.description, onclick: (e: Event) => {
      e.stopPropagation();
      choose(w, day);
    } }, picture, el('strong', {}, session.name), el('span', {}, `${Math.round(duration / 60)} min`));
    node.dataset.key = session.id;
    node.style.borderLeftColor = ZONES[classify(session).zone].color;
    node.addEventListener('dragstart', (e) => {
      dragged = session.id;
      e.dataTransfer?.setData('text/plain', session.name);
    });
    node.addEventListener('dragend', () => (dragged = null));
    return node;
  };

  const dayCell = (w: number, day: number, notes: Note[]): HTMLElement => {
    const on = state.week === w && state.day === day;
    const name = button(WEEKDAYS[day].slice(0, 3), () => choose(w, day), 'board-day-name');
    name.setAttribute('aria-label', `${WEEKDAYS[day]}, week ${w + 1}${notes.length ? `. ${notes.map((n) => n.text).join(' ')}` : ''}`);
    if (notes.length) {
      name.textContent += ' ⚠';
      name.title = notes.map((n) => n.text).join('\n');
      name.classList.add('warned');
    }
    name.setAttribute('aria-pressed', String(on));
    name.dataset.key = `${w}:${day}`;
    const cell = el('div', { class: on ? 'board-day on' : 'board-day', onclick: () => choose(w, day) }, name, ...dayOf(state.plan, w, day).map((s) => card(s, w, day)), el('span', { class: 'board-plus' }, '+'));
    name.addEventListener('click', (e) => e.stopPropagation());
    cell.addEventListener('dragover', (e) => {
      e.preventDefault();
      cell.classList.add('over');
    });
    cell.addEventListener('dragleave', (e) => {
      if (!cell.contains(e.relatedTarget as Node | null)) cell.classList.remove('over');
    });
    cell.addEventListener('drop', (e) => {
      cell.classList.remove('over');
      e.preventDefault();
      e.stopPropagation();
      const files = Array.from(e.dataTransfer?.files ?? []).filter((f) => /\.(zwo|xml)$/i.test(f.name));
      const what = dragged;
      dragged = null;
      if (typeof what === 'string') {
        state.week = w;
        state.day = day;
        change((plan) => moveSession(plan, what, w, day));
      } else if (what) add(what, w, day);
      else if (files.length) {
        state.week = w;
        state.day = day;
        void upload(files, w, day);
      }
    });
    return cell;
  };

  /** What is on the chosen day, and what can be done with it. */
  const dayPanel = (w: number, day: number): HTMLElement => {
    const sessions = dayOf(state.plan, w, day);
    const shift = (s: Workout, by: -1 | 1) => {
      const to = w * 7 + day + by;
      if (to < 0 || to >= state.plan.weeks.length * 7) return;
      state.week = Math.floor(to / 7);
      state.day = to % 7;
      change((plan) => moveSession(plan, s.id, state.week, state.day));
    };
    const surprise = button('🎲 SURPRISE ME', () => {
      const all = library.listed();
      if (!all.length) app.toast('No workout fits the filters of the library');
      else add(all[Math.floor(Math.random() * all.length)]);
    }, 'small');
    surprise.title = 'Any workout that the filters of the library let through';
    return el(
      'div',
      { class: 'board-panel' },
      el('div', { class: 'row' },
        el('strong', {}, `${WEEKDAYS[day]}, week ${w + 1}`),
        el('span', { class: 'status grow' }, sessions.length ? 'Pick another workout to add it too.' : 'No ride yet. Pick a workout from the library, or drag one here.'),
        button('FROM LIBRARY', () => show(true), 'small from-library'), button('+ NEW WORKOUT', buildNew, 'small'), surprise),
      ...sessions.map((s) => {
        const { duration, tss } = estimateWorkout(s);
        const earlier = button('◀', () => shift(s, -1), 'small');
        const later = button('▶', () => shift(s, 1), 'small');
        earlier.title = 'A day earlier';
        later.title = 'A day later';
        const remove = button('✕', () => change((plan) => void take(plan, s.id)), 'small');
        remove.title = 'Remove from the plan';
        return el('div', { class: 'row board-session' },
          el('div', { class: 'grow' },
            el('div', {}, s.name),
            el('div', { class: 'status' }, `${categoryName(categoryOf(s))} · ${formatTime(duration)} · Load Points ${Math.round(tss)}`)),
          button('EDIT', () => build(s, false), 'small'),
          button('REPEAT NEXT WEEK', () => change((plan) => {
            if (!plan.weeks[w + 1]) plan.weeks.push({ title: `Week ${w + 2}`, sessions: [] });
            place(plan, planCopy(plan.id, s), w + 1, day);
          }), 'small'),
          earlier, later, remove);
      }),
    );
  };

  const weekSection = (w: number, most: number): HTMLElement => {
    const week = state.plan.weeks[w];
    const { time, load } = weekTotals(week.sessions);
    const notes = weekNotes(state.plan, w);
    const title = el('input', {
      type: 'text', class: 'board-title', value: week.title, maxLength: 60, 'aria-label': `Name of week ${w + 1}`,
      onchange: () => change((plan) => (plan.weeks[w].title = title.value)),
    });
    let armed = false;
    const remove = button('✕', () => {
      if (week.sessions.length && !armed) {
        armed = true;
        remove.textContent = 'SURE?';
        return;
      }
      change((plan) => plan.weeks.splice(w, 1));
      state.week = Math.min(state.week, state.plan.weeks.length - 1);
      draw();
    }, 'small');
    remove.title = 'Remove this week';
    remove.hidden = state.plan.weeks.length < 2;
    const copy = button('COPY WEEK', () => change((plan) => {
      const sessions = week.sessions.map((s) => {
        const session = planCopy(plan.id, s);
        plan.days![session.id] = plan.days![s.id];
        return session;
      });
      plan.weeks.splice(w + 1, 0, { title: week.title === `Week ${w + 1}` ? `Week ${w + 2}` : week.title, sessions });
    }), 'small');
    const bar = el('i', {});
    bar.style.width = `${most ? Math.round((load / most) * 100) : 0}%`;
    return el(
      'section',
      { class: 'board-week' },
      el('div', { class: 'row' },
        el('h3', {}, `Week ${w + 1}`),
        title,
        el('span', { class: 'board-bar', title: 'Load, next to the hardest week' }, bar),
        el('span', { class: 'status grow' }, week.sessions.length ? `${week.sessions.length} ride${week.sessions.length === 1 ? '' : 's'} · ${formatTime(time)} · Load Points ${Math.round(load)}` : 'Nothing yet'),
        copy, remove),
      el('div', { class: 'board-days' }, ...WEEKDAYS.map((_, day) => dayCell(w, day, notes.filter((n) => n.days.includes(day))))),
      notes.length ? el(
        'div',
        { class: 'board-notes' },
        ...notes.map((n) => el('p', { class: n.tip ? 'board-note tip' : 'board-note' }, el('b', {}, `${n.tip ? '💡' : '⚠'} ${n.text}`), ` ${n.why}`)),
        el('p', { class: 'status' }, 'Only hints. It is your plan, and it stays as you lay it out.'),
      ) : null,
      state.week === w ? dayPanel(w, state.day) : null,
    );
  };

  const undo = button('UNDO', () => {
    const { undo: back } = state;
    if (!back) return;
    const before = positions(state.plan);
    state.plan = back;
    state.undo = null;
    state.week = Math.min(state.week, back.weeks.length - 1);
    if (!storePlan(app, before, back)) app.toast('Saving failed: browser storage is not available');
    draw();
  });

  const draw = () => {
    const focused = weeks.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    const top = state.scroll;
    const { plan } = state;
    const totals = plan.weeks.map((w) => weekTotals(w.sessions));
    const most = Math.max(...totals.map((t) => t.load));
    const rides = plan.weeks.reduce((n, w) => n + w.sessions.length, 0);
    overview.textContent = `${plan.weeks.length} WEEK${plan.weeks.length === 1 ? '' : 'S'}   ${rides} RIDE${rides === 1 ? '' : 'S'}   ${formatTime(totals.reduce((n, t) => n + t.time, 0))}`;
    undo.disabled = !state.undo;
    weeks.replaceChildren(
      ...plan.weeks.map((_, w) => weekSection(w, most)),
      el('div', { class: 'row' }, button('+ ADD WEEK', () => {
        change((p) => p.weeks.push({ title: `Week ${p.weeks.length + 1}`, sessions: [] }));
        choose(state.plan.weeks.length - 1, 1);
        weeks.scrollTop = weeks.scrollHeight;
      })),
    );
    weeks.scrollTop = state.scroll = top;
    if (focused) weeks.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  };

  const library = libraryPanel(app, {
    open: (w) => (w ? add(w) : buildNew()),
    changed: () => void reload(),
    adding: { drag: (w) => (dragged = w), edit: (w) => build(planCopy(state.plan.id, w), true), more: FROM_PLANS },
  });
  const reload = () => listWorkouts().then((all) => library.setSaved(all.sort((a, b) => a.name.localeCompare(b.name))), () => app.toast('Saved workouts could not be loaded'));
  void reload();

  const name = el('input', { type: 'text', class: 'grow', value: state.plan.name, maxLength: 60, 'aria-label': 'Plan name', oninput: () => {
    state.plan.name = name.value.trim() || 'My plan';
    savePlan(state.plan);
  } });
  const summary = el('input', { type: 'text', class: 'grow', value: state.plan.summary, maxLength: 200, placeholder: 'What is this plan for?', 'aria-label': 'Plan description', oninput: () => {
    state.plan.summary = summary.value;
    savePlan(state.plan);
  } });

  const toggle = button('LIBRARY', () => show(!body.classList.contains('open')), 'small');
  const main = el(
    'div',
    { class: 'builder-main' },
    el('div', { class: 'row' }, toggle, name, undo, deleteButton(app, state.plan, () => {
      app.board = null;
      app.planOpen = { id: '', editing: false };
      app.go('plans');
    }), button('DONE', () => app.go('plans'), 'primary')),
    el('div', { class: 'row' }, summary, overview),
    el('p', { class: 'status' }, 'Choose a day, then a workout from the library. Or drag workouts onto days. Everything is saved as you go.'),
    weeks,
  );
  const body = el('div', { class: 'builder-body' }, library.node, main);
  const narrow = () => getComputedStyle(library.node).position === 'absolute';
  const show = (open: boolean) => {
    body.classList.toggle('open', open);
    toggle.classList.toggle('on', open);
    toggle.setAttribute('aria-expanded', String(open));
  };
  draw();
  const view = frame(app, 'BUILD MY OWN', 'plans', body);
  view.classList.add('wide', 'builder', 'plan-board');
  view.dataset.drag = 'title';
  show(true);
  requestAnimationFrame(() => {
    if (view.isConnected && view.clientWidth < 1000) show(false);
    weeks.scrollTop = state.scroll;
  });
  return view;
}
