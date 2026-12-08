/**
 * The climbs. All four are invented for this app: names, gradients and bends are
 * not taken from any real road or map. Gradient is in percent for each `step`
 * metres from the foot.
 */
export type ClimbId = 'switchbacks' | 'moonstone' | 'shepherd' | 'glacier';

export interface Climb {
  id: ClimbId;
  name: string;
  from: string;
  summit: string;
  /** metres */
  length: number;
  /** metres above sea level at the foot */
  startAlt: number;
  /** metres covered by each entry of grades; the last one may be shorter */
  step: number;
  grades: number[];
  /** Bends in the road: [metres from the foot, degrees, positive = right]. */
  turns: [number, number][];
}

export const CLIMBS: Record<ClimbId, Climb> = {
  switchbacks: {
    id: 'switchbacks',
    name: 'ALPINE SWITCHBACKS',
    from: 'Millbrook',
    summit: 'Alpine Switchbacks',
    length: 11600,
    startAlt: 640,
    step: 200,
    grades: [
      1.6, 0.8, 11.2, 10.5, 11.0, 10.1, 10.4, 10.0, 10.5, 10.3,
      10.8, 7.6, 7.8, 7.8, 8.3, 7.9, 8.4, 11.2, 12.0, 11.6,
      7.5, 7.6, 7.2, 7.2, 6.8, 6.6, 7.7, 3.1, 4.0, 9.6,
      10.0, 9.2, 8.9, 10.1, 10.1, 9.0, 10.2, 11.8, 11.5, 12.0,
      12.5, 7.9, 6.8, 7.4, 8.0, 8.1, 8.1, 9.2, 8.8, 9.5,
      8.9, 9.6, 10.9, 10.5, 11.3, 4.4, 3.8, 3.4,
    ],
    turns: [
      [387, -165], [848, 65], [1068, -43], [1592, 57], [1862, -158], [2237, 157], [2509, -93],
      [2993, 171], [3280, -167], [3644, 172], [3828, -149], [4364, 180], [4612, -71], [4944, 168],
      [5400, -95], [5649, 94], [5887, -172], [6388, 138], [6620, -87], [6934, 71], [7255, -147],
      [7623, 55], [8088, -43], [8384, 68], [8809, -43], [9077, 162], [9521, -58], [9660, 159],
      [9981, -139], [10364, 180], [10721, -148], [11191, 143],
    ],
  },
  moonstone: {
    id: 'moonstone',
    name: 'MOONSTONE PEAK',
    from: 'Cedarfoot',
    summit: 'Moonstone Peak',
    length: 18400,
    startAlt: 380,
    step: 200,
    grades: [
      1.9, 2.3, 2.1, 2.8, 1.9, 3.1, 3.0, 2.3, 1.9, 2.2,
      2.2, 3.0, 5.4, 4.4, 4.8, 5.5, 4.8, 4.9, 5.4, 4.8,
      4.4, 5.7, 1.0, 0.4, 0.9, 9.8, 9.7, 10.2, 9.8, 10.6,
      10.4, 9.4, 10.1, 10.3, 10.4, 10.5, 10.7, 10.4, 10.1, 10.4,
      9.7, 8.6, 8.3, 8.2, 8.3, 8.4, 8.3, 9.2, 12.4, 11.7,
      11.8, 8.9, 9.5, 9.0, 8.4, 9.0, 9.5, 8.9, 9.5, 9.3,
      9.6, 9.0, 2.4, 2.4, 3.6, 3.0, 6.4, 6.9, 7.7, 7.6,
      7.7, 7.0, 6.5, 6.3, 6.6, 7.6, 6.6, 6.6, 6.7, 9.4,
      9.1, 9.3, 9.4, 9.1, 9.8, 10.0, 11.2, 11.2, 10.6, 10.5,
      6.0, 5.7,
    ],
    turns: [
      [705, 61], [1151, -51], [1433, 43], [1872, -94], [2488, 48], [2825, -45], [3507, 62],
      [3875, -82], [4402, 50], [4954, -65], [5519, 143], [5704, -53], [6429, 165], [6806, -80],
      [7394, 166], [7795, -57], [8139, 73], [8636, -90], [9190, 161], [9765, -83], [10276, 70],
      [10683, -92], [11044, 71], [11757, -72], [12003, 149], [12727, -142], [13099, 173], [13569, -65],
      [13923, 87], [14545, -135], [15011, 71], [15530, -53], [15791, 57], [16549, -89], [16930, 59],
      [17539, -95], [17795, 151],
    ],
  },
  shepherd: {
    id: 'shepherd',
    name: 'SHEPHERD\'S PASS',
    from: 'Rivergate',
    summit: 'Shepherd\'s Pass',
    length: 15800,
    startAlt: 820,
    step: 200,
    grades: [
      3.8, 4.5, 3.6, 3.8, 4.0, 4.0, 4.4, 4.0, 3.8, 7.6,
      7.6, 7.9, 7.5, 8.0, 8.1, 7.2, 5.4, 4.8, 4.5, 5.6,
      5.5, 9.7, 8.9, 8.9, 8.3, 9.1, 9.5, 9.0, 8.9, 9.6,
      1.9, 1.6, 2.5, 2.4, 6.7, 7.4, 7.3, 6.5, 6.6, 6.3,
      6.9, 6.7, 6.8, 6.8, 6.4, 11.1, 11.2, 11.5, 8.4, 8.6,
      7.7, 8.3, 7.4, 7.6, 8.1, 8.5, 4.1, 4.7, 4.9, 4.1,
      4.9, 8.8, 8.9, 9.1, 8.6, 8.4, 8.7, 9.0, 9.1, 9.1,
      10.3, 10.4, 11.2, 10.3, 10.2, 12.3, 12.3, 11.7, 11.3,
    ],
    turns: [
      [444, -80], [1115, 177], [1520, -165], [1959, 175], [2560, -57], [3046, 144], [3308, -79],
      [3963, 83], [4386, -70], [4692, 179], [5326, -91], [5872, 81], [6284, -47], [6639, 75],
      [7332, -158], [7682, 60], [8092, -54], [8732, 52], [9170, -70], [9594, 44], [10034, -155],
      [10383, 62], [11148, -141], [11429, 171], [11913, -148], [12277, 75], [12847, -152], [13424, 89],
      [13879, -135], [14202, 51], [14663, -59], [15160, 91],
    ],
  },
  glacier: {
    id: 'glacier',
    name: 'GLACIER GATE',
    from: 'Chalet Row',
    summit: 'Glacier Gate',
    length: 14600,
    startAlt: 1280,
    step: 200,
    grades: [
      6.0, 6.0, 5.5, 6.1, 6.2, 5.7, 6.4, 5.5, 7.3, 7.8,
      7.4, 7.6, 7.7, 8.3, 2.2, 2.6, 2.8, 2.3, 2.1, 2.3,
      2.5, 3.1, 1.9, 2.6, 2.9, 8.0, 8.1, 7.8, 7.3, 7.3,
      8.2, 7.2, -1.5, -2.6, -1.4, 5.8, 6.0, 7.1, 7.0, 6.1,
      6.3, 6.8, 6.7, 6.9, 10.8, 10.8, 10.9, 11.0, 5.2, 4.9,
      4.7, 5.0, 5.2, 5.5, 8.1, 8.5, 8.9, 9.1, 8.0, 8.4,
      9.0, 8.3, 9.5, 10.4, 10.0, 9.5, 12.3, 12.5, 12.0, 11.4,
      12.0, 8.9, 9.6,
    ],
    turns: [
      [585, -82], [990, 146], [1321, -57], [1922, 53], [2552, -139], [2828, 149], [3485, -48],
      [3777, 86], [4408, -166], [4692, 66], [5280, -71], [5547, 178], [6223, -168], [6612, 55],
      [7221, -80], [7583, 73], [7873, -86], [8608, 173], [8799, -42], [9301, 49], [9879, -58],
      [10228, 69], [10865, -169], [11211, 160], [11775, -69], [12182, 160], [12719, -45], [12998, 158],
      [13644, -44], [13971, 68],
    ],
  },
};

