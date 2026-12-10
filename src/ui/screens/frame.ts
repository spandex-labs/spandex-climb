import type { App, ScreenName } from '../../app';
import { textCanvas } from '../../game/font';
import { button, el } from '../dom';
import { makeWindow } from '../window';

/** Standard panel with a pixel heading and a back button. Behaves like a window. */
export function frame(app: App, title: string, back: ScreenName | null, ...children: (Node | null)[]): HTMLElement {
  const node = el(
    'div',
    { class: 'screen' },
    el('header', {}, textCanvas(title, 3, '#ffe14d'), back ? button('BACK', () => app.go(back), 'back') : null),
    ...children,
  );
  // All of them open in the same place at the same size, wherever the rider last put one.
  makeWindow(node, 'ALL');
  return node;
}
