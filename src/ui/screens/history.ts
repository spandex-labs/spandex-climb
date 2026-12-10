import type { App } from '../../app';
import { prizeById } from '../../game/wardrobe';
import { BADGES } from '../../storage/badges';
import { deleteRide, listRides } from '../../storage/db';
import { download } from '../../storage/download';
import { downloadFit } from '../../storage/exportRide';
import { downloadGhost } from '../../storage/ghosts';
import { FIRST_RIDER } from '../../storage/settings';
import {
  bestCurve, criticalPower, drift, durationName, intensitySpread, PERIODS, records, ridesTable, roughVo2max, totals, wattsPerBeat, within,
  type PeriodId, type Spread,
} from '../../workout/analysis';
import { dateKey } from '../../workout/calendar';
import { weeklyTotals } from '../../workout/fitness';
import { ghostFromRide } from '../../workout/ghost';
import { formatTime } from '../../workout/metrics';
import type { Ride } from '../../workout/types';
import { zoneChart } from '../charts';
import { button, el } from '../dom';
import { curveChart, dotChart, shareBar } from '../historyCharts';
import { levelBar } from '../levelPanel';
import { weekChart } from '../loadCharts';
import { table } from '../rideAnalysis';
import { HOW_LEVELS_WORK } from '../../workout/levels';
import { frame } from './frame';

const TABS = [
  { id: 'rides', name: 'RIDES' },
  { id: 'trends', name: 'TRENDS' },
  { id: 'power', name: 'POWER' },
  { id: 'records', name: 'RECORDS' },
] as const;

const SORTS = [
  { id: 'date', name: 'Newest first', of: (r: Ride) => r.startTime },
  { id: 'time', name: 'Longest first', of: (r: Ride) => r.summary.duration },
  { id: 'load', name: 'Most load first', of: (r: Ride) => r.summary.tss },
  { id: 'power', name: 'Most power first', of: (r: Ride) => r.summary.normalizedPower },
] as const;

/** What was last looked at; survives opening a ride. */
export interface HistoryState {
  tab: (typeof TABS)[number]['id'];
  period: PeriodId;
  sort: (typeof SORTS)[number]['id'];
  search: string;
}
export const newHistoryState = (): HistoryState => ({ tab: 'rides', period: 'all', sort: 'date', search: '' });

/** Rides drawn at first; a long history is slow to lay out. */
const PAGE = 50;

const SHAPES: Record<Spread['shape'], string> = {
  easy: 'Almost all easy. Good for building up; a little harder riding adds to it once that feels comfortable.',
  pyramid: 'Mostly easy, some moderate, a little hard: a pyramid. A common pattern among endurance riders.',
  polarized: 'Mostly easy and some hard, with little between: polarized. A common pattern among endurance riders.',
  middle: 'Mostly moderate. It works when time is short; with more hours, more easy riding is gentler on you.',
  hard: 'Mostly hard. That is difficult to keep up: easy days help the hard ones work.',
};

const tile = (label: string, value: string, hint = '') => el('div', { class: 'tile' }, el('span', {}, label), el('strong', {}, value), hint ? el('span', {}, hint) : null);
const day = (t: number) => new Date(t).toLocaleDateString();

