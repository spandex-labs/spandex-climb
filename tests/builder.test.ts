// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { blankWorkout, defaultBlock, moveBlock, nudgePower, parseDuration, setRepeatPower } from '../src/workout/builder';
import { buildTimeline } from '../src/workout/segments';
import type { Block } from '../src/workout/types';
import { parseZwo, writeZwo } from '../src/workout/zwo';

describe('builder helpers', () => {
  it.each([
    ['5:00', 300],
    ['0:30', 30],
    ['1:30:00', 5400],
    ['10', 600],
    ['1.5', 90],
  ])('parses %s', (text, seconds) => {
    expect(parseDuration(text)).toBe(seconds);
  });

  it.each(['', 'abc', '-1', '0', '1:2:3:4'])('rejects "%s"', (text) => {
    expect(parseDuration(text)).toBeNull();
  });

  it('reorders blocks and ignores moves past the ends', () => {
    const blocks = [defaultBlock('warmup'), defaultBlock('steady')];
    moveBlock(blocks, 0, -1);
    moveBlock(blocks, 0, 1);
    expect(blocks.map((b) => b.type)).toEqual(['steady', 'warmup']);
  });
});

describe('single hills and valleys', () => {
  const block = (): Extract<Block, { type: 'intervals' }> => ({ type: 'intervals', repeat: 3, onDuration: 60, offDuration: 30, onPower: 1.1, offPower: 0.5 });
  const powers = (b: Block) => buildTimeline({ blocks: [b] }).segments.map((s) => s.from);

  it('change by themselves, and all together', () => {
    const b = block();
    setRepeatPower(b, 'on', 1, 1.3);
    setRepeatPower(b, 'off', 2, 0.4);
    expect(powers(b)).toEqual([1.1, 0.5, 1.3, 0.5, 1.1, 0.4]);
    nudgePower(b, 10);
    expect(powers(b).map((p) => Math.round(p! * 100))).toEqual([120, 50, 140, 50, 120, 40]);
    setRepeatPower(b, 'on', 'all', 1);
    expect(powers(b)).toEqual([1, 0.5, 1, 0.5, 1, 0.4]);
    // Back on the same power as the others, nothing is left over.
    setRepeatPower(b, 'off', 2, 0.5);
    expect(b).toEqual({ ...block(), onPower: 1 });
  });

  it('keep to the repeats there are', () => {
    const b = block();
    setRepeatPower(b, 'on', 2, 1.5);
    b.repeat = 2;
    expect(powers(b)).toEqual([1.1, 0.5, 1.1, 0.5]);
    b.repeat = 4;
    expect(powers(b)).toEqual([1.1, 0.5, 1.1, 0.5, 1.5, 0.5, 1.1, 0.5]);
  });

  it('survive export and import', () => {
    const b = { ...block(), cadence: 95, textEvents: [{ offset: 5, message: 'Go' }] };
    setRepeatPower(b, 'on', 1, 1.3);
    const w = { id: 'x', name: 'X', description: '', blocks: [b] };
    const back = parseZwo(writeZwo(w)).workout;
    expect(powers({ ...b })).toEqual(buildTimeline(back).segments.map((s) => s.from));
    expect(buildTimeline(back).total).toBe(270);
    expect(buildTimeline(back).messages).toHaveLength(1);
    // Plain repeats stay one block.
    expect(parseZwo(writeZwo({ ...w, blocks: [block()] })).workout.blocks).toEqual([block()]);
  });

  it('start from nothing in a blank workout', () => {
    expect(blankWorkout().blocks).toEqual([]);
  });
});
