import type { App } from '../../app';
import { listRides } from '../../storage/db';
import { FIRST_RIDER } from '../../storage/settings';
import { ftpTimeline, trainingLoad, weeklyTotals } from '../../workout/fitness';
import { el } from '../dom';
import { ftpCoach } from '../ftpCoach';
import { ftpChart, loadChart, weekChart } from '../loadCharts';
import { frame } from './frame';

/** The chart shows the last four months. */
const SHOWN_DAYS = 120;

export function fitnessScreen(app: App): HTMLElement {
  const rider = app.rider;
  const body = el('div', { class: 'fitness' }, el('p', {}, 'Loading...'));

  const load = async () => {
    const rides = (await listRides()).filter((r) => (r.riderId ?? FIRST_RIDER) === rider.id);
    if (!rides.length) {
      body.replaceChildren(el('p', {}, `No rides for ${rider.name} yet. The charts start with the first one.`));
      return;
    }
    const now = Date.now();
    const days = trainingLoad(rides, now);
    const today = days[days.length - 1];
    const ftp = ftpTimeline(rider.ftpLog, rides);
    const tile = (label: string, value: number, hint: string) =>
      el('div', { class: 'tile' }, el('span', {}, label), el('strong', {}, String(Math.round(value))), el('span', {}, hint));
    body.replaceChildren(
      el(
        'div',
        { class: 'tiles' },
        tile('FITNESS (CTL)', today.ctl, '42-day load'),
        tile('FATIGUE (ATL)', today.atl, '7-day load'),
        tile('FORM (TSB)', today.tsb, today.tsb > 5 ? 'fresh' : today.tsb < -20 ? 'tired' : 'in training'),
      ),
      el('p', { class: 'status legend' }, el('b', { class: 'ctl' }, 'CTL'), el('b', { class: 'atl' }, 'ATL'), el('b', { class: 'tsb' }, 'TSB'), 'dashed: FTP change'),
      loadChart(days.slice(-SHOWN_DAYS), ftp),
      el('h2', {}, 'Weeks: hours and Load Points'),
      weekChart(weeklyTotals(rides, now)),
      el('h2', {}, 'FTP history'),
      ftpChart(ftp, now),
      el('p', { class: 'status' }, 'Load Points comes from each ride and the FTP you had then. CTL and ATL are exponentially weighted daily averages over 42 and 7 days; TSB is yesterday’s CTL minus ATL. They start from zero at your first ride here, so give them six weeks to mean much.'),
    );
  };
  load().catch(() => body.replaceChildren(el('p', { class: 'warning' }, 'History could not be read from browser storage.')));

  return frame(app, 'FITNESS', app.fitnessFrom, ftpCoach(app), body);
}
