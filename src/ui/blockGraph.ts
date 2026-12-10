/** The builder's graph: each block is a bordered shape you can drag, stretch and raise. */
import { moveTo, nudgeLength, nudgePower, setRepeatPower, snapDuration, snapPower } from '../workout/builder';
import { formatTime, ZONES, zoneIndex } from '../workout/metrics';
import { blockDuration, buildTimeline, repeatPower } from '../workout/segments';
import type { Block } from '../workout/types';

const SVG = 'http://www.w3.org/2000/svg';
const TOP = 26;
const BOTTOM = 18;

function s(tag: string, attributes: Record<string, string | number>, text = ''): SVGElement {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  if (text) node.textContent = text;
  return node;
}

export interface GraphHooks {
  blocks: () => Block[];
  ftp: number;
  selected: () => number;
  select: (index: number) => void;
  /** Something about the workout changed (during a drag as well). */
  changed: () => void;
  /** Blocks were added, removed or reordered. */
  reordered: () => void;
  remove: (index: number) => void;
}

type Handle = 'body' | 'power' | 'from' | 'to' | 'on' | 'off' | 'length';

export function blockGraph(hooks: GraphHooks): { node: HTMLElement; draw: () => void } {
  const node = document.createElement('div');
  node.className = 'editor';
  const svg = s('svg', {
    tabindex: 0,
    role: 'application',
    'aria-label': 'Workout graph. Left and right choose a block, up and down change power, shift and left or right change length.',
  }) as SVGSVGElement;
  node.append(svg);

  /** Scales are held still while dragging, so the shape follows the pointer. */
  let frozen: { perSecond: number; top: number } | null = null;
  let insert: number | null = null;

  const layout = () => {
    const width = Math.max(200, node.clientWidth);
    const height = Math.max(160, node.clientHeight);
    const blocks = hooks.blocks();
    const total = blocks.reduce((sum, b) => sum + blockDuration(b), 0);
    let peak = 1.35;
    for (const b of blocks) {
      if (b.type === 'steady') peak = Math.max(peak, b.power);
      else if (b.type === 'intervals') peak = Math.max(peak, ...buildTimeline({ blocks: [b] }).segments.map((g) => g.from ?? 0));
      else if (b.type !== 'freeride') peak = Math.max(peak, b.from, b.to);
    }
    // Some room on the right to stretch the last block into.
    const perSecond = frozen?.perSecond ?? width / Math.max(600, total * 1.08);
    const top = frozen?.top ?? peak * 1.1;
    const base = height - BOTTOM;
    const y = (fraction: number) => base - (fraction / top) * (base - TOP);
    let x = 0;
    const columns = blocks.map((b) => {
      const w = blockDuration(b) * perSecond;
      const column = { x, w };
      x += w;
      return column;
    });
    return { width, height, base, y, top, perSecond, columns, total };
  };

  const draw = () => {
    const l = layout();
    const blocks = hooks.blocks();
    const chosen = hooks.selected();
    svg.setAttribute('width', String(l.width));
    svg.setAttribute('height', String(l.height));
    svg.replaceChildren();
    const add = (tag: string, attributes: Record<string, string | number>, text = '') => {
      const shape = s(tag, attributes, text);
      svg.append(shape);
      return shape;
    };

    // Power grid, with FTP picked out.
    for (let percent = 25; percent <= l.top * 100; percent += 25) {
      const y = l.y(percent / 100);
      const ftp = percent === 100;
      add('line', { x1: 0, x2: l.width, y1: y, y2: y, class: ftp ? 'grid ftp' : 'grid' });
      add('text', { x: l.width - 4, y: y - 3, class: 'axis', 'text-anchor': 'end' }, ftp ? `FTP ${hooks.ftp} W` : `${percent}%`);
    }

    blocks.forEach((b, i) => {
      const { x, w } = l.columns[i];
      const left = x + 1.5;
      const right = x + Math.max(3, w - 1.5);
      const wide = right - left;
      const data = (handle: Handle) => ({ 'data-i': i, 'data-handle': handle });
      add('rect', { x: left, y: 2, width: wide, height: l.base - 2, class: i === chosen ? 'column on' : 'column', ...data('body') });
      const shape = (points: [number, number][], fraction: number | null) =>
        add('polygon', {
          points: points.map((p) => p.join(',')).join(' '),
          fill: fraction === null ? '#6a5a9e' : ZONES[zoneIndex(fraction)].color,
          class: i === chosen ? 'shape on' : 'shape',
          ...data('body'),
        });
      const bar = (x0: number, x1: number, fraction: number) =>
        shape([[x0, l.base], [x0, l.y(fraction)], [x1, l.y(fraction)], [x1, l.base]], fraction);
      /** A thick invisible line over an edge, plus a small visible grip. */
      const grip = (handle: Handle, x1: number, y1: number, x2: number, y2: number, cursor: string, k = 0) => {
        const size = handle === 'on' || handle === 'off' ? Math.max(3, Math.min(10, x2 - x1 - 2)) : 10;
        const shared = { style: `cursor:${cursor}`, 'data-k': k, ...data(handle) };
        add('line', { x1, y1, x2, y2, class: 'hit', ...shared });
        add('rect', { x: (x1 + x2) / 2 - size / 2, y: (y1 + y2) / 2 - 3, width: size, height: 6, class: 'grip', ...shared });
      };

      let peakY = l.y(0.5);
      if (b.type === 'steady') {
        bar(left, right, b.power);
        peakY = l.y(b.power);
        grip('power', left, peakY, right, peakY, 'ns-resize');
      } else if (b.type === 'freeride') {
        shape([[left, l.base], [left, peakY], [right, peakY], [right, l.base]], null);
      } else if (b.type === 'intervals') {
        const on = b.onDuration * l.perSecond;
        const period = (b.onDuration + b.offDuration) * l.perSecond;
        const hills = Array.from({ length: b.repeat }, (_, k) => [
          { part: 'on' as const, k, x0: x + k * period + 1, x1: x + k * period + on, power: repeatPower(b, 'on', k) },
          { part: 'off' as const, k, x0: x + k * period + on, x1: x + (k + 1) * period - 1, power: repeatPower(b, 'off', k) },
        ]).flat().filter((h) => h.x1 > h.x0);
        for (const h of hills) bar(h.x0, h.x1, h.power);
        peakY = l.y(Math.max(0, ...hills.map((h) => h.power)));
        // Every hill and every valley can be dragged by itself.
        for (const h of hills) grip(h.part, h.x0, l.y(h.power), h.x1, l.y(h.power), 'ns-resize', h.k);
      } else {
        shape([[left, l.base], [left, l.y(b.from)], [right, l.y(b.to)], [right, l.base]], (b.from + b.to) / 2);
        peakY = l.y(Math.max(b.from, b.to));
        add('line', { x1: left, y1: l.y(b.from), x2: right, y2: l.y(b.to), class: 'hit', style: 'cursor:ns-resize', ...data('power') });
        for (const [handle, cx, f] of [['from', left + 5, b.from], ['to', right - 5, b.to]] as const) {
          add('circle', { cx, cy: l.y(f), r: 6, class: 'grip', style: 'cursor:ns-resize', ...data(handle) });
        }
      }
      // Right edge: stretch the block (or add repeats).
      grip('length', right, Math.min(peakY + 8, l.base - 14), right, l.base, 'ew-resize');

      if (wide > 34) {
        const label =
          b.type === 'steady' ? `${Math.round(b.power * 100)}%`
          : b.type === 'intervals' ? `${b.repeat} x`
          : b.type === 'freeride' ? 'FREE'
          : `${Math.round(b.from * 100)}-${Math.round(b.to * 100)}%`;
        add('text', { x: left + wide / 2, y: 15, class: i === chosen ? 'label on' : 'label', 'text-anchor': 'middle' }, label);
      }
      if (wide > 40) add('text', { x: left + wide / 2, y: l.height - 5, class: 'axis', 'text-anchor': 'middle' }, formatTime(blockDuration(b)));
    });

    if (insert !== null) {
      const x = insert < blocks.length ? l.columns[insert].x : l.columns.reduce((sum, c) => sum + c.w, 0);
      add('rect', { x: Math.max(0, x - 2), y: 0, width: 4, height: l.base, class: 'insert' });
    }
    if (!blocks.length) add('text', { x: l.width / 2, y: l.height / 2, class: 'label', 'text-anchor': 'middle' }, 'Add a block below');
  };

  svg.addEventListener('pointerdown', (event) => {
    const e = event as PointerEvent;
    const target = e.target as SVGElement;
    const i = Number(target.getAttribute('data-i') ?? -1);
    if (e.button !== 0) return;
    e.preventDefault();
    svg.focus({ preventScroll: true });
    if (i < 0) {
      hooks.select(-1);
      return;
    }
    const handle = target.getAttribute('data-handle') as Handle;
    const k = Number(target.getAttribute('data-k') ?? 0);
    const blocks = hooks.blocks();
    const b = blocks[i];
    hooks.select(i);
    const l = layout();
    frozen = { perSecond: l.perSecond, top: l.top };
    const box = svg.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const original = structuredClone(b);
    let moved = false;

    const move = (m: PointerEvent) => {
      if (!moved && Math.hypot(m.clientX - startX, m.clientY - startY) < 4) return;
      moved = true;
      const px = m.clientX - box.left;
      const fraction = snapPower(((l.base - (m.clientY - box.top)) / (l.base - TOP)) * l.top);
      if (handle === 'body') {
        insert = l.columns.filter((c) => px > c.x + c.w / 2).length;
        draw();
        return;
      }
      if (handle === 'length') {
        const seconds = (px - l.columns[i].x) / l.perSecond;
        if (b.type === 'intervals') b.repeat = Math.max(1, Math.min(100, Math.round(seconds / (b.onDuration + b.offDuration))));
        else b.duration = snapDuration(seconds);
      } else if (b.type === 'steady') b.power = fraction;
      else if (b.type === 'intervals') {
        // With Shift, all of them move together.
        if (handle === 'on' || handle === 'off') setRepeatPower(b, handle, m.shiftKey ? 'all' : k, fraction);
      } else if (b.type !== 'freeride' && original.type !== 'freeride' && 'from' in original) {
        if (handle === 'from') b.from = fraction;
        else if (handle === 'to') b.to = fraction;
        else {
          // Dragging the slope itself lifts both ends together.
          const delta = ((startY - m.clientY) / (l.base - TOP)) * l.top;
          b.from = snapPower(original.from + delta);
          b.to = snapPower(original.to + delta);
        }
      }
      hooks.changed();
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      frozen = null;
      if (insert !== null) {
        // Taking the block out first shifts later positions down by one.
        const to = insert > i ? insert - 1 : insert;
        insert = null;
        if (to !== i) {
          moveTo(blocks, i, to);
          hooks.select(to);
          hooks.reordered();
          return;
        }
      }
      if (moved) hooks.reordered();
      else draw();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  });

  svg.addEventListener('keydown', (event) => {
    const e = event as KeyboardEvent;
    if (e.metaKey || e.ctrlKey) return;
    const blocks = hooks.blocks();
    let i = hooks.selected();
    const horizontal = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    const vertical = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    if (!horizontal && !vertical && e.key !== 'Delete' && e.key !== 'Backspace' && e.key.toLowerCase() !== 'd') return;
    e.preventDefault();
    if (!blocks.length) return;
    if (i < 0) {
      hooks.select(0);
      return;
    }
    if (horizontal && e.altKey) {
      const to = Math.max(0, Math.min(blocks.length - 1, i + horizontal));
      moveTo(blocks, i, to);
      hooks.select(to);
      hooks.reordered();
    } else if (horizontal && e.shiftKey) {
      nudgeLength(blocks[i], horizontal as -1 | 1);
      hooks.reordered();
    } else if (horizontal) {
      i = Math.max(0, Math.min(blocks.length - 1, i + horizontal));
      hooks.select(i);
    } else if (vertical) {
      nudgePower(blocks[i], vertical * (e.shiftKey ? 5 : 1));
      hooks.reordered();
    } else if (e.key.toLowerCase() === 'd') {
      blocks.splice(i + 1, 0, structuredClone(blocks[i]));
      hooks.select(i + 1);
      hooks.reordered();
    } else hooks.remove(i);
  });

  new ResizeObserver(draw).observe(node);
  return { node, draw };
}
