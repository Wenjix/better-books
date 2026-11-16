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

/** The number of the latest reading of a request among `names`, or 0 if there is none. */
export function latestTake(names, base) {
  const pattern = new RegExp(`^${escape(base)}(?:__t(\\d+))?\\.mp3$`);
  let latest = 0;
  for (const name of names) {
    const match = pattern.exec(name);
    if (match) latest = Math.max(latest, match[1] ? Number(match[1]) : 1);
  }
  return latest;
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
