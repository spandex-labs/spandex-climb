import type { App } from '../../app';
import { prizeById } from '../../game/wardrobe';
import { deleteRide, listRides } from '../../storage/db';
import { BADGES } from '../../storage/badges';
import { downloadFit } from '../../storage/exportRide';
import { downloadGhost } from '../../storage/ghosts';
import { ghostFromRide } from '../../workout/ghost';
import { FIRST_RIDER } from '../../storage/settings';
import { formatTime } from '../../workout/metrics';
import { button, el } from '../dom';
import { frame } from './frame';

export function historyScreen(app: App): HTMLElement {
  const list = el('div', { class: 'blocks' }, el('p', {}, 'Loading...'));

  const load = async () => {
    const rides = (await listRides()).filter((r) => (r.riderId ?? FIRST_RIDER) === app.rider.id);
    if (!rides.length) {
      list.replaceChildren(el('p', {}, `No rides for ${app.rider.name} yet. Go and sweat.`));
      return;
    }
    list.replaceChildren(
      ...rides.map((ride) => {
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
          button('VIEW', () => {
            app.results = { ride, test: null, back: 'history' };
            app.go('results');
          }, 'small'),
          button('.FIT', () => downloadFit(ride), 'small'),
          button('GHOST', () => downloadGhost(ghostFromRide(ride, app.rider.name)), 'small'),
          remove,
        );
      }),
    );
  };
  load().catch(() => list.replaceChildren(el('p', { class: 'warning' }, 'History could not be read from browser storage.')));

  const shelf = app.settings.arcade.badges
    ? el(
        'div',
        { class: 'badges' },
        ...BADGES.map((b) => {
          const earned = app.rider.badges[b.id];
          return el(
            'div',
            { class: earned ? 'badge on' : 'badge', title: earned ? `Earned ${new Date(earned).toLocaleDateString()}` : b.how },
            el('strong', {}, b.name),
            el('span', {}, b.how),
          );
        }),
      )
    : null;

  const dashboard = el('div', { class: 'row' }, button('FITNESS DASHBOARD', () => {
    app.fitnessFrom = 'history';
    app.go('fitness');
  }, 'primary'));

  return frame(app, 'HISTORY', 'title', dashboard, shelf, list);
}
