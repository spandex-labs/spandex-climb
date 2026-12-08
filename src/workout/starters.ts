import type { Workout } from './types';

export const STARTERS: Workout[] = [
  {
    id: 'starter-endurance',
    name: 'Insert Coin',
    description: 'Nearly an hour of easy aerobic riding that lifts a little near the end.',
    blocks: [
      { type: 'warmup', duration: 540, from: 0.4, to: 0.65, textEvents: [{ offset: 5, message: 'Easy does it. Find your rhythm' }] },
      { type: 'steady', duration: 1500, power: 0.66, textEvents: [{ offset: 750, message: 'Looking good. Drink something' }] },
      { type: 'ramp', duration: 540, from: 0.66, to: 0.76 },
      { type: 'steady', duration: 480, power: 0.67 },
      { type: 'cooldown', duration: 360, from: 0.55, to: 0.35 },
    ],
  },
  {
    id: 'starter-sweetspot',
    name: 'Power Chords',
    description: 'Three blocks just under threshold, getting shorter.',
    blocks: [
      { type: 'warmup', duration: 600, from: 0.45, to: 0.75 },
      { type: 'steady', duration: 840, power: 0.88, textEvents: [{ offset: 0, message: 'Sweet spot: strong but sustainable' }] },
      { type: 'steady', duration: 240, power: 0.55 },
      { type: 'steady', duration: 660, power: 0.9 },
      { type: 'steady', duration: 240, power: 0.55 },
      { type: 'steady', duration: 480, power: 0.93 },
      { type: 'cooldown', duration: 420, from: 0.55, to: 0.35 },
    ],
  },
  {
    id: 'starter-vo2',
    name: 'Turbo Mode',
    description: 'Six hard efforts well above threshold. Out of the saddle!',
    blocks: [
      { type: 'warmup', duration: 600, from: 0.45, to: 0.75 },
      { type: 'ramp', duration: 180, from: 0.75, to: 0.95 },
      { type: 'steady', duration: 120, power: 0.55 },
      { type: 'intervals', repeat: 3, onDuration: 150, offDuration: 150, onPower: 1.16, offPower: 0.5, textEvents: [{ offset: 0, message: 'Big hair, big watts!' }] },
      { type: 'steady', duration: 240, power: 0.55 },
      { type: 'intervals', repeat: 3, onDuration: 120, offDuration: 120, onPower: 1.2, offPower: 0.5 },
      { type: 'cooldown', duration: 480, from: 0.55, to: 0.35 },
    ],
  },
];
