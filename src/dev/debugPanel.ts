import { VisibilityState, World } from "@iwsdk/core";
import type { Experience } from "../experience/experience.js";
import type { DesktopLookSystem } from "../platform/desktopLook.js";
import { TUNABLES, type TunableKey, onTunablesChange, setTunable } from "../tunables.js";

/**
 * Desktop-only debug panel: sliders for the tunables, a few switches, and a
 * line of statistics. Shown with ?debug in the URL. It is loaded on demand,
 * so it costs nothing when it is not asked for, and it hides in the headset.
 */

type NumericKey = { [K in TunableKey]: (typeof TUNABLES)[K] extends number ? K : never }[TunableKey];

const SLIDERS: [key: NumericKey, min: number, max: number, step: number, label: string][] = [
  ["D0", 1.5, 5, 0.05, "D0: canvas distance, m"],
  ["near", 0.5, 3, 0.05, "near, m"],
  ["far", 4, 40, 0.5, "far, m"],
  ["coverageDeg", 60, 160, 1, "coverage, deg"],
  ["edgeThreshold", 1.05, 2, 0.01, "edge threshold, ratio"],
  ["blurPx", 0, 6, 0.1, "depth blur, px"],
  ["cutFullM", 0.005, 0.1, 0.001, "cut fully open at, m from seat"],
  ["liftSeconds", 0.5, 6, 0.1, "lift, s"],
  ["holdSeconds", 0, 15, 0.5, "hold, s"],
  ["openSeconds", 0.5, 10, 0.1, "open, s"],
  ["closeSeconds", 0.5, 10, 0.1, "close, s"],
  ["returnSeconds", 0.5, 6, 0.1, "return to page, s"],
  ["lampDim", 0, 1, 0.01, "lamp when lifted"],
  ["bookDropM", 0, 0.5, 0.01, "book drop, m"],
  ["bookTiltDeg", 0, 40, 1, "book tilt, deg"],
  ["edgeFeatherDeg", 0, 12, 0.5, "soft edge, deg"],
  ["groundGlow", 0, 1, 0.05, "ground below the plate"],
  ["walkinGrow", 0, 0.3, 0.01, "walk-in: canvas grows by"],
  ["hotspotDelaySeconds", 0, 10, 0.5, "hotspots appear after, s"],
  ["hotspotRingDeg", 0.5, 4, 0.1, "hotspot ring, deg"],
  ["hotspotHitDeg", 2, 10, 0.5, "hotspot hit area, deg"],
  ["noteSeconds", 2, 20, 0.5, "note stays open, s"],
  ["gainMaster", 0, 1.5, 0.01, "gain: master"],
  ["gainNarration", 0, 1.5, 0.01, "gain: narration"],
  ["gainAmbient", 0, 1.5, 0.01, "gain: ambient"],
  ["gainInterface", 0, 1.5, 0.01, "gain: interface"],
];

const STYLE = `
  #debug-panel { position: fixed; top: 8px; left: 8px; width: 270px; max-height: calc(100% - 16px); overflow: auto;
    padding: 8px 10px; background: rgba(12, 10, 8, 0.86); color: #e9dcc0; font: 11px/1.35 ui-monospace, Menlo, monospace;
    border: 1px solid #4a3f33; border-radius: 4px; z-index: 10; }
  #debug-panel .stats { white-space: pre; margin-bottom: 6px; color: #f2b84b; }
  #debug-panel label { display: grid; grid-template-columns: 1fr 44px; align-items: center; column-gap: 6px; margin-top: 3px; }
  #debug-panel label.switch { display: flex; gap: 6px; }
  #debug-panel input[type=range] { grid-column: 1 / 3; width: 100%; margin: 0; }
  #debug-panel output { text-align: right; }
  #debug-panel .row { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
  #debug-panel button { font: inherit; color: #1c1712; background: #e9dcc0; border: 0; border-radius: 3px; padding: 3px 7px; cursor: pointer; }
`;

