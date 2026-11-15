import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { MarksStore, PlateDoc } from "../src/marks/service.js";

/**
 * Marks kept in files on this machine, for `npm run dev`. Nothing here is
 * deployed: the dev server uses it so the whole loop works with no account.
 */
export const DEV_STORE_DIR = ".marks-dev";

const etagOf = (text: string): string => createHash("sha1").update(text).digest("hex");

export function fileStore(root = DEV_STORE_DIR): MarksStore {
  const read = (key: string): { text: string | null; etag: string | null } => {
    try {
      const text = readFileSync(join(root, key), "utf8");
      return { text, etag: etagOf(text) };
    } catch {
      return { text: null, etag: null };
    }
  };
  return {
    async read(key) {
      const { text, etag } = read(key);
      return { doc: text ? (JSON.parse(text) as PlateDoc) : null, etag };
    },
    async write(key, doc, etag) {
      if (read(key).etag !== etag) return false;
      const path = join(root, key);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, JSON.stringify(doc));
      return true;
    },
  };
}
