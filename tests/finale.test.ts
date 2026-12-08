import { describe, expect, it } from 'vitest';
import { banking, cornerBend, finaleAt, menuFinale, MENU_LAP, RUN_IN, runInAt, SPRINT_SPEED, sprinters } from '../src/game/finale';

describe('Cobble Classic finish', () => {
  it('shows the velodrome from afar, then the last ten seconds inside', () => {
    expect(finaleAt(41)).toBeNull();
    expect(finaleAt(40)!.toGate).toBeGreaterThan(200);
    expect(finaleAt(20)!.toGate).toBeLessThan(finaleAt(30)!.toGate!);
    expect(finaleAt(10)).toEqual({ toLine: 10 * SPRINT_SPEED });
    expect(finaleAt(0)).toEqual({ toLine: 0 });
  });

  it('starts on a training only when the planned time is up', () => {
    expect(runInAt(0).toGate).toBeGreaterThan(200);
    expect(runInAt(RUN_IN - 5).toLine).toBe(5 * SPRINT_SPEED);
    expect(runInAt(RUN_IN + 1).toLine).toBe(0);
  });

  it('has it on the menu horizon well before entering after 50 seconds', () => {
    expect(menuFinale(19)).toBeNull();
    expect(menuFinale(25)?.toGate).toBeGreaterThan(0);
    expect(menuFinale(50)?.toLine).toBe(10 * SPRINT_SPEED);
    expect(menuFinale(60)?.toLine).toBe(0);
    expect(menuFinale(MENU_LAP - 0.1)?.toLine).toBeLessThan(0);
  });

  it('goes straight onto the banking, takes one corner and finishes on the straight', () => {
    expect(banking(10 * SPRINT_SPEED)).toBeCloseTo(1);
    expect(banking(0)).toBeCloseTo(0.18);
    expect(cornerBend(10 * SPRINT_SPEED)).toBeLessThan(-100);
    expect(cornerBend(30)).toBeCloseTo(0);
    // Once straightened out it stays straight.
    const bends = Array.from({ length: 141 }, (_, i) => cornerBend(140 - i));
    for (let i = 1; i < bends.length; i++) expect(bends[i]).toBeGreaterThanOrEqual(bends[i - 1]);
  });

  it('lets the rider pass the other sprinters before the line', () => {
    expect(sprinters(140).every((s) => s.ahead > 0)).toBe(true);
    expect(sprinters(0).every((s) => s.ahead < 0)).toBe(true);
    // They do not drop out of the picture at the line or after it (the camera cuts off at 2.6 m, the rider is at 5).
    for (const toLine of [0, -4, -60]) expect(sprinters(toLine).every((s) => 5 + s.ahead > 2.6)).toBe(true);
  });
});
