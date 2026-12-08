import type { App } from '../app';
import { FIRST_RIDER, setFtp, type Rider } from '../storage/settings';
import { listRides } from '../storage/db';
import { COACH_DAYS, suggestFromPower } from '../workout/fitness';
import { button, el } from './dom';

/** A notice that appears when recent rides show more power than the FTP says. */
export function ftpCoach(app: App, rider: Rider = app.rider): HTMLElement {
  const box = el('div', {});
  const show = async () => {
    const rides = (await listRides()).filter((r) => (r.riderId ?? FIRST_RIDER) === rider.id);
    const hint = suggestFromPower(rides, rider.ftp, rider.ftpDate, Date.now());
    if (!hint || hint.ftp <= rider.ftpDeclined) {
      box.replaceChildren();
      box.className = '';
      return;
    }
    box.className = 'ftp coach';
    const effort = `${hint.minutes} minutes at ${hint.watts} W in "${hint.rideName}" on ${new Date(hint.date).toLocaleDateString()}`;
    box.replaceChildren(
      el('h2', {}, `SUGGESTED FTP UPDATE: ${rider.ftp} → ${hint.ftp} W`),
      el(
        'p',
        { class: 'status' },
        `Why: you held ${effort}. FTP is roughly what you can hold for an hour, estimated here as ${
          hint.minutes === 20 ? '95 % of your best 20 minutes' : 'your best 60 minutes'
        } from the last ${COACH_DAYS / 7} weeks. A test is more precise than an ordinary ride.`,
      ),
      el(
        'div',
        { class: 'row' },
        button(`UPDATE TO ${hint.ftp} W`, () => {
          setFtp(rider, hint.ftp, 'recent power');
          app.persist();
          app.toast(`FTP is now ${rider.ftp} W. Undo it in Settings.`);
          void show();
        }, 'primary'),
        button('NOT NOW', () => {
          rider.ftpDeclined = hint.ftp;
          app.persist();
          void show();
        }),
      ),
    );
  };
  // A ride that has only just ended may still be on its way into the history.
  void show().catch(() => {});
  setTimeout(() => box.isConnected && void show().catch(() => {}), 800);
  return box;
}
