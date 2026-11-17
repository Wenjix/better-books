import { readWalkin } from "../walkin/meta.js";

/**
 * What the credits page says about a plate's walk-in clip: its own credit
 * line, which names what made it. Nothing for a plate without a clip, for an
 * entry the build would pass over, or while the walk-in is not let out: a
 * reader is credited only what a reader can be shown.
 */
export function walkinCredit(meta: { walkin?: unknown }, offered: boolean): string | null {
  if (!offered) return null;
  return readWalkin(meta)?.credit ?? null;
}
