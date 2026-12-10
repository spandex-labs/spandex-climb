/** The last stop before every ride, wherever it was started from: ERG and the scene. */
import type { App } from '../../app';
import { isTestKind } from '../../workout/rampTest';
import { button, el } from '../dom';
import { sceneGrid } from '../sceneGrid';
import { frame } from './frame';

export function prestartScreen(app: App): HTMLElement {
  const pending = app.pending!;
  const { workout, mode, extra } = pending;
  const erg = el('div', { class: 'row modes' });
  const show = () => {
    if (extra.climb || mode === 'free' || isTestKind(mode)) {
      erg.replaceChildren(el('span', { class: 'status' }, extra.climb
        ? 'The trainer follows the road up the mountain, so ERG is not used.'
        : mode === 'free' ? 'A free ride has no power targets, so ERG is not used.' : 'An FTP test sets ERG itself.'));
      return;
    }
    const choice = (control: 'erg' | 'hard', label: string) => {
      const on = app.rider.control === control;
      const b = button(label, () => {
        app.rider.control = control;
        app.persist();
        show();
        erg.querySelector<HTMLElement>('.on')?.focus();
      }, on ? 'on' : '');
      b.setAttribute('aria-pressed', String(on));
      return b;
    };
    erg.replaceChildren(
      choice('erg', 'ERG ON'),
      choice('hard', 'ERG OFF'),
      el('span', { class: 'status' }, app.rider.control === 'erg' ? 'The trainer sets the power. Keep your cadence in the window.' : 'You hold the watts yourself, within 5 % of the target.'),
    );
  };
  show();
  const start = button('START', () => app.launch(), 'primary');
  queueMicrotask(() => start.focus());
  return frame(
    app,
    'READY?',
    pending.back,
    el('h2', {}, workout.name),
    erg,
    extra.climb ? null : sceneGrid(app),
    el('div', { class: 'row' }, start),
  );
}
