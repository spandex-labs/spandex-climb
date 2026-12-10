import type { App } from '../../app';
import { SCENERY_LIST } from '../../game/scenery';
import { button, el } from '../dom';
import { levelBadge } from '../levelPanel';

/** Previous and next arrows around the scene's name; the backdrop changes as you flip. */
function scenePicker(app: App): HTMLElement {
  const name = el('strong', {});
  const blurb = el('span', { class: 'status' });
  const index = () => Math.max(0, SCENERY_LIST.findIndex((s) => s.id === app.settings.scenery));
  const show = () => {
    const scene = SCENERY_LIST[index()];
    name.textContent = scene.name;
    blurb.textContent = scene.blurb;
  };
  const step = (by: number) => {
    app.setScenery(SCENERY_LIST[(index() + by + SCENERY_LIST.length) % SCENERY_LIST.length].id);
    show();
  };
  const previous = button('◀', () => step(-1));
  const next = button('▶', () => step(1));
  previous.setAttribute('aria-label', 'Previous scene');
  next.setAttribute('aria-label', 'Next scene');
  show();
  return el(
    'div',
    { class: 'scene-picker' },
    el('div', { class: 'row' }, previous, el('div', { 'aria-live': 'polite' }, name), next),
    blurb,
  );
}

export function titleScreen(app: App): HTMLElement {
  // In this order on screen and for the keyboard.
  return el(
    'div',
    { class: 'menu' },
    button('RIDE', () => {
      if (app.trainerReady) app.go('setup');
      else app.openTrainer('title');
    }, 'primary'),
    // Nothing works without one, so it comes right after RIDE.
    button(app.trainerReady ? `● ${app.trainer!.name} connected` : 'CONNECT TRAINER', () => app.openTrainer('title'), app.trainerReady ? 'linked' : 'connect-now'),
    button('CALENDAR', () => app.go('calendar')),
    button('TRAINING PLANS', () => app.go('plans')),
    button('WORKOUT BUILDER', () => app.go('builder')),
    button('FTP TEST', () => app.go('tests')),
    button('LOCKER ROOM', () => {
      app.lockerTab = 'wear';
      app.go('locker');
    }),
    button('HISTORY', () => app.go('history')),
    button('FITNESS', () => {
      app.fitnessFrom = 'title';
      app.go('fitness');
    }),
    button('SETTINGS', () => app.go('settings')),
    button('ABOUT', () => app.go('about')),
    // Who is riding is a switch rather than a section, so it sits below the menu.
    button(`RIDER: ${app.rider.name}  ·  FTP ${app.rider.ftp} W`, () => app.go('riders'), 'small rider-switch'),
    app.settings.arcade.levels && app.rider.glitter !== null ? levelBadge(app.rider.glitter, () => {
      app.lockerTab = 'level';
      app.go('locker');
    }) : null,
    scenePicker(app),
  );
}
