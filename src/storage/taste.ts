/** Thumbs up and down on a track. */
import type { Settings } from './settings';

export const FAVS = 'favs';
/** As rare as a track can get; matches the mixer. */
const MOST_DOWNS = 6;
const HOW_OFTEN = ['', 'about half as often', 'about a quarter as often', 'about an eighth as often', 'very rarely', 'very rarely', 'as rarely as it gets'];

export const isFav = (settings: Settings, track: string): boolean =>
  !!settings.playlists.find((p) => p.id === FAVS)?.songs.includes(track);

/** Applies a thumb to the settings and says what it did. */
export function rate(settings: Settings, track: string, up: boolean): string {
  let favs = settings.playlists.find((p) => p.id === FAVS);
  if (up) {
    const wasDown = !!settings.dislikes[track];
    delete settings.dislikes[track];
    if (!favs) settings.playlists.push((favs = { id: FAVS, name: 'Favs', songs: [] }));
    const added = !favs.songs.includes(track);
    if (added) favs.songs.push(track);
    return `${added ? 'Added to' : 'Already in'} your Favs playlist.${wasDown ? ' Back to normal in random play.' : ''}`;
  }
  const downs = Math.min(MOST_DOWNS, (settings.dislikes[track] ?? 0) + 1);
  settings.dislikes[track] = downs;
  const removed = isFav(settings, track);
  if (removed) favs!.songs = favs!.songs.filter((s) => s !== track);
  return `Random play will offer it ${HOW_OFTEN[downs]}.${removed ? ' Taken out of Favs.' : ''}`;
}

/** The playlists a song can be put into: Favs first, whether it exists yet or not. */
export function targets(settings: Settings): { id: string; name: string; songs: string[] }[] {
  const favs = settings.playlists.find((p) => p.id === FAVS) ?? { id: FAVS, name: 'Favs', songs: [] };
  return [favs, ...settings.playlists.filter((p) => p.id !== FAVS)];
}

/** Puts a song into a playlist, making a new one for an id that is not there. Returns what to say. */
export function addToPlaylist(settings: Settings, id: string, track: string): string {
  // Adding to Favs is the same as a thumbs up.
  if (id === FAVS) return rate(settings, track, true);
  let list = settings.playlists.find((p) => p.id === id);
  if (!list) settings.playlists.push((list = { id, name: `Playlist ${settings.playlists.length + 1}`, songs: [] }));
  if (list.songs.includes(track)) return `Already in ${list.name}.`;
  list.songs.push(track);
  return `Added to ${list.name}.`;
}
