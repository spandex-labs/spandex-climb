import type { App } from '../../app';
import { ftp20Workout, rampStartWatts, rampWorkout } from '../../workout/rampTest';
import { button, el } from '../dom';
import { frame } from './frame';

export function testsScreen(app: App): HTMLElement {
  const { ftp } = app.rider;
  const start = el(
    'select',
    {
      'aria-label': 'Ramp start power',
      onchange: () => {
        app.rider.rampStart = start.value === 'ftp50' ? 'ftp50' : '100w';
        app.persist();
      },
    },
    el('option', { value: '100w' }, '100 W'),
    el('option', { value: 'ftp50' }, `50 % of FTP (${Math.round(ftp * 0.5)} W)`),
  );
  start.value = app.rider.rampStart;

  const noErg =
    app.trainerReady && !app.trainer!.canControl
      ? el('p', { class: 'warning' }, 'This trainer has no ERG control: hold the target power on screen yourself.')
      : null;

  return frame(
    app,
    'FTP TEST',
    'title',
    el('p', {}, `${app.rider.name}: current FTP ${ftp} W`),
    noErg,
    el('h2', {}, 'Ramp test (about 20 minutes)'),
    el('p', {}, '+20 W every minute in ERG mode. It ends when your power stays below 85 % of the target for 10 seconds, or when you press END. FTP = 75 % of your best 1 minute.'),
    el(
      'div',
      { class: 'row' },
      el('label', { class: 'field' }, 'Start at', start),
      button('START RAMP TEST', () => app.startRide(rampWorkout(rampStartWatts(app.rider.rampStart, ftp), ftp), 'ramp'), 'primary'),
    ),
    el('h2', {}, '20 minute test (45 minutes in all)'),
    el('p', {}, 'Warm up in ERG, then 20 minutes self-paced (set the feel with the slope control). FTP = 95 % of the 20 minute average.'),
    el('div', { class: 'row' }, button('START 20 MIN TEST', () => app.startRide(ftp20Workout(), 'ftp20'), 'primary')),
  );
}
