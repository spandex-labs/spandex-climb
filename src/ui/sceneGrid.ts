/** The scenes as pictures to pick from, with a die for a different one each ride. */
import type { App } from '../app';
import { SCENERY_LIST } from '../game/scenery';
import { button, el } from './dom';
import { sceneThumbnail } from './sceneThumbnail';

export function sceneGrid(app: App, picked: () => void = () => {}): HTMLElement {
  const grid = el('div', { class: 'scenes' });
  const show = () => {
    const pick = (label: string, title: string, on: boolean, preview: HTMLElement, choose: () => void) => {
      const b = button('', () => {
        choose();
        show();
        picked();
        grid.querySelector<HTMLElement>('.on')?.focus();
      });
      b.append(preview, el('span', {}, label));
      b.title = title;
      b.setAttribute('aria-label', label);
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('on', on);
      return b;
    };
    const random = app.settings.randomScenery;
    grid.replaceChildren(
      ...SCENERY_LIST.map((s) =>
        pick(s.name, s.blurb, !random && app.settings.scenery === s.id, sceneThumbnail(s.id), () => app.setScenery(s.id)),
      ),
      pick('Random', 'A different scene each ride', random, el('div', { class: 'dice' }, '?'), () => {
        app.settings.randomScenery = true;
        app.persist();
      }),
    );
  };
  show();
  return grid;
}
