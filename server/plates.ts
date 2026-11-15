import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The plates that may hold marks. The list is content, not code: adding a
 * plate means adding it to public/content/plates.json.
 */
export function readPlates(root = process.cwd()): string[] {
  const listed = JSON.parse(readFileSync(join(root, "public/content/plates.json"), "utf8")) as { plates?: unknown };
  if (!Array.isArray(listed.plates)) return [];
  return listed.plates.filter((id): id is string => typeof id === "string" && /^[A-Za-z0-9_-]+$/.test(id));
}
