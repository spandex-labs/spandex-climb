/** The plan maker: three short questions, then the plan they make. */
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
  GOALS, isHard, makePlan, maxDays, MIN_DAYS, offered, planNotes, startFor, steepWeeks,
  weekCount, weekTemplate, WHY, type PlanRequest, type WeekKind,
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
  step: number;
  /** Weeks unfolded in the preview, and whether the fine-tuning is. */
  open: Set<number>;
  tuning: boolean;
}

/** A fresh start, or the answers an earlier plan was made from. */
export const plannerState = (riderId: string, from?: PlanRequest): PlannerState => ({
  riderId,
  request: {
    goal: 'fitness', level: 'Beginner', days: 3, hours: 3, weeks: 8, event: null, start: planStart(dateKey(new Date())),
    load: null, longest: null, without: [], template: {},
    ...(from ? { ...structuredClone(from), event: from.event && from.event > dateKey(new Date()) ? from.event : null, start: planStart(dateKey(new Date())) } : {}),
  },
  name: '', swaps: new Map(), editing: null, looked: false, remade: !!from, scroll: 0, step: from ? 3 : 0, open: new Set([0]), tuning: false,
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
  const steps = el('div', { class: 'planner-steps' });
  const page = el('div', { class: 'planner-page', onscroll: () => (state.scroll = page.scrollTop) });
  const foot = el('div', { class: 'planner-foot' });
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

  /** A choice as a card: a name and a line about it. */
  const card = (name: string, text: string, on: boolean, pick: () => void) => {
    const b = el('button', { type: 'button', class: on ? 'pick on' : 'pick', onclick: pick, 'aria-label': name }, el('strong', {}, name), text ? el('span', {}, text) : null);
    b.setAttribute('aria-pressed', String(on));
    return b;
  };
  /** A row of short choices. */
  const chips = (values: number[], value: number, unit: string, pick: (v: number) => void) =>
    el('div', { class: 'row picks', role: 'group' }, ...[...new Set([...values, value])].sort((a, b) => a - b).map((v) => {
      const one = v <= 1 ? unit.slice(0, -1) : unit;
      const b = card(v % 1 ? `${Math.floor(v) || ''}½` : String(v), one, v === value, () => pick(v));
      b.setAttribute('aria-label', `${v} ${one}`);
      return b;
    }));

  const goalPage = (): HTMLElement[] => {
    const r = state.request;
    const date = el('input', { type: 'date', value: r.event ?? '', min: addDays(today, 1), 'aria-label': 'Event date' });
    date.onchange = () => set({ event: isDateKey(date.value) ? date.value : null });
    return [
      el('h2', {}, 'What are you training for?'),
      el('div', { class: 'picks-grid' }, ...GOALS.map((g) => card(g.name, g.blurb, g.id === r.goal, () => set({ goal: g.id, without: [], template: {} })))),
      el('h2', {}, 'For how long?'),
      r.event ? el('p', { class: 'status' }, 'Up to your event.') : chips([4, 8, 12, 16], r.weeks, 'weeks', (weeks) => set({ weeks })),
      el('div', { class: 'row' }, el('label', { class: 'field' }, 'Or until a date', date), r.event ? button('NO DATE', () => set({ event: null }), 'small') : null),
    ];
  };

  const youPage = (): HTMLElement[] => {
    const r = state.request;
    const about: Record<Level, string> = {
      Beginner: 'New to training, or coming back after a break.',
      Intermediate: 'Riding regularly for some months.',
      Advanced: 'Training seriously for years.',
    };
    return [
      el('h2', {}, 'How much have you trained?'),
      el('div', { class: 'picks-grid' }, ...LEVELS.map((l) => card(l, about[l], l === r.level, () => set({ level: l, template: {} })))),
      el('p', { class: 'status' }, state.looked
        ? r.load === null ? 'There are no rides in the last four weeks, so the plan will start carefully.' : `Your rides lately come to about ${Math.round(r.load)} Load Points a week. The plan will start from there.`
        : 'Looking at your rides...'),
      el('h2', {}, 'Your FTP'),
      el('div', { class: 'row' },
        number('FTP in watts', app.rider.ftp, 50, 600, 1, (ftp) => {
          setFtp(app.rider, ftp, 'manual');
          app.persist();
          draw();
        }),
        el('span', {}, 'watts'),
        button('NOT SURE? TAKE A TEST', () => {
          app.toast('Your answers are kept. Come back through TRAINING PLANS.');
          app.go('tests');
        }, 'small')),
      el('p', { class: 'planner-safety' }, 'Not medical advice. If you are new to hard exercise, or have a heart or other condition, ask a doctor first. Stop if you feel chest pain, faint or unusually breathless. Everyone responds differently, so no plan can promise a result.'),
    ];
  };

  const timePage = (): HTMLElement[] => {
    const r = state.request;
    const days = Array.from({ length: maxDays(r.level) - MIN_DAYS + 1 }, (_, i) => MIN_DAYS + i);
    return [
      el('h2', {}, 'How many days a week can you ride?'),
      chips(days, r.days, 'days', (d) => set({ days: d, hours: Math.max(r.hours, [0.5, 1, 1.5, 2, 3][d - 1] ?? d / 2), template: {} })),
      el('h2', {}, 'How many hours in all?'),
      chips([0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15], r.hours, 'hours', (hours) => set(r.days > hours * 2 ? { hours, days: hours * 2, template: {} } : { hours })),
      el('p', { class: 'status' }, 'The most you have in a full week. The plan may stay below it. No ride is shorter than half an hour, so little time means fewer days.'),
    ];
  };

  const tuning = (): HTMLElement => {
    const r = state.request;
    const slots = new Map(weekTemplate(r, 'build', 4).map((s) => [s.day, s]));
    const box = el(
      'details',
      { class: 'planner-tune', open: state.tuning },
      el('summary', {}, 'Change my week: which days, what kind of riding'),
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
      Object.keys(r.template).length ? el('div', { class: 'row' }, button('BACK TO THE PROPOSAL', () => set({ template: {} }), 'small')) : null,
      el('p', { class: 'status' }, 'Kinds of riding that suit you. Untick what you would rather not do.'),
      el('div', { class: 'planner-kinds' }, ...offered(r).map((c) => {
        const tick = el('input', { type: 'checkbox', checked: !r.without.includes(c), disabled: c === 'endurance', 'aria-label': categoryName(c) });
        tick.onchange = () => set({ without: tick.checked ? r.without.filter((x) => x !== c) : [...r.without, c] });
        return el('label', { class: 'planner-kind' }, tick, el('span', {}, el('strong', {}, categoryName(c)), el('small', {}, WHY[c])));
      })),
    );
    box.addEventListener('toggle', () => (state.tuning = box.open));
    return box;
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

  const planPage = (): HTMLElement[] => {
    const r = state.request;
    const stop = problem();
    if (stop) return [el('p', { class: 'warning' }, stop)];
    const plan = make();
    const made = makePlan(r);
    const weeks = plan.weeks.map((w) => ({ kind: w.kind, load: w.sessions.reduce((n, s) => n + loadOf(s), 0) }));
    const steep = steepWeeks(weeks, r.level);
    const name = el('input', { type: 'text', class: 'grow', maxLength: 60, value: plan.name, 'aria-label': 'Plan name', oninput: () => (state.name = name.value) });
    const time = plan.weeks.map((w) => w.sessions.reduce((n, s) => n + estimateWorkout(s).duration, 0));

    const row = (w: number, session: Workout): HTMLElement => {
      const day = plan.days![session.id];
      const slot = `${w}:${day}`;
      const { duration, tss } = estimateWorkout(session);
      const tools = el('div', { class: 'row' });
      const change = button('CHANGE', () => {
        if (tools.childNodes.length) return tools.replaceChildren();
        const mine = categoryOf(session);
        // Workouts of the same kind come first.
        const groups = [...GROUPS.filter((g) => g.name === categoryName(mine)), { name: 'My workouts', workouts: saved }, ...GROUPS.filter((g) => g.name !== categoryName(mine))];
        const all = groups.flatMap((g) => g.workouts);
        const select = choose('Swap for', '', [['', 'Swap for another...']], (id) => {
          const workout = all.find((x) => x.id === id);
          if (!workout) return;
          state.swaps.set(slot, workout);
          draw();
        });
        select.append(...groups.filter((g) => g.workouts.length).map((g) => el('optgroup', { label: g.name }, ...g.workouts.map((x) => el('option', { value: x.id }, `${x.name} (${Math.round(estimateWorkout(x).duration / 60)} min)`)))));
        tools.replaceChildren(
          select,
          button('EDIT THIS ONE', () => {
            app.draft = structuredClone(session);
            app.draftDirty = false;
            state.editing = { slot, id: session.id };
            app.go('builder');
          }, 'small'),
          ...(state.swaps.has(slot) ? [button('UNDO', () => {
            state.swaps.delete(slot);
            draw();
          }, 'small')] : []),
        );
        select.focus();
      }, 'small');
      return el(
        'div',
        { class: 'block planner-session' },
        el('span', { class: 'status planner-weekday' }, DAYS[day].slice(0, 3)),
        el('div', { class: 'grow' },
          el('div', {}, session.name, state.swaps.has(slot) ? ' ✎' : ''),
          el('div', { class: 'status' }, `${categoryName(categoryOf(session))}  ·  ${formatTime(duration)}  ·  Load ${Math.round(tss)}`),
          tools),
        profileCanvas(buildTimeline(session), 90, 22),
        change,
      );
    };

    return [
      el('h2', {}, 'Here is your plan'),
      el('p', {}, `${weeks.length} weeks, ${r.days === 1 ? 'one ride' : `${r.days} rides`} a week, starting ${keyDate(r.start).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}. It builds up gently, with easy weeks and rest days in between.`),
      ...planNotes(r, made).map((n) => el('p', { class: 'status' }, n)),
      loadChart(weeks),
      el('p', { class: 'status legend' }, 'How hard each week is:', ...(['full', 'easy', 'taper'] as const).filter((k) => weeks.some((w) => w.kind === k)).map((k) => {
        const b = el('b', {}, { full: 'training week', easy: 'easy week', taper: 'fresh for the day' }[k]);
        b.style.color = COLORS[k];
        return b;
      })),
      ...(steep.length ? [el('p', { class: 'warning' }, `After your changes, week ${steep.map((w) => w + 1).join(', ')} rises faster than this plan aims for. That is your choice, but consider a smaller step.`)] : []),
      tuning(),
      ...plan.weeks.map((week, w) => {
        const box = el(
          'details',
          { class: 'week', open: state.open.has(w) },
          el('summary', {}, `Week ${w + 1}: ${week.title}`, el('span', { class: 'status' }, `  ${week.sessions.length} ride${week.sessions.length === 1 ? '' : 's'}, ${formatTime(time[w])}`)),
          ...(week.sessions.length ? week.sessions.map((session) => row(w, session)) : [el('p', { class: 'status' }, 'Nothing but rest before the event.')]),
        );
        box.addEventListener('toggle', () => (box.open ? state.open.add(w) : state.open.delete(w)));
        return box;
      }),
      el('label', { class: 'field' }, 'Name', name),
    ];
  };

  const STEPS = [
    { name: 'Goal', page: goalPage }, { name: 'You', page: youPage }, { name: 'Time', page: timePage }, { name: 'Your plan', page: planPage },
  ];
  const goTo = (step: number) => {
    state.step = step;
    state.scroll = page.scrollTop = 0;
    draw();
  };

  const draw = () => {
    armed = false;
    const top = state.scroll;
    const focused = page.contains(document.activeElement) ? document.activeElement!.getAttribute('aria-label') : null;
    const last = state.step === STEPS.length - 1;
    steps.replaceChildren(...STEPS.map((x, i) => {
      const b = button(`${i + 1} ${x.name}`, () => goTo(i), i === state.step ? 'on' : '');
      if (i === state.step) b.setAttribute('aria-current', 'step');
      return b;
    }));
    page.replaceChildren(...STEPS[state.step].page());
    page.scrollTop = state.scroll = top;
    // Rebuilt under the rider's hands: put the keyboard back where it was.
    if (focused) page.querySelector<HTMLElement>(`[aria-label="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
    const ready = !problem();
    const start = button('START THIS PLAN', () => store(make(), true), 'primary');
    const keep = button('SAVE FOR LATER', () => store(make(), false));
    start.disabled = keep.disabled = !ready;
    foot.replaceChildren(
      state.step ? button('◀ PREVIOUS', () => goTo(state.step - 1)) : el('span', {}),
      last ? el('div', { class: 'row' }, keep, start) : button('NEXT ▶', () => goTo(state.step + 1), 'primary'),
    );
  };
  draw();
  requestAnimationFrame(() => (page.scrollTop = state.scroll));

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
      if (page.isConnected) draw();
    }, () => {
      state.looked = true;
      if (page.isConnected) draw();
    });
  }

  const view = frame(app, 'MAKE ME A PLAN', 'plans', steps, page, foot);
  view.classList.add('planner-screen');
  return view;
}
