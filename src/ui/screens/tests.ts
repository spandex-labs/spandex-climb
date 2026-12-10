import type { App } from '../../app';
import { rampStartWatts, rampWorkout, TESTS, type TestKind } from '../../workout/rampTest';
import { setFtp } from '../../storage/settings';
import { button, el } from '../dom';
import { ftpCoach } from '../ftpCoach';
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

  const card = (title: string, minutes: number, text: string, ...controls: HTMLElement[]) =>
    el('section', { class: 'test-card' }, el('h3', {}, title, el('span', { class: 'status' }, `  about ${minutes} minutes`)), el('p', {}, text), el('div', { class: 'row' }, ...controls));

  const own = el('input', { type: 'number', min: '50', max: '600', step: '1', value: String(ftp), 'aria-label': 'FTP in watts' });

  return frame(
    app,
    'FTP TEST',
    'title',
    el('p', {}, `${app.rider.name}: current FTP ${ftp} W`),
    noErg,
    ftpCoach(app),
    el('p', { class: 'status' }, 'All of these estimate the same thing in different ways, and their answers differ by a few percent. Pick one that suits you and stay with it, so that your results compare.'),
    card(
      'Ramp test', 20,
      'The easiest to ride: no pacing. +20 W every minute in ERG mode until your power stays below 85 % of the target for 10 seconds, or you press END. FTP = 75 % of your best minute.',
      el('label', { class: 'field' }, 'Start at', start),
      button('START RAMP TEST', () => app.startRide(rampWorkout(rampStartWatts(app.rider.rampStart, ftp), ftp), 'ramp'), 'primary'),
    ),
    ...(Object.entries(TESTS) as [Exclude<TestKind, 'ramp'>, (typeof TESTS)['ftp20']][]).map(([mode, t]) =>
      card(t.name, t.minutes, t.text, button('START', () => app.startRide(t.workout(), mode), 'primary'))),
    el('section', { class: 'test-card' },
      el('h3', {}, 'No test'),
      el('p', {}, 'Know your FTP already? Type it in. The app also suggests a new one by itself when your rides show more power.'),
      el('div', { class: 'row' }, own, button('SAVE', () => {
        const watts = Number(own.value);
        if (!(watts >= 50 && watts <= 600)) return app.toast('An FTP is between 50 and 600 W');
        setFtp(app.rider, watts, 'manual');
        app.persist();
        app.go('tests');
        app.toast(`FTP is now ${app.rider.ftp} W`);
      }))),
  );
}
