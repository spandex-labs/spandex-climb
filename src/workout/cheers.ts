/**
 * Words from the roadside. Short, spoken to the rider, and inviting rather than
 * ordering; praise afterwards speaks of the effort. See docs/training-science.md.
 */

/** From this share of FTP an effort counts as hard. */
export const HARD = 0.9;
/** Below this the rider is catching their breath. */
const EASY = 0.76;
const SHOWN = 5;
const PRAISE = 8;
const SHORTEST = 15;

const START = ['YOU’VE GOT THIS', 'HERE WE GO. SMOOTH AND STRONG', 'SETTLE IN. YOU CAN DO THIS'];
const MIDDLE = ['KEEP PUSHING', 'YOU’RE DOING IT', 'STRONG LEGS. KEEP THEM TURNING', 'BREATHE OUT. STAY LOOSE', 'LOOKING GOOD. HOLD IT THERE'];
const LAST = ['KEEP PUSHING! ALMOST THERE', 'FINISH IT STRONG', 'A LITTLE MORE. YOU HAVE IT'];
const DONE = ['WELL DONE!', 'GOOD JOB!', 'NICE WORK. SPIN IT OUT', 'THAT WAS STRONG. BREATHE'];
const THROUGH = ['THAT ONE IS BEHIND YOU. RECOVER WELL', 'GOOD THAT YOU STUCK WITH IT'];

export interface Effort {
  /** Share of FTP asked for; null when the rider chooses. */
  target: number | null;
  /** Share of FTP being ridden. */
  power: number;
  /** Which part of the workout this is. */
  segment: number;
  /** Seconds still to go in it; null when open-ended. */
  remaining: number | null;
}

export interface Cheer {
  text: string;
  praise: boolean;
}

export class Cheerleader {
  cheer: Cheer | null = null;
  private left = 0;
  /** The hard effort under way: how long, and what was ridden of what was asked. */
  private effort = { seconds: 0, ridden: 0, asked: 0, segment: -1, last: false, next: 0 };
  private said = 0;

  update(dt: number, now: Effort): Cheer | null {
    this.left -= dt;
    if (this.left <= 0) this.cheer = null;
    const hard = now.target === null ? now.power >= HARD + 0.1 : now.target >= HARD;
    const e = this.effort;
    if (hard) {
      if (e.segment !== now.segment) {
        e.segment = now.segment;
        e.last = false;
        e.next = e.seconds + 4;
      }
      e.seconds += dt;
      e.ridden += now.power * dt;
      e.asked += (now.target ?? now.power) * dt;
      if (!e.last && now.remaining !== null && now.remaining <= 15 && now.remaining > 4) {
        e.last = true;
        this.say(LAST, false);
      } else if (e.seconds >= e.next && (now.remaining === null || now.remaining > 20)) {
        this.say(e.next <= 4 ? START : MIDDLE, false);
        e.next = e.seconds + 40;
      }
    } else if (e.seconds) {
      // Praise waits for a real recovery, not a dip between two hard parts.
      if (e.seconds >= SHORTEST && (now.target ?? now.power) < EASY) this.say(e.ridden >= e.asked * 0.9 ? DONE : THROUGH, true, PRAISE);
      else if (!this.cheer?.praise) this.cheer = null;
      this.effort = { seconds: 0, ridden: 0, asked: 0, segment: -1, last: false, next: 0 };
    }
    return this.cheer;
  }

  private say(lines: string[], praise: boolean, seconds = SHOWN): void {
    this.cheer = { text: lines[this.said++ % lines.length], praise };
    this.left = seconds;
  }
}
