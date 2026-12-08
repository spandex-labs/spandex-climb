export const STEP = 1 / 60;
/** Longest gap that is simulated in one go (e.g. after a hidden tab or a stall). */
const MAX_GAP = 5;

/** Fixed-timestep accumulator, kept separate from the browser so it can be tested. */
export class FixedStepper {
  private acc = 0;
  private last: number | null = null;
  private readonly update: (dt: number) => void;
  constructor(update: (dt: number) => void) {
    this.update = update;
  }

  advance(nowMs: number): void {
    if (this.last !== null) {
      this.acc += Math.min(MAX_GAP, Math.max(0, (nowMs - this.last) / 1000));
    }
    this.last = nowMs;
    while (this.acc >= STEP - 1e-9) {
      this.update(STEP);
      this.acc -= STEP;
    }
  }
}

export function startLoop(update: (dt: number) => void, render: (fps: number) => void): void {
  const stepper = new FixedStepper(update);
  let fps = 60;
  let prev = performance.now();
  const frame = () => {
    // Requested first so that one failed frame cannot stop the loop for good.
    requestAnimationFrame(frame);
    const now = performance.now();
    if (now > prev) fps += (1000 / (now - prev) - fps) * 0.05;
    prev = now;
    stepper.advance(now);
    render(fps);
  };
  requestAnimationFrame(frame);

  // requestAnimationFrame stops in hidden windows. A worker
  // timer keeps the ride (and the 1 Hz recording) on real time. The stepper works
  // from elapsed time, so two callers never simulate the same moment twice.
  const src = 'setInterval(() => postMessage(0), 200)';
  const worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  worker.onmessage = () => stepper.advance(performance.now());
}
