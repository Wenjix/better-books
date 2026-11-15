// Save the marks and counts a deployment is serving, for the build to fall back on.
//
//   npm run snapshot -- https://your-deployment.example
//
// Writes public/marks-snapshot.json. If a request for marks fails or takes
// more than two seconds, the scene shows this snapshot plus the reader's own.
// The file records which circle it came from; a production build only ships a
// snapshot of the competition circle.
//
// For a deployment behind Vercel's protection, set VERCEL_AUTOMATION_BYPASS_SECRET.
import { readFileSync, writeFileSync } from "node:fs";

const site = (process.argv[2] ?? process.env.MARKS_URL ?? "").replace(/\/+$/, "");
if (!/^https?:\/\//.test(site)) {
  console.error("Give the site to read from: npm run snapshot -- https://your-deployment.example");
  process.exit(1);
}

const headers = {};
if (process.env.VERCEL_AUTOMATION_BYPASS_SECRET) {
  headers["x-vercel-protection-bypass"] = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
}

async function ask(path) {
  const response = await fetch(site + path, { headers, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return { body: await response.json(), circle: response.headers.get("x-marks-circle") };
}

const { plates } = JSON.parse(readFileSync("public/content/plates.json", "utf8"));
const snapshot = { circle: null, generatedAt: new Date().toISOString(), plates: {} };
try {
  for (const plate of plates) {
    const count = await ask(`/api/plates/${plate}/count`);
    const marks = await ask(`/api/plates/${plate}/marks`);
    snapshot.circle = count.circle;
    if (marks.body.marks.length === 0) continue; // nothing to fall back on
    snapshot.plates[plate] = {
      count: { marks: count.body.marks, readers: count.body.readers },
      marks: marks.body.marks,
    };
  }
} catch (err) {
  console.error(`The snapshot was not written: ${err.message}`);
  process.exit(1);
}

writeFileSync("public/marks-snapshot.json", `${JSON.stringify(snapshot, null, 2)}\n`);
const total = Object.values(snapshot.plates).reduce((sum, plate) => sum + plate.marks.length, 0);
console.log(`Wrote public/marks-snapshot.json: ${total} mark(s) from the "${snapshot.circle}" circle of ${site}.`);
