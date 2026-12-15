// PICO headset and PICO Emulator helper built around @picoxr/pico-cli.
//
//   npm run pico -- status                       CLI version, connected headsets, emulator status
//   npm run pico -- doctor                       full PICO CLI environment check
//   npm run pico -- reverse [port]               forward localhost:<port> over ADB (default 8081)
//   npm run pico -- open [url] [--webapp]        open in PICO Browser (or as a PICO WebApp)
//   npm run pico -- screenshot [out] [--spatial] capture current view to output/pico-capture.png
//   npm run pico -- logs [--follow]              read recent or live logcat from the target
//
// Pass `--device <serial>` (or set `PICO_CLI_DEVICE`) when more than one device is attached.
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { parsePicoArgs, planPicoCommands } from "./lib/pico.mjs";

function resolvePicoLauncher() {
  const probe = spawnSync("pico-cli", ["--version"], { stdio: "ignore" });
  if (!probe.error && probe.status === 0) {
    return { bin: "pico-cli", prefix: [] };
  }
  return { bin: "npx", prefix: ["--yes", "@picoxr/pico-cli"] };
}

const parsed = parsePicoArgs(process.argv.slice(2), process.env);
const plan = planPicoCommands(parsed);

if (plan.error) {
  console.error(plan.error);
  process.exit(1);
}

if (plan.out) {
  mkdirSync(path.dirname(path.resolve(plan.out)), { recursive: true });
}

const launcher = resolvePicoLauncher();

for (const args of plan.steps) {
  const result = spawnSync(launcher.bin, [...launcher.prefix, ...args], {
    stdio: "inherit",
    env: process.env,
  });
  if (result.error) {
    console.error(`Could not launch ${launcher.bin}: ${result.error.message}`);
    process.exit(1);
  }
  // In `status`, emulator status can exit non-zero when no emulator bundle is installed yet; keep going.
  if (result.status !== 0 && parsed.command !== "status") {
    process.exit(result.status ?? 1);
  }
}