export function createDebugPanel(world: World, experience: Experience, look: DesktopLookSystem): void {
  const style = document.createElement("style");
  style.textContent = STYLE;
  document.head.append(style);

  const panel = document.createElement("div");
  panel.id = "debug-panel";
  const stats = document.createElement("div");
  stats.className = "stats";
  panel.append(stats);

  const refreshers: (() => void)[] = [];
  const slider = (label: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void): void => {
    const row = document.createElement("label");
    const name = document.createElement("span");
    name.textContent = label;
    const value = document.createElement("output");
    const input = document.createElement("input");
    input.type = "range";
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    const refresh = (): void => {
      input.value = String(get());
      value.textContent = String(Number(get().toFixed(3)));
    };
    input.addEventListener("input", () => {
      set(Number(input.value));
      refresh();
    });
    refreshers.push(refresh);
    refresh();
    row.append(name, value, input);
    panel.append(row);
  };
  const toggle = (label: string, get: () => boolean, set: (v: boolean) => void): void => {
    const row = document.createElement("label");
    row.className = "switch";
    const input = document.createElement("input");
    input.type = "checkbox";
    const refresh = (): void => {
      input.checked = get();
    };
    input.addEventListener("change", () => set(input.checked));
    refreshers.push(refresh);
    refresh();
    row.append(input, label);
    panel.append(row);
  };
  const buttons = (entries: [string, () => void][]): void => {
    const row = document.createElement("div");
    row.className = "row";
    for (const [label, action] of entries) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.addEventListener("click", action);
      row.append(button);
    }
    panel.append(row);
  };

  buttons([
    ["turn page", () => experience.turnPage()],
    ["lift", () => experience.liftPlate()],
    ["open", () => experience.openPlate()],
    ["close", () => experience.closePlate()],
    ["reload plate", () => void experience.reloadPlate()],
  ]);
  toggle("depth only (relief distances, no wrap)", () => TUNABLES.depthOnly, (v) => setTunable("depthOnly", v));
  toggle("stretch at depth edges (instead of cut)", () => TUNABLES.edgeMode === "stretch", (v) => setTunable("edgeMode", v ? "stretch" : "cut"));
  slider("head x, cm (parallax)", -25, 25, 0.5, () => look.headOffset.x * 100, (v) => {
    look.headOffset.x = v / 100;
  });
  slider("head y, cm", -25, 25, 0.5, () => look.headOffset.y * 100, (v) => {
    look.headOffset.y = v / 100;
  });
  for (const [key, min, max, step, label] of SLIDERS) {
    slider(label, min, max, step, () => TUNABLES[key], (v) => setTunable(key, v));
  }
  document.body.append(panel);

  // Values can also change under the panel: a hot reload of tunables.ts.
  onTunablesChange(() => refreshers.forEach((refresh) => refresh()));

  // Statistics, four times a second.
  let frames = 0;
  const countFrame = (): void => {
    frames += 1;
    requestAnimationFrame(countFrame);
  };
  requestAnimationFrame(countFrame);
  let last = performance.now();
  setInterval(() => {
    const now = performance.now();
    const fps = (frames * 1000) / (now - last);
    const { render, memory } = world.renderer.info;
    const relief = experience.relief;
    const reliefDraws = relief && frames > 0 ? relief.draws / frames : 0;
    if (relief) relief.draws = 0;
    stats.textContent =
      `state   ${experience.machine.state}${experience.machine.isTransitioning ? " (moving)" : ""}\n` +
      `frame   ${fps.toFixed(0)} fps, ${render.calls} draw calls, ${render.triangles.toLocaleString("en")} triangles\n` +
      (relief
        ? `relief  ${Number(reliefDraws.toFixed(2))} draw call(s) a frame, ${relief.vertexCount.toLocaleString("en")} vertices\n` +
          `        lift ${relief.lift.toFixed(2)}  open ${relief.open.toFixed(2)}\n`
        : "relief  not loaded\n") +
      `memory  ${memory.geometries} geometries, ${memory.textures} textures\n` +
      `audio   ${experience.mixer.state}${experience.notes.openNote ? `, note "${experience.notes.openNote.id}" open` : ""}`;
    frames = 0;
    last = now;
  }, 250);

  world.visibilityState.subscribe((state) => {
    panel.hidden = state !== VisibilityState.NonImmersive;
  });
}
