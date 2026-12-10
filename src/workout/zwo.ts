/** Reading and writing .zwo .zwo workout files. */
import { splitIntervals } from './segments';
import type { Block, TextEvent, Workout } from './types';

export class ZwoError extends Error {}

export interface ZwoResult {
  workout: Workout;
  warnings: string[];
}

const MAX_SECONDS = 24 * 3600;
const MAX_REPEAT = 200;

/** Attribute lookup that ignores case (files in the wild are inconsistent). */
function attr(el: Element, name: string): string | null {
  const wanted = name.toLowerCase();
  for (const a of Array.from(el.attributes)) {
    if (a.name.toLowerCase() === wanted) return a.value;
  }
  return null;
}

function num(el: Element, ...names: string[]): number | null {
  for (const n of names) {
    const raw = attr(el, n);
    if (raw !== null && raw.trim() !== '' && Number.isFinite(Number(raw))) return Number(raw);
  }
  return null;
}

function seconds(el: Element, name: string): number {
  const v = num(el, name);
  if (v === null || v <= 0 || v > MAX_SECONDS) {
    throw new ZwoError(`<${el.tagName}> needs a ${name} between 1 s and 24 h`);
  }
  return Math.round(v);
}

function power(el: Element, ...names: string[]): number {
  const v = num(el, ...names);
  if (v === null || v < 0 || v > 5) {
    throw new ZwoError(`<${el.tagName}> needs ${names[0]} as a fraction of FTP (0 to 5)`);
  }
  return v;
}

function textEvents(el: Element): TextEvent[] {
  const out: TextEvent[] = [];
  for (const child of Array.from(el.children)) {
    if (child.tagName.toLowerCase() !== 'textevent') continue;
    const message = attr(child, 'message');
    if (!message) continue;
    const duration = num(child, 'duration');
    out.push({ offset: num(child, 'timeoffset') ?? 0, message, ...(duration ? { duration } : {}) });
  }
  return out;
}

function parseBlock(el: Element, warnings: string[]): Block | null {
  const tag = el.tagName.toLowerCase();
  const events = textEvents(el);
  const cadence = num(el, 'Cadence');
  const extra = {
    ...(events.length ? { textEvents: events } : {}),
    ...(cadence ? { cadence } : {}),
  };
  switch (tag) {
    case 'warmup':
    case 'cooldown':
    case 'ramp':
      // PowerLow is always the START and PowerHigh the END, cooldowns included.
      return {
        type: tag,
        duration: seconds(el, 'Duration'),
        from: power(el, 'PowerLow', 'Power'),
        to: power(el, 'PowerHigh', 'Power'),
        ...extra,
      };
    case 'steadystate':
      return { type: 'steady', duration: seconds(el, 'Duration'), power: power(el, 'Power', 'PowerLow'), ...extra };
    case 'intervalst': {
      const repeat = Math.round(num(el, 'Repeat') ?? 1);
      if (repeat < 1 || repeat > MAX_REPEAT) throw new ZwoError(`<IntervalsT> Repeat must be 1 to ${MAX_REPEAT}`);
      const resting = num(el, 'CadenceResting');
      return {
        type: 'intervals',
        repeat,
        onDuration: seconds(el, 'OnDuration'),
        offDuration: seconds(el, 'OffDuration'),
        onPower: power(el, 'OnPower', 'PowerOnLow'),
        offPower: power(el, 'OffPower', 'PowerOffLow'),
        ...(resting ? { cadenceResting: resting } : {}),
        ...extra,
      };
    }
    case 'freeride':
      return { type: 'freeride', duration: seconds(el, 'Duration'), ...extra };
    case 'maxeffort':
      warnings.push('MaxEffort is ridden as free ride');
      return { type: 'freeride', duration: seconds(el, 'Duration'), ...extra };
    case 'textevent':
      return null;
    default:
      warnings.push(`Unsupported element <${el.tagName}> was skipped`);
      return null;
  }
}

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function parseZwo(xml: string): ZwoResult {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new ZwoError('The file is not valid XML');
  const root = doc.documentElement;
  if (root.tagName.toLowerCase() !== 'workout_file') throw new ZwoError('Not a .zwo file (no <workout_file>)');

  const child = (name: string) =>
    Array.from(root.children).find((c) => c.tagName.toLowerCase() === name) ?? null;
  const body = child('workout');
  if (!body) throw new ZwoError('The file has no <workout> section');

  const warnings: string[] = [];
  const blocks: Block[] = [];
  for (const el of Array.from(body.children)) {
    const block = parseBlock(el, warnings);
    if (block) blocks.push(block);
  }
  if (!blocks.length) throw new ZwoError('The workout has no usable blocks');

  return {
    warnings,
    workout: {
      id: newId(),
      name: child('name')?.textContent?.trim() || 'Imported workout',
      description: child('description')?.textContent?.trim() ?? '',
      blocks,
    },
  };
}

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const round = (n: number) => Number(n.toFixed(4));

function element(tag: string, attrs: Record<string, number | undefined>, events: TextEvent[] = []): string {
  const a = Object.entries(attrs)
    .filter((e): e is [string, number] => e[1] !== undefined)
    .map(([k, v]) => ` ${k}="${round(v)}"`)
    .join('');
  if (!events.length) return `        <${tag}${a}/>`;
  const inner = events
    .map(
      (e) =>
        `            <textevent timeoffset="${round(e.offset)}" message="${escapeXml(e.message)}"` +
        `${e.duration ? ` duration="${round(e.duration)}"` : ''}/>`,
    )
    .join('\n');
  return `        <${tag}${a}>\n${inner}\n        </${tag}>`;
}

export function writeZwo(w: Workout): string {
  // The file format has no repeats that differ, so those are written out one by one.
  const blocks = w.blocks.flatMap((b) => (b.type === 'intervals' && (b.onPowers || b.offPowers) ? splitIntervals(b) : [b]));
  const lines = blocks.map((b) => {
    switch (b.type) {
      case 'steady':
        return element('SteadyState', { Duration: b.duration, Power: b.power, Cadence: b.cadence }, b.textEvents);
      case 'freeride':
        return element('FreeRide', { Duration: b.duration, Cadence: b.cadence }, b.textEvents);
      case 'intervals':
        return element(
          'IntervalsT',
          {
            Repeat: b.repeat,
            OnDuration: b.onDuration,
            OffDuration: b.offDuration,
            OnPower: b.onPower,
            OffPower: b.offPower,
            Cadence: b.cadence,
            CadenceResting: b.cadenceResting,
          },
          b.textEvents,
        );
      default: {
        const tag = { warmup: 'Warmup', cooldown: 'Cooldown', ramp: 'Ramp' }[b.type];
        return element(tag, { Duration: b.duration, PowerLow: b.from, PowerHigh: b.to, Cadence: b.cadence }, b.textEvents);
      }
    }
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<workout_file>
    <author>SPANDEX CLIMB</author>
    <name>${escapeXml(w.name)}</name>
    <description>${escapeXml(w.description)}</description>
    <sportType>bike</sportType>
    <workout>
${lines.join('\n')}
    </workout>
</workout_file>
`;
}
