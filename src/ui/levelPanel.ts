/** The rider's level as a name and a bar. */
import { levelAt, type Glitter } from '../workout/levels';
import { el } from './dom';

export function levelBar(glitter: number): HTMLElement {
  const { level, name, into, needed } = levelAt(glitter);
  const fill = el('i', {});
  fill.style.width = `${(100 * into) / needed}%`;
  return el(
    'div',
    { class: 'level', title: `${into} of ${needed} glitter to level ${level + 1}. Riding earns it: a little for the time, a little for the effort, and extra for your first three days each week.` },
    el('span', {}, el('b', {}, `LEVEL ${level}`), ` ${name}`),
    el('div', { class: 'level-bar', role: 'progressbar', 'aria-label': `Level ${level}`, 'aria-valuemin': 0, 'aria-valuemax': needed, 'aria-valuenow': into }, fill),
  );
}

/** After a ride: what it earned, and a fanfare for a new level. */
export function levelPanel(before: number, earned: Glitter, prizes: string[]): HTMLElement {
  const now = levelAt(before + earned.total);
  const risen = now.level > levelAt(before).level;
  const parts = [`${earned.time} for the time`, `${earned.effort} for the effort`, ...(earned.bonus ? [`${earned.bonus} for riding today`] : [])];
  return el(
    'div',
    { class: risen ? 'level-panel risen' : 'level-panel' },
    risen ? el('h2', {}, `LEVEL ${now.level}! ${now.name}`) : null,
    el('p', {}, `+${earned.total} glitter`, el('span', { class: 'status' }, `  ${parts.join(', ')}`)),
    levelBar(before + earned.total),
    prizes.length ? el('p', {}, `New in the locker room: ${prizes.join(', ')}`) : null,
  );
}
