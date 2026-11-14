# The Borodino Plate

An illustrated edition of *War and Peace* where the plate opens. A seated, hands-only WebXR scene for Meta Quest, about 3½ minutes long. It also runs in a desktop browser with a mouse.

Status: **M0, scaffold.** The world boots, the viewer is pinned to the seat, and one test target answers a pinch, a controller trigger and a mouse click. The book, the plates and the marks are not built yet.

## Run it

Node 20.19 or later.

```bash
npm install
npm run dev          # https://localhost:8081
```

`npm run dev` serves three ways of looking at the same build:

| Mode | How | Input |
| --- | --- | --- |
| Plain desktop | Open the page. Do nothing else. | Drag to look, click to pinch. |
| Headset simulator | Open the page on `localhost` and press **Enter VR** (or the simulator's own **Enter XR** pill). | The simulator's on-page hands and controllers. |
| Real headset | Open the `Network` URL from the dev server in the Quest browser and press **Enter VR**. Not yet tried on a device; expect a certificate warning for the local HTTPS address. | Point and pinch, or a controller trigger. |

The simulator is injected by the dev server only. To see exactly what a visitor without a headset gets:

```bash
npm run build && npm run preview
```

Other scripts:

```bash
npm run typecheck    # tsc, no output
npm run third-party  # refresh the dependency tables in THIRD_PARTY.md
```

## Rules this build keeps

- **Point-and-pinch only.** Every interaction is a ray on a visible target plus a pinch. Use `PinchTarget` (`src/platform/pinch.ts`) for all of them; it also handles the mouse and controller cases. Do not listen for `click` directly: the pointer library drops any press longer than 300 ms.
- **Seated and fixed.** No locomotion, no grabbing. `SeatSystem` recentres the viewer on the seat when a session starts.
- **Nothing from third-party servers at runtime.** Hand models are served from `public/input-profiles`. Controllers get a plain stand-in shape made in code.
- **No brand names or logos** in the UI or in shipped assets.
- **Every third-party dependency and asset is listed** in [`THIRD_PARTY.md`](THIRD_PARTY.md).

## Layout

```
src/
  index.ts                 boot: world options, systems, the M0 test target
  config.ts                every tunable number
  platform/
    stage.ts               the two scene roots: pinchable content, and heavy backdrop
    pinch.ts               PinchTarget: the one interaction
    seat.ts                recentre on session start
    desktopLook.ts         mouse and touch look when there is no headset
    inputVisuals.ts        local hand models, stand-in controllers
    enterXr.ts             the Enter VR button and the desktop hint
  dev/
    testTarget.ts          M0 check; delete when the book arrives
    simulatorCompat.ts     lets the desktop simulator start a session
  gaussianSplatLoader.ts   from the starter kit, unchanged; not loaded until a splat scene needs it
  gaussianSplatAnimator.ts from the starter kit, unchanged
  uiPanel.ts               from the starter kit: keeps UI drawn over splats
public/input-profiles/     hand models (MIT)
scripts/third-party.mjs    generates the tables in THIRD_PARTY.md
```

Content goes under the `stage` root if it can be pinched and under `backdrop` if it is heavy and only looked at. Only the stage is raycast.

## Credits

Started from the [SensAI WebXR world-models starter kit](https://github.com/V4C38/sensai-webxr-worldmodels) (MIT), which brings IWSDK, SparkJS and Three.js together with Vite. Its licence notice is in [`LICENSE`](LICENSE). Full list of third-party code and assets: [`THIRD_PARTY.md`](THIRD_PARTY.md).
