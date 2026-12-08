import { describe, expect, it } from 'vitest';
import { MockTrainer } from '../src/ble/mock';
import { gradeForPower } from '../src/game/resistance';
import { RideSession, type RideConfig } from '../src/ride';
import { awardBadges } from '../src/storage/badges';
import { Scorer, type Second } from '../src/workout/scoring';
import type { Segment } from '../src/workout/segments';
import type { Ride, Workout } from '../src/workout/types';

const segment = (from: number, duration = 60, cadence?: number): Segment => ({
  start: 0, duration, from, to: from, type: 'steady', label: 'x', cadence,
});

function feed(scorer: Scorer, seconds: number, part: Partial<Second> = {}) {
  for (let i = 0; i < seconds; i++) {
    scorer.second({ power: 200, cadence: 90, target: 200, segment: segment(0.7), segmentIndex: 0, settling: false, ...part });
  }
}

describe('ERG scoring', () => {
  const erg = () => new Scorer({ control: 'erg', window: [85, 95] });

  it('scores cadence and ignores power', () => {
    const scorer = erg();
    feed(scorer, 5, { power: 20, cadence: 90 });
    expect(scorer.onTargetSeconds).toBe(5);
    feed(scorer, 5, { power: 200, cadence: 70 });
    expect(scorer.onTargetSeconds).toBe(5);
    expect(scorer.onTarget).toBe(false);
  });

  it("uses the workout's cadence, then the rider's median", () => {
    const scorer = erg();
    expect(scorer.cadenceWindow(segment(0.7, 60, 100))).toEqual([95, 105]);
    expect(scorer.cadenceWindow()).toEqual([85, 95]);
    feed(scorer, 70, { cadence: 76 });
    expect(scorer.cadenceWindow()).toEqual([68, 84]);
  });
});

describe('Hard mode scoring', () => {
  it('needs the power within 5 % of the target', () => {
    const scorer = new Scorer({ control: 'hard', window: [85, 95] });
    feed(scorer, 5, { power: 209, cadence: 40 });
    expect(scorer.onTargetSeconds).toBe(5);
    feed(scorer, 6, { power: 225 });
    expect(scorer.onTarget).toBe(false);
    expect(Scorer.powerBand(200)).toEqual([190, 210]);
  });

  it('finds a steeper slope for more power or a heavier calibration', () => {
    const easy = gradeForPower(150, 8.3, 83, 0.004);
    expect(gradeForPower(250, 8.3, 83, 0.004)).toBeGreaterThan(easy);
    expect(gradeForPower(250, 8.3, 83, 0.004, 120)).toBeGreaterThan(gradeForPower(250, 8.3, 83, 0.004));
  });
});

describe('intervals on target', () => {
  const erg = () => new Scorer({ control: 'erg', window: [85, 95] });

  it('counts an effort held for 70 % of its time', () => {
    const scorer = erg();
    const hard = segment(1.15, 40);
    feed(scorer, 40, { segment: hard, segmentIndex: 1 });
    feed(scorer, 40, { segment: hard, segmentIndex: 2, cadence: 50 });
    scorer.close();
    expect(scorer.goodIntervals).toBe(1);
  });

  it('does not count a miss while the target is settling', () => {
    const scorer = erg();
    feed(scorer, 15);
    feed(scorer, 20, { cadence: 60, settling: true });
    expect([scorer.onTargetSeconds, scorer.scoredSeconds]).toEqual([15, 15]);
  });
});

describe('ride modes with the mock trainer', () => {
  const workout: Workout = {
    id: 'w', name: 'w', description: '',
    blocks: [
      { type: 'steady', duration: 30, power: 0.5 },
      { type: 'steady', duration: 60, power: 1 },
    ],
  };

  async function run(config: Partial<RideConfig>, seconds: number) {
    const mock = new MockTrainer(() => 0.5);
    await mock.connect();
    const ride = new RideSession({ workout, mode: 'workout', ftp: 200, mass: 83, crr: 0.004, smoothing: 5, ...config });
    const sent: number[] = [];
    for (let t = 0; t < seconds * 10; t++) {
      const command = ride.command();
      if (command.type === 'erg') mock.setTargetPower(command.watts);
      else mock.setSimulation(command.grade, 0.004, 83, command.expected);
      sent.push(command.type === 'erg' ? command.watts : command.grade);
      mock.update(0.1);
      ride.update(0.1, mock.read());
    }
    return { ride, mock, sent };
  }

  it('eases ERG into a new target', async () => {
    const { sent } = await run({ control: 'erg' }, 45);
    const jump = sent.slice(330, 385);
    expect(jump[0]).toBeLessThan(130);
    expect(jump.at(-1)).toBe(200);
    expect(new Set(jump).size).toBeGreaterThan(10);
  });

  it('flexes the target by 5 % steps', async () => {
    const { ride } = await run({ control: 'erg' }, 5);
    ride.adjustFlex(1);
    expect(ride.targetWatts()).toBe(105);
    ride.adjustFlex(-2);
    expect(ride.targetWatts()).toBe(95);
  });

  it('sends a slope instead of watts in Hard mode, and the mock holds the target', async () => {
    const { ride } = await run({ control: 'hard' }, 80);
    const command = ride.command();
    expect(command.type).toBe('sim');
    expect(ride.scorer!.control).toBe('hard');
    expect(ride.scorer!.onTargetSeconds).toBeGreaterThan(55);
    expect(ride.toRide().score!.onTargetSeconds).toBeGreaterThan(0);
  });
});

describe('badges', () => {
  it('are awarded once', () => {
    const held: Record<string, number> = {};
    const ride = { summary: { duration: 40_000 }, score: { goodIntervals: 6 } } as unknown as Ride;
    const first = awardBadges(held, { rides: [ride], ftpRaised: true }, 1);
    expect(first.map((b) => b.id)).toEqual(['first-ride', 'intervals-5', 'hours-10', 'new-ftp']);
    expect(awardBadges(held, { rides: [ride], rampFinished: true }, 2).map((b) => b.id)).toEqual(['ramp']);
  });
});
