// Clear every mark in one circle.
//
//   npm run marks:purge -- dev                 the deployed store's dev circle
//   npm run marks:purge -- dev --local         this machine's dev-server store
//   npm run marks:purge -- competition --yes-delete-competition
//
// The deployed store needs BLOB_READ_WRITE_TOKEN; `vercel env pull .env.local` fetches it.
import { rmSync } from "node:fs";
import { join } from "node:path";
import { purgePlan } from "./lib/marks.mjs";

try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local: the environment is used as it is.
}

const plan = purgePlan(process.argv.slice(2), process.env);
if (!plan.ok) {
  console.error(plan.message);
  process.exit(1);
}

const prefix = `marks/${plan.circle}/`;
if (plan.store === "local") {
  rmSync(join(".marks-dev", prefix), { recursive: true, force: true });
  console.log(`Cleared the "${plan.circle}" circle in this machine's dev store.`);
} else {
  const { del, list } = await import("@vercel/blob");
  let cleared = 0;
  let cursor;
  do {
    const page = await list({ prefix, cursor });
    if (page.blobs.length > 0) await del(page.blobs.map((blob) => blob.url));
    cleared += page.blobs.length;
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  console.log(`Cleared the "${plan.circle}" circle: ${cleared} plate document(s) deleted.`);
}
