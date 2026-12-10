import { setFtp } from '../../storage/settings';
import type { App } from '../../app';
import { deleteWorkout, listWorkouts, saveWorkout } from '../../storage/db';
import { planWith, updateSession } from '../../storage/plans';
import { download, safeFilename } from '../../storage/download';
import { blankWorkout, defaultBlock, emptyWorkout, moveBlock, moveTo, parseDuration, setRepeatPower } from '../../workout/builder';
import { estimateWorkout, formatTime } from '../../workout/metrics';
import { CATEGORIES, categoryName, classify, type CategoryId } from '../../workout/classify';
import type { Block, BlockType, Workout } from '../../workout/types';
import { splitIntervals } from '../../workout/segments';
import { newId, writeZwo } from '../../workout/zwo';
import { blockGraph } from '../blockGraph';
import { generateWorkout, KINDS, MAX_MINUTES, MIN_MINUTES, type Kind } from '../../workout/generator';
import { button, el } from '../dom';
import { intervalsSend } from '../intervalsPanel';
import { libraryPanel } from '../libraryPanel';
import { frame } from './frame';
import { saveIntoBoard } from './planBoard';

const TYPES: [BlockType, string][] = [
  ['warmup', 'Warm up'],
  ['steady', 'Steady'],
  ['intervals', 'Intervals'],
  ['ramp', 'Ramp'],
  ['cooldown', 'Cool down'],
  ['freeride', 'Free ride'],
];

