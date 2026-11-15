/** Rules for the marks commands, kept apart from the commands so they can be tested. */

const CIRCLE_NAME = /^[a-z0-9-]{1,32}$/;
const COMPETITION = "competition";
const YES_COMPETITION = "--yes-delete-competition";

export function emptySnapshot() {
  return { circle: null, generatedAt: null, plates: {} };
}

/**
 * What `npm run marks:purge` should do for these arguments, or why it will
 * not. The competition circle is only ever cleared with its own explicit flag.
 */
export function purgePlan(args, env) {
  const refuse = (message) => ({ ok: false, message });
  const flags = args.filter((a) => a.startsWith("--"));
  const names = args.filter((a) => !a.startsWith("--"));
  const unknown = flags.find((f) => f !== "--local" && f !== YES_COMPETITION);
  if (unknown) return refuse(`Unknown option ${unknown}.`);
  if (names.length !== 1) return refuse("Name one circle to clear: npm run marks:purge -- dev");
  const [circle] = names;
  if (!CIRCLE_NAME.test(circle)) return refuse(`"${circle}" is not a circle name.`);

  const local = flags.includes("--local");
  if (circle === COMPETITION) {
    if (local) return refuse("This machine's dev store has no competition circle.");
    if (!flags.includes(YES_COMPETITION)) {
      return refuse(`Refusing to clear the competition circle. If you mean it, add ${YES_COMPETITION}.`);
    }
  }
  if (local) return { ok: true, circle, store: "local" };
  if (!env.BLOB_READ_WRITE_TOKEN) {
    return refuse(
      "No BLOB_READ_WRITE_TOKEN in the environment. Run `vercel env pull .env.local` first, " +
        "or add --local to clear this machine's dev store.",
    );
  }
  return { ok: true, circle, store: "blob" };
}

/**
 * The snapshot a build may ship. A production build shows the competition
 * circle and nothing else, so a snapshot taken from any other circle is
 * emptied there: marks left while testing must never appear to a judge.
 */
export function snapshotForBuild(snapshot, vercelEnv) {
  const hasMarks = snapshot && typeof snapshot.plates === "object" && Object.keys(snapshot.plates ?? {}).length > 0;
  if (vercelEnv === "production" && hasMarks && snapshot.circle !== COMPETITION) {
    return { snapshot: emptySnapshot(), emptied: true };
  }
  return { snapshot, emptied: false };
}
