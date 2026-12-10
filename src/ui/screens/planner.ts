/** The plan maker: answers on the left, and the plan they make on the right, redrawn at every change. */
import type { App } from '../../app';
import { drawText } from '../../game/font';
import { makeSprite, rect } from '../../game/pixel';
import { listRides, listWorkouts } from '../../storage/db';
import { madePlan, savePlan } from '../../storage/plans';
import { FIRST_RIDER, setFtp } from '../../storage/settings';
import { addDays, dateKey, isDateKey, keyDate, planStart, syncPlan } from '../../workout/calendar';
import { GROUPS, LEVELS, type Level } from '../../workout/catalog';
import { CATEGORIES, categoryName, categoryOf, type CategoryId } from '../../workout/classify';
import { recentTraining } from '../../workout/fitness';
import { estimateWorkout, formatTime } from '../../workout/metrics';
import {
  GOALS, isHard, makePlan, maxDays, MAX_HOURS, MAX_WEEKS, MIN_DAYS, MIN_HOURS, MIN_REST, offered, planNotes, RAMP, startFor, steepWeeks,
  weekCount, weekTemplate, WHY, type Goal, type PlanRequest, type WeekKind,
} from '../../workout/planner';
import type { Plan } from '../../workout/plans';
import { buildTimeline } from '../../workout/segments';
import type { Workout } from '../../workout/types';
import { button, el } from '../dom';
import { profileCanvas } from '../profile';
import { frame } from './frame';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** What has been answered so far. Survives a trip to the builder or the FTP test. */
export interface PlannerState {
  riderId: string;
  request: PlanRequest;
  name: string;
  /** Workouts the rider chose instead, by "week:weekday". */
  swaps: Map<string, Workout>;
  /** The slot open in the builder, and the id of the workout there. */
  editing: { slot: string; id: string } | null;
  /** Set once the ride history has been looked at. */
  looked: boolean;
  /** Begun from an earlier plan's answers, which the history should not overrule. */
  remade: boolean;
  scroll: number;
}

/** A fresh start, or the answers an earlier plan was made from. */
export const plannerState = (riderId: string, from?: PlanRequest): PlannerState => ({
  riderId,
  request: {
    goal: 'fitness', level: 'Beginner', days: 3, hours: 3, weeks: 8, event: null, start: planStart(dateKey(new Date())),
    load: null, longest: null, without: [], template: {},
    ...(from ? { ...structuredClone(from), event: from.event && from.event > dateKey(new Date()) ? from.event : null, start: planStart(dateKey(new Date())) } : {}),
  },
  name: '', swaps: new Map(), editing: null, looked: false, remade: !!from, scroll: 0,
});

const loadOf = (w: Workout) => estimateWorkout(w).tss;
const COLORS: Record<WeekKind, string> = { full: '#14d9c4', easy: '#8a6bb8', taper: '#ffe14d' };

function loadChart(weeks: { kind?: WeekKind; load: number }[]): HTMLCanvasElement {
  const [W, H] = [420, 84];
  const canvas = makeSprite(W, H + 24, (ctx) => {
    rect(ctx, 0, 0, W, H + 24, '#1b0f3d');
    const top = Math.max(1, ...weeks.map((w) => w.load)) * 1.15;
    const step = (W - 8) / Math.max(6, weeks.length);
    weeks.forEach((w, i) => {
      const x = Math.round(4 + i * step);
      const h = Math.max(1, Math.round((w.load / top) * H));
      rect(ctx, x + 1, H + 10 - h, Math.max(2, Math.round(step) - 3), h, COLORS[w.kind ?? 'full']);
      const middle = x + Math.round(step / 2) - 1;
      if (weeks.length <= 16) drawText(ctx, String(Math.round(w.load)), middle, H + 1 - h, { align: 'center', shadow: null });
      drawText(ctx, String(i + 1), middle, H + 14, { align: 'center', color: '#b6a4e0', shadow: null });
    });
  });
  canvas.className = 'chart';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `Load Points a week: ${weeks.map((w) => Math.round(w.load)).join(', ')}`);
  return canvas;
}

