import { existsSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import { injectIWER } from "@iwsdk/vite-plugin-iwer";
import { defineConfig, type Plugin } from "vite";
import mkcert from "vite-plugin-mkcert";
// @ts-expect-error A plain script module, shared with the marks commands.
import { snapshotForBuild } from "./scripts/lib/marks.mjs";
// @ts-expect-error A plain script module, tested on its own.
import { analyseBundle, bundleReport } from "./scripts/lib/bundle.mjs";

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
 * The audition page (audition.html) and its helper, in the dev server only:
 * every take the audio scripts have kept can be played, and the keeper for
 * each sound marked. Neither is part of a build.
 */
function auditionPage(): Plugin {
  return {
    name: "audition-page",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith("/__auditions/")) return next();
        try {
          const auditions = await server.ssrLoadModule("/server/auditions.ts");
          await auditions.serveAuditions(req, res, server.config.root);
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

/**
 * The framework still asks Three.js for its HDR loader by an old name, and
 * Three.js writes a deprecation warning to the console every time the page
 * starts. Nothing here loads an HDR image. This hands the framework the same
 * loader under the old name without the notice, so that a warning in the
 * console always means something of ours.
 */
function quietHdrLoader(): Plugin {
  return {
    name: "quiet-hdr-loader",
    apply: "build",
    load(id) {
      if (!id.replace(/\\/g, "/").endsWith("/three/examples/jsm/loaders/RGBELoader.js")) return null;
      return [
        'import { HDRLoader } from "./HDRLoader.js";',
        "class RGBELoader extends HDRLoader {}",
        "export { RGBELoader };",
      ].join("\n");
    },
  };
}

/**
 * After a build, say what a reader downloads before the book can be used and
 * what waits until it is asked for, and where the large packages landed. The
 * splat renderer must stay outside the first bundle: it is only for a plate
 * whose scene type is "world". The report is printed and written to
 * bundle-report.txt.
 */
function bundleReporter(): Plugin {
  return {
    name: "bundle-report",
    apply: "build",
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle)
        .filter((file) => file.type === "chunk")
        .map((chunk) => ({
          fileName: chunk.fileName,
          isEntry: chunk.isEntry,
          facadeModuleId: chunk.facadeModuleId,
          imports: chunk.imports,
          dynamicImports: chunk.dynamicImports,
          modules: Object.keys(chunk.modules),
          bytes: Buffer.byteLength(chunk.code),
        }));
      const found = analyseBundle(chunks, "index.html", {
        "SparkJS (splat renderer)": "/@sparkjsdev/spark/",
        "Three.js": "/node_modules/three/",
        IWSDK: "/@iwsdk/",
        "Havok physics": "/@babylonjs/havok/",
      });
      const text = bundleReport(found);
      writeFileSync(path.resolve(__dirname, "bundle-report.txt"), `${text}\n`);
      console.log(`\n${text}\n`);
      const spark = found.packages.find((p: { name: string }) => p.name.startsWith("SparkJS"));
      if (spark?.inFirst) this.error("The splat renderer is in the first bundle. It must be reached only through a dynamic import.");
    },
  };
}

export default defineConfig({
  plugins: [
    deduplicateThree(),
    marksService(),
    auditionPage(),
    snapshotGuard(),
    quietHdrLoader(),
    bundleReporter(),
    mkcert(),
    injectIWER({
      device: "metaQuest3",
      activation: "localhost",
      // Do not replace native WebXR when a Quest or PICO headset/emulator opens localhost over adb reverse.
      userAgentException: /OculusBrowser|\bQuest\b|PicoBrowser|PicoWebApp|PicoXR|\bPICO\b/i,
      verbose: true,
    }),
    {
      name: "iwer-hands-by-default",
      apply: "serve",
      transform(code, id) {
        if (id !== "\0/@iwer-injection-runtime") return null;
        // The pinned injector has no input-mode option. The toolbar copies
        // the device default during startup, before the app receives it.
        return code.replace('primaryInputMode:"controller"', 'primaryInputMode:"hand"');
      },
    },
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
    rollupOptions: { input: { main: "./index.html", credits: "./credits.html", privacy: "./privacy.html" } },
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