/**
 * What a rider's best time is filed under. Raise the number when the shapes
 * change, so a time set on another profile is not held against this one.
 */
export const recordKey = (id: ClimbId): string => `${id}@2`;

export function climbFor(id: string): Climb | undefined {
  return Object.prototype.hasOwnProperty.call(CLIMBS, id) ? CLIMBS[id as ClimbId] : undefined;
}

/** Gradient at a distance from the foot, blended between neighbouring entries. */
export function climbGrade(climb: Climb, metres: number): number {
  const last = climb.grades.length - 1;
  // Each entry describes the middle of its stretch.
  const at = Math.min(last, Math.max(0, metres / climb.step - 0.5));
  const i = Math.floor(at);
  const next = Math.min(last, i + 1);
  return climb.grades[i] + (climb.grades[next] - climb.grades[i]) * (at - i);
}

/** Metres above sea level at a distance from the foot. */
export function climbAltitude(climb: Climb, metres: number): number {
  const end = Math.min(climb.length, Math.max(0, metres));
  let alt = climb.startAlt;
  for (let i = 0; i < climb.grades.length && i * climb.step < end; i++) {
    const to = i === climb.grades.length - 1 ? end : Math.min(end, (i + 1) * climb.step);
    alt += (climb.grades[i] / 100) * (to - i * climb.step);
  }
  return alt;
}

/** Height gained from foot to summit, and the average gradient. */
export function climbStats(climb: Climb): { gain: number; average: number } {
  const gain = climbAltitude(climb, climb.length) - climb.startAlt;
  return { gain, average: (gain / climb.length) * 100 };
}
