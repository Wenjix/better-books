import { existsSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import { injectIWER } from "@iwsdk/vite-plugin-iwer";
import { defineConfig, type Plugin } from "vite";
import mkcert from "vite-plugin-mkcert";
// @ts-expect-error A plain script module, shared with the marks commands.
import { snapshotForBuild } from "./scripts/lib/marks.mjs";

const threePkg = path.resolve(__dirname, "node_modules/three");

/**
 * Redirect IWSDK's bundled super-three@0.177.0 imports to the project's
 * single Three.js instance, preventing duplicate Three.js modules and the
 * resulting "Can not resolve #include <splatDefines>" shader error.
 */
function deduplicateThree(): Plugin {
  const bundledThreeRe =
    /node_modules\/@iwsdk\/core\/dist\/node_modules\/\.pnpm\/super-three@[\d.]+\/node_modules\/super-three\/(.*)/;

  return {
    name: "deduplicate-three",
    enforce: "pre",
    resolveId(source, importer) {
      if (!importer) return null;

      const resolved = source.startsWith(".")
        ? path.resolve(path.dirname(importer), source)
        : null;
      const target = resolved ?? source;
      const match = target.match(bundledThreeRe);
      if (match) {
        return path.join(threePkg, match[1]);
      }
      return null;
    },
  };
}

/**
 * The marks service inside the dev server: /api/... is answered by the same
 * code the deployed functions run, with files on this machine for a store.
 */
function marksService(): Plugin {
  return {
    name: "marks-service",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith("/api/")) return next();
        try {
          const dev = await server.ssrLoadModule("/server/dev.ts");
          await dev.serveNode(req, res);
        } catch (err) {
          next(err);
        }
      });
    },
  };
}

/**
 * A production build shows the competition circle only. If the marks snapshot
 * in public/ was taken from any other circle, the built copy is emptied, so
 * marks left while testing can never appear on the judged site.
 */
function snapshotGuard(): Plugin {
  return {
    name: "marks-snapshot-guard",
    apply: "build",
    closeBundle() {
      const built = path.resolve(__dirname, "dist/marks-snapshot.json");
      if (!existsSync(built)) return;
      const checked = snapshotForBuild(JSON.parse(readFileSync(built, "utf8")), process.env.VERCEL_ENV);
      if (!checked.emptied) return;
      writeFileSync(built, `${JSON.stringify(checked.snapshot, null, 2)}\n`);
      this.warn("marks-snapshot.json is not from the competition circle: the production build ships it empty.");
    },
  };
}

export default defineConfig({
  plugins: [
    deduplicateThree(),
    marksService(),
    snapshotGuard(),
    mkcert(),
    injectIWER({
      device: "metaQuest3",
      activation: "localhost",
      verbose: true,
    }),
  ],
  resolve: {
    alias: {
      three: threePkg,
    },
    dedupe: ["three"],
  },
  server: { host: "0.0.0.0", port: 8081, open: true },
  build: {
    outDir: "dist",
    sourcemap: process.env.NODE_ENV !== "production",
    target: "esnext",
    rollupOptions: { input: "./index.html" },
  },
  esbuild: { target: "esnext" },
  optimizeDeps: {
    exclude: ["@babylonjs/havok"],
    esbuildOptions: { target: "esnext" },
  },
  define: {
    // One switch for the scene and the service: FEATURE_LIKES=1.
    __FEATURE_LIKES__: JSON.stringify(process.env.FEATURE_LIKES === "1"),
  },
  publicDir: "public",
  base: "./",
});