export function historyScreen(app: App): HTMLElement {
  const state = app.history;
  const body = el('div', { class: 'history-body' }, el('p', {}, 'Loading...'));
  const tabs = el('div', { class: 'row tabs', role: 'tablist' });
  let rides: Ride[] = [];
  let shown = PAGE;

  const open = (ride: Ride) => {
    app.results = { ride, test: null, back: 'history' };
    app.go('results');
  };
  const choose = <T extends string>(label: string, value: T, options: readonly { id: T; name: string }[], pick: (v: T) => void) => {
    const select = el('select', { 'aria-label': label }, ...options.map((o) => el('option', { value: o.id }, o.name)));
    select.value = value;
    select.onchange = () => {
      pick(select.value as T);
      shown = PAGE;
      draw();
      body.querySelector<HTMLElement>(`[aria-label="${label}"]`)?.focus();
    };
    return select;
  };
  const periodPicker = () => choose('Period', state.period, PERIODS, (p) => (state.period = p));
  const span = () => PERIODS.find((p) => p.id === state.period)!.days;

  /** Totals, each against the same length of time before. */
  const totalTiles = (list: Ride[], old: Ride[]) => {
    const [now, then] = [totals(list), totals(old)];
    const against = (a: number, b: number) => (then.rides && b > 0 ? `${a >= b ? '+' : ''}${Math.round((a / b - 1) * 100)} % on the time before` : '');
    return el('div', { class: 'tiles' },
      tile('RIDES', String(now.rides), then.rides ? `${then.rides} the time before` : ''),
      tile('TIME', formatTime(now.seconds), against(now.seconds, then.seconds)),
      tile('DISTANCE', `${(now.metres / 1000).toFixed(0)} km`, against(now.metres, then.metres)),
      tile('LOAD POINTS', String(Math.round(now.load)), against(now.load, then.load)),
      tile('WORK', `${Math.round(now.kilojoules)} kJ`, against(now.kilojoules, then.kilojoules)));
  };

  const rideRow = (ride: Ride): HTMLElement => {
    const s = ride.summary;
    let armed = false;
    const remove = button('DELETE', async () => {
      if (!armed) {
        armed = true;
        remove.textContent = 'SURE?';
        return;
      }
      await deleteRide(ride.id);
      await load();
    }, 'small');
    return el(
      'div',
      { class: 'block' },
      ride.pictures ? el('img', { class: 'thumb', src: ride.pictures.square, alt: '' }) : null,
      el(
        'div',
        { class: 'grow' },
        el('div', {}, ride.name),
        el('div', { class: 'status' }, `${new Date(ride.startTime).toLocaleString()}  ·  ${formatTime(s.duration)}  ·  ${(s.distance / 1000).toFixed(1)} km  ·  ${Math.round(s.avgPower)} W avg  ·  Load Points ${Math.round(s.tss)}${prizeById(ride.won) ? `  ·  won ${prizeById(ride.won)!.name}` : ''}${ride.stravaId ? '  ·  on Strava' : ''}`),
      ),
      button('ANALYSE', () => open(ride), 'small'),
      button('.FIT', () => downloadFit(ride), 'small'),
      button('GHOST', () => downloadGhost(ghostFromRide(ride, app.rider.name)), 'small'),
      remove,
    );
  };

  const ridesTab = () => {
    const list = el('div', { class: 'blocks' });
    const fill = () => {
      const wanted = state.search.trim().toLowerCase();
      const found = within(rides, span(), Date.now()).filter((r) => !wanted || r.name.toLowerCase().includes(wanted)).sort((a, b) => {
        const { of } = SORTS.find((s) => s.id === state.sort)!;
        return of(b) - of(a);
      });
      list.replaceChildren(
        el('p', { class: 'status' }, `${found.length} ride${found.length === 1 ? '' : 's'}, ${formatTime(totals(found).seconds)}`),
        ...found.slice(0, shown).map(rideRow),
        found.length > shown ? button(`SHOW MORE (${found.length - shown})`, () => {
          shown += PAGE;
          fill();
        }) : '',
      );
      table.onclick = () => download(`spandex-climb-rides-${dateKey(new Date())}.csv`, ridesTable(found), 'text/csv');
    };
    const search = el('input', { type: 'search', class: 'grow', placeholder: 'Search rides', value: state.search, 'aria-label': 'Search rides', oninput: () => {
      state.search = search.value;
      shown = PAGE;
      fill();
    } });
    const table = el('button', { type: 'button', class: 'small', title: 'All rides in this list as a table for a spreadsheet' }, 'TABLE (.CSV)');
    fill();
    return [el('div', { class: 'row' }, search, periodPicker(), choose('Order', state.sort, SORTS, (s) => (state.sort = s)), table), list];
  };

  const trendsTab = () => {
    const now = Date.now();
    const list = within(rides, span(), now);
    const spread = intensitySpread(list);
    const zones = list.reduce((sum, r) => sum.map((z, i) => z + (r.summary.zoneSeconds[i] ?? 0)), [0, 0, 0, 0, 0, 0, 0]);
    const points = (of: (r: Ride) => number | null) => list.flatMap((r) => {
      const value = of(r);
      return value === null ? [] : [{ time: r.startTime, value }];
    });
    const beats = points(wattsPerBeat);
    const slips = points((r) => drift(r.samples));
    return [
      el('div', { class: 'row' }, periodPicker(), button('FITNESS DASHBOARD', () => {
        app.fitnessFrom = 'history';
        app.go('fitness');
      })),
      totalTiles(list, within(rides, span(), now, true)),
      el('h3', {}, 'The last twelve weeks: hours and Load Points'),
      weekChart(weeklyTotals(rides, now)),
      ...(spread ? [
        el('h3', {}, 'How hard you ride'),
        shareBar([{ share: spread.easy, color: '#3fa9ff' }, { share: spread.middle, color: '#ffe14d' }, { share: spread.hard, color: '#ff4d5e' }], `Easy ${Math.round(spread.easy * 100)} %, moderate ${Math.round(spread.middle * 100)} %, hard ${Math.round(spread.hard * 100)} %`),
        el('p', { class: 'status' }, `Blue: easy, up to 75 % of FTP. Yellow: moderate, to 105 %. Red: hard. ${SHAPES[spread.shape]}`),
        zoneChart(zones),
      ] : []),
      el('h3', {}, 'Watts per heartbeat'),
      ...(beats.length ? [dotChart(beats, 'Watts per heartbeat', 2), el('p', { class: 'status' }, 'One dot for each easy to moderate ride with a heart rate. Rising over weeks usually means better endurance. Single dots say little: heat, sleep and coffee move them.')] : [el('p', { class: 'status' }, 'Needs easy to moderate rides of 20 minutes or more with a heart-rate sensor.')]),
      el('h3', {}, 'Heart drift'),
      ...(slips.length ? [dotChart(slips, 'Heart drift in percent'), el('p', { class: 'status' }, 'How far heart and power drift apart during steady rides, in percent. Lower on rides alike in length and power means they cost you less.')] : [el('p', { class: 'status' }, 'Needs steady rides of 40 minutes or more with a heart-rate sensor.')]),
    ];
  };

  const powerTab = () => {
    const now = Date.now();
    const list = within(rides, span(), now);
    const all = state.period === 'all';
    const best = bestCurve(list);
    const other = all ? [] : bestCurve(rides);
    const limit = criticalPower(best);
    const kg = app.rider.riderKg;
    const five = best.find((b) => b.seconds === 300);
    const ever = new Map(bestCurve(rides).map((b) => [b.seconds, b.watts]));
    if (!best.length) return [el('div', { class: 'row' }, periodPicker()), el('p', {}, 'No rides in this time.')];
    return [
      el('div', { class: 'row' }, periodPicker()),
      el('h3', {}, 'Your best power for every duration'),
      curveChart(best, other, limit),
      el('p', { class: 'status' }, `${all ? '' : 'Purple: all rides. '}${limit ? 'Dashed: critical power. ' : ''}These are the best you have ridden, which may be less than the best you could. A pause ends an effort.`),
      el('div', { class: 'tiles' },
        tile('CRITICAL POWER', limit ? `${Math.round(limit.cp)} W` : '--', limit ? `give or take ${Math.max(1, Math.round(limit.error * 2))} W` : ''),
        tile('RESERVE ABOVE IT', limit ? `${(limit.reserve / 1000).toFixed(1)} kJ` : '--'),
        tile('FTP IN USE', `${app.rider.ftp} W`, `${(app.rider.ftp / kg).toFixed(2)} W/kg`),
        tile('VO2MAX, ROUGHLY', five ? roughVo2max(five.watts, kg).toFixed(0) : '--', five ? 'ml/kg/min' : '')),
      el('p', { class: 'status' }, limit
        ? 'Critical power is the highest power you could hold without tiring quickly, fitted to your best 2 to 20 minutes. The reserve is the work you have above it. Both are only as good as those efforts: if they were not all-out, the true numbers are different.'
        : 'Critical power needs all-out efforts of different lengths between 2 and 20 minutes in this time: say one of 3 and one of 12 minutes. Easier rides cannot show it.'),
      five ? el('p', { class: 'status' }, 'VO2max here is a formula on your best five minutes and weight. In an independent check it read about 7 too low on average, and it misses by more if those minutes were not all-out. Watch its direction rather than its value.') : null,
      el('h3', {}, 'In numbers'),
      table(['Duration', 'Best', 'W/kg', ...(all ? [] : ['Of all-time']), 'When', ''], best.filter((b) => ![1, 10, 480, 720, 900].includes(b.seconds)).map((b) => [
        durationName(b.seconds), `${Math.round(b.watts)} W`, (b.watts / kg).toFixed(2), ...(all ? [] : [`${Math.round((b.watts / ever.get(b.seconds)!) * 100)} %`]), day(b.ride.startTime), button('OPEN', () => open(b.ride), 'small'),
      ])),
      el('p', { class: 'status' }, `W/kg uses your weight now, ${kg} kg.`),
    ];
  };

  const recordsTab = () => {
    const list = records(rides).reverse();
    const top = (label: string, of: (r: Ride) => number, text: (r: Ride) => string) => {
      const ride = rides.reduce((a, b) => (of(b) > of(a) ? b : a));
      return [label, text(ride), day(ride.startTime), button('OPEN', () => open(ride), 'small')];
    };
    return [
      app.settings.arcade.levels && app.rider.glitter !== null ? levelBar(app.rider.glitter) : null,
      app.settings.arcade.levels ? el('p', { class: 'status' }, HOW_LEVELS_WORK) : null,
      app.settings.arcade.badges
        ? el('div', { class: 'badges' }, ...BADGES.map((b) => {
            const earned = app.rider.badges[b.id];
            return el('div', { class: earned ? 'badge on' : 'badge', title: earned ? `Earned ${day(earned)}` : b.how }, el('strong', {}, b.name), el('span', {}, b.how));
          }))
        : null,
      el('h3', {}, 'Biggest rides'),
      table(['Ride', 'How much', 'When', ''], [
        top('Longest time', (r) => r.summary.duration, (r) => formatTime(r.summary.duration)),
        top('Furthest', (r) => r.summary.distance, (r) => `${(r.summary.distance / 1000).toFixed(1)} km`),
        top('Most load', (r) => r.summary.tss, (r) => String(Math.round(r.summary.tss))),
        top('Most work', (r) => r.summary.kilojoules, (r) => `${Math.round(r.summary.kilojoules)} kJ`),
      ]),
      el('h3', {}, 'Power records, newest first'),
      list.length
        ? table(['When', 'Duration', 'Power', 'Beat', ''], list.slice(0, 60).map((r) => [day(r.ride.startTime), durationName(r.seconds), `${Math.round(r.watts)} W`, r.before === null ? 'the first' : `${Math.round(r.before)} W`, button('OPEN', () => open(r.ride), 'small')]))
        : el('p', {}, 'None yet.'),
    ];
  };

  const draw = () => {
    tabs.replaceChildren(...TABS.map((t) => {
      const b = button(t.name, () => {
        state.tab = t.id;
        draw();
      }, state.tab === t.id ? 'on' : '');
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(state.tab === t.id));
      return b;
    }));
    if (!rides.length) {
      body.replaceChildren(el('p', {}, `No rides for ${app.rider.name} yet. Go and sweat.`));
      return;
    }
    const content = { rides: ridesTab, trends: trendsTab, power: powerTab, records: recordsTab }[state.tab]();
    body.replaceChildren(...content.filter((c) => c !== null));
  };

  const load = async () => {
    rides = (await listRides()).filter((r) => (r.riderId ?? FIRST_RIDER) === app.rider.id);
    draw();
  };
  load().catch(() => body.replaceChildren(el('p', { class: 'warning' }, 'History could not be read from browser storage.')));

  return frame(app, 'HISTORY', 'title', tabs, body);
}
