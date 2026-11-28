import "./dev/simulatorCompat.js";
import { SessionMode, VisibilityState, World } from "@iwsdk/core";
import { Color } from "three";
import { DESKTOP } from "./config.js";
import { readDebugOptions } from "./dev/debugOptions.js";
import { setFaults } from "./dev/faults.js";
import { Experience, ExperienceSystem } from "./experience/experience.js";
import { FEATURE_WALKIN } from "./features.js";
import { type Progress, ProgressStore } from "./experience/progress.js";
import { visitLine } from "./experience/visitLine.js";
import { DEMO_PROGRESS, DemoSocialStore } from "./social/store.js";
import { browserStorage } from "./marks/storage.js";
import { DesktopLookSystem } from "./platform/desktopLook.js";
import { followFrameRate } from "./platform/frameRate.js";
import { enterSession } from "./platform/launch.js";
import { installHandInput } from "./platform/handInput.js";
import { useLocalInputVisuals } from "./platform/inputVisuals.js";
import { Landing, UNSUPPORTED, canDraw, headsetOnOffer } from "./platform/landing.js";
import { problems } from "./platform/problems.js";
import { SeatSystem } from "./platform/seat.js";
import { createStage } from "./platform/stage.js";
import { followXrQuality } from "./platform/xrQuality.js";
import { TUNABLES, applyUrlTunables, setTunable } from "./tunables.js";

// The splat renderer is deliberately not imported here, or anywhere the first
// bundle reaches. It is large, and only a plate whose scene type is "world"
// needs it: content.ts fetches it then, through src/world/world.ts.

const landing = new Landing(document);
const debug = readDebugOptions(location.search);

// Anything nobody catches is counted, so a run can be shown to have had none,
// and kept for the in-headset panel.
problems.watch(window);
setFaults(debug.fail);

// Every tunable can be set from the URL by its own name: tuning needs no rebuild.
const fromUrl = applyUrlTunables(location.search);
if (fromUrl.applied.length > 0) console.info(`[tunables] Set from the URL: ${fromUrl.applied.join(", ")}.`);
for (const name of fromUrl.refused) problems.note(`The URL's value for "${name}" is not one that tunable can take; it was left as it is.`);

