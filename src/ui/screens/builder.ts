import { setFtp } from '../../storage/settings';
import type { App } from '../../app';
import { deleteWorkout, listWorkouts, saveWorkout } from '../../storage/db';
import { planWith, updateSession } from '../../storage/plans';
import { download, safeFilename } from '../../storage/download';
import { defaultBlock, emptyWorkout, moveBlock, moveTo, parseDuration } from '../../workout/builder';
import { estimateWorkout, formatTime } from '../../workout/metrics';
import { LIBRARY } from '../../workout/library';
import { STARTERS } from '../../workout/starters';
import type { Block, BlockType, Workout } from '../../workout/types';
import { newId, writeZwo } from '../../workout/zwo';
import { blockGraph } from '../blockGraph';
import { generateWorkout, KINDS, MAX_MINUTES, MIN_MINUTES, type Kind } from '../../workout/generator';
import { button, el } from '../dom';
import { intervalsSend } from '../intervalsPanel';
import { frame } from './frame';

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
  const library = el('select', { 'aria-label': 'Open a workout' });
  let saved: Workout[] = [];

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
          powerField('On %', b.onPower, (v) => (b.onPower = v)),
          durationField('Off', b.offDuration, (v) => (b.offDuration = v)),
          powerField('Off %', b.offPower, (v) => (b.offPower = v)),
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
        const row = el(
          'div',
          { class: i === selected ? 'block movable on' : 'block movable' },
          el('span', { class: 'drag', title: 'Drag to move' }, '⠿'),
          el('strong', {}, TYPES.find(([t]) => t === b.type)![1]),
          el('div', { class: 'row grow' }, ...fields(b)),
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
  let discardArmed = '';
  const open = (id: string) => {
    if (app.draftDirty && discardArmed !== id) {
      discardArmed = id;
      library.value = '';
      app.toast('Unsaved changes. Pick it again to discard them.');
      return;
    }
    const source = [...STARTERS, ...saved, ...LIBRARY.flatMap((g) => g.workouts)].find((w) => w.id === id);
    app.draft = id === 'new' || !source ? emptyWorkout() : structuredClone(source);
    app.draftDirty = false;
    app.go('builder');
  };
  library.onchange = () => open(library.value);

  const fillLibrary = () => {
    const option = (w: Workout) => el('option', { value: w.id }, w.name);
    library.replaceChildren(
      el('option', { value: '' }, 'Open workout...'),
      el('option', { value: 'new' }, '+ New workout'),
      el('optgroup', { label: 'Saved' }, ...saved.map(option)),
      el('optgroup', { label: 'Starters' }, ...STARTERS.map(option)),
      ...LIBRARY.map((g) => el('optgroup', { label: g.name }, ...g.workouts.map(option))),
    );
    remove.hidden = !saved.some((w) => w.id === draft.id);
  };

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
      fillLibrary();
    });
  fillLibrary();
  void reload().catch(() => app.toast('Saved workouts could not be loaded'));

  renderRows();
  preview();

  const view = frame(
    app,
    'BUILDER',
    // Back to the plan when editing one of its sessions.
    app.scheduleDay ? 'calendar' : planWith(draft.id) ? 'plans' : 'title',
    el('div', { class: 'row' }, library, name),
    el('div', { class: 'row' }, el('span', { class: 'status' }, 'Or generate one:'), kind, length, generate),
    description,
    graph.node,
    el('p', { class: 'status' }, 'Drag: block = move · top = power · right edge = length.  Keys: ←→ pick · ↑↓ power · Shift+←→ length · Alt+←→ move · D copy · Del remove'),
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
          const plan = planWith(draft.id);
          const day = app.scheduleDay;
          app.toast(plan ? `Saved into "${plan.name}"` : `Saved "${draft.name}"${day ? ` for ${day}` : ''}`);
          if (day) return app.go('calendar');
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
  view.classList.add('wide', 'builder');
  view.dataset.drag = 'title';
  return view;
}
