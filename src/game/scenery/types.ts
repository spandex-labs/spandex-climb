import type { Ctx } from '../pixel';

export type SceneryId = 'shore' | 'cobbles' | 'switchbacks' | 'moonstone' | 'shepherd' | 'glacier' | 'boulevard' | 'neon' | 'desert';

/** One horizontal line of ground in the pseudo-3D projection. */
export interface Row {
  y: number;
  /** Distance travelled plus depth: stays fixed to the road as the rider moves. */
  worldZ: number;
  /** Depth from the camera, metres. */
  z: number;
  /** Pixels per metre at this depth. */
  scale: number;
  /** Screen x of the road centre. */
  cx: number;
}

export interface Prop {
  sprite: HTMLCanvasElement;
  /** Metres right of the road centre. */
  lateral: number;
  width: number;
  height: number;
  /** Extra animated drawing on top of the sprite; (x, y) is the base centre. */
  animate?: (ctx: Ctx, x: number, y: number, scale: number, time: number) => void;
}

export interface Scenery {
  id: SceneryId;
  name: string;
  /** Rolling resistance used by the physics model. */
  crr: number;
  /** Screen shake in pixels at 40 km/h. */
  shake: number;
  /** Metres between roadside prop slots. */
  spacing: number;
  /** Set on sceneries with changing weather: 0 = sunny and dry, 1 = rain and mud. */
  wet?: number;
  /** Where along the road the menu backdrop starts, metres. */
  previewAt?: number;
  /** Bend of the road at a distance, in pixels of offset at the horizon. */
  bend?(distance: number): number;
  /** Whether the crowd here is thick enough for fans to run alongside. */
  busy?(distance: number): boolean;
  /** How far the ground reaches left (negative) and right of a road that ramps up, metres. */
  corridor?(distance: number): [number, number];
  drawSky(ctx: Ctx, horizon: number, shift: number, time: number, distance: number): void;
  drawRow(ctx: Ctx, row: Row, time: number): void;
  props(slot: number): Prop[];
}