async function boot(): Promise<void> {
  if (!canDraw(document)) {
    landing.fail(UNSUPPORTED);
    return;
  }
  const container = document.getElementById("scene-container") as HTMLDivElement;
  const world = await World.create(container, {
    assets: {},
    xr: {
      sessionMode: SessionMode.ImmersiveVR,
      offer: "none",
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
  });
  world.scene.background = new Color(0x000000);

  installHandInput(world);
  useLocalInputVisuals(world);
  world.registerSystem(SeatSystem).registerSystem(DesktopLookSystem).registerSystem(ExperienceSystem);
  followXrQuality(world);
  // If the scene cannot hold the headset's frame rate, ask for the next one down rather than stutter.
  followFrameRate(world, world.getSystem(ExperienceSystem)!.eachFrame);

  const stage = createStage(world);
  const look = world.getSystem(DesktopLookSystem);
  const seat = world.getSystem(SeatSystem);
  const demo = new URLSearchParams(location.search).get("social") === "demo" ? new DemoSocialStore(browserStorage()) : undefined;
  const progress = new ProgressStore(browserStorage(), demo ? DEMO_PROGRESS : undefined);
  const demoLink = document.querySelector<HTMLAnchorElement>("#demo-entry")!;
  if (demo) {
    demoLink.hidden = true;
    document.querySelector(".line")!.textContent = "Demo friends · fictional profiles. Point, pinch and release with either hand.";
  } else {
    const url = new URL(location.href);
    url.searchParams.set("social","demo");
    demoLink.href = url.href;
  }

  let experience: Experience;
  let headset: boolean;
  /** Under the buttons, when there is a visit to pick up: where the reader's place is kept, and what they have left. */
  const sayVisit = (place: Progress | null): void => landing.say(visitLine(experience.visitFacts(place)));
  try {
    [experience, headset] = await Promise.all([
      Experience.create(world, stage, look, {
        plateId: debug.plate,
        onFinish: () => { landing.setResume(experience.progress() !== null); landing.show(); sayVisit(experience.progress()); },
        progress,
        demo,
        seat,
        // Off for readers until the build says otherwise; on for one visit from the address, to judge it.
        walkin: FEATURE_WALKIN || debug.walkin || debug.state === "walkin",
        loop: debug.loop,
      }),
      headsetOnOffer(),
    ]);
  } catch (err) {
    // The browser is able; the book's own files did not come. That is worth saying differently.
    console.error("[boot] The book's content could not be loaded:", err);
    landing.fail("The book did not arrive. Check the connection, then reload this page.");
    return;
  }
  world.getSystem(ExperienceSystem)!.experience = experience;
  // The reader is at the first page: the book behind it waits.
  experience.setAtFirstPage(true);

  // Where the reader left off, if anywhere. A debug jump takes its place.
  const saved = debug.state ? null : progress.load();
  if (debug.state) void experience.jumpTo(debug.state, debug.open);

  if (debug.panel && look) {
    void import("./dev/debugPanel.js").then((m) => m.createDebugPanel(world, experience, look));
  }
  if (debug.panel || debug.stats) {
    void import("./dev/headsetPanel.js").then((m) => m.createHeadsetPanel(world, experience, debug.panel ? "full" : "frame rate"));
  }

  // --- The first page ----------------------------------------------------------
  // With a headset on offer the button starts a session; without one it starts
  // the mouse mode. ?mode=desktop asks for the mouse mode even so.
  const useHeadset = (headset || /OculusBrowser|Quest/i.test(navigator.userAgent)) && !debug.desktop;
  let entered = false;
  let resumed = false;

  let launching = false;
  const enter = async (): Promise<void> => {
    if (launching) return;
    experience.controls.enter((!!saved && !resumed) || (entered && experience.progress() !== null));
    if (!entered && saved && !resumed) {
      resumed = true;
      void experience.resume(saved);
    }
    entered = true;
    if (useHeadset) {
      // The book stays held until the session is really up: nothing plays on the page meanwhile.
      launching = true;
      try {
        await enterSession(world);
        landing.say("");
      } catch {
        landing.retry("XR did not open. Check hand tracking and the browser permission, then retry.");
      } finally { launching = false; }
    } else {
      landing.hide(true);
      experience.setAtFirstPage(false);
    }
  };

  landing.setResume(saved !== null);
  landing.onEnter(enter);
  landing.onStartAgain(() => {
    if (launching) return;
    experience.startAgain();
    resumed = true; // Nothing to pick up any more.
    landing.setResume(false);
    landing.say("");
    enter();
  });

  // In a headset session the first page is out of the way; when the session ends it returns.
  world.visibilityState.subscribe((visibility) => {
    if (!useHeadset) return;
    if (visibility === VisibilityState.NonImmersive) {
      // Before the first entry the offer is what was saved last time; after it, wherever this visit has got to.
      const place = entered ? experience.progress() : resumed ? null : saved;
      landing.setResume(place !== null);
      landing.show();
      sayVisit(place);
      experience.setAtFirstPage(true);
    } else {
      landing.hide(false);
      experience.setAtFirstPage(false);
    }
  });

  landing.ready();
  sayVisit(saved);
  const readyMs = Math.round(performance.now());
  document.documentElement.dataset.readyMs = String(readyMs);
  console.info(`[boot] The book was ready ${readyMs} ms after the page began to load.`);

  if (import.meta.env.DEV) {
    // Handles for poking at the build from the browser console and from tests.
    Object.assign(window, {
      __plate: {
        world,
        experience,
        marks: experience.marks,
        seat,
        look,
        landing,
        problems,
        tunables: { values: TUNABLES, set: setTunable },
      },
    });
  }
}

boot().catch((err) => {
  console.error("[boot] The book could not be opened:", err);
  landing.fail(UNSUPPORTED);
});
