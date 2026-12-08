import { makeSprite, H, W } from '../game/pixel';
import { SceneRenderer } from '../game/renderer';
import { getScenery } from '../game/scenery';
import type { SceneryId } from '../game/scenery/types';

const cache = new Map<SceneryId, HTMLCanvasElement>();

/** A small still of a scene, drawn once and copied for each use. */
export function sceneThumbnail(id: SceneryId): HTMLCanvasElement {
  let full = cache.get(id);
  if (!full) {
    const renderer = new SceneRenderer(getScenery(id));
    renderer.reset(renderer.scenery.previewAt ?? 40);
    full = makeSprite(W, H, (ctx) => renderer.draw(ctx));
    cache.set(id, full);
  }
  return makeSprite(160, 90, (ctx) => ctx.drawImage(full, 0, 0, 160, 90));
}
