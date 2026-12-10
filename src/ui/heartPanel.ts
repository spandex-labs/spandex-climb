/** Settings: age, maximum heart rate, zones and the heart-rate protection. */
import type { App } from '../app';
import { estimateMaxHr, LEAD, maxHrOf, zonesOf } from '../workout/heart';
import { button, el } from './dom';

export function heartPanel(app: App): HTMLElement[] {
  const rider = app.rider;
  const root = el('div', { class: 'heart' });
  const draw = () => {
    const field = (label: string, value: number, placeholder: string, min: number, max: number, set: (v: number) => void) => {
      const input = el('input', {
        type: 'number',
        min: String(min),
        max: String(max),
        value: value ? String(value) : '',
        placeholder,
        onchange: () => {
          const v = Math.round(Number(input.value));
          set(input.value === '' || !Number.isFinite(v) ? 0 : Math.min(max, Math.max(min, v)));
          app.persist();
          draw();
        },
      });
      return el('label', { class: 'field' }, label, input);
    };
    const max = maxHrOf(rider);
    const zones = zonesOf(rider);
    const zoneFields = zones
      ? zones.map((top, i) =>
          field(`Zone ${i + 1} up to (bpm)`, top, '', 60, 240, (v) => {
            const next = [...zones];
            next[i] = v || top;
            // Each zone ends above the one before.
            if (next.every((z, j) => z > (next[j - 1] ?? 0))) rider.hrZones = next;
            else app.toast('Each zone has to end higher than the one before');
          }),
        )
      : [];
    const margin = el('input', {
      type: 'number',
      min: '-40',
      max: '15',
      value: String(rider.hrMargin),
      onchange: () => {
        const v = Math.round(Number(margin.value));
        rider.hrMargin = Number.isFinite(v) ? Math.min(15, Math.max(-40, v)) : 0;
        app.persist();
        draw();
      },
    });
    const guard = el('input', {
      type: 'checkbox',
      checked: rider.hrGuard,
      disabled: !max,
      onchange: () => {
        rider.hrGuard = guard.checked;
        app.persist();
        draw();
      },
    });
    const limit = max + rider.hrMargin;
    root.replaceChildren(
      el(
        'div',
        { class: 'form' },
        field('Age (years)', rider.age, 'not given', 10, 110, (v) => (rider.age = v)),
        field('Maximum heart rate (bpm)', rider.maxHr, rider.age ? `about ${estimateMaxHr(rider.age)}` : 'not given', 100, 240, (v) => (rider.maxHr = v)),
      ),
      el('p', { class: 'status' }, 'Without your own figure the maximum is estimated from your age (208 − 0.7 × age). Real maximums often differ from that by 10 beats or more, so enter a measured one, or the limit your doctor gave you.'),
      el('h2', {}, 'Zones'),
      zones
        ? el('div', {}, el('div', { class: 'form' }, ...zoneFields), el('p', { class: 'status' }, `Zone 5 is above ${zones[3]} bpm. ${rider.hrZones ? 'These are your own.' : 'Worked out as 60, 70, 80 and 90 % of your maximum; change any of them.'}`), rider.hrZones ? button('WORK THEM OUT AGAIN', () => {
            rider.hrZones = null;
            app.persist();
            draw();
          }, 'small') : null)
        : el('p', { class: 'status' }, 'Give your age or maximum heart rate to see zones.'),
      el('h2', {}, 'Heart-rate protection'),
      el(
        'div',
        { class: 'form' },
        el('label', { class: 'field' }, 'Protection on', guard),
        el('label', { class: 'field' }, 'Limit: maximum plus (beats, may be negative)', margin),
      ),
      el('p', { class: 'status' }, max ? `Your limit would be ${limit} bpm. From ${limit - LEAD} bpm the power is eased a little at a time. At ${limit} bpm it is cut further and an alarm shows. It comes back slowly once your heart rate has settled.` : 'Needs your age or maximum heart rate.'),
      el('p', { class: 'status' }, 'It works with ERG on or off and needs a heart-rate strap. FTP tests only show the warning. It is not a medical device and cannot promise to keep you safe: if you have a heart condition or are unsure, ask a doctor first, and stop if you feel chest pain, dizziness or unusual breathlessness.'),
    );
  };
  draw();
  return [root];
}
