import type { App } from '../../app';
import { prizeById, SLOT_NAMES } from '../../game/wardrobe';
import { setFtp, undoFtp } from '../../storage/settings';
import { downloadFit } from '../../storage/exportRide';
import { downloadGhost } from '../../storage/ghosts';
import { ghostFromRide } from '../../workout/ghost';
import { formatTime } from '../../workout/metrics';
import type { FtpResult } from '../../workout/rampTest';
import type { Ride } from '../../workout/types';
import { zoneChart } from '../charts';
import { button, el } from '../dom';
import { ftpCoach } from '../ftpCoach';
import type { Glitter } from '../../workout/levels';
import { intervalsUpload } from '../intervalsPanel';
import { levelPanel } from '../levelPanel';
import { rideAnalysis } from '../rideAnalysis';
import { ridePicturePanel } from '../ridePicturePanel';
import { stravaPanel } from '../stravaPanel';
import { frame } from './frame';

export interface ResultsData {
  ride: Ride;
  /** Present after an FTP test; result is null when the test was too short. */
  test: { result: FtpResult | null; label: string; applied: boolean } | null;
  back: 'title' | 'history';
  /** What the ride did for the rider's level, once worked out. */
  level?: { before: number; earned: Glitter; prizes: string[] };
}

export function resultsScreen(app: App): HTMLElement {
  const data = app.results;
  if (!data) return frame(app, 'RESULTS', 'title');
  const { ride, test } = data;
  const s = ride.summary;
  const score = ride.score;
  const prize = prizeById(ride.won);
  const tile = (label: string, value: string) =>
    el('div', { class: 'tile' }, el('span', {}, label), el('strong', {}, value));

  let testPanel: HTMLElement | null = null;
  if (test) {
    const result = test.result;
    if (result) {
      // To the rider who rode it, even if someone else is selected by now.
      const rider = app.settings.riders.find((r) => r.id === ride.riderId) ?? app.rider;
      const heading = el('h2', {}, '');
      const toggle = button('', () => {
        if (rider.ftp === result.ftp) undoFtp(rider);
        else setFtp(rider, result.ftp, 'test');
        app.persist();
        show();
      });
      const show = () => {
        const saved = rider.ftp === result.ftp;
        heading.textContent = saved ? `NEW FTP: ${result.ftp} W` : `TEST RESULT: ${result.ftp} W`;
        toggle.textContent = saved ? 'KEEP THE OLD FTP' : 'SAVE AS NEW FTP';
        toggle.className = saved ? '' : 'primary';
        toggle.hidden = saved && !rider.ftpChange;
      };
      show();
      testPanel = el(
        'div',
        { class: 'ftp' },
        heading,
        el('p', {}, `${test.label}: ${Math.round(result.basis)} W. Previous FTP ${ride.ftp} W.`),
        el('p', { class: 'status' }, test.applied ? `Saved to ${rider.name}'s settings.` : 'The test was cut short, so your FTP is unchanged.'),
        toggle,
      );
    } else {
      testPanel = el('div', { class: 'ftp' }, el('p', {}, 'The test was too short to give an FTP result.'));
    }
  }

  return frame(
    app,
    'RESULTS',
    data.back,
    el('h2', {}, ride.name),
    prize
      ? el('div', { class: 'row' }, el('h2', {}, `WON: ${prize.name} (${SLOT_NAMES[prize.slot]})`), button('LOCKER ROOM', () => app.go('locker'), 'primary'))
      : null,
    testPanel,
    el('div', { class: 'level-slot' }, data.level ? levelPanel(data.level.before, data.level.earned, data.level.prizes) : null),
    data.back === 'title' && !test ? ftpCoach(app, app.settings.riders.find((x) => x.id === ride.riderId) ?? app.rider) : null,
    el(
      'div',
      { class: 'tiles' },
      tile('TIME', formatTime(s.duration)),
      tile('DISTANCE', `${(s.distance / 1000).toFixed(2)} km`),
      tile('AVG POWER', `${Math.round(s.avgPower)} W`),
      tile('WEIGHTED POWER', `${Math.round(s.normalizedPower)} W`),
      tile('MAX POWER', `${s.maxPower} W`),
      tile('LOAD POINTS', String(Math.round(s.tss))),
      tile('EFFORT FACTOR', s.intensity.toFixed(2)),
      tile('CADENCE', `${Math.round(s.avgCadence)} rpm`),
      tile('HEART RATE', s.avgHeartRate ? `${Math.round(s.avgHeartRate)} / ${s.maxHeartRate}` : '--'),
      tile('WORK', `${Math.round(s.kilojoules)} kJ`),
      ...(score?.scoredSeconds ? [tile(`ON TARGET (${score.control === 'erg' ? 'ERG' : 'HARD'})`, `${Math.round((100 * score.onTargetSeconds) / score.scoredSeconds)} %`)] : []),
    ),
    rideAnalysis(app, ride),
    el('h3', {}, 'Time in zones'),
    zoneChart(s.zoneSeconds),
    ridePicturePanel(app, ride),
    el(
      'div',
      { class: 'row' },
      button('EXPORT .FIT', () => downloadFit(ride), 'primary'),
      button('EXPORT GHOST', () => {
        const rider = app.settings.riders.find((r) => r.id === ride.riderId) ?? app.rider;
        downloadGhost(ghostFromRide(ride, rider.name));
      }),
      button('DONE', () => app.go(data.back)),
    ),
    stravaPanel(app, ride),
    intervalsUpload(app, ride),
  );
}
