import type { App } from '../app';
import { saveRide } from '../storage/db';
import { downloadFit } from '../storage/exportRide';
import { activityDescription, suggestedName } from '../storage/summaryText';
import { FIRST_RIDER } from '../storage/settings';
import { stravaDisconnect, stravaLogin, stravaStatus, stravaUpload } from '../storage/strava';
import type { Ride } from '../workout/types';
import { button, el } from './dom';
import { downloadPicture, ensurePictures } from './ridePicturePanel';

/** Strava's public API cannot attach photos, so that one step is the rider's. */
const PHOTO_HINT = 'To add the picture: open the activity on Strava, then Edit activity → Add photos.';

const link = (label: string, href: string, cls = '') =>
  el('a', { class: `button ${cls}`, href, target: '_blank', rel: 'noopener' }, label);

/**
 * With a ride: offers to upload it. Without: shows the connection (settings screen).
 * Sign-in opens in a new tab so the trainer stays connected in this one.
 */
export function stravaPanel(app: App, ride: Ride | null): HTMLElement {
  const text = el('span', { class: 'status' }, 'Strava...');
  const actions = el('div', { class: 'row' });
  const panel = el('div', { class: 'row' }, actions, text);
  let busy = false;
  // A ride always goes to the account of whoever rode it.
  const rider = ride ? (ride.riderId ?? FIRST_RIDER) : app.rider.id;

  const send = async (target: Ride, name: string, description: string) => {
    busy = true;
    actions.replaceChildren();
    text.textContent = 'Uploading...';
    try {
      const result = await stravaUpload(target, rider, name, description);
      if (result.activityId) {
        target.stravaId = result.activityId;
        await saveRide(target).catch(() => app.toast('Uploaded, but history could not be updated'));
      }
      busy = false;
      await refresh();
      if (result.state === 'duplicate') text.textContent = 'Strava already had this ride.';
      if (result.state === 'processing') {
        text.textContent = 'Strava is still processing it. Check your feed in a minute.';
      }
    } catch (e) {
      busy = false;
      const message = e instanceof Error ? e.message : String(e);
      await refresh();
      text.textContent = message;
    }
  };

  /** Nothing leaves the computer until this is confirmed. */
  const confirmUpload = (target: Ride) => {
    busy = true;
    const name = el('input', { type: 'text', maxLength: 120, value: suggestedName(target), 'aria-label': 'Activity name' });
    const description = el('textarea', { rows: '6', maxLength: 1000, value: activityDescription(target), 'aria-label': 'Activity description' });
    const picture = ensurePictures(app, target) ? el('img', { src: target.pictures!.square, alt: 'Pixel art of the ride' }) : null;
    const done = () => {
      busy = false;
      panel.classList.remove('confirming');
      panel.replaceChildren(actions, text);
    };
    panel.classList.add('confirming');
    const parts: (HTMLElement | null)[] = [
      el('h2', {}, 'Upload to Strava?'),
      el('label', {}, 'Activity name', name),
      el('label', {}, 'Description', description),
      picture,
      picture ? el('div', { class: 'row' }, button('DOWNLOAD PICTURE', () => downloadPicture(target, 'square'))) : null,
      picture ? el('p', { class: 'status' }, PHOTO_HINT) : null,
      el(
        'div',
        { class: 'row' },
        button('CONFIRM UPLOAD', () => {
          done();
          void send(target, name.value.trim() || target.name, description.value);
        }, 'primary'),
        button('CANCEL', () => {
          done();
          void refresh();
        }),
      ),
    ];
    panel.replaceChildren(...parts.filter((part): part is HTMLElement => part !== null));
    name.focus();
  };

  const refresh = async () => {
    if (busy) return;
    if (ride?.stravaId) {
      actions.replaceChildren(
        link('OPEN ACTIVITY ON STRAVA', `https://www.strava.com/activities/${encodeURIComponent(ride.stravaId)}`),
        ...(ensurePictures(app, ride) ? [button('DOWNLOAD PICTURE', () => downloadPicture(ride, 'square'))] : []),
      );
      text.textContent = PHOTO_HINT;
      return;
    }
    try {
      const status = await stravaStatus(rider);
      if (!status) {
        actions.replaceChildren(...(ride ? [button('DOWNLOAD .FIT', () => downloadFit(ride))] : []));
        text.textContent = ride
          ? 'This web version cannot upload to Strava. Download the .fit file and upload it on strava.com.'
          : 'This web version cannot upload to Strava. Export a ride as .fit from HISTORY and upload it on strava.com.';
        return;
      }
      const { configured, hint, connected, athlete } = status;
      if (!configured) {
        actions.replaceChildren();
        text.textContent = `Strava not configured. ${hint ?? ''}`;
      } else if (!connected) {
        actions.replaceChildren(link('CONNECT STRAVA', stravaLogin(rider), 'primary'));
        text.textContent = ride ? '' : 'Not connected.';
      } else if (ride) {
        actions.replaceChildren(button('SHARE TO STRAVA', () => confirmUpload(ride), 'primary'));
        text.textContent = '';
      } else {
        actions.replaceChildren(
          button('DISCONNECT STRAVA', async () => {
            const { revoked } = await stravaDisconnect(rider);
            if (!revoked) app.toast('Signed out here. Also remove the app in your Strava settings, under My Apps.');
            await refresh();
          }),
        );
        text.textContent = athlete ? `Connected as ${athlete}.` : 'Connected.';
      }
    } catch (e) {
      actions.replaceChildren();
      text.textContent = e instanceof Error ? e.message : String(e);
    }
  };

  // Re-check when the rider comes back from the sign-in tab.
  const onFocus = () => {
    if (panel.isConnected) void refresh();
    else removeEventListener('focus', onFocus);
  };
  addEventListener('focus', onFocus);
  void refresh();
  return panel;
}
