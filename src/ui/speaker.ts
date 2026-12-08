/** The speaker icon that switches sound on and off, drawn in pixels. */
import { el } from './dom';

const SPEAKER = ['....#', '...##', '#####', '#####', '#####', '#####', '#####', '...##', '....#'];
const WAVES = ['....w.', '.....w', '..w..w', '...w.w', '...w.w', '...w.w', '..w..w', '.....w', '....w.'];
const CROSS = ['......', '......', 'x...x.', '.x.x..', '..x...', '.x.x..', 'x...x.', '......', '......'];

export function paintSpeaker(node: HTMLElement, on: boolean): void {
  const canvas = node.querySelector('canvas');
  const ctx = canvas?.getContext('2d');
  node.setAttribute('aria-pressed', String(on));
  node.title = on ? 'Sound on (M)' : 'Sound off (M)';
  node.setAttribute('aria-label', node.title);
  if (!canvas || !ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const draw = (rows: string[], left: number, colour: string) => {
    ctx.fillStyle = colour;
    rows.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && ctx.fillRect(left + x, y, 1, 1)));
  };
  draw(SPEAKER, 0, on ? '#ffe14d' : '#b9a8e0');
  draw(on ? WAVES : CROSS, 5, on ? '#4fd8c4' : '#ff4fa3');
}

export function speakerButton(toggle: () => void): HTMLButtonElement {
  const canvas = el('canvas', { width: 11, height: 9 });
  return el('button', { type: 'button', class: 'sound-toggle', onclick: toggle }, canvas);
}

/** Two triangles and a bar. */
const SKIP = ['x...x....xx', 'xx..xx...xx', 'xxx.xxx..xx', 'xxxxxxxx.xx', 'xxxxxxxxxxx', 'xxxxxxxx.xx', 'xxx.xxx..xx', 'xx..xx...xx', 'x...x....xx'];

export function nextButton(skip: () => void): HTMLButtonElement {
  const canvas = el('canvas', { width: 11, height: 9 });
  const ctx = canvas.getContext?.('2d');
  if (ctx) {
    ctx.fillStyle = '#ffe14d';
    SKIP.forEach((row, y) => [...row].forEach((c, x) => c === 'x' && ctx.fillRect(x, y, 1, 1)));
  }
  return el('button', { type: 'button', class: 'next-track', title: 'Next track (.)', 'aria-label': 'Next track', onclick: skip }, canvas);
}

/** Three lines and a note. */
const LIST = ['xxxxx...x..', '........xx.', 'xxxxx...x.x', '........x..', 'xxxxx...x..', '........x..', '......xxx..', 'xxx..xxxx..', '......xx...'];

export function playlistButton(open: () => void): HTMLButtonElement {
  const canvas = el('canvas', { width: 11, height: 9 });
  const ctx = canvas.getContext?.('2d');
  if (ctx) {
    ctx.fillStyle = '#ffe14d';
    LIST.forEach((row, y) => [...row].forEach((c, x) => c === 'x' && ctx.fillRect(x, y, 1, 1)));
  }
  return el('button', { type: 'button', class: 'playlists', title: 'Music and playlists', 'aria-label': 'Music and playlists', onclick: open }, canvas);
}

/** Slower and faster, with the tempo between them. */
export function tempoControl(change: (steps: number) => void): HTMLElement {
  const step = (label: string, text: string, by: number) => {
    const b = el('button', { type: 'button', title: text, 'aria-label': text, onclick: () => {
      change(by);
      b.blur();
    } }, label);
    return b;
  };
  return el('div', { class: 'tempo' }, step('−', 'Slower music', -1), el('span', { class: 'bpm' }), step('+', 'Faster music', 1));
}
