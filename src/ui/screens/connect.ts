import type { App } from '../../app';
import { bluetoothProblem, describeBluetoothError } from '../../ble/errors';
import { HeartRateSensor } from '../../ble/heartRate';
import { BluetoothTrainer } from '../../ble/trainer';
import { button, el } from '../dom';
import { pickerKind } from '../devicePicker';
import { frame } from './frame';

export function connectScreen(app: App): HTMLElement {
  const warning = el('p', { class: 'warning', hidden: true });
  const error = el('p', { class: 'warning', role: 'alert', hidden: !app.connectError }, app.connectError);
  const live = el('p', { class: 'live' });
  const raw = el('p', { class: 'status diagnostics' });

  const attempt = async (job: () => Promise<void>) => {
    app.connectError = '';
    try {
      await job();
    } catch (e) {
      app.connectError = describeBluetoothError(e);
    }
    app.refreshScreen();
  };

  const pairTrainer = button('PAIR TRAINER', () =>
    attempt(async () => {
      pickerKind('trainer');
      const trainer = await BluetoothTrainer.request();
      app.setTrainer(trainer);
      await trainer.connect();
    }),
    'primary',
  );
  const pairHeart = button('PAIR HEART RATE', () =>
    attempt(async () => {
      pickerKind('heart rate strap');
      const sensor = await HeartRateSensor.request();
      app.setHeartRate(sensor);
      await sensor.connect();
    }),
  );
  void bluetoothProblem().then((problem) => {
    if (!problem) return;
    warning.textContent = problem;
    warning.hidden = false;
    pairTrainer.disabled = pairHeart.disabled = true;
  });

  const { trainer, heartRate } = app;
  const view = frame(
    app,
    'TRAINER',
    app.connectBack,
    warning,
    error,
    el('h2', {}, 'Trainer'),
    el('p', {}, trainer ? `${trainer.name}: ${trainer.state}${trainer.state === 'connected' && !trainer.canControl ? ' (no ERG control)' : ''}` : 'Nothing connected. Pedal a few strokes to wake the trainer, then pair.'),
    el(
      'div',
      { class: 'row' },
      pairTrainer,
      button('USE MOCK TRAINER', () => attempt(() => app.useMockTrainer())),
      trainer && trainer.state === 'disconnected' ? button('RECONNECT', () => attempt(() => trainer.connect())) : null,
      trainer && trainer.state !== 'disconnected' ? button('DISCONNECT', () => trainer.disconnect()) : null,
    ),
    el('h2', {}, 'Heart rate (optional)'),
    el('p', {}, heartRate ? `${heartRate.name}: ${heartRate.state}` : 'No strap paired.'),
    el(
      'div',
      { class: 'row' },
      pairHeart,
      heartRate && heartRate.state !== 'disconnected' ? button('DISCONNECT STRAP', () => heartRate.disconnect()) : null,
    ),
    live,
    raw,
    // On the way to a ride, carry on to choosing one. From the settings there is nowhere to carry on to.
    el(
      'div',
      { class: 'row' },
      !app.trainerReady
        ? null
        : app.connectBack === 'settings'
          ? button('BACK TO MENU', () => app.go('title'), 'primary')
          : button('CONTINUE', () => app.go('setup'), 'primary'),
    ),
  );

  const tick = () => {
    if (!live.isConnected) return;
    const r = app.read();
    live.textContent = `POWER ${r.power ?? '--'} W   CADENCE ${r.cadence ?? '--'} rpm   HEART ${r.heartRate ?? '--'} bpm`;
    raw.textContent = app.trainer?.diagnostics?.() ?? '';
    setTimeout(tick, 500);
  };
  setTimeout(tick, 0);
  return view;
}
