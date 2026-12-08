/** Editing one of your own plans: weeks, and the sessions inside them. */
import type { App } from '../../app';
import { listWorkouts, saveWorkout } from '../../storage/db';
import { deletePlan, planCopy, savePlan } from '../../storage/plans';
import { emptyWorkout } from '../../workout/builder';
import { LIBRARY } from '../../workout/library';
import { estimateWorkout, formatTime } from '../../workout/metrics';
import { PLANS, type Plan, type Week } from '../../workout/plans';
import { buildTimeline } from '../../workout/segments';
import { STARTERS } from '../../workout/starters';
import type { Workout } from '../../workout/types';
import { parseZwo } from '../../workout/zwo';
import { button, el } from '../dom';
import { profileCanvas } from '../profile';

/** Deletes one of your own plans, on the second press. */
export function deleteButton(app: App, plan: Plan, deleted: () => void): HTMLButtonElement {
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
  });
  return remove;
}

export function planEditor(app: App, plan: Plan, detail: HTMLElement, done: () => void, deleted: () => void): void {
  let saved: Workout[] = [];

  const store = () => {
    if (!savePlan(plan)) app.toast('Saving failed: browser storage is not available');
  };
  const changed = () => {
    store();
    render();
  };

  const edit = (workout: Workout) => {
    app.draft = structuredClone(workout);
    app.draftDirty = false;
    app.planOpen = { id: plan.id, editing: true };
    app.go('builder');
  };

  const upload = async (week: Week, files: Iterable<File>) => {
    const problems: string[] = [];
    let added = 0;
    for (const file of files) {
      try {
        const { workout, warnings } = parseZwo(await file.text());
        // Also kept under "My workouts", to use again.
        await saveWorkout(workout);
        week.sessions.push(planCopy(plan.id, workout));
        added++;
        problems.push(...warnings.map((w) => `${file.name}: ${w}`));
      } catch (e) {
        problems.push(`${file.name}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    app.toast(problems.length ? problems.join('\n') : `Added ${added} workout${added === 1 ? '' : 's'}`);
    changed();
    void loadSaved();
  };

  /** Rebuilds the weeks from the rows' order on screen, after a drag. */
  const readOrder = () => {
    const byId = new Map(plan.weeks.flatMap((w) => w.sessions).map((s) => [s.id, s]));
    detail.querySelectorAll<HTMLElement>('.sessions').forEach((box, w) => {
      plan.weeks[w].sessions = Array.from(box.querySelectorAll<HTMLElement>('.block')).map((row) => byId.get(row.dataset.id!)!);
    });
    changed();
  };

  /** Drag a session anywhere, also into another week. */
  const drag = (e: PointerEvent, row: HTMLElement) => {
    if (e.button !== 0 || (e.target as Element).closest('button, input, select')) return;
    e.preventDefault();
    e.stopPropagation();
    let moved = false;
    const move = (m: PointerEvent) => {
      if (!moved && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 5) return;
      moved = true;
      row.classList.add('dragging');
      const boxes = Array.from(detail.querySelectorAll<HTMLElement>('.sessions'));
      // The week whose list is nearest to the pointer.
      const gap = (box: HTMLElement) => {
        const r = box.getBoundingClientRect();
        return Math.max(0, r.top - m.clientY, m.clientY - r.bottom);
      };
      const box = boxes.reduce((best, b) => (gap(b) < gap(best) ? b : best));
      const next = Array.from(box.querySelectorAll('.block'))
        .filter((c) => c !== row)
        .find((c) => {
          const r = c.getBoundingClientRect();
          return m.clientY < r.top + r.height / 2;
        });
      if (row.parentElement !== box || (next ?? null) !== row.nextElementSibling) box.insertBefore(row, next ?? null);
      const view = detail.getBoundingClientRect();
      if (m.clientY < view.top + 40) detail.scrollTop -= 14;
      else if (m.clientY > view.bottom - 40) detail.scrollTop += 14;
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      if (moved) readOrder();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  };

  /** One place up or down, crossing into the neighbouring week at either end. */
  const nudge = (w: number, s: number, by: -1 | 1) => {
    const from = plan.weeks[w].sessions;
    const to = s + by;
    if (to >= 0 && to < from.length) [from[s], from[to]] = [from[to], from[s]];
    else {
      const other = plan.weeks[w + by];
      if (!other) return;
      const [session] = from.splice(s, 1);
      if (by < 0) other.sessions.push(session);
      else other.sessions.unshift(session);
    }
    changed();
  };

  const picker = (week: Week) => {
    const groups = [
      { name: 'My workouts', workouts: saved },
      { name: 'Starters', workouts: STARTERS },
      ...LIBRARY,
      // Sessions of the built-in plans, listed once each.
      {
        name: 'From the plans',
        workouts: [...new Map(PLANS.flatMap((p) => p.weeks.flatMap((w) => w.sessions)).map((s) => [s.name.replace(/^.*? W\d+: /, ''), s])).entries()]
          .map(([name, s]) => ({ ...s, name }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      },
    ].filter((g) => g.workouts.length);
    const select = el(
      'select',
      { 'aria-label': 'Add a workout to this week' },
      el('option', { value: '' }, '+ Add a workout...'),
      ...groups.map((g, i) =>
        el('optgroup', { label: g.name }, ...g.workouts.map((w, j) => el('option', { value: `${i}:${j}` }, w.name))),
      ),
    );
    const add = () => {
      if (!select.value) return;
      const [i, j] = select.value.split(':').map(Number);
      week.sessions.push(planCopy(plan.id, groups[i].workouts[j]));
      changed();
    };
    // A button, so that arrowing through the list with the keyboard adds nothing by itself.
    return [select, button('ADD', add, 'small')];
  };

  const sessionRow = (w: number, s: number, session: Workout) => {
    const { duration, tss } = estimateWorkout(session);
    const up = button('▲', () => nudge(w, s, -1), 'small');
    const down = button('▼', () => nudge(w, s, 1), 'small');
    up.title = 'Move up';
    down.title = 'Move down';
    const remove = button('✕', () => {
      plan.weeks[w].sessions.splice(s, 1);
      changed();
    }, 'small');
    remove.title = 'Remove from the plan';
    const row = el(
      'div',
      { class: 'block movable' },
      el('span', { class: 'drag', title: 'Drag to move' }, '⠿'),
      el('div', { class: 'grow' }, el('div', {}, session.name), el('div', { class: 'status' }, `${formatTime(duration)}  ·  Load Points ${Math.round(tss)}`)),
      profileCanvas(buildTimeline(session), 90, 22),
      button('EDIT', () => edit(session), 'small'),
      up,
      down,
      remove,
    );
    row.dataset.id = session.id;
    row.addEventListener('pointerdown', (e) => drag(e, row));
    return row;
  };

  const weekSection = (week: Week, w: number) => {
    const title = el('input', {
      type: 'text',
      class: 'grow',
      value: week.title,
      maxLength: 60,
      'aria-label': `Name of week ${w + 1}`,
      onchange: () => {
        week.title = title.value;
        store();
      },
    });
    const files = el('input', {
      type: 'file',
      accept: '.zwo,.xml',
      multiple: true,
      hidden: true,
      onchange: () => void upload(week, Array.from(files.files ?? [])),
    });
    // A week with sessions in it takes a second press to remove.
    let armed = false;
    const removeWeek = button('REMOVE WEEK', () => {
      if (week.sessions.length && !armed) {
        armed = true;
        removeWeek.textContent = 'SURE?';
        return;
      }
      plan.weeks.splice(w, 1);
      changed();
    }, 'small');
    removeWeek.hidden = plan.weeks.length < 2;
    const section = el(
      'section',
      { class: 'week editing' },
      el(
        'div',
        { class: 'row' },
        el('h3', {}, `Week ${w + 1}`),
        title,
        button('COPY WEEK', () => {
          plan.weeks.splice(w + 1, 0, { title: week.title, sessions: week.sessions.map((s) => planCopy(plan.id, s)) });
          changed();
        }, 'small'),
        removeWeek,
      ),
      el('div', { class: 'sessions' }, ...week.sessions.map((session, s) => sessionRow(w, s, session))),
      el(
        'div',
        { class: 'row' },
        ...picker(week),
        button('UPLOAD .ZWO', () => files.click(), 'small'),
        button('NEW WORKOUT', () => {
          const session = planCopy(plan.id, emptyWorkout(), 'New workout');
          week.sessions.push(session);
          store();
          edit(session);
        }, 'small'),
        files,
      ),
    );
    // Files dropped on a week join that week.
    section.addEventListener('drop', (e) => {
      const dropped = Array.from(e.dataTransfer?.files ?? []).filter((f) => /\.(zwo|xml)$/i.test(f.name));
      if (!dropped.length) return;
      e.preventDefault();
      e.stopPropagation();
      void upload(week, dropped);
    });
    return section;
  };

  const render = () => {
    const scroll = detail.scrollTop;
    const name = el('input', {
      type: 'text',
      class: 'grow',
      value: plan.name,
      maxLength: 60,
      'aria-label': 'Plan name',
      oninput: () => {
        plan.name = name.value.trim() || 'My plan';
        store();
      },
    });
    const summary = el('input', {
      type: 'text',
      value: plan.summary,
      maxLength: 200,
      placeholder: 'What is this plan for?',
      'aria-label': 'Plan description',
      oninput: () => {
        plan.summary = summary.value;
        store();
      },
    });
    const remove = deleteButton(app, plan, deleted);
    detail.replaceChildren(
      el('div', { class: 'row' }, name, button('DONE', done, 'primary')),
      summary,
      el('p', { class: 'status' }, 'Changes are saved as you go. Drag sessions to reorder them, also between weeks, or drop .zwo files onto a week.'),
      ...plan.weeks.map(weekSection),
      el(
        'div',
        { class: 'row' },
        button('+ ADD WEEK', () => {
          plan.weeks.push({ title: `Week ${plan.weeks.length + 1}`, sessions: [] });
          changed();
        }),
        remove,
      ),
    );
    detail.scrollTop = scroll;
  };

  const loadSaved = () =>
    listWorkouts().then(
      (all) => {
        saved = all.sort((a, b) => a.name.localeCompare(b.name));
        render();
      },
      () => app.toast('Saved workouts could not be loaded'),
    );
  render();
  void loadSaved();
}
