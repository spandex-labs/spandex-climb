/** The rider's own Strava keys: on the desktop app's first start, and later from SETTINGS. */
import type { App } from '../../app';
import { keyStore } from '../../storage/stravaKeys';
import { button, el } from '../dom';
import { frame } from './frame';

export function welcomeScreen(app: App): HTMLElement {
  const id = el('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', spellcheck: false, 'aria-label': 'Client ID' });
  const secret = el('input', { type: 'password', autocomplete: 'off', spellcheck: false, 'aria-label': 'Client secret' });
  const status = el('p', { class: 'status' }, '');
  void keyStore().strava().then((now) => {
    if (!now?.configured) return;
    id.value = now.clientId;
    status.textContent = 'Keys are saved. Enter both again to replace them.';
  });

  const save = async () => {
    const problem = await keyStore().saveStrava(id.value, secret.value);
    secret.value = '';
    if (problem) {
      status.textContent = problem;
      return;
    }
    app.toast('Strava keys saved. Connect Strava under SETTINGS.');
    app.go('title');
  };

  const view = frame(
    app,
    'STRAVA',
    'title',
    el('p', {}, 'To upload rides, Spandex Climb needs the keys of your own Strava API application. You can skip this and add them later.'),
    el('p', { class: 'status' }, '1. Open your API page and create your own application. There is no extra fee, but Strava requires a subscription.'),
    el('p', { class: 'status' }, '2. Name: Spandex Climb. Category: any. Website: http://localhost'),
    el('p', { class: 'status' }, '3. Set "Authorization Callback Domain" to: localhost (no http, no port)'),
    el('p', { class: 'status' }, '4. Accept the agreement, then copy the Client ID and Client Secret here. They stay on this computer.'),
    el('p', { class: 'status' }, '5. After SAVE: SETTINGS → CONNECT → CONNECT STRAVA, and leave the upload box ticked.'),
    el('div', { class: 'row' }, el('a', { class: 'button', href: 'https://www.strava.com/settings/api', target: '_blank', rel: 'noopener' }, 'OPEN MY API PAGE')),
    el('div', { class: 'form' }, el('label', { class: 'field' }, 'Client ID', id), el('label', { class: 'field' }, 'Client secret', secret)),
    status,
    el('div', { class: 'row' }, button('SAVE', () => void save(), 'primary'), button('NOT NOW', () => app.go('title'))),
  );
  view.classList.add('compact');
  return view;
}
