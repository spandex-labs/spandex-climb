import type { App } from '../../app';
import { setFtp, undoFtp } from '../../storage/settings';
import { dataPanel } from '../dataPanel';
import { intervalsSettings } from '../intervalsPanel';
import { button, el } from '../dom';
import { stravaPanel } from '../stravaPanel';
import { HOSTED } from '../../storage/strava';
import { HOW_LEVELS_WORK } from '../../workout/levels';
import { frame } from './frame';
import { heartPanel } from '../heartPanel';

export type SettingsTab = 'connect' | 'rider' | 'heart' | 'ride' | 'sound' | 'look' | 'data';

export function settingsScreen(app: App): HTMLElement {
  const rider = app.rider;
  type NumberKey = 'ftp' | 'riderKg' | 'bikeKg' | 'difficulty' | 'restingHr' | 'smoothing' | 'cadenceLow' | 'cadenceHigh' | 'hrMargin';
  const number = (label: string, key: NumberKey, min: number, max: number) => {
    const input = el('input', {
      type: 'number',
      min: String(min),
      max: String(max),
      value: String(rider[key]),
      onchange: () => {
        const v = Number(input.value);
        if (input.value !== '' && Number.isFinite(v)) {
          const value = Math.min(max, Math.max(min, v));
          if (key === 'ftp') setFtp(rider, value, 'manual');
          else rider[key] = value;
        }
        input.value = String(rider[key]);
        app.persist();
      },
    });
    return el('label', { class: 'field' }, label, input);
  };
  const auto = el('input', {
    type: 'checkbox',
    checked: rider.autoFtp,
    onchange: () => {
      rider.autoFtp = auto.checked;
      app.persist();
    },
  });
  const calibrationValue = el('span', { class: 'status' }, `${rider.calibration} %`);
  const calibration = el('input', {
    type: 'range',
    min: '50',
    max: '150',
    step: '5',
    value: String(rider.calibration),
    oninput: () => {
      rider.calibration = Number(calibration.value);
      calibrationValue.textContent = `${rider.calibration} %`;
      app.persist();
    },
  });
  const arcade = (label: string, key: keyof typeof app.settings.arcade) => {
    const input = el('input', {
      type: 'checkbox',
      checked: app.settings.arcade[key],
      onchange: () => {
        app.settings.arcade[key] = input.checked;
        app.persist();
      },
    });
    return el('label', { class: 'field' }, label, input);
  };
  const sound = app.settings.sound;
  const own = el('input', { type: 'checkbox', checked: sound.ownMusic, onchange: () => app.setOwnMusic(own.checked) });
  const muted = el('input', {
    type: 'checkbox',
    checked: sound.muted,
    onchange: () => {
      if (muted.checked !== sound.muted) app.toggleMute();
    },
  });
  const slider = (label: string, key: 'musicVolume' | 'effectsVolume', done?: () => void) => {
    const input = el('input', {
      type: 'range',
      min: '0',
      max: '100',
      step: '5',
      value: String(sound[key]),
      oninput: () => {
        sound[key] = Number(input.value);
        app.sound.unlock();
        app.sound.apply();
        app.persist();
      },
      onchange: done,
    });
    return el('label', { class: 'field' }, label, input);
  };
  const change = rider.ftpChange;
  const note = change
    ? el(
        'div',
        { class: 'row' },
        el('span', { class: 'status' }, `FTP ${change.from} → ${change.to} W from ${change.source === 'test' ? 'your FTP test' : `your ${change.source}`} on ${new Date(change.date).toLocaleDateString()}.`),
        button('UNDO', () => {
          undoFtp(rider);
          app.persist();
          app.go('settings');
        }, 'small'),
      )
    : null;
  const toggle = (label: string, key: 'scanlines' | 'debug') => {
    const input = el('input', {
      type: 'checkbox',
      checked: app.settings[key],
      onchange: () => {
        app.settings[key] = input.checked;
        app.persist();
      },
    });
    return el('label', { class: 'field' }, label, input);
  };
  const riderName = el('input', {
    type: 'text',
    value: rider.name,
    maxLength: 24,
    onchange: () => {
      rider.name = riderName.value.trim() || rider.name;
      riderName.value = rider.name;
      app.persist();
    },
  });
  const connection = (title: string, text: string, ...parts: (HTMLElement | null)[]) =>
    el('section', { class: 'connection' }, el('div', { class: 'row' }, el('h2', {}, title), el('span', { class: 'status' }, text)), ...parts);
  const ready = app.trainerReady;

  const PAGES: Record<SettingsTab, [string, () => (HTMLElement | null)[]]> = {
    connect: ['Connect', () => [
      connection('Trainer and sensors', 'Your smart trainer and heart-rate strap.',
        el(
          'div',
          { class: 'row' },
          button(ready ? 'TRAINER AND SENSORS' : 'CONNECT TRAINER', () => app.openTrainer('settings'), ready ? '' : 'primary'),
          el('span', { class: ready ? 'linked' : 'status' }, ready ? `${app.trainer!.name} connected` : 'No trainer connected'),
        )),
      connection('Strava', `Share ${rider.name}'s rides. Optional.`,
        stravaPanel(app, null),
        HOSTED ? null : el('div', { class: 'row' }, button('STRAVA KEYS', () => app.go('welcome'), 'small'))),
      connection('Intervals.icu', `Send ${rider.name}'s rides and workouts. Optional.`, intervalsSettings(app)),
    ]],
    rider: ['Rider', () => [
    el(
      'div',
      { class: 'form' },
      el('label', { class: 'field' }, 'Name (fans paint it on the road)', riderName),
      number('FTP (watts)', 'ftp', 50, 600),
      number('Rider weight (kg)', 'riderKg', 30, 200),
      number('Bike weight (kg)', 'bikeKg', 5, 30),
      number('Slope feel (% of the true gradient)', 'difficulty', 25, 100),
      el('label', { class: 'field' }, 'Adjust FTP from heart rate', auto),
      number('Resting heart rate (bpm)', 'restingHr', 35, 100),
    ),
    note,
    el('p', { class: 'status' }, 'Heart-rate adjustment: once your FTP is six weeks old, steady rides of the last three weeks are compared with those from just after it was set. It needs a heart-rate strap, at least three suitable rides in each period, and moves at most 5 % at a time.'),
    el('p', { class: 'status' }, 'Slope feel only changes how heavy the trainer feels. 100 is the full gradient; speed and times always use it.'),
    el('div', { class: 'row' }, button('SWITCH RIDER', () => app.go('riders'))),
    ]],
    heart: ['Heart rate', () => heartPanel(app)],
    ride: ['Riding', () => [
    el(
      'div',
      { class: 'form' },
      number('ERG: ease into new targets (seconds)', 'smoothing', 3, 10),
      number('ERG: cadence window from (rpm)', 'cadenceLow', 40, 130),
      number('ERG: cadence window to (rpm)', 'cadenceHigh', 45, 140),
      el('label', { class: 'field' }, 'ERG off: resistance', calibration, calibrationValue),
    ),
    el('p', { class: 'status' }, 'ERG is switched on or off before each ride. If riding with ERG off feels too light at the target cadence, raise the resistance; if too heavy, lower it. It is applied from the next change of target.'),
    ]],
    sound: ['Sound', () => [
    el(
      'div',
      { class: 'form' },
      el('label', { class: 'field' }, 'My own music', own),
      slider('Music volume', 'musicVolume'),
      slider('Effects volume', 'effectsVolume', () => app.sound.effect('blip')),
      el('label', { class: 'field' }, 'Mute everything (M)', muted),
    ),
    el('p', { class: 'status' }, "My own music silences the game's soundtrack. Countdown beeps and the other effects stay."),
    ]],
    look: ['Extras', () => [
    el(
      'div',
      { class: 'form' },
      arcade('Badges', 'badges'),
      arcade('Levels', 'levels'),
    ),
      el('p', { class: 'status' }, HOW_LEVELS_WORK),
      el('h2', {}, 'Screen'),
      el('div', { class: 'form' }, toggle('Scanlines (L)', 'scanlines'), toggle('Debug / FPS counter (F3 or `)', 'debug')),
    ]],
    data: ['Data', () => [dataPanel(app)]],
  };

  const tabs = el('div', { class: 'row tabs', role: 'tablist', 'aria-label': 'Settings' });
  const page = el('div', { class: 'settings-page', role: 'tabpanel' });
  const draw = () => {
    tabs.replaceChildren(...(Object.keys(PAGES) as SettingsTab[]).map((id) => {
      const on = app.settingsTab === id;
      const b = button(id === 'rider' ? `Rider: ${rider.name}` : PAGES[id][0], () => {
        app.settingsTab = id;
        draw();
        tabs.querySelector<HTMLElement>('.on')?.focus();
      }, on ? 'on' : '');
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(on));
      return b;
    }));
    page.replaceChildren(...PAGES[app.settingsTab][1]().filter((x): x is HTMLElement => x !== null));
  };
  draw();
  return frame(app, 'SETTINGS', 'title', tabs, page);
}
