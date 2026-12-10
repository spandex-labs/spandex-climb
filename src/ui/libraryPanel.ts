/** The workout library at the left of the builder: search, filter, open, copy and delete. */
import type { App } from '../app';
import { makeSprite } from '../game/pixel';
import { deleteWorkout, saveWorkout } from '../storage/db';
import { BUILT_IN, designOf, DESIGNS, LEVELS, SINGLES, variants, type Level } from '../workout/catalog';
import { CATEGORIES, categoryOf, classify, type CategoryId } from '../workout/classify';
import { estimateWorkout, ZONES } from '../workout/metrics';
import { buildTimeline } from '../workout/segments';
import type { Workout } from '../workout/types';
import { newId, parseZwo } from '../workout/zwo';
import { button, el } from './dom';
import { drawProfile } from './profile';

/** What the rider has searched for and unfolded. Survives opening a workout. */
export interface LibraryState {
  /** Null until the panel has been shown or hidden by hand. */
  shown: boolean | null;
  query: string;
  category: CategoryId | '';
  level: Level | '';
  /** Minutes at most; 0 for any. */
  longest: number;
  mine: boolean;
  unfolded: Set<CategoryId>;
  /** The length picked for a design, by its slug. */
  lengths: Map<string, number>;
  scroll: number;
}

export const newLibraryState = (): LibraryState => ({
  shown: null, query: '', category: '', level: '', longest: 0, mine: false, unfolded: new Set(), lengths: new Map(), scroll: 0,
});

/** One tile: a workout, or a design with its lengths. */
interface Tile {
  category: CategoryId;
  options: Workout[];
  own: boolean;
  level?: Level;
}

const BUILT_IN_TILES: Tile[] = [
  ...DESIGNS.map((d) => ({ category: d.category, options: variants(d), own: false, level: d.level })),
  ...SINGLES.map((w) => ({ category: categoryOf(w), options: [w], own: false })),
];

interface Facts {
  duration: number;
  line: string;
  zone: number;
}
const known = new WeakMap<Workout, Facts>();
function facts(w: Workout): Facts {
  let f = known.get(w);
  if (!f) {
    const { duration, intensity, tss } = estimateWorkout(w);
    f = { duration, line: `${Math.round(duration / 60)} min · Load ${Math.round(tss)} · Effort ${intensity.toFixed(2)}`, zone: classify(w).zone };
    known.set(w, f);
  }
  return f;
}

export interface LibraryHooks {
  /** Opens a copy of this workout, or an empty one. */
  open: (workout: Workout | null) => void;
  /** Saved workouts were added or removed. */
  changed: () => void;
  /** Set when workouts are put into a plan rather than opened. */
  adding?: {
    /** A workout is being dragged, or no longer. */
    drag: (workout: Workout | null) => void;
    /** Change it first, then add it. */
    edit: (workout: Workout) => void;
    /** Workouts to offer besides the usual ones. */
    more: Workout[];
  };
}

