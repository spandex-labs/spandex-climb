/** The track that is playing, below the rider, with thumbs up and down. */
import { el } from './dom';

const THUMB = ['....##.....', '....##.....', '...###.....', '...##......', '##.#######.', '##.########', '##.#######.', '##.########', '##.#######.', '##..#####..'];

function thumb(up: boolean, press: () => void): HTMLButtonElement {
  const canvas = el('canvas', { width: 11, height: 10 });
  const ctx = canvas.getContext?.('2d');
  if (ctx) {
    ctx.fillStyle = up ? '#4fd8c4' : '#ff4fa3';
    const rows = up ? THUMB : [...THUMB].reverse();
    rows.forEach((row, y) => [...row].forEach((c, x) => c === '#' && ctx.fillRect(x, y, 1, 1)));
  }
  const label = up ? 'Thumbs up: add to Favs' : 'Thumbs down: play less often';
  const b = el('button', { type: 'button', title: label, 'aria-label': label, onclick: () => {
    press();
    // A focused button would also take the space bar, which pauses the ride.
    b.blur();
  } }, canvas);
  return b;
}

export function nowPlaying(rate: (track: string, up: boolean) => string, isFav: (track: string) => boolean) {
  let track = '';
  let clear = 0;
  const title = el('div', { class: 'track' });
  const result = el('div', { class: 'result', role: 'status' });
  const press = (up: boolean) => {
    result.textContent = rate(track, up);
    up1.classList.toggle('on', isFav(track));
    clearTimeout(clear);
    clear = window.setTimeout(() => (result.textContent = ''), 6000);
  };
  const up1 = thumb(true, () => press(true));
  const thumbs = el('div', { class: 'thumbs' }, up1, thumb(false, () => press(false)));
  const root = el('div', { class: 'now-playing', hidden: true }, title, thumbs, result);

  /** Called every frame; null hides it. */
  const show = (name: string | null) => {
    root.hidden = name === null;
    document.body.classList.toggle('has-now-playing', name !== null);
    if (name === null || name === track) return;
    track = name;
    title.textContent = `♪ ${name}`;
    result.textContent = '';
    up1.classList.toggle('on', isFav(name));
  };
  return { root, show };
}
