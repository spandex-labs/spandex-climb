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
  makeWindow(node, title);
  return node;
}
