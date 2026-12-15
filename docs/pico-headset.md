# PICO headset and CLI workflow

*Genii Ex Libris* runs in **PICO Browser** and the **PICO OS WebApp** runtime across PICO 4, PICO 4 Ultra, PICO 4 Pro / Enterprise, and PICO OS 6, alongside Meta Quest.

## Install PICO CLI (`@picoxr/pico-cli`)

Install the PICO CLI once per machine and initialize user-level host tools:

```bash
npm install -g @picoxr/pico-cli
pico-cli setup
pico-cli doctor
```

If `pico-cli` is not on `PATH`, `npm run pico` falls back to `npx @picoxr/pico-cli`.

## Run locally on a PICO headset or PICO Emulator

1. Turn on **Developer Mode** and **USB Debugging** on the PICO headset, or boot a PICO OS Emulator:
   ```bash
   pico-cli emulator start
   ```
2. Start the local HTTPS dev server:
   ```bash
   npm run dev          # https://localhost:8081
   ```
3. Check the attached target and open the book from your terminal:
   ```bash
   npm run pico -- status
   npm run pico -- open
   ```

For `localhost` and `127.0.0.1` addresses, `npm run pico -- open` forwards the port over ADB (`pico-cli adb reverse tcp:8081 tcp:8081`) before running `pico-cli url launch --url https://localhost:8081`. The Vite dev server excludes `PicoBrowser`, `PicoWebApp`, `PicoXR`, and `PICO` User-Agents from IWER simulator injection (`vite.config.ts`), so a physical PICO headset or PICO Emulator opening `localhost:8081` uses native WebXR.

> **Local HTTPS certificate:** `npm run dev` serves a local certificate through `vite-plugin-mkcert`. Accept the certificate warning once in PICO Browser (or install the root CA from `mkcert -CAROOT` on the device), or open a deployed HTTPS preview directly:
> ```bash
> npm run pico -- open https://better-books-jade.vercel.app/
> ```

## Launch as a standalone PICO WebApp

The build ships `public/manifest.webmanifest` and `public/icon.svg`. Pass `--webapp` to open the reader inside PICO OS's standalone WebApp container instead of a browser tab:

```bash
npm run pico -- open https://better-books-jade.vercel.app/ --webapp
```

## CLI helper reference (`scripts/pico.mjs`)

| Command | Action |
| --- | --- |
| `npm run pico -- status` | Runs `pico-cli --version`, `pico-cli device list`, and `pico-cli emulator status`. |
| `npm run pico -- doctor` | Runs `pico-cli doctor` to check SDK, ADB, and host plugin readiness. |
| `npm run pico -- reverse [port]` | Forwards `tcp:<port>` over ADB (defaults to `8081`). |
| `npm run pico -- open [url]` | Reverses a `localhost` port automatically, then opens `<url>` in PICO Browser. |
| `npm run pico -- open <url> --webapp` | Launches `<url>/manifest.webmanifest` via `pico-cli url launch --manifest-url`. |
| `npm run pico -- screenshot [path]` | Saves the current view to `output/pico-capture.png` (add `--spatial` for a 1920x1080 spatial FOV capture). |
| `npm run pico -- logs [--follow]` | Prints recent device logcat lines via `pico-cli log` (or streams with `--follow`). |

When multiple devices or emulators are attached, pass `--device <serial>` (or set `PICO_CLI_DEVICE=<serial>`). For wireless debugging, pair first with `pico-cli device connect <ip:port>`.

## WebXR platform adaptation details

- **Headset detection (`src/platform/landing.ts`, `src/index.ts`):** `isHeadsetUserAgent` matches `PicoBrowser`, `PicoWebApp`, `PicoXR`, and `\bPICO\b` alongside `OculusBrowser` and `Quest` so the landing page offers **Enter VR** and pinch instructions even when `navigator.xr.isSessionSupported` resolves late.
- **Hands-first input (`src/platform/handInput.ts`):** Supports both `generic-hand-select` synthetic gamepads and gamepad-less W3C `XRHand` sources whose pinches arrive through `XRSession` `selectstart` and `selectend` events (`SessionSelections`).
- **Controllers (`src/platform/inputVisuals.ts`):** PICO 4 and PICO 4 Ultra controllers render with the local brand-free handle stand-in and select with the trigger.
- **Eye aiming (`src/platform/launch.ts`, `src/platform/eyeAim.ts`):** Requests `gaze-tracking`, `eye-tracking`, and `eye-gaze-interaction` as optional WebXR features. If an older Chromium WebXR build rejects unrecognized optional tokens with `NotSupportedError`, `enterSession` retries once with standard W3C features while still surfacing `NotAllowedError` immediately on user denial. On hand-only PICO headsets or sessions without eye permission, the right leaf prompts **Point here** and uses hand-ray plus pinch.
- **Frame-rate governor (`src/platform/frameRate.ts`):** Supports PICO's 72 Hz and 90 Hz display rates, stepping down to 72 Hz only when 90 Hz misses frames across consecutive windows. Append `?debug=1` or `?targetFrameRate=90` to inspect and tune on device.
