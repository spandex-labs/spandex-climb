/** Settings: export everything to a file, or bring such a file in. */
import type { App } from '../app';
import { collectBackup, describeBackup, parseBackup, restoreBackup, type Backup } from '../storage/backup';
import { download } from '../storage/download';
import { dateKey } from '../workout/calendar';
import { button, el } from './dom';

export function dataPanel(app: App): HTMLElement {
  const panel = el('div', { class: 'data-panel' });
  const status = el('p', { class: 'status' }, 'Rides, workouts, riders, plans, calendar and ghosts in one file. Strava sign-in is not included.');

  const save = async () => {
    try {
      const backup = await collectBackup();
      download(`spandex-climb-backup-${dateKey(new Date())}.json`, JSON.stringify(backup), 'application/json');
      status.textContent = describeBackup(backup);
    } catch {
      app.toast('The data could not be read');
    }
  };

  const confirm = (backup: Backup) => {
    const yes = button('IMPORT', async () => {
      yes.disabled = true;
      status.textContent = 'Importing...';
      try {
        await restoreBackup(backup);
        location.reload();
      } catch (e) {
        app.toast(e instanceof Error ? e.message : 'The import failed');
        show();
      }
    }, 'primary');
    status.textContent = `${describeBackup(backup)} Riders, rides and workouts also found here are replaced by the file's. Nothing is deleted.`;
    row.replaceChildren(yes, button('CANCEL', () => show()));
    yes.focus();
  };

  const input = el('input', {
    type: 'file',
    accept: '.json,application/json',
    hidden: true,
    onchange: async () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      try {
        confirm(parseBackup(await file.text()));
      } catch (e) {
        status.textContent = e instanceof Error ? e.message : 'That file could not be read.';
      }
    },
  });

  const row = el('div', { class: 'row' });
  const show = () => row.replaceChildren(button('EXPORT ALL DATA', () => void save()), button('IMPORT DATA', () => input.click()));
  show();
  panel.append(row, status, input);
  return panel;
}
