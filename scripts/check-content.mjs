// Checks everything under public/content. Run it before a release:
//
//   npm run check:content
//   npm run check:content -- path/to/another/content/folder
//
// It fails (exit code 1) when a note has no source or runs past 25 words, a
// file that another file names is missing, a picture is larger than 4096 px,
// a depth map is not 16-bit or not in the picture's proportions, a timing
// file does not match its text, or the generated audio is missing, the wrong
// length for the tunables, off its level, or a loop that does not meet itself.
//
// The rules themselves are in src/content/check.ts, shared with the app and
// covered by unit tests. This file only reads the disk and prints.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const content = path.resolve(process.argv[2] ?? path.join(root, "public", "content"));

// Vite loads the TypeScript rules for us; no dev-server plugins, no network.
const vite = await createServer({
  root,
  configFile: false,
  logLevel: "error",
  appType: "custom",
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});

try {
  const { checkContent } = await vite.ssrLoadModule("/src/content/check.ts");
  // A plate's own shape is laid over the shared tunables, so it is checked against them.
  const { TUNABLES } = await vite.ssrLoadModule("/src/tunables.ts");
  const platesDir = path.join(content, "plates");
  const problems = checkContent({
    read(file) {
      const full = path.join(content, file);
      return existsSync(full) && statSync(full).isFile() ? new Uint8Array(readFileSync(full)) : null;
    },
    digest(file) {
      const full = path.join(content, file);
      return existsSync(full) && statSync(full).isFile() ? createHash("sha256").update(readFileSync(full)).digest("hex") : null;
    },
    plates() {
      return existsSync(platesDir) ? readdirSync(platesDir).filter((name) => statSync(path.join(platesDir, name)).isDirectory()) : [];
    },
  }, TUNABLES);

  if (problems.length === 0) {
    console.log("Content check passed.");
  } else {
    console.error(`Content check failed: ${problems.length} problem${problems.length === 1 ? "" : "s"}.`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exitCode = 1;
  }
} finally {
  await vite.close();
}
