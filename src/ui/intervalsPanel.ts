/** Everything on screen for the optional Intervals.icu connection. */
import type { App } from '../app';
import { saveRide } from '../storage/db';
import { connectIntervals, disconnectIntervals, intervalsAccount, sendWorkout, uploadRide } from '../storage/intervals';
import { FIRST_RIDER } from '../storage/settings';
import { activityDescription, suggestedName } from '../storage/summaryText';
import { dateKey } from '../workout/calendar';
import type { Ride, Workout } from '../workout/types';
import { button, el } from './dom';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** The connection fields, for the settings screen. */
export function intervalsSettings(app: App): HTMLElement {
  const rider = app.rider.id;
  const panel = el('div', { class: 'form' });
  const status = el('p', { class: 'status', role: 'status' });
  const draw = () => {
    const account = intervalsAccount(rider);
    if (account) {
      status.textContent = `Connected as ${account.name || 'athlete'} (${account.athleteId}).`;
      panel.replaceChildren(
        status,
        el('div', { class: 'row' }, button('DISCONNECT INTERVALS.ICU', () => {
          disconnectIntervals(rider);
          status.textContent = 'Disconnected. The key has been deleted from this device.';
          draw();
        })),
      );
      return;
    }
    const athlete = el('input', { type: 'text', maxLength: 13, placeholder: 'i12345', autocomplete: 'off' });
    const key = el('input', { type: 'password', maxLength: 200, autocomplete: 'off' });
    const save = button('SAVE AND CHECK', async () => {
      save.disabled = true;
      status.textContent = 'Checking...';
      try {
        await connectIntervals(rider, athlete.value, key.value);
        draw();
      } catch (e) {
        status.textContent = message(e);
        save.disabled = false;
      }
    });
    panel.replaceChildren(
      el('label', { class: 'field' }, 'Athlete ID', athlete),
      el('label', { class: 'field' }, 'API key', key),
      el('div', { class: 'row' }, save),
      status,
      el('p', { class: 'status' }, 'Optional. Both are on intervals.icu under Settings, Developer settings. They are stored only on this device.'),
    );
  };
  draw();
  return panel;
}

/** "Send to Intervals.icu" for a finished ride. Null while the rider has not connected. */
export function intervalsUpload(app: App, ride: Ride): HTMLElement | null {
  const account = intervalsAccount(ride.riderId ?? FIRST_RIDER);
  if (!account) return null;
  const status = el('span', { class: 'status', role: 'status' });
  const panel = el('div', { class: 'row' });
  const idle = () => {
    panel.classList.remove('confirming');
    const sent = ride.intervalsId;
    panel.replaceChildren(
      sent
        ? el('a', { class: 'button', href: `https://intervals.icu/activities/${encodeURIComponent(sent)}`, target: '_blank', rel: 'noopener noreferrer' }, 'OPEN ON INTERVALS.ICU')
        : button('SEND TO INTERVALS.ICU', confirm),
      status,
    );
  };
  const send = async (name: string, description: string) => {
    panel.classList.remove('confirming');
    panel.replaceChildren(status);
    status.textContent = 'Sending to Intervals.icu...';
    try {
      const { duplicate, activityId } = await uploadRide(account, ride, name, description);
      if (activityId) {
        ride.intervalsId = activityId;
        await saveRide(ride).catch(() => app.toast('Sent, but history could not be updated'));
      }
      status.textContent = duplicate ? 'Intervals.icu already had this ride.' : 'Sent to Intervals.icu.';
    } catch (e) {
      status.textContent = message(e);
    }
    idle();
  };
  /** Nothing leaves the computer until this is confirmed. */
  const confirm = () => {
    const name = el('input', { type: 'text', maxLength: 120, value: suggestedName(ride), 'aria-label': 'Activity name' });
    const description = el('textarea', { rows: '6', maxLength: 1000, value: activityDescription(ride), 'aria-label': 'Activity description' });
    panel.classList.add('confirming');
    panel.replaceChildren(
      el('h2', {}, `Send to Intervals.icu (${account.name || account.athleteId})?`),
      el('label', {}, 'Activity name', name),
      el('label', {}, 'Description', description),
      el(
        'div',
        { class: 'row' },
        button('CONFIRM SEND', () => void send(name.value.trim() || ride.name, description.value), 'primary'),
        button('CANCEL', idle),
      ),
    );
    name.focus();
  };
  idle();
  return panel;
}

/**
 * A button that asks for a day and then puts the workout on the Intervals.icu
 * calendar. Null while the rider has not connected.
 */
export function intervalsSend(app: App, workout: () => Workout | null, date = ''): HTMLElement | null {
  const rider = app.rider.id;
  if (!intervalsAccount(rider)) return null;
  const panel = el('div', { class: 'row' });
  const status = el('span', { class: 'status', role: 'status' });
  const idle = () => panel.replaceChildren(button('SEND TO INTERVALS.ICU CALENDAR', ask, 'small'), status);
  const ask = () => {
    const day = el('input', { type: 'date', value: date || dateKey(new Date()), 'aria-label': 'Day on Intervals.icu' });
    const go = button('SEND', async () => {
      const account = intervalsAccount(rider);
      const picked = workout();
      if (!account || !picked || !day.value) return idle();
      go.disabled = true;
      status.textContent = 'Sending...';
      try {
        await sendWorkout(account, picked, day.value);
        status.textContent = `On your Intervals.icu calendar for ${day.value}.`;
      } catch (e) {
        status.textContent = message(e);
      }
      idle();
    }, 'small');
    status.textContent = '';
    panel.replaceChildren(day, go, button('CANCEL', idle, 'small'), status);
  };
  idle();
  return panel;
}
