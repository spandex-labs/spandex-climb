/** Playlists. Without one the music is random. */
import { TRACKS, type Track } from '../../audio/tracks';
import type { App } from '../../app';
import type { Playlist } from '../../storage/settings';
import { addToPlaylist, targets } from '../../storage/taste';
import { button, el } from '../dom';
import { frame } from './frame';

const KINDS: [string, string][] = [['all', 'All songs'], ['hard', 'Hard'], ['deep', 'Deep'], ['warm', 'Warm'], ['acid', 'Acid'], ['minimal', 'Minimal']];
const kindOf = (track: Track) => (!track.style || track.style === 'drive' ? 'hard' : track.style);

interface Item {
  key: string;
  name: string;
  kind: string;
}

const DRAGGED = 'text/song';

/** Moves the song at `from` so that it lands before what is now at `to`. */
export function moveSong(songs: string[], from: number, to: number): void {
  if (from < 0 || from >= songs.length) return;
  const [song] = songs.splice(from, 1);
  songs.splice(to > from ? to - 1 : to, 0, song);
}

/** Kept while the app runs, so leaving and coming back finds the same list open. */
let editing = '';
let kind = 'all';
let search = '';

export function musicScreen(app: App): HTMLElement {
  const lists = el('div', { class: 'blocks' });
  const songs = el('div', { class: 'song-list' });

  const items = (): Item[] => TRACKS.map((t) => ({ key: t.name, name: t.name, kind: kindOf(t) }));
  const edited = (): Playlist | undefined => app.settings.playlists.find((p) => p.id === editing);

  /** Saves, and hands a changed playlist to the mixer if it is the one playing. */
  const changed = (list?: Playlist) => {
    app.persist();
    if (!list || app.settings.playlist === list.id) app.applyPlaylist();
    render();
  };

  const select = (id: string) => {
    app.settings.playlist = id;
    changed();
  };

  /** A menu on a song to put it into Favs or another playlist; `from` is the list it is shown in. */
  const addTo = (key: string, from = ''): HTMLElement => {
    const menu = el(
      'select',
      {
        class: 'add-to',
        'aria-label': `Add ${key} to a playlist`,
        onchange: () => {
          const id = menu.value || `list-${Date.now().toString(36)}`;
          app.toast(addToPlaylist(app.settings, id, key));
          app.sound.mixer.setDislikes(app.settings.dislikes);
          changed(app.settings.playlists.find((p) => p.id === id));
        },
      },
      el('option', { value: '-', selected: true, disabled: true, hidden: true }, '+ ADD TO…'),
      ...targets(app.settings)
        .filter((p) => p.id !== from)
        .map((p) => el('option', { value: p.id, disabled: p.songs.includes(key) }, p.songs.includes(key) ? `✓ ${p.name}` : p.name)),
      el('option', { value: '' }, 'New playlist'),
    );
    return menu;
  };

  /** One song of the open playlist: click to hear it, drag it up or down. */
  const songRow = (list: Playlist, key: string, i: number): HTMLElement => {
    const move = (to: number) => {
      moveSong(list.songs, i, to);
      changed(list);
    };
    const hear = button('▶', () => app.playSong(key), 'small');
    hear.setAttribute('aria-label', `Play ${key}`);
    const up = button('▲', () => move(i - 1), 'small');
    const down = button('▼', () => move(i + 2), 'small');
    up.disabled = i === 0;
    down.disabled = i === list.songs.length - 1;
    up.setAttribute('aria-label', 'Move up');
    down.setAttribute('aria-label', 'Move down');
    const out = button('✕', () => {
      list.songs.splice(i, 1);
      changed(list);
    }, 'small');
    out.setAttribute('aria-label', 'Take out of the playlist');
    const name = el('span', { class: 'grow song-name', onclick: () => app.playSong(key) }, `${i + 1}. ${key}`);
    const row = el('div', { class: 'row song', draggable: true }, el('span', { class: 'grip', 'aria-hidden': 'true' }, '≡'), hear, name, addTo(key, list.id), up, down, out);

    /** Whether the pointer is in the lower half, so the song would land after this one. */
    const below = (e: DragEvent) => e.clientY > row.getBoundingClientRect().top + row.offsetHeight / 2;
    const ours = (e: DragEvent) => !!e.dataTransfer?.types.includes(DRAGGED);
    const unmark = () => row.classList.remove('drop-above', 'drop-below');
    row.ondragstart = (e) => {
      e.dataTransfer?.setData(DRAGGED, String(i));
      row.classList.add('dragging');
    };
    row.ondragend = () => row.classList.remove('dragging');
    row.ondragover = (e) => {
      if (!ours(e)) return;
      e.preventDefault();
      unmark();
      row.classList.add(below(e) ? 'drop-below' : 'drop-above');
    };
    row.ondragleave = unmark;
    row.ondrop = (e) => {
      if (!ours(e)) return;
      e.preventDefault();
      unmark();
      moveSong(list.songs, Number(e.dataTransfer!.getData(DRAGGED)), below(e) ? i + 1 : i);
      changed(list);
    };
    return row;
  };

  /** What shows under an open playlist: its name to change, and its songs. */
  const contents = (list: Playlist): HTMLElement => {
    const name = el('input', {
      class: 'grow',
      type: 'text',
      value: list.name,
      maxLength: 40,
      'aria-label': 'Playlist name',
      onchange: () => {
        list.name = name.value.trim() || list.name;
        changed(list);
      },
    });
    return el(
      'div',
      { class: 'open-list' },
      el('div', { class: 'row' }, el('span', { class: 'status' }, 'Name'), name),
      list.songs.length
        ? el('div', { class: 'song-list' }, ...list.songs.map((key, i) => songRow(list, key, i)))
        : el('p', { class: 'status' }, 'Empty. Add songs from the list below; until then the music stays random.'),
      list.songs.length ? el('p', { class: 'status' }, 'Click a song to hear it. Drag it to change the order. Add more from the songs below.') : null,
    );
  };

  const renderLists = () => {
    const playing = app.settings.playlist;
    const active = app.settings.playlists.some((p) => p.id === playing);
    // Rebuilding keeps the place in the open list.
    const top = lists.querySelector('.song-list')?.scrollTop ?? 0;
    lists.replaceChildren(
      el(
        'div',
        { class: 'block' },
        button(active ? 'PLAY' : 'PLAYING', () => select(''), active ? 'small' : 'small on'),
        el('span', { class: 'grow' }, 'Random: every song, hard and mellow taking turns'),
      ),
      ...app.settings.playlists.flatMap((list) => {
        const open = editing === list.id;
        const toggle = () => {
          editing = open ? '' : list.id;
          render();
        };
        let armed = false;
        const remove = button('DELETE', () => {
          if (!armed) {
            armed = true;
            remove.textContent = 'SURE?';
            return;
          }
          app.settings.playlists = app.settings.playlists.filter((p) => p !== list);
          if (editing === list.id) editing = '';
          if (app.settings.playlist === list.id) app.settings.playlist = '';
          changed();
        }, 'small');
        const row = el(
          'div',
          { class: 'block' },
          button(playing === list.id ? 'PLAYING' : 'PLAY', () => {
            app.settings.playlist = list.id;
            app.persist();
            app.applyPlaylist();
            app.soundOn();
            render();
          }, playing === list.id ? 'small on' : 'small'),
          el('strong', { class: 'grow song-name', onclick: toggle }, list.name),
          el('span', { class: 'status' }, `${list.songs.length} ${list.songs.length === 1 ? 'song' : 'songs'}`),
          button(open ? 'CLOSE' : 'OPEN', toggle, 'small'),
          remove,
        );
        return open ? [row, contents(list)] : [row];
      }),
    );
    const again = lists.querySelector('.song-list');
    if (again) again.scrollTop = top;
  };

  const renderSongs = () => {
    const list = edited();
    const wanted = search.trim().toLowerCase();
    const shown = items().filter((i) => (kind === 'all' || i.kind === kind) && i.name.toLowerCase().includes(wanted));
    songs.replaceChildren(
      ...shown.map((item) => {
        const hear = button('▶', () => app.playSong(item.key), 'small');
        hear.setAttribute('aria-label', `Play ${item.name}`);
        const add = list
          ? button(list.songs.includes(item.key) ? 'ADDED' : '+ ADD', () => {
              list.songs.push(item.key);
              changed(list);
            }, 'small')
          : null;
        if (add) add.disabled = list!.songs.includes(item.key);
        return el('div', { class: 'row' }, hear, el('span', { class: 'grow' }, item.name), el('span', { class: 'status' }, item.kind), addTo(item.key), add);
      }),
      ...(shown.length ? [] : [el('p', { class: 'status' }, 'Nothing here yet.')]),
    );
  };

  const render = () => {
    renderLists();
    // Rebuilding keeps the place in the long list.
    const top = songs.scrollTop;
    renderSongs();
    songs.scrollTop = top;
  };

  const fresh = el('input', { class: 'grow', type: 'text', placeholder: 'Name of a new playlist', maxLength: 40, 'aria-label': 'New playlist name' });
  const create = () => {
    const list: Playlist = { id: `list-${Date.now().toString(36)}`, name: fresh.value.trim() || `Playlist ${app.settings.playlists.length + 1}`, songs: [] };
    app.settings.playlists.push(list);
    editing = list.id;
    fresh.value = '';
    changed(list);
  };
  fresh.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') create();
  });

  const filter = el('input', {
    class: 'grow',
    type: 'text',
    placeholder: 'Search',
    value: search,
    'aria-label': 'Search songs',
    oninput: () => {
      search = filter.value;
      renderSongs();
    },
  });
  const kinds = el(
    'select',
    {
      'aria-label': 'Kind of song',
      onchange: () => {
        kind = kinds.value;
        renderSongs();
      },
    },
    ...KINDS.map(([value, label]) => el('option', { value, selected: value === kind }, label)),
  );

  render();
  return frame(
    app,
    'MUSIC',
    app.musicBack,
    el('h2', {}, 'Playlists'),
    lists,
    el('div', { class: 'row' }, fresh, button('NEW PLAYLIST', create, 'primary')),
    el('h2', {}, 'Songs'),
    el('div', { class: 'row' }, filter, kinds),
    songs,
  );
}
