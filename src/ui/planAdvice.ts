/** Offers to change the coming weeks of a made plan when life got in the way. Never does it unasked. */
import type { App } from '../app';
import { listRides } from '../storage/db';
import { allPlans, rebuildPlan, savePlan } from '../storage/plans';
import { FIRST_RIDER } from '../storage/settings';
import { advise, rideDate } from '../workout/adapt';
import { dateKey, syncPlan } from '../workout/calendar';
import { trainingLoad } from '../workout/fitness';
import { button, el } from './dom';

export function planAdvice(app: App, changed: () => void): HTMLElement {
  const box = el('div', { hidden: true });
  const rider = app.rider;
  const show = async () => {
    const plan = allPlans().find((p) => p.id === rider.plan?.id);
    if (!plan?.recipe) return;
    const rides = (await listRides()).filter((r) => (r.riderId ?? FIRST_RIDER) === rider.id);
    const today = dateKey(new Date());
    const advice = advise({
      plan, done: rider.plan!.done, calendar: rider.calendar, today,
      rideDates: rides.map((r) => rideDate(r.startTime)), load: trainingLoad(rides, Date.now()),
    });
    if (!advice) return;
    const answer = (yes: boolean) => {
      const asked = { ...plan, asked: today };
      const next = yes ? rebuildPlan(asked, advice) : asked;
      if (!savePlan(next)) return app.toast('Saving failed: browser storage is not available');
      if (yes) {
        rider.calendar = syncPlan(rider.calendar, next, today);
        app.persist();
        app.toast(`Weeks ${advice.from + 1} to ${next.weeks.length} have been made again`);
        changed();
      } else box.hidden = true;
    };
    box.className = 'ftp coach';
    box.replaceChildren(
      el('h2', {}, advice.title),
      el('p', { class: 'status' }, `${advice.text} This makes week ${advice.from + 1} and later again, and replaces changes you made to them.`),
      el('div', { class: 'row' }, button('ADJUST THE PLAN', () => answer(true), 'primary'), button('KEEP IT AS IT IS', () => answer(false))),
    );
    box.hidden = false;
  };
  show().catch(() => undefined);
  return box;
}
