import { disconnectIntervals } from '../../storage/intervals';
import type { App } from '../../app';
import { addRider } from '../../storage/settings';
import { button, el } from '../dom';
import { frame } from './frame';

export function ridersScreen(app: App): HTMLElement {
  const rows = app.settings.riders.map((rider) => {
    const current = rider.id === app.rider.id;
    const name = el('input', {
      class: 'grow',
      type: 'text',
      value: rider.name,
      maxLength: 24,
      'aria-label': 'Rider name',
      onchange: () => {
        rider.name = name.value.trim() || rider.name;
        name.value = rider.name;
        app.persist();
      },
    });
    let armed = false;
    const remove = button('REMOVE', () => {
      if (!armed) {
        armed = true;
        remove.textContent = 'SURE?';
        return;
      }
      disconnectIntervals(rider.id);
      app.settings.riders = app.settings.riders.filter((r) => r !== rider);
      app.setRider(app.rider.id);
      app.go('riders');
    }, 'small');
    remove.hidden = app.settings.riders.length < 2;
    const ride = button(current ? 'RIDING' : 'SELECT', () => {
      app.setRider(rider.id);
      app.go('riders');
    }, current ? 'small on' : 'small');
    return el('div', { class: 'block' }, ride, name, el('span', { class: 'status' }, `FTP ${rider.ftp} W · ${rider.riderKg} kg`), remove);
  });

  const fresh = el('input', { class: 'grow', type: 'text', placeholder: 'Name of the new rider', maxLength: 24, 'aria-label': 'New rider name' });
  const add = () => {
    if (!fresh.value.trim()) {
      fresh.focus();
      return;
    }
    app.setRider(addRider(app.settings, fresh.value).id);
    app.persist();
    // FTP and weight matter for targets and speed, so ask straight away.
    app.settingsTab = 'rider';
    app.go('settings');
  };
  fresh.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') add();
  });

  return frame(
    app,
    'RIDERS',
    'title',
    el('p', {}, 'Each rider has their own FTP, weight, history, climb records, training plan and Strava account.'),
    el('div', { class: 'blocks' }, ...rows),
    el('div', { class: 'row' }, fresh, button('ADD RIDER', add, 'primary')),
  );
}
