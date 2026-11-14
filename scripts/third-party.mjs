// Rewrites the dependency tables in THIRD_PARTY.md from what is installed.
// Run with `npm run third-party` after any change to package.json.
// The sections outside the two markers are written by hand and left alone.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const START = "<!-- deps:start -->";
const END = "<!-- deps:end -->";

function installedDirs(args) {
  let out;
  try {
    out = execFileSync("npm", ["ls", "--all", "--parseable", ...args], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch (err) {
    // npm exits non-zero for peer-dependency notes but still prints the tree.
    out = err.stdout ?? "";
  }
  return out
    .split("\n")
    .map((line) => line.trim())
    .filter((dir) => dir && dir !== root);
}

function licenceFromFile(dir) {
  const file = readdirSync(dir).find((name) => /^licen[sc]e/i.test(name));
  if (!file) return null;
  const text = readFileSync(path.join(dir, file), "utf8");
  if (/Permission is hereby granted, free of charge/.test(text)) return "MIT";
  if (/Apache License\s+Version 2\.0/.test(text)) return "Apache-2.0";
  if (/Redistribution and use in source and binary forms/.test(text)) return "BSD";
  if (/ISC License|Permission to use, copy, modify, and\/or distribute/.test(text)) return "ISC";
  return `see ${file}`;
}

// Packages whose own metadata points at the wrong place.
const SOURCE_OVERRIDES = {
  "@sparkjsdev/spark": "https://github.com/sparkjsdev/spark/tree/v2.0.0-preview",
};

function sourceUrl(pkg) {
  if (SOURCE_OVERRIDES[pkg.name]) return SOURCE_OVERRIDES[pkg.name];
  const repo = typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url;
  let url = repo || pkg.homepage || "";
  url = url.replace(/^git\+/, "").replace(/^git:\/\//, "https://").replace(/\.git$/, "");
  url = url.replace(/^git@github\.com:/, "https://github.com/");
  url = url.replace(/^ssh:\/\/git@github\.com\//, "https://github.com/");
  if (/^[\w.-]+\/[\w.-]+$/.test(url)) url = `https://github.com/${url}`;
  if (/^github:/.test(url)) url = `https://github.com/${url.slice(7)}`;
  return url || `https://www.npmjs.com/package/${pkg.name}`;
}

function describe(dir) {
  const pkg = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"));
  let licence = typeof pkg.license === "string" ? pkg.license : pkg.license?.type;
  if (!licence || /^SEE LICEN[SC]E/i.test(licence)) licence = licenceFromFile(dir) ?? "UNKNOWN";
  return { name: pkg.name, version: pkg.version, licence, url: sourceUrl(pkg) };
}

function table(dirs) {
  const rows = new Map();
  for (const dir of dirs) {
    if (!existsSync(path.join(dir, "package.json"))) continue;
    const d = describe(dir);
    rows.set(`${d.name}@${d.version}`, d);
  }
  const sorted = [...rows.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version),
  );
  return [
    "| Package | Version | Licence | Source |",
    "| --- | --- | --- | --- |",
    ...sorted.map((d) => `| ${d.name} | ${d.version} | ${d.licence} | ${d.url} |`),
  ].join("\n");
}

const runtimeDirs = installedDirs(["--omit=dev"]);
const runtime = new Set(runtimeDirs);
const devDirs = installedDirs([]).filter((dir) => !runtime.has(dir));

const generated = [
  START,
  "",
  "### Runtime dependencies",
  "",
  "Installed for the app itself, including everything they pull in. Code from these can end up in the shipped bundle.",
  "",
  table(runtimeDirs),
  "",
  "### Development-only dependencies",
  "",
  "Build tools, type definitions and the desktop headset simulator. None of this ships in the production build.",
  "",
  table(devDirs),
  "",
  END,
].join("\n");

const file = path.join(root, "THIRD_PARTY.md");
const current = readFileSync(file, "utf8");
const from = current.indexOf(START);
const to = current.indexOf(END);
if (from === -1 || to === -1) {
  throw new Error(`THIRD_PARTY.md is missing the ${START} / ${END} markers.`);
}
writeFileSync(file, current.slice(0, from) + generated + current.slice(to + END.length));

const unknown = generated.match(/\| UNKNOWN \|/g)?.length ?? 0;
console.log(
  `THIRD_PARTY.md updated: ${runtimeDirs.length} runtime, ${devDirs.length} development packages.` +
    (unknown ? ` ${unknown} with no licence found; check them by hand.` : ""),
);