export function libraryPanel(app: App, hooks: LibraryHooks): { node: HTMLElement; setSaved: (saved: Workout[]) => void; listed: () => Workout[] } {
  const state = app.library;
  let saved: Workout[] = [];
  let armed = '';
  const { adding } = hooks;
  /** The workout open in the builder. */
  const current = () => (adding ? undefined : app.draft?.id);
  const more: Tile[] = (adding?.more ?? []).map((w) => ({ category: categoryOf(w), options: [w], own: false }));
  const list = el('div', { class: 'library-list', onscroll: () => (state.scroll = list.scrollTop) });

  const matches = (tile: Tile): Tile | null => {
    if (state.mine && !tile.own) return null;
    if (state.category && tile.category !== state.category) return null;
    if (state.level && tile.level !== state.level) return null;
    const options = state.longest ? tile.options.filter((w) => facts(w).duration <= state.longest * 60) : tile.options;
    if (!options.length) return null;
    const words = state.query.toLowerCase().split(/\s+/).filter(Boolean);
    const category = CATEGORIES.find((c) => c.id === tile.category)!.name;
    const text = `${options.map((w) => w.name).join(' ')} ${options[0].description} ${category} ${tile.level ?? ''}`.toLowerCase();
    return words.every((word) => text.includes(word)) ? { ...tile, options } : null;
  };

  const duplicate = async (w: Workout) => {
    try {
      await saveWorkout({ ...structuredClone(w), id: newId(), name: `${w.name} copy` });
    } catch {
      return app.toast('Saving failed: browser storage is not available');
    }
    state.unfolded.add(categoryOf(w));
    app.toast(`Copied as "${w.name} copy"`);
    hooks.changed();
  };

  const remove = async (w: Workout) => {
    if (armed !== w.id) {
      armed = w.id;
      draw();
      return;
    }
    armed = '';
    try {
      await deleteWorkout(w.id);
    } catch {
      return app.toast('Deleting failed: browser storage is not available');
    }
    if (app.selected?.id === w.id) app.selected = null;
    if (app.draft?.id === w.id) {
      // Not lost until the builder is left: saving puts it back.
      app.draft = { ...app.draft, id: newId() };
      app.draftDirty = true;
    }
    app.toast(`Deleted "${w.name}"`);
    hooks.changed();
  };

  const tileNode = (tile: Tile): HTMLElement => {
    const design = designOf(tile.options[0].id);
    const open = tile.options.find((w) => w.id === current());
    const wanted = design && state.lengths.get(design.slug);
    const w =
      open ?? tile.options.find((o) => design && o.id === `library-${design.slug}-${wanted}`)
      ?? tile.options.find((o) => o.id.endsWith('-60')) ?? tile.options[tile.options.length - 1];
    const { line, zone } = facts(w);
    const profile = makeSprite(240, 26, (ctx) => drawProfile(ctx, buildTimeline(w), 0, 0, 240, 26));
    profile.className = 'profile';
    const pick = el(
      'button',
      { type: 'button', class: 'pick', title: w.description, onclick: () => hooks.open(w) },
      el('strong', {}, design?.name ?? w.name),
      profile,
      el('span', {}, line),
      el('span', {}, `${ZONES[zone].name}${tile.level ? ` · ${tile.level}` : ''}${tile.own ? ' · Mine' : ''}`),
    );
    const copy = button('COPY', () => void duplicate(w), 'small');
    copy.title = 'Save a copy of your own';
    const lengths = design && tile.options.length > 1
      ? tile.options.map((o) => {
          const minutes = o.id.slice(o.id.lastIndexOf('-') + 1);
          const b = button(minutes, () => {
            state.lengths.set(design.slug, Number(minutes));
            // With one length of it open, picking another opens that.
            if (open) hooks.open(o);
            else draw();
          }, 'small');
          b.title = `${minutes} minutes`;
          b.classList.toggle('on', o === w);
          return b;
        })
      : [];
    if (adding) {
      const change = button('EDIT FIRST', () => adding.edit(w), 'small');
      change.title = 'Change it in the builder, then add it to the day';
      const node = el('div', { class: 'library-tile', draggable: true }, pick, el('div', { class: 'row' }, ...lengths, button('+ ADD', () => hooks.open(w), 'small primary'), change));
      node.addEventListener('dragstart', (e) => {
        adding.drag(w);
        e.dataTransfer?.setData('text/plain', w.name);
      });
      node.addEventListener('dragend', () => adding.drag(null));
      return node;
    }
    return el(
      'div',
      { class: open ? 'library-tile on' : 'library-tile' },
      pick,
      el('div', { class: 'row' }, ...lengths, copy, tile.own ? button(armed === w.id ? 'SURE?' : 'DELETE', () => void remove(w), 'small') : null),
    );
  };

  const found = (): Tile[] => {
    const own: Tile[] = saved.map((w) => ({ category: categoryOf(w), options: [w], own: true }));
    return [...own, ...BUILT_IN_TILES, ...more].flatMap((t) => matches(t) ?? []);
  };

  const draw = () => {
    const tiles = found();
    // Nothing to unfold when the list has already been narrowed down.
    const searching = !!(state.query.trim() || state.category || state.mine);
    const keep = list.scrollTop || state.scroll;
    list.replaceChildren(
      ...CATEGORIES.flatMap((c) => {
        const inside = tiles.filter((t) => t.category === c.id);
        if (!inside.length) return [];
        const unfolded = searching || state.unfolded.has(c.id);
        const head = button(`${unfolded ? '▾' : '▸'} ${c.name} (${inside.length})`, () => {
          if (state.unfolded.has(c.id)) state.unfolded.delete(c.id);
          else state.unfolded.add(c.id);
          draw();
        }, 'small group');
        head.disabled = searching;
        head.setAttribute('aria-expanded', String(unfolded));
        // The two tests that set the FTP need a screen of their own.
        const ftp = c.id === 'tests' && !adding ? [button('RAMP AND 20 MIN FTP TESTS ▸', () => app.go('tests'), 'small')] : [];
        return [head, ...(unfolded ? [...inside.map(tileNode), ...ftp] : [])];
      }),
    );
    if (!list.children.length) list.append(el('p', { class: 'status' }, state.mine && !saved.length ? 'Nothing saved yet.' : 'No workout fits. Try fewer filters.'));
    list.scrollTop = keep;
  };

  const choice = <T extends string>(label: string, value: T, options: [T, string][], set: (v: T) => void) => {
    const select = el('select', { 'aria-label': label }, ...options.map(([v, name]) => el('option', { value: v }, name)));
    select.value = value;
    select.onchange = () => {
      set(select.value as T);
      list.scrollTop = state.scroll = 0;
      draw();
    };
    return select;
  };

  const search = el('input', {
    type: 'search',
    value: state.query,
    placeholder: 'Search workouts',
    'aria-label': 'Search workouts',
    oninput: () => {
      state.query = search.value;
      list.scrollTop = state.scroll = 0;
      draw();
    },
  });

  const files = el('input', {
    type: 'file',
    accept: '.zwo,.xml',
    multiple: true,
    hidden: true,
    onchange: async () => {
      const problems: string[] = [];
      const names: string[] = [];
      for (const file of Array.from(files.files ?? [])) {
        try {
          const { workout, warnings } = parseZwo(await file.text());
          await saveWorkout(workout);
          const category = categoryOf(workout);
          state.unfolded.add(category);
          names.push(`Imported "${workout.name}" under ${CATEGORIES.find((c) => c.id === category)!.name}`);
          problems.push(...warnings.map((w) => `${file.name}: ${w}`));
        } catch (e) {
          problems.push(`${file.name}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
      files.value = '';
      if (names.length || problems.length) app.toast([...names, ...problems].join('\n'));
      hooks.changed();
    },
  });

  // Start with the group of the workout that is open.
  const opened = [...BUILT_IN].find((w) => w.id === current());
  if (opened && !state.unfolded.size) state.unfolded.add(categoryOf(opened));
  if (adding && !state.unfolded.size) state.unfolded.add('endurance');
  draw();

  const node = el(
    'aside',
    { class: 'library', 'aria-label': 'Workout library' },
    el(
      'div',
      { class: 'library-inside' },
      el('div', { class: 'row' }, button('+ NEW', () => hooks.open(null), 'small'), button('IMPORT .ZWO', () => files.click(), 'small'), files),
      search,
      el(
        'div',
        { class: 'library-filters' },
        choice('Show category', state.category, [['', 'All kinds'], ...CATEGORIES.map((c): [CategoryId, string] => [c.id, c.name])], (v) => (state.category = v)),
        choice('Show level', state.level, [['', 'Any level'], ...LEVELS.map((l): [Level, string] => [l, l])], (v) => (state.level = v)),
        choice('Show length', String(state.longest), [['0', 'Any length'], ...[30, 45, 60, 90].map((m): [string, string] => [String(m), `${m} min at most`])], (v) => (state.longest = Number(v))),
        choice('Show whose', state.mine ? 'mine' : '', [['', 'Everything'], ['mine', 'Only mine']], (v) => (state.mine = v === 'mine')),
      ),
      list,
    ),
  );
  // It has no height to scroll in until it is on the page.
  requestAnimationFrame(() => (list.scrollTop = state.scroll));

  return {
    node,
    setSaved: (all) => {
      saved = all;
      const own = saved.find((w) => w.id === current());
      if (own && !state.unfolded.size) state.unfolded.add(categoryOf(own));
      draw();
    },
    // One length of each; tests are never a surprise.
    listed: () => found().filter((t) => t.category !== 'tests').map((t) => t.options[Math.floor(Math.random() * t.options.length)]),
  };
}