export function builderScreen(app: App): HTMLElement {
  app.draft ??= emptyWorkout();
  const draft = app.draft;

  let selected = -1;
  const totals = el('p', { class: 'live' });
  const rows = el('div', { class: 'blocks' });
  let saved: Workout[] = [];
  const category = el('select', { 'aria-label': 'Category' });

  const select = (index: number) => {
    selected = index;
    Array.from(rows.children).forEach((row, i) => row.classList.toggle('on', i === selected));
    rows.children[selected]?.scrollIntoView({ block: 'nearest' });
    graph.draw();
  };
  const graph = blockGraph({
    blocks: () => draft.blocks,
    // A getter: the FTP can be changed on this screen.
    get ftp() {
      return app.rider.ftp;
    },
    selected: () => selected,
    select: (i) => select(i),
    changed: () => changed(),
    reordered: () => {
      changed();
      renderRows();
    },
    remove: (i) => {
      draft.blocks.splice(i, 1);
      selected = Math.min(i, draft.blocks.length - 1);
      changed();
      renderRows();
    },
  });
  const changed = () => {
    app.draftDirty = true;
    preview();
  };
  const preview = () => {
    graph.draw();
    const { duration, intensity, tss } = estimateWorkout(draft);
    totals.textContent = `TOTAL ${formatTime(duration)}   EFFORT FACTOR ${intensity.toFixed(2)}   EST. LOAD POINTS ${Math.round(tss)}`;
    automatic.textContent = `${categoryName(classify(draft).category)} (auto)`;
  };
  const automatic = el('option', { value: '' });
  category.append(automatic, ...CATEGORIES.map((c) => el('option', { value: c.id }, c.name)));
  category.value = draft.category ?? '';
  category.title = 'Worked out from the blocks, unless you choose one yourself';
  category.onchange = () => {
    if (category.value) draft.category = category.value as CategoryId;
    else delete draft.category;
    app.draftDirty = true;
  };
  /** The rider's own FTP, the same one as in Settings; every wattage here follows it. */
  const ftp = el('input', {
    class: 'short',
    type: 'number',
    min: '50',
    max: '600',
    value: String(app.rider.ftp),
    'aria-label': 'FTP in watts',
    onchange: () => {
      if (ftp.value !== '') {
        setFtp(app.rider, Number(ftp.value), 'manual');
        app.persist();
      }
      ftp.value = String(app.rider.ftp);
      preview();
      renderRows();
    },
  });

  const durationField = (label: string, value: number, set: (v: number) => void) => {
    const input = el('input', {
      class: 'short',
      value: formatTime(value),
      onchange: () => {
        const v = parseDuration(input.value);
        if (v !== null) {
          value = v;
          set(v);
          changed();
        }
        input.value = formatTime(value);
      },
    });
    return el('label', {}, el('span', {}, label), input);
  };
  const powerField = (label: string, value: number, set: (v: number) => void) => {
    const watts = el('small', {}, `${Math.round(value * app.rider.ftp)} W`);
    const input = el('input', {
      class: 'short',
      type: 'number',
      min: '0',
      max: '300',
      value: String(Math.round(value * 100)),
      oninput: () => {
        const v = Number(input.value);
        if (input.value === '' || !(v >= 0 && v <= 300)) return;
        set(v / 100);
        watts.textContent = `${Math.round((v / 100) * app.rider.ftp)} W`;
        changed();
      },
    });
    return el('label', {}, el('span', {}, label), input, watts);
  };

  const fields = (b: Block): HTMLElement[] => {
    switch (b.type) {
      case 'steady':
        return [
          durationField('Time', b.duration, (v) => (b.duration = v)),
          powerField('% FTP', b.power, (v) => (b.power = v)),
        ];
      case 'freeride':
        return [durationField('Time', b.duration, (v) => (b.duration = v))];
      case 'intervals': {
        const repeat = el('input', {
          class: 'short',
          type: 'number',
          min: '1',
          max: '100',
          value: String(b.repeat),
          oninput: () => {
            const v = Math.round(Number(repeat.value));
            if (v >= 1 && v <= 100) {
              b.repeat = v;
              changed();
            }
          },
        });
        return [
          el('label', {}, el('span', {}, 'Repeat'), repeat),
          durationField('On', b.onDuration, (v) => (b.onDuration = v)),
          powerField('On %', b.onPower, (v) => setRepeatPower(b, 'on', 'all', v)),
          durationField('Off', b.offDuration, (v) => (b.offDuration = v)),
          powerField('Off %', b.offPower, (v) => setRepeatPower(b, 'off', 'all', v)),
        ];
      }
      default:
        return [
          durationField('Time', b.duration, (v) => (b.duration = v)),
          powerField('Start %', b.from, (v) => (b.from = v)),
          powerField('End %', b.to, (v) => (b.to = v)),
        ];
    }
  };

  const renderRows = () => {
    rows.replaceChildren(
      ...draft.blocks.map((b, i) => {
        const move = (delta: -1 | 1) => {
          moveBlock(draft.blocks, i, delta);
          changed();
          renderRows();
        };
        const up = button('▲', () => move(-1), 'small');
        const down = button('▼', () => move(1), 'small');
        up.disabled = i === 0;
        down.disabled = i === draft.blocks.length - 1;
        up.title = 'Move up';
        down.title = 'Move down';
        const remove = button('✕', () => {
          draft.blocks.splice(i, 1);
          changed();
          renderRows();
        }, 'small');
        remove.title = 'Delete block';
        const split = b.type === 'intervals' ? button('SPLIT', () => {
          draft.blocks.splice(i, 1, ...splitIntervals(b));
          selected = -1;
          changed();
          renderRows();
        }, 'small') : null;
        if (split) split.title = 'Make every repeat a block of its own, to change its length too';
        const varied = b.type === 'intervals' && (b.onPowers || b.offPowers);
        const row = el(
          'div',
          { class: i === selected ? 'block movable on' : 'block movable' },
          el('span', { class: 'drag', title: 'Drag to move' }, '⠿'),
          el('strong', {}, TYPES.find(([t]) => t === b.type)![1]),
          el('div', { class: 'row grow' }, ...fields(b), varied ? el('small', { class: 'varied', title: 'Some repeats have a power of their own. Type a new On % or Off % to make them alike again.' }, 'VARIED') : null),
          split,
          up,
          down,
          remove,
        );
        row.addEventListener('pointerdown', (e) => dragRow(e, row));
        row.addEventListener('focusin', () => {
          if (selected !== i) select(i);
        });
        return row;
      }),
    );
  };

  /** Drag a row by any empty part of it; the list reorders as you go. */
  const dragRow = (e: PointerEvent, row: HTMLElement) => {
    if (e.button !== 0 || (e.target as Element).closest('input, button, select')) return;
    e.preventDefault();
    e.stopPropagation(); // not a drag of the window
    const from = Array.from(rows.children).indexOf(row);
    select(from);
    let moved = false;
    const move = (m: PointerEvent) => {
      if (!moved && Math.abs(m.clientY - e.clientY) < 5) return;
      moved = true;
      row.classList.add('dragging');
      const others = Array.from(rows.children).filter((c) => c !== row);
      const next = others.find((c) => {
        const box = c.getBoundingClientRect();
        return m.clientY < box.top + box.height / 2;
      });
      if ((next ?? null) !== row.nextElementSibling) rows.insertBefore(row, next ?? null);
      // Scroll when the row is carried past either end of the list.
      const box = rows.getBoundingClientRect();
      if (m.clientY < box.top + 24) rows.scrollTop -= 12;
      else if (m.clientY > box.bottom - 24) rows.scrollTop += 12;
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      if (!moved) return;
      const to = Array.from(rows.children).indexOf(row);
      moveTo(draft.blocks, from, to);
      selected = to;
      changed();
      renderRows();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  };

  const name = el('input', {
    class: 'grow',
    value: draft.name,
    'aria-label': 'Workout name',
    oninput: () => {
      draft.name = name.value;
      app.draftDirty = true;
    },
  });
  const description = el('textarea', {
    rows: 1,
    value: draft.description,
    placeholder: 'Description',
    'aria-label': 'Description',
    oninput: () => {
      draft.description = description.value;
      app.draftDirty = true;
    },
  });

  const valid = () => {
    if (!draft.blocks.length) app.toast('Add at least one block first');
    return draft.blocks.length > 0;
  };
  const save = async (): Promise<boolean> => {
    if (!valid()) return false;
    // A session of a plan that is still being made.
    if (app.planner?.editing?.id === draft.id) {
      app.planner.swaps.set(app.planner.editing.slot, structuredClone(draft));
      app.draftDirty = false;
      return true;
    }
    // Built for a day of a plan.
    if (app.board?.slot?.id === draft.id) draft.name = draft.name.trim() || 'My workout';
    const added = saveIntoBoard(app, draft);
    if (added !== null) {
      if (added) app.draftDirty = false;
      else app.toast('Saving failed: browser storage is not available');
      return added;
    }
    // A session of your own plan is saved back into the plan.
    if (planWith(draft.id)) {
      if (!updateSession(draft)) {
        app.toast('Saving failed: browser storage is not available');
        return false;
      }
      app.draftDirty = false;
      return true;
    }
    // Built-in workouts are read-only: saving one makes a copy.
    if (/^(starter|library|plan)-/.test(draft.id)) draft.id = newId();
    draft.name = draft.name.trim() || 'My workout';
    try {
      await saveWorkout(draft);
    } catch {
      app.toast('Saving failed: browser storage is not available');
      return false;
    }
    app.draftDirty = false;
    app.selected = draft;
    // Built from the calendar: put it on the day it was built for.
    const day = app.scheduleDay;
    if (day) {
      const calendar = app.rider.calendar;
      const entry = calendar.find((e) => e.id === app.scheduleEntry);
      if (entry) entry.workoutId = draft.id;
      else {
        const id = `own:${Date.now().toString(36)}`;
        calendar.push({ id, date: day, workoutId: draft.id });
        // Saving again changes this entry rather than adding another.
        app.scheduleEntry = id;
      }
      app.persist();
    }
    return true;
  };

  // Opening another workout over unsaved edits takes a second pick.
  let discardArmed: string | null = null;
  const open = (source: Workout | null) => {
    const id = source?.id ?? '';
    if (app.draftDirty && discardArmed !== id) {
      discardArmed = id;
      app.toast('Unsaved changes. Pick it again to discard them.');
      return;
    }
    app.draft = source ? structuredClone(source) : blankWorkout();
    app.draftDirty = false;
    // In a narrow window the library lies over the editor: out of the way once something is picked.
    if (getComputedStyle(library.node).position === 'absolute') app.library.shown = null;
    app.go('builder');
  };
  const library = libraryPanel(app, { open, changed: () => void reload().catch(failed) });

  // The generator replaces whatever is open, so unsaved edits take a second press.
  const kind = el('select', { 'aria-label': 'Kind of workout' }, ...KINDS.map((k) => el('option', { value: k.id }, k.name)));
  const length = el(
    'select',
    { 'aria-label': 'Length in minutes' },
    ...Array.from({ length: (MAX_MINUTES - MIN_MINUTES) / 15 + 1 }, (_, i) => MIN_MINUTES + i * 15).map((m) => el('option', { value: String(m) }, `${m} min`)),
  );
  length.value = '60';
  let generateArmed = false;
  const generate = button('GENERATE', () => {
    if (app.draftDirty && !generateArmed) {
      generateArmed = true;
      app.toast('Unsaved changes. Press GENERATE again to replace them.');
      return;
    }
    app.draft = generateWorkout(kind.value as Kind, Number(length.value));
    app.draftDirty = true;
    app.go('builder');
  });

  let deleteArmed = false;
  const remove = button('DELETE', async () => {
    if (!deleteArmed) {
      deleteArmed = true;
      remove.textContent = 'REALLY DELETE?';
      return;
    }
    await deleteWorkout(draft.id);
    app.draft = null;
    app.draftDirty = false;
    app.selected = null;
    app.go('builder');
  });
  remove.hidden = true;

  const reload = () =>
    listWorkouts().then((all) => {
      saved = all.sort((a, b) => a.name.localeCompare(b.name));
      library.setSaved(saved);
      remove.hidden = !saved.some((w) => w.id === draft.id);
    });
  const failed = () => app.toast('Saved workouts could not be loaded');
  void reload().catch(failed);

  renderRows();
  preview();

  const toggle = button('LIBRARY', () => show(!body.classList.contains('open')), 'small');
  const main = el(
    'div',
    { class: 'builder-main' },
    el('div', { class: 'row' }, toggle, name, category),
    el('div', { class: 'row' }, el('span', { class: 'status' }, 'Or generate one:'), kind, length, generate),
    description,
    graph.node,
    el('p', { class: 'status' }, 'Drag: block = move · top = power, also of a single hill or valley (with Shift: all of them) · right edge = length.  Keys: ←→ pick · ↑↓ power · Shift+←→ length · Alt+←→ move · D copy · Del remove'),
    el(
      'div',
      { class: 'row' },
      totals,
      el('label', { class: 'row' }, 'FTP', ftp, 'W'),
      // Kept together, so the buttons move to the next line as one.
      el(
        'div',
        { class: 'row' },
        el('span', {}, 'ADD'),
        ...TYPES.map(([type, label]) =>
          button(`+ ${label}`, () => {
            // New blocks go after the selected one, otherwise at the end.
            const at = selected < 0 ? draft.blocks.length : selected + 1;
            draft.blocks.splice(at, 0, defaultBlock(type));
            selected = at;
            changed();
            renderRows();
            select(at);
          }, 'small'),
        ),
      ),
    ),
    rows,
    intervalsSend(app, () => (valid() ? { ...draft, name: draft.name.trim() || 'My workout' } : null), app.scheduleDay),
    el(
      'div',
      { class: 'row' },
      button('SAVE', async () => {
        if (await save()) {
          if (app.planner?.editing?.id === draft.id) return app.go('planner');
          const plan = planWith(draft.id);
          const day = app.scheduleDay;
          app.toast(plan ? `Saved into "${plan.name}"` : `Saved "${draft.name}"${day ? ` for ${day}` : ''}`);
          if (day) return app.go('calendar');
          if (plan && app.planOpen.editing && app.board?.plan.id === plan.id) return app.go('board');
          await reload();
        }
      }, 'primary'),
      button('EXPORT .ZWO', () => {
        if (valid()) download(`${safeFilename(draft.name)}.zwo`, writeZwo(draft), 'application/xml');
      }),
      button('RIDE IT', () => {
        if (valid()) app.startRide(structuredClone(draft), 'workout');
      }),
      remove,
    ),
  );
  const body = el('div', { class: 'builder-body' }, library.node, main);
  /** The library stands beside the editor in a wide window, and over it in a narrow one. */
  const show = (open: boolean, byHand = true) => {
    body.classList.toggle('open', open);
    toggle.classList.toggle('on', open);
    toggle.setAttribute('aria-expanded', String(open));
    if (byHand) app.library.shown = open;
  };
  const view = frame(
    app,
    'BUILDER',
    // Back to the plan when editing one of its sessions.
    app.planner?.editing?.id === draft.id ? 'planner' : app.scheduleDay ? 'calendar' : app.board?.slot?.id === draft.id ? 'board' : !planWith(draft.id) ? 'title' : app.planOpen.editing && app.board ? 'board' : 'plans',
    body,
  );
  view.classList.add('wide', 'builder');
  view.dataset.drag = 'title';
  // Its size is not known until it is on the page.
  show(app.library.shown ?? true, false);
  requestAnimationFrame(() => {
    if (app.library.shown === null && view.isConnected && view.clientWidth < 1000) show(false, false);
    graph.draw();
  });
  return view;
}
