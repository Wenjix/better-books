import type { PlateMeta } from "../content/content.js";

/**
 * The seam for the "world" scene type: a plate shown as a splat the reader
 * sits inside, instead of a relief.
 *
 * This module is only ever reached through a dynamic import, from the one
 * place a plate's scene type is read (content.ts). The splat renderer it
 * re-exports is large; keeping it behind this seam keeps it out of the bundle
 * every reader downloads. `npm run build` prints where it landed.
 *
 * The world scene itself is not built. Whether it will be is the owner's
 * decision, waiting on a test of the splat. Until then a plate that asks for
 * it steps down to its relief, and from there to a flat canvas if it has no
 * depth.
 */
export { GaussianSplatLoader, GaussianSplatLoaderSystem } from "../gaussianSplatLoader.js";

export async function prepareWorld(id: string, meta: PlateMeta): Promise<never> {
  if (!meta.world?.file) throw new Error(`plates/${id}/meta.json asks for a world but names no world file`);
  throw new Error("the world scene is not built yet");
}
