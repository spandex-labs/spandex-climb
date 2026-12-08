import { createDesert } from './desert';
import { createShore } from './shore';
import { createMountain } from './mountain';
import { createNeon } from './neon';
import { createBoulevard } from './boulevard';
import { createCobbles } from './cobbles';
import type { Scenery, SceneryId } from './types';

const FACTORIES: Record<SceneryId, () => Scenery> = {
  shore: createShore,
  cobbles: createCobbles,
  switchbacks: () => createMountain('switchbacks'),
  moonstone: () => createMountain('moonstone'),
  shepherd: () => createMountain('shepherd'),
  glacier: () => createMountain('glacier'),
  boulevard: createBoulevard,
  neon: createNeon,
  desert: createDesert,
};

export const SCENERY_LIST: { id: SceneryId; name: string; blurb: string }[] = [
  { id: 'shore', name: 'Neon Shore', blurb: 'Sunset, ocean, palms and pastel hotels' },
  { id: 'cobbles', name: 'Cobble Classic', blurb: 'Flat fields, windmills and bone-shaking cobbles' },
  { id: 'boulevard', name: 'Grand Boulevard', blurb: 'A city avenue at dusk, towers and finish-line crowds' },
  { id: 'neon', name: 'Neon City', blurb: 'Night ride past towers, signs and wet reflections' },
  { id: 'desert', name: 'Desert Highway', blurb: 'Mesas, cacti and a very long road' },
  { id: 'switchbacks', name: 'Alpine Switchbacks', blurb: 'Hairpin after hairpin, party corners and glaciers above' },
  { id: 'moonstone', name: 'Moonstone Peak', blurb: 'Vineyards, cedar forest, then bare white stone' },
  { id: 'shepherd', name: "Shepherd's Pass", blurb: 'Green slopes, a river, sheep and llamas' },
  { id: 'glacier', name: 'Glacier Gate', blurb: 'Chalets, snow fields and the roof of the world' },
];

const cache = new Map<SceneryId, Scenery>();

export function getScenery(id: SceneryId): Scenery {
  // Guards against an unknown id left in saved settings.
  const key: SceneryId = Object.hasOwn(FACTORIES, id) ? id : 'shore';
  let scenery = cache.get(key);
  if (!scenery) {
    scenery = FACTORIES[key]();
    cache.set(key, scenery);
  }
  return scenery;
}
