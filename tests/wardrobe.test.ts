import { describe, expect, it } from 'vitest';
import { Dancer, MOVES } from '../src/game/dancer';
import { BARE, completed, ITEMS, lookOf, lookWith, owned, parseWardrobe, PRIZES, SLOTS, surprise, winItem, wornItem, type Wardrobe } from '../src/game/wardrobe';
import { parseSettings } from '../src/storage/settings';

const empty = (): Wardrobe => ({ won: [], worn: {} });

describe('locker room', () => {
  it('has something to wear in every slot from the start, but puts nothing on unasked', () => {
    for (const slot of SLOTS) expect(owned(empty(), slot, false).length).toBeGreaterThan(0);
    expect(wornItem(empty(), 'glasses', false)).toBe(BARE.glasses);
    expect(lookWith(empty(), { glasses: ITEMS.glasses[5].id }).glasses).toBe(ITEMS.glasses[5].look);
  });

  it('wins one new item at a time until there is nothing left', () => {
    const wardrobe = empty();
    const names = PRIZES.map(() => winItem(wardrobe)!.id);
    expect(new Set(names).size).toBe(PRIZES.length);
    expect(winItem(wardrobe)).toBeNull();
    expect(new Set(PRIZES.map((p) => p.id)).size).toBe(PRIZES.length);
  });

  it('has 251 things to win, no two alike in a slot', () => {
    expect(PRIZES).toHaveLength(251);
    for (const slot of SLOTS) {
      expect(new Set(ITEMS[slot].map((i) => i.id)).size).toBe(ITEMS[slot].length);
      expect(new Set(ITEMS[slot].map((i) => JSON.stringify(i.look))).size).toBe(ITEMS[slot].length);
    }
  });

  it('gives every item the same chance', () => {
    const first = winItem(empty(), () => 0)!;
    const last = winItem(empty(), () => 0.999)!;
    expect([first.id, last.id]).toEqual([PRIZES[0].id, PRIZES.at(-1)!.id]);
  });

  it('offers only what was won, or everything for the demo', () => {
    const wardrobe = empty();
    for (const slot of ['jersey', 'shorts', 'socks', 'shoes'] as const) expect(owned(wardrobe, slot, false)).toHaveLength(3);
    for (const slot of ['warmers', 'arms', 'gloves', 'head', 'glasses'] as const) expect(owned(wardrobe, slot, false)).toEqual([ITEMS[slot][0]]);
    expect(SLOTS.slice(0, 4)).toEqual(['jersey', 'shorts', 'socks', 'shoes']);
    wardrobe.won.push(ITEMS.jersey[3].id);
    expect(owned(wardrobe, 'jersey', false).map((i) => i.id)).toEqual(ITEMS.jersey.slice(0, 4).map((i) => i.id));
    // Something not won cannot be on, however the saved data got that way.
    wardrobe.worn = { jersey: ITEMS.jersey[9].id, gloves: ITEMS.gloves[2].id };
    expect(wornItem(wardrobe, 'jersey', false)).toBe(ITEMS.jersey[0]);
    expect(wornItem(wardrobe, 'gloves', false)).toBe(BARE.gloves);
    surprise(wardrobe, () => 0, false);
    expect(wardrobe.worn.gloves).toBe(ITEMS.gloves[0].id);
    expect(owned(wardrobe, 'jersey', true)).toHaveLength(ITEMS.jersey.length);
  });

  it('wears what was chosen and survives odd saved data', () => {
    const wardrobe = parseWardrobe({ won: ['nonsense', ITEMS.bike[2].id], worn: { bike: ITEMS.bike[2].id, shoes: 'x' } });
    expect(wardrobe).toEqual({ won: [ITEMS.bike[2].id], worn: { bike: ITEMS.bike[2].id } });
    expect(lookOf(wardrobe).bike).toBe(ITEMS.bike[2].look);
    expect(lookOf(wardrobe).shoes).toBe(ITEMS.shoes[0].look);
    surprise(wardrobe, () => 0, true);
    for (const slot of SLOTS) expect(wardrobe.worn[slot]).toBeDefined();
    expect(parseSettings({}).riders[0].wardrobe).toEqual(empty());
  });

  it('lets everything but jersey, shorts, socks, shoes and bike be taken off', () => {
    expect(Object.keys(BARE).sort()).toEqual(['arms', 'glasses', 'gloves', 'head', 'warmers']);
    const worn = Object.fromEntries(Object.entries(BARE).map(([slot, item]) => [slot, item!.id]));
    const look = lookOf(parseWardrobe({ won: [], worn }));
    expect([look.warmers.color, look.arms.color, look.gloves.color, look.head.kind, look.glasses.kind]).toEqual(['', '', '', 'none', 'none']);
    // Taking something off is never a prize.
    expect(PRIZES.map((p) => p.id)).not.toContain(BARE.gloves!.id);
  });

  it('counts rides that were seen through', () => {
    const ride = { complete: false, open: false, elapsed: 1000, planned: 1800 };
    expect(completed({ ...ride, complete: true, elapsed: 60 })).toBe(true);
    expect(completed(ride)).toBe(false);
    expect(completed({ ...ride, elapsed: 1500 })).toBe(true);
    expect(completed({ ...ride, planned: 0 })).toBe(false);
    expect(completed({ ...ride, open: true, planned: 0, elapsed: 599 })).toBe(false);
    expect(completed({ ...ride, open: true, planned: 0, elapsed: 600 })).toBe(true);
  });

  it('dances one move after another, never the same twice running', () => {
    const dancer = new Dancer();
    let last = dancer.move;
    const seen = new Set([last]);
    for (let i = 0; i < 200; i++) {
      dancer.next();
      expect(dancer.move).not.toBe(last);
      seen.add((last = dancer.move));
    }
    expect(seen.size).toBe(Object.keys(MOVES).length);
    dancer.update(1, 128);
    for (const [x, h] of Object.values(dancer.stance().body)) expect(Number.isFinite(x + h)).toBe(true);
  });
});

describe('dancing to the music', () => {
  it('moves at the tempo set and falls into step with the beat heard', () => {
    const dancer = new Dancer(() => 0);
    for (let i = 0; i < 60; i++) dancer.update(1 / 60, 120);
    expect(dancer.beats).toBeCloseTo(2, 5);
    for (let i = 0; i < 60; i++) dancer.update(1 / 60, 150);
    expect(dancer.beats).toBeCloseTo(4.5, 5);
    // The music is 0.3 of a beat further on.
    let music = dancer.beats + 0.3;
    for (let i = 0; i < 120; i++) dancer.update(1 / 60, 128, (music += 128 / 3600));
    expect((music - dancer.beats) % 1).toBeCloseTo(0, 3);
  });
});
