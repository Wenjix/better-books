/**
 * What a reader downloads before the book can be used, and what waits until
 * it is asked for. Worked out from the chunks the build produced; kept apart
 * from the build so it can be tested.
 *
 * A chunk is { fileName, isEntry, facadeModuleId, imports, dynamicImports, modules, bytes }.
 */

/**
 * `page` is the HTML file whose first bundle is wanted. `packages` maps a name
 * to a piece of path that marks its modules, for example "/@sparkjsdev/spark/".
 */
export function analyseBundle(chunks, page, packages) {
  const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const entry = chunks.find((chunk) => chunk.isEntry && (chunk.facadeModuleId ?? "").endsWith(`/${page}`));
  if (!entry) return { first: [], firstBytes: 0, lazy: [], packages: [] };

  // The first bundle: the entry and everything reached from it by plain imports.
  const first = new Set();
  const walk = (name, into) => {
    const chunk = byName.get(name);
    if (!chunk || into.has(chunk)) return;
    into.add(chunk);
    for (const next of chunk.imports) walk(next, into);
  };
  walk(entry.fileName, first);

  // Everything else that can be reached, through at least one import() that waits to be asked.
  const lazy = new Set();
  const seen = new Set();
  const follow = (chunk) => {
    if (seen.has(chunk)) return;
    seen.add(chunk);
    for (const name of chunk.dynamicImports) {
      const reached = new Set();
      walk(name, reached);
      for (const found of reached) {
        if (!first.has(found)) lazy.add(found);
        follow(found);
      }
    }
    for (const name of chunk.imports) {
      const next = byName.get(name);
      if (next) follow(next);
    }
  };
  follow(entry);

  return {
    first: [...first],
    firstBytes: [...first].reduce((sum, chunk) => sum + chunk.bytes, 0),
    lazy: [...lazy],
    packages: Object.entries(packages).map(([name, marker]) => {
      const holding = chunks.filter((chunk) => chunk.modules.some((id) => id.includes(marker)));
      return { name, files: holding.map((chunk) => chunk.fileName), inFirst: holding.some((chunk) => first.has(chunk)) };
    }),
  };
}

const megabytes = (bytes) => `${(bytes / 1e6).toFixed(2)} MB`;

/** The analysis as a few lines of text. */
export function bundleReport(found) {
  const lines = [`First bundle: ${found.first.length} file(s), ${megabytes(found.firstBytes)} before compression`];
  for (const chunk of found.first) lines.push(`  ${chunk.fileName}  ${megabytes(chunk.bytes)}`);
  lines.push(`Fetched only when asked for: ${found.lazy.length} file(s)`);
  for (const chunk of found.lazy) lines.push(`  ${chunk.fileName}  ${megabytes(chunk.bytes)}`);
  lines.push("Where each package landed:");
  const width = Math.max(...found.packages.map((p) => p.name.length), 0);
  for (const p of found.packages) {
    const where = p.files.length === 0 ? "in no chunk at all" : p.inFirst ? "in the first bundle" : "outside the first bundle";
    lines.push(`  ${p.name.padEnd(width)}  ${where}  ${p.files.join(", ")}`.trimEnd());
  }
  return lines.join("\n");
}
