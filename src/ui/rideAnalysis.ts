/** Everything the app can tell about one ride. */
import type { App } from '../app';
import { listRides } from '../storage/db';
import { FIRST_RIDER } from '../storage/settings';
import {
  bestCurve, cadenceSpread, drift, durationName, energy, evenness, intervalSets, laps, rideCurve, sameWorkout, SETTLING, wattsPerBeat, type Lap,
} from '../workout/analysis';
import { formatTime } from '../workout/metrics';
import type { Ride } from '../workout/types';
import { button, el } from './dom';
import { barChart } from './historyCharts';
import { rideGraph } from './rideGraph';

type Cell = string | Node;
/** A table; the first column names the row. */
export function table(head: string[], rows: Cell[][]): HTMLElement {
  return el(
    'div',
    { class: 'table-holder' },
    el('table', {}, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, ...rows.map((r) => el('tr', {}, ...r.map((c, i) => el(i ? 'td' : 'th', i ? {} : { scope: 'row' }, c)))))),
  );
}

const whole = (v: number | null, unit = '') => (v === null || !v ? '--' : `${Math.round(v)}${unit}`);
const signed = (v: number, digits = 0) => `${v > 0 ? '+' : ''}${v.toFixed(digits)}`;
const day = (t: number) => new Date(t).toLocaleDateString();

export function rideAnalysis(app: App, ride: Ride): HTMLElement {
  const { samples, summary: s } = ride;
  if (samples.length < 5) return el('div', {});
  const graph = rideGraph(ride);
  const closer = (lap: Pick<Lap, 'from' | 'to'>) => button('🔍', () => {
    graph.show(lap.from, lap.to);
    graph.node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, 'small');

  // Heart and evenness, each with what it means.
  const slip = drift(samples);
  const beat = wattsPerBeat(ride);
  const even = evenness(ride);
  const notes: [string, string, string][] = [];
  if (even) notes.push(['Evenness', even.toFixed(2), even < 1.06 ? 'A steady ride. 1.00 would be perfectly even.' : 'A ride of hard and easy parts. 1.00 would be perfectly even.']);
  if (beat) notes.push(['Watts per heartbeat', beat.toFixed(2), 'Compare it between similar easy rides: rising over weeks usually means a fitter heart. Heat, coffee and tiredness move it too.']);
  if (slip !== null) notes.push(['Heart drift', `${signed(slip, 1)} %`, `${slip < 5 ? 'Power and heart stayed together well.' : 'The heart had to work harder for the same power later on: normal when a ride is long, warm or hard for you.'} Coaches take 5 % as a rough line.`]);
  else if (s.avgHeartRate) notes.push(['Heart drift', '--', `Needs a steady stretch of half an hour after the first ${SETTLING / 60} minutes.`]);
  notes.push(['Energy', `${Math.round(energy(s.kilojoules))} kcal`, 'An estimate from the work at the pedals. For one rider it can be off by about a tenth.']);

  const all = laps(ride);
  const structured = all.some((l) => l.target !== null);
  const sets = intervalSets(all);
  const setText = sets.map((x) =>
    el('p', {}, `${x.count} x ${formatTime(x.seconds)} at ${Math.round(x.target)} W: `,
      el('strong', {}, `${Math.round(x.hit * 100)} % of target`),
      `, the last ${Math.abs(x.fade) < 1 ? 'as strong as the first' : `${Math.abs(x.fade).toFixed(0)} % ${x.fade < 0 ? 'weaker' : 'stronger'} than the first`}`,
      x.heartRise === null ? '.' : `, heart ${signed(x.heartRise)} bpm.`));
  const lapTable = table(
    ['Part', 'Time', ...(structured ? ['Target'] : []), 'Power', 'Heart', 'Cadence', 'Load', ''],
    all.map((l, i) => [
      l.work ? `${i + 1} ★` : String(i + 1), formatTime(l.seconds), ...(structured ? [whole(l.target, ' W')] : []), whole(l.power, ' W'), whole(l.heart), whole(l.cadence), l.load.toFixed(0), closer(l),
    ]),
  );

  const curve = rideCurve(ride).filter((e) => [5, 30, 60, 300, 600, 1200, 3600].includes(e.seconds));
  const bests = el('div', {});
  const before = el('div', {});
  const showBests = (past: Ride[]) => {
    const held = new Map(bestCurve(past).map((b) => [b.seconds, b.watts]));
    bests.replaceChildren(table(
      ['Best', 'Power', 'W/kg', 'Before this ride', ''],
      curve.map((e) => {
        const old = held.get(e.seconds);
        return [
          durationName(e.seconds), `${Math.round(e.watts)} W`, (e.watts / app.rider.riderKg).toFixed(2),
          old === undefined ? '--' : Math.round(e.watts) > Math.round(old) ? el('strong', { class: 'record' }, `NEW BEST, was ${Math.round(old)} W`) : `${Math.round(old)} W (${signed((e.watts / old - 1) * 100)} %)`,
          closer({ from: e.from, to: e.from + e.seconds }),
        ];
      }),
    ));
  };
  showBests([]);
  void listRides().then((rides) => {
    const mine = rides.filter((r) => (r.riderId ?? FIRST_RIDER) === (ride.riderId ?? FIRST_RIDER));
    showBests(mine.filter((r) => r.startTime < ride.startTime && r.id !== ride.id));
    const same = sameWorkout(ride, mine).slice(0, 8);
    if (!same.length) return;
    before.replaceChildren(el('h3', {}, 'The same ride before'), table(
      ['Date', 'Time', 'Power', 'Weighted', 'Heart', 'W/beat', 'On target', ''],
      [ride, ...same].map((r) => [
        r === ride ? 'This one' : day(r.startTime), formatTime(r.summary.duration), whole(r.summary.avgPower, ' W'), whole(r.summary.normalizedPower, ' W'), whole(r.summary.avgHeartRate),
        wattsPerBeat(r)?.toFixed(2) ?? '--', r.score?.scoredSeconds ? `${Math.round((100 * r.score.onTargetSeconds) / r.score.scoredSeconds)} %` : '--',
        r === ride ? '' : button('OPEN', () => {
          app.results = { ride: r, test: null, back: 'history' };
          app.go('results');
        }, 'small'),
      ]),
    ));
  }, () => undefined);

  const spread = cadenceSpread(samples);
  return el(
    'section',
    { class: 'analysis' },
    graph.node,
    el('h3', {}, 'What it shows'),
    el('div', { class: 'findings' }, ...notes.map(([name, value, text]) => el('div', { class: 'tile' }, el('span', {}, name), el('strong', {}, value), el('span', {}, text)))),
    el('h3', {}, structured ? 'Interval by interval' : 'Every five minutes'),
    ...setText,
    lapTable,
    el('h3', {}, 'Best efforts'),
    bests,
    before,
    ...(spread.length ? [el('h3', {}, 'Cadence'), barChart(spread.map((b) => ({ name: String(b.rpm), value: b.seconds })), 'Time at each cadence')] : []),
  );
}
