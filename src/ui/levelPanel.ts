/** The rider's level as a name and a bar. */
import { HOW_LEVELS_WORK, levelAt, nextTitle, type Glitter } from '../workout/levels';
import { el } from './dom';

export function levelBar(glitter: number): HTMLElement {
  const { level, name, into, needed } = levelAt(glitter);
  const fill = el('i', {});
  fill.style.width = `${(100 * into) / needed}%`;
  return el(
    'div',
    { class: 'level', title: `${into} of ${needed} glitter to level ${level + 1}. ${HOW_LEVELS_WORK}` },
    el('span', {}, el('b', {}, `LEVEL ${level}`), ` ${name}`),
    el('div', { class: 'level-bar', role: 'progressbar', 'aria-label': `Level ${level}`, 'aria-valuemin': 0, 'aria-valuemax': needed, 'aria-valuenow': into }, fill),
  );
}

/** The level as a big button, with more about it while it is pointed at. */
export function levelBadge(glitter: number, open: () => void): HTMLElement {
  const { level, name, into, needed } = levelAt(glitter);
  const fill = el('i', {});
  fill.style.width = `${(100 * into) / needed}%`;
  return el(
    'button',
    { type: 'button', class: 'level-badge', onclick: open, 'aria-label': `Level ${level}, ${name}. ${into} of ${needed} glitter. Opens the locker room.` },
    el('span', { class: 'level-number' }, el('small', {}, 'LEVEL'), String(level)),
    el('span', { class: 'level-text' }, el('strong', {}, name), el('span', { class: 'level-bar' }, fill), el('small', {}, `${into} / ${needed} glitter`)),
    el('span', { class: 'level-more' }, ...levelFacts(glitter).map((line) => el('span', {}, line)), el('b', {}, 'Click for your locker room, level and badges')),
  );
}

/** Where the rider stands, and what earns more. */
function levelFacts(glitter: number): string[] {
  const { level, into, needed } = levelAt(glitter);
  const title = nextTitle(level);
  return [
    `${needed - into} more glitter to level ${level + 1}. It wins a surprise for the locker room.`,
    ...(title ? [`From level ${title.level} you are called ${title.name}.`] : []),
    'A minute of riding: 1 glitter. Two Load Points: 1 glitter.',
    'Your first three riding days of a week: 25 each.',
    'Rides count from five minutes. Kilometres do not.',
  ];
}

/** All about the level, for the locker room. */
export function levelDetails(glitter: number): HTMLElement[] {
  return [levelBar(glitter), ...levelFacts(glitter).map((line) => el('p', { class: 'status' }, line))];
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