export function plannerScreen(app: App): HTMLElement {
  if (app.planner?.riderId !== app.rider.id) app.planner = plannerState(app.rider.id);
  const state = app.planner!;
  state.editing = null;
  const today = dateKey(new Date());
  const monday = planStart(today);
  const form = el('div', { class: 'planner-form' });
  const preview = el('div', { class: 'planner-preview', onscroll: () => (state.scroll = preview.scrollTop) });
  let saved: Workout[] = [];

  /** What stops a plan from being made, if anything. */
  const problem = (): string | null => {
    const r = state.request;
    if (r.event && r.event <= today) return 'The event has to be in the future.';
    if (r.event && weekCount(r) < 1) return 'The event is too close for a plan.';
    if (r.hours * 60 < r.days * 30) return `${r.days} rides of at least half an hour need ${r.days / 2} hours.`;
    return null;
  };

  /** The plan as it stands, with the rider's own choices in it. */
  const make = (): Plan => {
    const plan = madePlan(state.request);
    if (state.name.trim()) plan.name = state.name.trim();
    plan.weeks.forEach((week, w) => {
      week.sessions = week.sessions.map((s) => {
        const own = state.swaps.get(`${w}:${plan.days![s.id]}`);
        return own ? { ...structuredClone(own), id: s.id } : s;
      });
    });
    return plan;
  };

  const set = (patch: Partial<PlanRequest>) => {
    const r = Object.assign(state.request, patch);
    r.days = Math.max(MIN_DAYS, Math.min(maxDays(r.level), Math.round(r.days) || MIN_DAYS));
    r.start = startFor(r.event, monday);
    draw();
  };

  const field = (label: string, control: HTMLElement) => el('label', { class: 'field' }, label, control);
  const choose = <T extends string>(label: string, value: T, options: [T, string][], pick: (v: T) => void) => {
    const select = el('select', { 'aria-label': label }, ...options.map(([v, name]) => el('option', { value: v }, name)));
    select.value = value;
    select.onchange = () => pick(select.value as T);
    return select;
  };
  const number = (label: string, value: number, low: number, high: number, step: number, pick: (v: number) => void) => {
    const input = el('input', { type: 'number', min: String(low), max: String(high), step: String(step), value: String(value), 'aria-label': label });
    input.onchange = () => {
      const v = Number(input.value);
      pick(input.value === '' || !Number.isFinite(v) ? value : Math.max(low, Math.min(high, v)));
    };
    return input;
  };

  const drawForm = () => {
    const r = state.request;
    const date = el('input', { type: 'date', value: r.event ?? '', min: addDays(today, 1), 'aria-label': 'Event date' });
    date.onchange = () => set({ event: isDateKey(date.value) ? date.value : null });
    const template = weekTemplate(r, 'build', 4);
    const slots = new Map(template.map((s) => [s.day, s]));
    const wanted = Object.keys(r.template).length > 0;
    form.replaceChildren(
      el('h3', {}, '1. Your goal'),
      field('Goal', choose('Goal', r.goal, GOALS.map((g): [Goal, string] => [g.id, g.name]), (goal) => set({ goal, without: [], template: {} }))),
      el('p', { class: 'status' }, GOALS.find((g) => g.id === r.goal)!.blurb),
      field('Event date, if any', date),
      r.event
        ? el('div', { class: 'row' }, button('NO EVENT', () => set({ event: null }), 'small'), el('span', { class: 'status' }, `${weekCount(r)} weeks, from ${keyDate(r.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`))
        : field('Weeks', number('Weeks', r.weeks, 1, MAX_WEEKS, 1, (weeks) => set({ weeks: Math.round(weeks) }))),

      el('h3', {}, '2. Your time'),
      field('Rides a week', number('Rides a week', r.days, MIN_DAYS, maxDays(r.level), 1, (days) => set({ days, template: {} }))),
      field('Hours a week', number('Hours a week', r.hours, MIN_HOURS, MAX_HOURS, 0.5, (hours) => set({ hours }))),

      el('h3', {}, '3. You'),
      field('Experience', choose('Experience', r.level, LEVELS.map((l): [Level, string] => [l, l]), (level) => set({ level, template: {} }))),
      field('FTP in watts', number('FTP in watts', app.rider.ftp, 50, 600, 1, (ftp) => {
        setFtp(app.rider, ftp, 'manual');
        app.persist();
        draw();
      })),
      el('div', { class: 'row' }, button('DO THE FTP TEST FIRST', () => {
        app.toast('Your answers are kept. Come back through TRAINING PLANS, + NEW PLAN.');
        app.go('tests');
      }, 'small')),
      el('p', { class: 'status' }, state.looked
        ? r.load === null ? 'No rides in the last four weeks, so the plan starts carefully.' : `Lately about ${Math.round(r.load)} Load Points a week. The plan starts from there.`
        : 'Looking at your rides...'),

      el('h3', {}, '4. Kinds of training'),
      el('p', { class: 'status' }, 'These suit you and your goal. Untick what you would rather not do.'),
      ...offered(r).map((c) => {
        const fixed = c === 'endurance';
        const tick = el('input', { type: 'checkbox', checked: !r.without.includes(c), disabled: fixed, 'aria-label': categoryName(c) });
        tick.onchange = () => set({ without: tick.checked ? r.without.filter((x) => x !== c) : [...r.without, c] });
        return el('label', { class: 'planner-kind' }, tick, el('span', {}, el('strong', {}, categoryName(c)), el('small', {}, WHY[c])));
      }),

      el('h3', {}, '5. Your week'),
      el('p', { class: 'status' }, 'A typical building week. Change any day.'),
      ...DAYS.map((name, day) => {
        const slot = slots.get(day);
        const own = r.template[day];
        const got: CategoryId | 'rest' = slot?.category ?? 'rest';
        const pick = choose<CategoryId | 'rest'>(
          name, got,
          [['rest', 'Rest'], ...CATEGORIES.filter((c) => c.id !== 'tests').map((c): [CategoryId, string] => [c.id, c.name])],
          (v) => set({ template: { ...r.template, [day]: v } }),
        );
        const why = !slot ? 'Rest is when you get stronger.' : slot.long ? 'Your long ride. It grows slowly.' : WHY[slot.category];
        const note = own && own !== got
          ? `${own === 'rest' ? 'Rest' : categoryName(own)} became ${got === 'rest' ? 'rest' : categoryName(got).toLowerCase()}: ${isHard(own as CategoryId) ? 'hard days need easy ones between them' : 'you need your rest days'}.`
          : why;
        return el('div', { class: 'planner-day' }, el('span', {}, name.slice(0, 3)), pick, el('small', {}, note));
      }),
      wanted ? el('div', { class: 'row' }, button('BACK TO THE PROPOSAL', () => set({ template: {} }), 'small')) : '',
    );
  };

  /** Which plan this would replace needs a second press. */
  let armed = false;
  const store = (plan: Plan, follow: boolean) => {
    const rider = app.rider;
    if (follow && rider.plan?.done.length && !armed) {
      armed = true;
      app.toast('Starting this plan clears your progress in the other one. Press again to confirm.');
      return;
    }
    if (!savePlan(plan)) return app.toast('Saving failed: browser storage is not available');
    if (follow) {
      rider.plan = { id: plan.id, done: [] };
      rider.calendar = syncPlan(rider.calendar, plan, today);
      app.persist();
    }
    app.planner = null;
    app.planOpen = { id: plan.id, editing: false };
    if (follow) {
      app.calendarDay = plan.start && plan.start > today ? plan.start : today;
      app.go('calendar');
    } else app.go('plans');
    app.toast(follow ? `"${plan.name}" is on your calendar` : `Saved "${plan.name}"`);
  };

  const drawPreview = () => {
    const r = state.request;
    const stop = problem();
    if (stop) {
      preview.replaceChildren(el('p', { class: 'warning' }, stop));
      return;
    }
    const plan = make();
    const made = makePlan(r);
    const weeks = plan.weeks.map((w) => ({ kind: w.kind, load: w.sessions.reduce((n, s) => n + loadOf(s), 0) }));
    const steep = steepWeeks(weeks, r.level);
    const name = el('input', { type: 'text', class: 'grow', maxLength: 60, value: plan.name, 'aria-label': 'Plan name', oninput: () => (state.name = name.value) });
    /** Reads the name as it is when pressed. */
    const final = () => ({ ...plan, name: state.name.trim() || plan.name });

    const row = (w: number, session: Workout): HTMLElement => {
      const day = plan.days![session.id];
      const slot = `${w}:${day}`;
      const { duration, tss } = estimateWorkout(session);
      const swapBox = el('div', { class: 'row' });
      const swap = button('SWAP', () => {
        if (swapBox.childNodes.length) return swapBox.replaceChildren();
        const mine = categoryOf(session);
        // Workouts of the same kind come first.
        const groups = [...GROUPS.filter((g) => g.name === categoryName(mine)), { name: 'My workouts', workouts: saved }, ...GROUPS.filter((g) => g.name !== categoryName(mine))];
        const all = groups.flatMap((g) => g.workouts);
        const select = choose('Swap for', '', [['', 'Swap for...']], (id) => {
          const workout = all.find((x) => x.id === id);
          if (!workout) return;
          state.swaps.set(slot, workout);
          drawPreview();
        });
        select.append(...groups.filter((g) => g.workouts.length).map((g) => el('optgroup', { label: g.name }, ...g.workouts.map((x) => el('option', { value: x.id }, `${x.name} (${Math.round(estimateWorkout(x).duration / 60)} min)`)))));
        swapBox.replaceChildren(select);
        select.focus();
      }, 'small');
      const edit = button('EDIT', () => {
        app.draft = structuredClone(session);
        app.draftDirty = false;
        state.editing = { slot, id: session.id };
        app.go('builder');
      }, 'small');
      return el(
        'div',
        { class: 'block planner-session' },
        el('span', { class: 'status planner-weekday' }, DAYS[day].slice(0, 3)),
        el('div', { class: 'grow' },
          el('div', {}, session.name, state.swaps.has(slot) ? ' ✎' : ''),
          el('div', { class: 'status' }, `${categoryName(categoryOf(session))}  ·  ${formatTime(duration)}  ·  Load ${Math.round(tss)}`),
          swapBox),
        profileCanvas(buildTimeline(session), 90, 22),
        state.swaps.has(slot) ? button('UNDO', () => {
          state.swaps.delete(slot);
          drawPreview();
        }, 'small') : null,
        swap,
        edit,
      );
    };

    const keep = preview.scrollTop || state.scroll;
    preview.replaceChildren(
      el('div', { class: 'row' }, name, button('START THIS PLAN', () => store(final(), true), 'primary'), button('SAVE ONLY', () => store(final(), false))),
      el('p', { class: 'status' }, `${weeks.length} weeks. Full weeks rise by at most ${Math.round(RAMP[r.level] * 100)} %, with ${MIN_REST[r.level] === 1 ? 'a rest day' : 'two rest days'} or more every week.`),
      ...planNotes(r, made).map((n) => el('p', { class: 'status' }, n)),
      loadChart(weeks),
      el('p', { class: 'status legend' }, 'Load Points a week:', ...(['full', 'easy', 'taper'] as const).filter((k) => weeks.some((w) => w.kind === k)).map((k) => {
        const b = el('b', {}, k);
        b.style.color = COLORS[k];
        return b;
      })),
      ...(steep.length ? [el('p', { class: 'warning' }, `After your changes, week ${steep.map((w) => w + 1).join(', ')} rises faster than this plan aims for. That is your choice, but consider a smaller step.`)] : []),
      ...plan.weeks.map((week, w) =>
        el(
          'section',
          { class: 'week' },
          el('h3', {}, `Week ${w + 1}: ${week.title}`, el('span', { class: 'status' }, `  Load ${Math.round(weeks[w].load)}  ·  ${formatTime(week.sessions.reduce((n, s) => n + estimateWorkout(s).duration, 0))}`)),
          ...(week.sessions.length ? week.sessions.map((s) => row(w, s)) : [el('p', { class: 'status' }, 'Nothing but rest before the event.')]),
        ),
      ),
    );
    preview.scrollTop = keep;
  };

  const draw = () => {
    armed = false;
    const top = form.scrollTop;
    const focused = form.contains(document.activeElement) ? document.activeElement!.getAttribute('aria-label') : null;
    drawForm();
    form.scrollTop = top;
    // Rebuilt under the rider's hands: put the keyboard back where it was.
    if (focused) form.querySelector<HTMLElement>(`[aria-label="${CSS.escape(focused)}"]`)?.focus();
    drawPreview();
  };
  draw();
  requestAnimationFrame(() => (preview.scrollTop = state.scroll));

  void listWorkouts().then((all) => (saved = all.sort((a, b) => a.name.localeCompare(b.name))), () => undefined);
  if (!state.looked) {
    void listRides().then((rides) => {
      state.looked = true;
      const recent = recentTraining(rides.filter((x) => (x.riderId ?? FIRST_RIDER) === app.rider.id), Date.now());
      // A minute's spin is no history to build on.
      if (recent && recent.load >= 20) {
        const level: Level = recent.load >= 350 ? 'Advanced' : recent.load >= 150 ? 'Intermediate' : 'Beginner';
        Object.assign(state.request, {
          load: recent.load, longest: recent.longest,
          ...(state.remade ? {} : { level }),
          ...(state.remade || level === 'Beginner' ? {} : { days: level === 'Advanced' ? 5 : 4, hours: level === 'Advanced' ? 8 : 5 }),
        });
      }
      if (form.isConnected) draw();
    }, () => {
      state.looked = true;
      if (form.isConnected) draw();
    });
  }

  const view = frame(
    app,
    'NEW PLAN',
    'plans',
    el('p', { class: 'planner-safety' }, 'Not medical advice. If you are new to hard exercise, or have a heart or other condition, ask a doctor first. Stop if you feel chest pain, faint or unusually breathless. Everyone responds differently, so no plan can promise a result.'),
    el('div', { class: 'planner' }, form, preview),
  );
  view.classList.add('wide', 'planner-screen');
  view.dataset.drag = 'title';
  return view;
}
