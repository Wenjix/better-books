import "./dev/simulatorCompat.js";
import { SessionMode, World } from "@iwsdk/core";
import { Color } from "three";
import { DESKTOP } from "./config.js";
import { addTestTarget } from "./dev/testTarget.js";
import { DesktopLookSystem } from "./platform/desktopLook.js";
import { setupPageControls } from "./platform/enterXr.js";
import { useLocalInputVisuals } from "./platform/inputVisuals.js";
import { SeatSystem } from "./platform/seat.js";
import { createStage } from "./platform/stage.js";

// The splat loader (gaussianSplatLoader.ts) is deliberately not imported here.
// It pulls in the splat renderer, which the opening states do not need; the
// "world" scene will import it on demand.

const container = document.getElementById("scene-container") as HTMLDivElement;

World.create(container, {
  assets: {},
  xr: {
    sessionMode: SessionMode.ImmersiveVR,
    offer: "always",
    // Hands are the primary input. Optional, so controllers and the desktop
    // simulator still get a session.
    features: { handTracking: true, layers: true },
  },
  render: {
    fov: DESKTOP.fov,
    defaultLighting: false,
  },
  features: {
    // Seated and fixed: the viewer never moves, and nothing can be grabbed.
    locomotion: false,
    grabbing: false,
    physics: false,
    sceneUnderstanding: false,
  },
})
  .then((world) => {
    world.scene.background = new Color(0x000000);

    useLocalInputVisuals(world);
    world.registerSystem(SeatSystem).registerSystem(DesktopLookSystem);

    const { stage } = createStage(world);
    const testTarget = addTestTarget(stage, world.renderer.domElement);

    void setupPageControls(world);

    if (import.meta.env.DEV) {
      // Handles for poking at the build from the browser console and from tests.
      Object.assign(window, {
        __plate: {
          world,
          testTarget,
          seat: world.getSystem(SeatSystem),
          look: world.getSystem(DesktopLookSystem),
        },
      });
    }
  })
  .catch((err) => {
    console.error("[boot] Failed to create the world:", err);
    const failure = document.getElementById("boot-failure");
    if (failure) failure.hidden = false;
  });
