// Lets a script use the build's own TypeScript (the tunables, the checks)
// without a second copy of it. Vite loads the module; no dev-server plugins, no network.

import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** `use` is given a function that loads a module by its path from the repository root, e.g. "/src/tunables.ts". */
export async function withTs(use) {
  const vite = await createServer({
    root,
    configFile: false,
    logLevel: "error",
    appType: "custom",
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    return await use((file) => vite.ssrLoadModule(file));
  } finally {
    await vite.close();
  }
}
