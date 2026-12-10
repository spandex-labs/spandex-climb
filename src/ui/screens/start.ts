/** The first time: connect a trainer, or a way in without one. */
import type { App } from '../../app';
import { desktop } from '../../desktop';
import { button, el } from '../dom';
import { frame } from './frame';

export const INTRODUCED = 'spandex-climb.introduced';

export function startScreen(app: App): HTMLElement {
  const canPair = 'bluetooth' in navigator;
  const leave = () => localStorage.setItem(INTRODUCED, '1');

  const inApp = !!desktop();

  const mock = button('TRY WITH MOCK TRAINER', () => {
    leave();
    void app.useMockTrainer().then(() => app.go('title'));
  }, canPair ? '' : 'primary');

  const view = frame(
    app,
    'WELCOME',
    null,
    el('p', {}, 'Spandex Climb is a retro indoor cycling app for your smart trainer.'),
    canPair
      ? el('p', {}, 'Connect your trainer over Bluetooth now? Pedal a few strokes to wake it, then pair. You will be asked again before a ride, and it is always under SETTINGS.')
      : el(
          'p',
          { class: 'warning', role: 'alert' },
          'This browser cannot connect to a trainer. Safari, Firefox and all browsers on iPhone and iPad have no Web Bluetooth. Open this page in Chrome or Edge on a computer or Android device.',
        ),
    el('p', { class: 'status' }, `${inApp ? '' : 'Bluetooth needs Chrome or Edge. '}The mock trainer is a pretend rider and needs nothing. Your rides stay ${inApp ? 'on this computer' : 'in this browser'}.`),
    el(
      'div',
      { class: 'row' },
      canPair
        ? button('PAIR MY TRAINER', () => {
            leave();
            app.openTrainer('title');
          }, 'primary')
        : null,
      mock,
      button('LOOK AROUND', () => {
        leave();
        app.go('title');
      }),
    ),
  );
  view.classList.add('compact');
  return view;
}
