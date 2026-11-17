import type { Fault } from "./debugOptions.js";

/**
 * Faults switched on from the URL (?fail=image,depth,audio,sounds,marks,walkin), to prove
 * that each failure steps down instead of stopping the experience.
 *
 * They are made inside the build rather than by breaking a request, so the
 * step down is all that shows: no failed request clutters the console.
 */
const active = new Set<Fault>();
let pictureFailed = false;

export function setFaults(faults: Iterable<Fault>): void {
  active.clear();
  for (const fault of faults) active.add(fault);
  pictureFailed = false;
}

export function faultOn(fault: Fault): boolean {
  return active.has(fault);
}

/**
 * Whether this load of a plate's picture should fail. With ?fail=image the
 * first one does and later ones do not, so the reader's retry can be seen to work.
 */
export function takePictureFault(): boolean {
  if (!active.has("image") || pictureFailed) return false;
  pictureFailed = true;
  return true;
}
