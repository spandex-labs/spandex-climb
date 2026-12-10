import type { App } from '../../app';
import { allPlans, newPlan, savePlan, startFrom } from '../../storage/plans';
import { dateKey, planStart } from '../../workout/calendar';
import { estimateWorkout, formatTime } from '../../workout/metrics';
import { nextSession, sessionKey, type Plan } from '../../workout/plans';
import { buildTimeline } from '../../workout/segments';
import { button, el } from '../dom';
import { planAdvice } from '../planAdvice';
import { profileCanvas } from '../profile';
import { frame } from './frame';
import { plannerState } from './planner';
import { deleteButton, planEditor } from './planEditor';

export function plansScreen(app: App): HTMLElement {
  const rider = app.rider;
  const list = el('div', { class: 'list' });
  const detail = el('div', { class: 'detail scroll' });

  const mark = (id: string) => {
    for (const item of list.querySelectorAll('button')) item.classList.toggle('on', item.dataset.id === id);
  };

  /** Opens the editor for one of your own plans. */
  const edit = (plan: Plan) => {
    app.planOpen = { id: plan.id, editing: true };
    fillList();
    mark(plan.id);
    planEditor(
      app,
      plan,
      detail,
      () => {
        fillList();
        show(plan);
      },
      () => {
        fillList();
        show(allPlans()[0]);
      },
    );
  };

  /** Saves a new or copied plan and opens it for editing. */
  const create = (from?: Plan) => {
    const plan = newPlan(from);
    if (!savePlan(plan)) app.toast('Saving failed: browser storage is not available');
    else edit(plan);
  };

  const show = (plan: Plan, switching = false) => {
    app.planOpen = { id: plan.id, editing: false };
    mark(plan.id);
    const active = rider.plan?.id === plan.id ? rider.plan : null;
    const done = active?.done ?? [];
    const next = active ? nextSession(plan, done) : null;

    /** Makes this the rider's plan. Dropping progress elsewhere takes a second press. */
    const follow = (): boolean => {
      if (rider.plan?.id === plan.id) return true;
      if (rider.plan?.done.length && !switching) {
        app.toast('Starting this plan clears your progress in the other one. Press again to confirm.');
        show(plan, true);
        return false;
      }
      // Made for an earlier start: it begins now, and still ends at its event.
      const begun = startFrom(plan, planStart(dateKey(new Date())));
      if (begun !== plan) {
        Object.assign(plan, begun);
        savePlan(plan);
      }
      rider.plan = { id: plan.id, done: [] };
      app.persist();
      return true;
    };

    const head = el(
      'div',
      { class: 'row' },
      active
        ? button('LEAVE PLAN', () => {
            rider.plan = null;
            app.persist();
            show(plan);
          })
        : button('START THIS PLAN', () => {
            if (follow()) show(plan);
          }, 'primary'),
      active && next ? button('RIDE NEXT SESSION', () => app.startPlanSession(plan.id, next), 'primary') : null,
      plan.recipe
        ? button('MAKE A NEW ONE LIKE IT', () => {
            app.planner = plannerState(rider.id, plan.recipe);
            app.go('planner');
          })
        : null,
      plan.custom ? button('EDIT PLAN', () => edit(plan)) : button('MAKE MY OWN COPY', () => create(plan)),
      plan.custom
        ? deleteButton(app, plan, () => {
            fillList();
            show(allPlans()[0]);
          })
        : null,
      el('span', { class: 'status' }, active ? (next ? `${done.length} done` : 'Plan complete. Well ridden!') : ''),
    );

    const weeks = plan.weeks.map((week, w) =>
      el(
        'section',
        { class: 'week' },
        el('h3', {}, plan.weeks.length > 1 ? `Week ${w + 1}: ${week.title}` : week.title),
        ...week.sessions.map((session, s) => {
          const key = sessionKey(plan, w, s);
          const { duration, tss } = estimateWorkout(session);
          const tick = el('input', {
            type: 'checkbox',
            checked: done.includes(key),
            title: 'Done',
            'aria-label': 'Done',
            onchange: () => {
              if (!follow()) {
                tick.checked = false;
                return;
              }
              const progress = rider.plan!;
              progress.done = tick.checked ? [...progress.done, key] : progress.done.filter((k) => k !== key);
              app.persist();
              show(plan);
            },
          });
          return el(
            'div',
            { class: active && key === next ? 'block next' : 'block' },
            tick,
            el(
              'div',
              { class: 'grow' },
              el('div', {}, plan.custom ? session.name : session.name.split(': ')[1]),
              el('div', { class: 'status' }, `${formatTime(duration)}  ·  Load Points ${Math.round(tss)}  ·  ${session.description}`),
            ),
            profileCanvas(buildTimeline(session), 90, 22),
            button('RIDE', () => {
              if (follow()) app.startPlanSession(plan.id, key);
            }, 'small'),
            button('EDIT', () => {
              app.draft = structuredClone(session);
              app.draftDirty = false;
              app.go('builder');
            }, 'small'),
          );
        }),
      ),
    );

    detail.replaceChildren(
      el('h2', {}, plan.name),
      el('p', {}, plan.summary),
      el('p', { class: 'status' }, `${plan.level}  ·  ${plan.weeks.length} week${plan.weeks.length > 1 ? 's' : ''}  ·  targets use ${rider.name}'s FTP of ${rider.ftp} W`),
      head,
      ...weeks,
    );
  };

  /** A button that says what it does. */
  const choice = (name: string, text: string, pick: () => void, cls = '') =>
    el('button', { type: 'button', class: `choice ${cls}`, onclick: pick }, el('strong', {}, name), el('small', {}, text));

  const group = (title: string, plans: Plan[]) => [
    el('h3', {}, title),
    ...plans.map((plan) => {
      const b = button(rider.plan?.id === plan.id ? `★ ${plan.name}` : plan.name, () => show(plan));
      b.dataset.id = plan.id;
      return b;
    }),
  ];
  function fillList(): void {
    const plans = allPlans();
    list.replaceChildren(
      choice('MAKE ME A PLAN', 'Three questions, and the app makes it for you', () => app.go('planner'), 'primary'),
      choice('BUILD MY OWN', 'An empty plan to fill in yourself', () => create()),
      ...(plans.some((p) => p.custom) ? group('My plans', plans.filter((p) => p.custom)) : []),
      ...group('Ready-made plans', plans.filter((p) => !p.custom && p.weeks.length > 1)),
      ...group('Ready-made weeks', plans.filter((p) => !p.custom && p.weeks.length === 1)),
    );
  }
  fillList();
  // Return to whatever was open, e.g. after editing a session in the builder.
  const open = allPlans().find((p) => p.id === (app.planOpen.id || rider.plan?.id)) ?? allPlans()[0];
  if (app.planOpen.editing && open.custom) edit(open);
  else show(open);

  const calendar = el(
    'div',
    { class: 'row' },
    button('CALENDAR', () => app.go('calendar'), 'primary'),
    el('span', { class: 'status' }, 'The plan you follow is laid out there day by day.'),
  );
  const view = frame(app, 'TRAINING PLANS', 'title', calendar, planAdvice(app, () => app.go('plans')), el('div', { class: 'columns fill' }, list, detail));
  view.classList.add('wide');
  view.dataset.drag = 'title';
  return view;
}
