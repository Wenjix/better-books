import "./dev/simulatorCompat.js";
import { SessionMode, World } from "@iwsdk/core";
import { Color } from "three";
import { DESKTOP } from "./config.js";
import { readDebugOptions } from "./dev/debugOptions.js";
import { Experience, ExperienceSystem } from "./experience/experience.js";
import { DesktopLookSystem } from "./platform/desktopLook.js";
import { setupPageControls } from "./platform/enterXr.js";
import { useLocalInputVisuals } from "./platform/inputVisuals.js";
import { SeatSystem } from "./platform/seat.js";
import { createStage } from "./platform/stage.js";
import { TUNABLES, setTunable } from "./tunables.js";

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
  .then(async (world) => {
    world.scene.background = new Color(0x000000);

    useLocalInputVisuals(world);
    world
      .registerSystem(SeatSystem)
      .registerSystem(DesktopLookSystem)
      .registerSystem(ExperienceSystem);

    const stage = createStage(world);
    void setupPageControls(world);

    const debug = readDebugOptions(location.search);
    const look = world.getSystem(DesktopLookSystem);
    const experience = await Experience.create(world, stage, look, { plateId: debug.plate });
    world.getSystem(ExperienceSystem)!.experience = experience;

    if (debug.state) void experience.jumpTo(debug.state, debug.open);
    if (debug.panel && look) {
      void import("./dev/debugPanel.js").then((m) => m.createDebugPanel(world, experience, look));
    }

    if (import.meta.env.DEV) {
      // Handles for poking at the build from the browser console and from tests.
      Object.assign(window, {
        __plate: {
          world,
          experience,
          marks: experience.marks,
          seat: world.getSystem(SeatSystem),
          look,
          tunables: { values: TUNABLES, set: setTunable },
        },
      });
    }
  })
  .catch((err) => {
    console.error("[boot] Failed to create the world:", err);
    const failure = document.getElementById("boot-failure");
    if (failure) failure.hidden = false;
  });
