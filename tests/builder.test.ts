import { describe, expect, it } from 'vitest';
import { defaultBlock, moveBlock, parseDuration } from '../src/workout/builder';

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
