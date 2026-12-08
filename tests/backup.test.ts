import { describe, expect, it } from 'vitest';
import { describeBackup, merge, mergeSettings, parseBackup } from '../src/storage/backup';
import { makeRider, parseSettings } from '../src/storage/settings';

const ride = { id: 'r1', name: 'Spin', startTime: 1000, samples: [], summary: { duration: 60 } };
const file = (extra: object = {}) =>
  JSON.stringify({
    format: 'spandex-climb-backup',
    version: 1,
    created: 5,
    settings: { riders: [{ id: 'rider-1', name: 'Sam', ftp: 260 }] },
    workouts: [{ id: 'w1', name: 'Mine', blocks: [] }, { name: 'broken' }],
    rides: [ride, { id: 'broken' }],
    ...extra,
  });

describe('backup', () => {
  it('reads a backup and leaves out damaged entries', () => {
    const b = parseBackup(file({ ghosts: { w1: 'not a ghost' } }));
    expect(b.settings.riders[0]).toMatchObject({ name: 'Sam', ftp: 260 });
    expect(b.workouts.map((w) => w.id)).toEqual(['w1']);
    expect(b.rides.map((r) => r.id)).toEqual(['r1']);
    expect(b.ghosts).toEqual({});
    expect(describeBackup(b)).toContain('1 ride ·');
  });

  it('refuses other files and newer versions', () => {
    expect(() => parseBackup('<xml/>')).toThrow('not a Spandex Climb backup');
    expect(() => parseBackup('{"rides": []}')).toThrow('not a Spandex Climb backup');
    expect(() => parseBackup(file({ version: 2 }))).toThrow('newer version');
  });

  it('drops addresses it did not write itself', () => {
    const b = parseBackup(file({ rides: [{ ...ride, stravaId: '1/../x', pictures: { square: 'https://x/y.png', wide: '' } }] }));
    expect(b.rides[0].stravaId).toBeUndefined();
    expect(b.rides[0].pictures).toBeUndefined();
  });

  it('replaces what both have and keeps what only is here', () => {
    expect(merge([{ id: 'a', n: 1 }, { id: 'b', n: 1 }], [{ id: 'b', n: 2 }, { id: 'c', n: 2 }])).toEqual([
      { id: 'a', n: 1 },
      { id: 'b', n: 2 },
      { id: 'c', n: 2 },
    ]);
    const here = parseSettings({});
    here.riders.push(makeRider('rider-x', 'New here'));
    const merged = mergeSettings(here, parseBackup(file()).settings);
    expect(merged.riders.map((r) => r.name)).toEqual(['Sam', 'New here']);
  });
});
