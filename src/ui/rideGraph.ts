/** A ride second by second: point at it to read it, drag across it to look closer. */
import { drawText } from '../game/font';
import { line, makeSprite, rect } from '../game/pixel';
import { part } from '../workout/analysis';
import { downsample, formatTime, mean, ZONES, zoneIndex } from '../workout/metrics';
import type { Ride, Sample } from '../workout/types';
import { button, el } from './dom';

const W = 520;
const H = 150;
const LEFT = 26;
const FOOT = 12;

type Series = 'heart' | 'cadence' | 'target';
const SERIES: { id: Series; name: string; color: string; of: (s: Sample) => number | null }[] = [
  { id: 'target', name: 'Target', color: '#ffffff', of: (s) => s.target },
  { id: 'heart', name: 'Heart', color: '#ff5d8f', of: (s) => s.heartRate || null },
  { id: 'cadence', name: 'Cadence', color: '#b794ff', of: (s) => s.cadence || null },
];

export function rideGraph(ride: Pick<Ride, 'samples' | 'ftp'>): { node: HTMLElement; show: (from: number, to: number) => void } {
  const { samples, ftp } = ride;
  let [from, to] = [0, samples.length];
  const on = new Set<Series>(['target', 'heart']);
  const readout = el('p', { class: 'status graph-readout' });
  const stats = el('p', { class: 'live graph-readout' });
  const holder = el('div', { class: 'graph-holder' });
  const cursor = el('i', { class: 'graph-cursor', hidden: true });
  const picked = el('i', { class: 'graph-picked', hidden: true });
  const back = button('SHOW ALL', () => show(0, samples.length), 'small');

  const hint = 'Point to read a moment. Drag across to look closer.';
  const describe = () => {
    const p = part(samples.slice(from, to), ftp);
    stats.textContent = [
      formatTime(p.seconds), `${Math.round(p.power)} W avg`, `${Math.round(p.weighted)} W weighted`, `${p.peak} W max`,
      p.heart ? `${Math.round(p.heart)} bpm` : '', p.cadence ? `${Math.round(p.cadence)} rpm` : '', `${(p.metres / 1000).toFixed(2)} km`, `${Math.round(p.kilojoules)} kJ`,
    ].filter(Boolean).join('  ·  ');
  };

  const draw = () => {
    const view = samples.slice(from, to);
    const canvas = makeSprite(W, H + FOOT, (ctx) => {
      rect(ctx, 0, 0, W, H + FOOT, '#1b0f3d');
      if (!view.length) return;
      const peak = view.reduce((m, s) => Math.max(m, s.power, s.target ?? 0, on.has('heart') ? (s.heartRate ?? 0) : 0), ftp);
      const top = Math.ceil((peak * 1.08) / 100) * 100;
      const y = (v: number) => Math.round(H - (v / top) * (H - 4));
      const grid = top > 700 ? 200 : 100;
      for (let v = grid; v < top; v += grid) {
        rect(ctx, LEFT, y(v), W - LEFT, 1, '#35236b');
        drawText(ctx, String(v), LEFT - 3, y(v) - 3, { align: 'right', color: '#b6a4e0', shadow: null });
      }
      const groups = downsample(view, W - LEFT);
      const wide = (W - LEFT) / groups.length;
      groups.forEach((g, i) => {
        const watts = mean(g.map((s) => s.power));
        rect(ctx, LEFT + i * wide, y(watts), Math.ceil(wide), H - y(watts), ZONES[zoneIndex(watts / ftp)].color);
      });
      for (const series of SERIES) {
        if (!on.has(series.id)) continue;
        let last: [number, number] | null = null;
        groups.forEach((g, i) => {
          const values = g.map(series.of).filter((v): v is number => v !== null);
          if (!values.length) return (last = null);
          const point: [number, number] = [LEFT + (i + 0.5) * wide, y(mean(values))];
          if (last) line(ctx, last, point, 1, series.color);
          return (last = point);
        });
      }
      for (let x = LEFT; x < W; x += 6) rect(ctx, x, y(ftp), 3, 1, '#ffe14d');
      drawText(ctx, formatTime(from), LEFT, H + 3);
      drawText(ctx, formatTime(to), W - 2, H + 3, { align: 'right' });
    });
    canvas.className = 'chart';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Power over the ride');
    holder.replaceChildren(canvas, cursor, picked);
    cursor.hidden = picked.hidden = true;
    back.hidden = from === 0 && to === samples.length;
    readout.textContent = hint;
    describe();
  };

  function show(a: number, b: number): void {
    from = Math.max(0, Math.min(a, b));
    to = Math.min(samples.length, Math.max(a, b));
    draw();
  }

  /** Second of the ride under the pointer. */
  const at = (e: PointerEvent) => {
    const box = holder.getBoundingClientRect();
    const share = ((e.clientX - box.left) / box.width * W - LEFT) / (W - LEFT);
    return Math.max(from, Math.min(to - 1, Math.floor(from + share * (to - from))));
  };
  const percent = (second: number) => ((LEFT + ((second - from) / Math.max(1, to - from)) * (W - LEFT)) / W) * 100;
  let start: number | null = null;
  holder.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !samples.length) return;
    e.preventDefault();
    start = at(e);
    holder.setPointerCapture(e.pointerId);
  });
  holder.addEventListener('pointermove', (e) => {
    if (!samples.length) return;
    const i = at(e);
    const s = samples[i];
    cursor.hidden = false;
    cursor.style.left = `${percent(i)}%`;
    readout.textContent = [
      formatTime(i), `${s.power} W`, `${Math.round((s.power / ftp) * 100)} % FTP`, s.target === null ? '' : `target ${s.target} W`,
      s.heartRate ? `${s.heartRate} bpm` : '', s.cadence ? `${s.cadence} rpm` : '', `${(s.speed * 3.6).toFixed(1)} km/h`,
    ].filter(Boolean).join('  ·  ');
    if (start === null) return;
    picked.hidden = false;
    const [a, b] = [Math.min(start, i), Math.max(start, i)];
    picked.style.left = `${percent(a)}%`;
    picked.style.width = `${percent(b) - percent(a)}%`;
  });
  holder.addEventListener('pointerup', (e) => {
    if (start === null) return;
    const [a, b] = [start, at(e)];
    start = null;
    if (Math.abs(b - a) >= 10) show(a, b + (b > a ? 1 : 0));
    else picked.hidden = true;
  });
  holder.addEventListener('pointercancel', () => (start = null));
  holder.addEventListener('pointerleave', () => {
    cursor.hidden = true;
    readout.textContent = hint;
  });

  const toggles = SERIES.filter((s) => samples.some((x) => s.of(x) !== null)).map((s) => {
    const b = button(s.name, () => {
      if (on.has(s.id)) on.delete(s.id);
      else on.add(s.id);
      paint();
      draw();
    }, 'small');
    const paint = () => {
      b.classList.toggle('on', on.has(s.id));
      b.setAttribute('aria-pressed', String(on.has(s.id)));
    };
    b.style.borderColor = s.color;
    paint();
    return b;
  });
  const node = el('div', { class: 'ride-graph' }, el('div', { class: 'row' }, ...toggles, el('span', { class: 'status' }, 'Dashed: FTP'), back), holder, readout, stats);
  draw();
  return { node, show };
}
