import type { App } from '../app';
import { describeBluetoothError } from '../ble/errors';
import { button, el } from './dom';
import { nextButton, speakerButton, tempoControl } from './speaker';

/** On-screen buttons beside the ride view. Returns the bar and a refresh hook. */
export function rideControls(app: App): { root: HTMLElement; refresh: () => void } {
  const ride = app.session!;
  const act = (label: string, fn: () => void) => {
    const b = button(label, () => {
      fn();
      b.blur();
    });
    return b;
  };
  const pause = act('PAUSE', () => ride.togglePause());
  pause.classList.add('pause');
  const skip = act('SKIP', () => ride.skip());
  const minus = act('-5 %', () => ride.adjustFlex(-1));
  const plus = act('+5 %', () => ride.adjustFlex(1));
  const slopeValue = el('span', {});
  const slider = el('input', {
    type: 'range',
    min: '-10',
    max: '15',
    step: '0.5',
    'aria-label': 'Slope percent',
    oninput: () => ride.setSlope(Number(slider.value)),
    onchange: () => slider.blur(),
  });
  const slope = el('div', { class: 'slope' }, 'SLOPE', slider, slopeValue);
  let confirmEnd = 0;
  const end = act('END', () => {
    if (Date.now() - confirmEnd < 3000) ride.finish('stopped');
    else {
      confirmEnd = Date.now();
      end.textContent = 'SURE?';
    }
  });
  end.classList.add('span');
  const hint =
    app.trainer?.kind === 'mock'
      ? el('p', { class: 'hint' }, 'MOCK: W/S power · A/D cadence · X stop · H heart')
      : null;
  const reconnect = act('RECONNECT', () => {
    app.trainer?.connect().catch((e) => app.toast(describeBluetoothError(e)));
  });
  reconnect.classList.add('span');
  const mute = speakerButton(() => {
    app.toggleMute();
    mute.blur();
  });
  const next = nextButton(() => {
    app.nextTrack();
    next.blur();
  });
  const sound = el('div', { class: 'sound-row' }, next, mute);
  const tempo = tempoControl((by) => app.changeTempo(by));
  const root = el('div', { class: 'ride-controls' }, reconnect, pause, skip, minus, plus, slope, sound, tempo, end, hint);

  const refresh = () => {
    reconnect.hidden = app.trainer?.state !== 'disconnected';
    pause.textContent = ride.phase === 'paused' ? 'RESUME' : 'PAUSE';
    skip.hidden = !ride.canSkip;
    const free = ride.targetWatts() === null;
    slope.hidden = !free || !!ride.config.climb;
    plus.hidden = minus.hidden = free || ride.isTest;
    slider.value = String(ride.slope);
    slopeValue.textContent = `${ride.slope.toFixed(1)}%`;
    if (confirmEnd && Date.now() - confirmEnd >= 3000) {
      confirmEnd = 0;
      end.textContent = 'END';
    }
  };
  refresh();
  return { root, refresh };
}
