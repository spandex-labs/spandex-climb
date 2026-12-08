// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import fixture from './fixtures/endurance.zwo?raw';
import { estimateWorkout } from '../src/workout/metrics';
import { buildTimeline, segmentFraction } from '../src/workout/segments';
import { parseZwo, writeZwo, ZwoError } from '../src/workout/zwo';

const wrap = (inner: string) => `<workout_file><name>T</name><workout>${inner}</workout></workout_file>`;

describe('parseZwo: sample file', () => {
  const { workout, warnings } = parseZwo(fixture);

  it('reads the name and blocks', () => {
    expect(warnings).toEqual([]);
    expect(workout.name).toBe('Long Steady Weekend');
    expect(workout.blocks).toEqual([
      { type: 'warmup', duration: 1200, from: 0.3, to: 0.5 },
      { type: 'steady', duration: 5400, power: 0.75 },
      { type: 'cooldown', duration: 600, from: 0.5, to: 0.3 },
    ]);
  });

  it('ramps the cooldown DOWN from 50 % to 30 %', () => {
    const { segments, total } = buildTimeline(workout);
    expect(total).toBe(7200);
    const cooldown = segments[2];
    expect(segmentFraction(cooldown, 0)).toBeCloseTo(0.5);
    expect(segmentFraction(cooldown, 300)).toBeCloseTo(0.4);
    expect(segmentFraction(cooldown, 600)).toBeCloseTo(0.3);
  });

  it('estimates a plausible number of Load Points', () => {
    const { duration, tss } = estimateWorkout(workout);
    expect(duration).toBe(7200);
    expect(tss).toBeGreaterThan(90);
    expect(tss).toBeLessThan(110);
  });
});

describe('parseZwo: other elements', () => {
  it('expands IntervalsT and keeps text events', () => {
    const { workout } = parseZwo(
      wrap(`<IntervalsT Repeat="3" OnDuration="60" OffDuration="30" OnPower="1.2" OffPower="0.5">
              <textevent timeoffset="90" message="Again &amp; again" duration="5"/>
            </IntervalsT>
            <Ramp Duration="120" PowerLow="0.6" PowerHigh="1.0"/>
            <FreeRide Duration="300"/>`),
    );
    const { segments, messages, total } = buildTimeline(workout);
    expect(segments.map((s) => s.duration)).toEqual([60, 30, 60, 30, 60, 30, 120, 300]);
    expect(segments[2].label).toBe('Interval 2/3');
    expect(segments[7].from).toBeNull();
    expect(total).toBe(690);
    expect(messages).toEqual([{ time: 90, text: 'Again & again', duration: 5 }]);
  });

  it('warns about unknown elements and skips them', () => {
    const { workout, warnings } = parseZwo(wrap('<Mystery Duration="5"/><SteadyState Duration="60" Power="0.5"/>'));
    expect(workout.blocks).toHaveLength(1);
    expect(warnings[0]).toContain('Mystery');
  });

  it.each([
    ['broken XML', '<workout_file><workout>'],
    ['another kind of XML', '<gpx/>'],
    ['no blocks', wrap('')],
    ['a missing duration', wrap('<SteadyState Power="0.5"/>')],
    ['power in watts', wrap('<SteadyState Duration="60" Power="250"/>')],
  ])('rejects %s', (_label, xml) => {
    expect(() => parseZwo(xml)).toThrow(ZwoError);
  });

  it('round-trips through writeZwo', () => {
    const { workout } = parseZwo(
      wrap(`<Warmup Duration="60" PowerLow="0.4" PowerHigh="0.7" Cadence="90"/>
            <IntervalsT Repeat="2" OnDuration="20" OffDuration="10" OnPower="1.5" OffPower="0.4" CadenceResting="80"/>
            <Cooldown Duration="60" PowerLow="0.5" PowerHigh="0.3"><textevent timeoffset="1" message="&lt;Done&gt; &quot;ok&quot;"/></Cooldown>`),
    );
    workout.name = 'A & B';
    const again = parseZwo(writeZwo(workout)).workout;
    expect(again.name).toBe('A & B');
    expect(again.blocks).toEqual(workout.blocks);
  });
});
