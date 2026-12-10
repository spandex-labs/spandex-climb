/** First visit in a browser: which browsers can reach a trainer, and a way in without one. */
import type { App } from '../../app';
import { button, el } from '../dom';
import { frame } from './frame';

export const INTRODUCED = 'spandex-climb.introduced';

export function startScreen(app: App): HTMLElement {
  const canPair = 'bluetooth' in navigator;
  const leave = () => localStorage.setItem(INTRODUCED, '1');

  const mock = button('TRY WITH MOCK TRAINER', () => {
    leave();
    void app.useMockTrainer().then(() => app.go('title'));
  }, 'primary');

  const view = frame(
    app,
    'WELCOME',
    null,
    el('p', {}, 'Spandex Climb is a retro indoor cycling app for your smart trainer.'),
    canPair
      ? el('p', {}, 'This browser can connect to a trainer over Bluetooth. Pedal a few strokes to wake it, then pair.')
      : el(
          'p',
          { class: 'warning', role: 'alert' },
          'This browser cannot connect to a trainer. Safari, Firefox and all browsers on iPhone and iPad have no Web Bluetooth. Open this page in Chrome or Edge on a computer or Android device.',
        ),
    el('p', { class: 'status' }, 'Bluetooth needs Chrome or Edge. The mock trainer is a pretend rider and works in any browser. Your rides stay in this browser.'),
    el(
      'div',
      { class: 'row' },
      mock,
      canPair
        ? button('PAIR MY TRAINER', () => {
            leave();
            app.openTrainer('title');
          })
        : null,
      button('LOOK AROUND', () => {
        leave();
        app.go('title');
      }),
    ),
  );
  view.classList.add('compact');
  return view;
}
