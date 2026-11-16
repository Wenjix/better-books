// Which generations are already kept in auditions/, and what a new one is called.
//
// Two rules. A generation that was paid for is never written over: a fresh
// reading of the same request is kept beside the earlier one. And a take
// only counts for a sound if it was made for what is wanted now: after a
// description or a length changes, the old takes are still there to listen
// to, but they are not what the build asks for any more.

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The file stem of a request's nth reading: the first plainly, later ones numbered. */
export const takeName = (base, n) => (n <= 1 ? base : `${base}__t${n}`);

/** The take numbers of a request that have a file of the given kind among `names`. */
function numbered(names, base, extension) {
  const pattern = new RegExp(`^${escape(base)}(?:__t(\\d+))?\\.${extension}$`);
  const found = new Set();
  for (const name of names) {
    const match = pattern.exec(name);
    if (match) found.add(match[1] ? Number(match[1]) : 1);
  }
  return found;
}

/**
 * The number of the latest whole reading of a request among `names`, or 0 if
 * there is none. A reading is whole when both its sound and its times are
 * there: a run that stopped between saving the two leaves half of one, which
 * is passed over, so an earlier whole reading is still found.
 */
export function latestTake(names, base) {
  const sounds = numbered(names, base, "mp3");
  const times = numbered(names, base, "json");
  let latest = 0;
  for (const n of sounds) if (times.has(n)) latest = Math.max(latest, n);
  return latest;
}

/** The number for a fresh reading: one past every file there is, half-made ones included, so none is written over. */
export function nextTake(names, base) {
  return Math.max(0, ...numbered(names, base, "mp3"), ...numbered(names, base, "json")) + 1;
}

/** Whether a take's own record says it was made for what is wanted now. */
export function sameRequest(made, wanted) {
  return Boolean(made) && made.prompt === wanted.prompt && made.seconds === wanted.seconds && Boolean(made.loop) === Boolean(wanted.loop) && made.promptInfluence === wanted.promptInfluence;
}

/** The number for the next take of a sound from a model: one past the highest there is. */
export function nextIndex(names, id, tag) {
  const pattern = new RegExp(`^${escape(id)}__${escape(tag)}__v(\\d+)\\.(mp3|wav)$`);
  let highest = 0;
  for (const name of names) {
    const match = pattern.exec(name);
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return highest + 1;
}
