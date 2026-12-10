/**
 * The cadence shown on screen and by the rider's legs: the last ten seconds, evened out.
 * Trainers estimate cadence, and single readings jump; those are left out.
 */
const SLOT = 0.5;
const SLOTS = 20;
/** How far a reading may sit from the middle one and still count, rpm. */
const SPIKE = 20;
/** Zero for this long means the feet have stopped, not that a reading got lost. */
const STOPPED = 2;

export class CadenceSmoother {
  value: number | null = null;
  private slots: number[] = [];
  private sum = 0;
  private n = 0;
  private age = 0;
  private still = 0;

  update(dt: number, rpm: number | null): number | null {
    if (rpm === null) return this.clear(null);
    if (rpm <= 0) {
      this.still += dt;
      return this.still >= STOPPED || this.value === null ? this.clear(0) : this.value;
    }
    this.still = 0;
    this.sum += rpm;
    this.n++;
    this.age += dt;
    // The first reading shows at once; after that, one entry every half second.
    if (this.age >= SLOT - 1e-6 || !this.slots.length) {
      this.slots.push(this.sum / this.n);
      if (this.slots.length > SLOTS) this.slots.shift();
      this.sum = this.n = this.age = 0;
      const middle = [...this.slots].sort((a, b) => a - b)[Math.floor(this.slots.length / 2)];
      const near = this.slots.filter((s) => Math.abs(s - middle) <= SPIKE);
      this.value = Math.round(near.length ? near.reduce((a, b) => a + b, 0) / near.length : middle);
    }
    return this.value;
  }

  private clear(value: number | null): number | null {
    this.slots = [];
    this.sum = this.n = this.age = 0;
    return (this.value = value);
  }
}
