// Pure command planning for scripts/pico.mjs, tested without a connected headset.

export const DEFAULT_LOCAL_URL = "https://localhost:8081";
export const DEFAULT_PORT = 8081;

export function isLocalhostUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

export function portFromUrl(rawUrl, fallback = DEFAULT_PORT) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.port) return Number(parsed.port);
    return parsed.protocol === "https:" ? 443 : 80;
  } catch {
    return fallback;
  }
}

export function toManifestUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  if (/(\.webmanifest|manifest\.json)$/i.test(parsed.pathname)) return parsed.toString();
  const basePath = parsed.pathname.endsWith("/")
    ? parsed.pathname
    : parsed.pathname.replace(/\/[^/]*$/, "/");
  parsed.pathname = `${basePath}manifest.webmanifest`;
  parsed.search = "";
  parsed.hash = "";
  return parsed.toString();
}

export function parsePicoArgs(argv, env = {}) {
  const positionals = [];
  let device = env.PICO_CLI_DEVICE || "";
  let webapp = false;
  let spatial = false;
  let follow = false;
  let lines = "100";

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if ((arg === "--device" || arg === "-d") && argv[i + 1]) {
      device = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--device=")) {
      device = arg.slice("--device=".length);
    } else if (arg === "--webapp") {
      webapp = true;
    } else if (arg === "--spatial") {
      spatial = true;
    } else if (arg === "--follow" || arg === "-f") {
      follow = true;
    } else if ((arg === "--lines" || arg === "-n") && argv[i + 1]) {
      lines = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--lines=")) {
      lines = arg.slice("--lines=".length);
    } else {
      positionals.push(arg);
    }
  }

  const [command = "status", target] = positionals;
  return { command, target, device, webapp, spatial, follow, lines };
}

function withDevice(args, device) {
  return device ? [...args, "--device", device] : args;
}

/**
 * Returns the ordered list of `pico-cli` subcommand argument arrays to run,
 * or `{ error }` when usage is invalid.
 */
export function planPicoCommands(parsed) {
  const { command, target, device, webapp, spatial, follow, lines } = parsed;

  if (command === "status") {
    return {
      steps: [
        ["--version"],
        ["device", "list"],
        ["emulator", "status"],
      ],
    };
  }

  if (command === "doctor") {
    return { steps: [["doctor"]] };
  }

  if (command === "reverse") {
    const port = target ? Number(target) : DEFAULT_PORT;
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return { error: `Port "${target}" is not between 1 and 65535.` };
    }
    return {
      steps: [withDevice(["adb", "reverse", `tcp:${port}`, `tcp:${port}`], device)],
    };
  }

  if (command === "open") {
    const url = target || DEFAULT_LOCAL_URL;
    try {
      new URL(url);
    } catch {
      return { error: `"${url}" is not a full HTTP(S) URL.` };
    }
    const steps = [];
    if (isLocalhostUrl(url)) {
      const port = portFromUrl(url);
      steps.push(withDevice(["adb", "reverse", `tcp:${port}`, `tcp:${port}`], device));
    }
    const launchArgs = webapp
      ? ["url", "launch", "--manifest-url", toManifestUrl(url)]
      : ["url", "launch", "--url", url];
    steps.push(withDevice(launchArgs, device));
    return { steps };
  }

  if (command === "screenshot") {
    const out = target || "output/pico-capture.png";
    const args = ["capture", "screenshot"];
    if (spatial) args.push("--spatial", "--size", "1920x1080");
    args.push("--out", out, "--replace");
    return { steps: [withDevice(args, device)], out };
  }

  if (command === "logs") {
    const args = ["log"];
    if (follow) args.push("--follow");
    else args.push("--lines", String(lines));
    return { steps: [withDevice(args, device)] };
  }

  return {
    error:
      "Use: npm run pico -- status | doctor | reverse [port] | open [url] [--webapp] | screenshot [path] [--spatial] | logs [--follow] [--device <id>]",
  };
}
