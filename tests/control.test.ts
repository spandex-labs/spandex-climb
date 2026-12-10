import { describe, expect, it } from 'vitest';
import { FAILED, NO_SIM, RELEASE_WATTS, TrainerControl } from '../src/ble/control';
import type { CommandOutcome } from '../src/ble/types';
import { NO_SIGNAL, RideSession, SIGNAL_BACK, type TrainerCommand } from '../src/ride';

/** A trainer that answers from a list, then accepts everything; it remembers what it holds. */
function fake(answers: CommandOutcome[] = []) {
  const sent: TrainerCommand[] = [];
  const state = { holding: null as TrainerCommand | null };
  const control = new TrainerControl(async (command) => {
    sent.push(command);
    const outcome = answers.shift() ?? 'applied';
    if (outcome === 'applied') state.holding = command;
    return outcome;
  });
  /** Steps a ride for this long, asking for the same thing throughout. */
  const run = async (command: TrainerCommand, seconds: number) => {
    for (let i = 0; i < seconds * 10; i++) {
      control.want(command, 0.1);
      await Promise.resolve();
      await Promise.resolve();
    }
  };
  return { control, sent, state, answers, run };
}

const erg = (watts: number): TrainerCommand => ({ type: 'erg', watts });

describe('trainer control', () => {
  it('sends an accepted target once', async () => {
    const { control, sent, run } = fake();
    await run(erg(200), 10);
    expect(sent).toHaveLength(1);
    expect(control.fault).toBe('');
  });

  it('keeps asking for a target the trainer turned down, and says so meanwhile', async () => {
    const { control, state, answers, run } = fake();
    await run(erg(300), 1);
    answers.push('failed', 'failed');
    await run(erg(100), 1);
    expect(control.fault).toBe(FAILED);
    expect(state.holding).toEqual(erg(300));
    await run(erg(100), 8);
    expect(state.holding).toEqual(erg(100));
    expect(control.fault).toBe('');
  });

  it('does not repeat what the trainer cannot do', async () => {
    const { control, sent, run } = fake(['unsupported']);
    await run({ type: 'sim', grade: 4 }, 20);
    expect(sent).toHaveLength(1);
    expect(control.fault).toBe(NO_SIM);
  });

  it('releases with a flat road', async () => {
    const { control, state, run } = fake();
    await run(erg(300), 1);
    expect(await control.release()).toBe(true);
    expect(state.holding).toEqual({ type: 'sim', grade: 0 });
    expect(control.held).toBe(false);
  });

  it('releases with a light target when slope is refused', async () => {
    const { control, state, answers, run } = fake();
    await run(erg(300), 1);
    answers.push('unsupported');
    expect(await control.release()).toBe(true);
    expect(state.holding).toEqual(erg(RELEASE_WATTS));
  });

  it('admits it when nothing is accepted', async () => {
    const { control, answers, run } = fake();
    await run(erg(300), 1);
    answers.push('failed', 'failed');
    expect(await control.release()).toBe(false);
    expect(control.held).toBe(true);
  });

  it('abandons a release once a new ride has begun', async () => {
    let answer: (outcome: CommandOutcome) => void = () => {};
    const sent: TrainerCommand[] = [];
    const control = new TrainerControl((command) => {
      sent.push(command);
      return new Promise((resolve) => (answer = resolve));
    });
    const released = control.release();
    control.reset();
    answer('failed');
    expect(await released).toBeNull();
    expect(sent).toHaveLength(1);
  });
});

describe('lost power signal', () => {
  const ride = () => {
    const session = new RideSession({ workout: { id: 'w', name: 'w', description: '', blocks: [{ type: 'steady', duration: 600, power: 1 }] }, mode: 'workout', ftp: 200, mass: 83, crr: 0.004 });
    return {
      session,
      run: (seconds: number, power: number | null) => {
        for (let i = 0; i < seconds * 10; i++) session.update(0.1, { power, cadence: power === null ? null : 80, heartRate: null });
      },
    };
  };

  it('pauses instead of recording zeros', () => {
    const { session, run } = ride();
    run(13, 200);
    const recorded = session.samples.length;
    run(10, null);
    expect(session.phase).toBe('paused');
    expect(session.pauseReason).toBe(NO_SIGNAL);
    expect(session.samples).toHaveLength(recorded);
    run(1, 200);
    expect(session.phase).toBe('paused');
    expect(session.pauseReason).toBe(SIGNAL_BACK);
    session.resume();
    run(2, 200);
    expect(session.phase).toBe('riding');
    expect(session.samples.every((s) => s.power === 200)).toBe(true);
  });

  it('carries on while the rider really is at zero watts', () => {
    const { session, run } = ride();
    run(13, 0);
    expect(session.phase).toBe('riding');
    expect(session.samples.length).toBeGreaterThan(5);
  });
});
