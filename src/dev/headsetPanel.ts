import type { World } from "@iwsdk/core";
import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from "three";
import { PAGE, SEAT } from "../config.js";
import { type Experience, ExperienceSystem } from "../experience/experience.js";
import { pointAt } from "../notes/placement.js";
import { problems } from "../platform/problems.js";
import { checkPanel } from "./panelCheck.js";

/**
 * The panel seen inside the headset: frame rate, draw calls, triangles,
 * texture count, where the experience is, and the last few things that went
 * wrong. On a headset with no developer access it is the only console.
 *
 *   ?debug=1   the whole panel
 *   ?stats=1   the frame rate alone
 *
 * It is a picture on a plane, up and to the left of straight ahead, well
 * inside 20 degrees. It takes no pinches. It is loaded only when asked for.
 */

const DISTANCE = 1.5;
const AT = { az: -11, el: 11 };
const PIXELS_PER_EM = 40;
const COLUMNS_EM = 20;
const LEADING_EM = 1.25;
const PAD_EM = 0.7;
/** How often the picture is redrawn, seconds. */
const REFRESH = 0.25;

export function createHeadsetPanel(world: World, experience: Experience, mode: "full" | "frame rate"): void {
  const canvas = document.createElement("canvas");
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const mesh = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false }),
  );
  mesh.name = "headset-panel";
  mesh.renderOrder = 40;
  mesh.frustumCulled = false;
  const eye = new Vector3(0, SEAT.eyeHeight, 0);
  pointAt(AT, DISTANCE, mesh.position).add(eye);
  mesh.lookAt(eye);
  world.scene.add(mesh);
  checkPanel("headset panel", mesh.position);

  // Smaller than page type: this is for the person tuning, who can lean in.
  const em = PAGE.minEmPerMetre * DISTANCE * 0.6;
  let since = REFRESH;
  let frames = 0;
  let slowest = 0;
  let lines = 0;

  const draw = (text: string[]): void => {
    const px = PIXELS_PER_EM;
    if (text.length !== lines) {
      lines = text.length;
      canvas.width = Math.round((COLUMNS_EM + 2 * PAD_EM) * px);
      canvas.height = Math.round((lines * LEADING_EM + 2 * PAD_EM) * px);
      mesh.scale.set((canvas.width / px) * em, (canvas.height / px) * em, 1);
      texture.dispose();
    }
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "rgba(12, 10, 8, 0.86)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = `${px * 0.8}px ui-monospace, Menlo, Consolas, monospace`;
    ctx.textBaseline = "alphabetic";
    text.forEach((line, i) => {
      ctx.fillStyle = line.startsWith("!") ? "#f2b84b" : "#e9dcc0";
      ctx.fillText(line.replace(/^!/, ""), PAD_EM * px, (PAD_EM + (i + 0.78) * LEADING_EM) * px, COLUMNS_EM * px);
    });
    texture.needsUpdate = true;
  };

  let last = performance.now();
  const tick = (): void => {
    const now = performance.now();
    const dt = (now - last) / 1000;
    last = now;
    // A gap this long is a pause (the headset came off), not a slow frame.
    if (dt < 0.5) {
      frames += 1;
      slowest = Math.max(slowest, dt);
      since += dt;
    }
    if (since < REFRESH) return;
    const rate = Math.round(frames / since);
    const worst = slowest > 0 ? Math.round(1 / slowest) : rate;
    since = 0;
    frames = 0;
    slowest = 0;
    // What the headset is aiming for, where it says: a rate below this is frames arriving late.
    const aim = (world.renderer.xr.getSession() as (XRSession & { frameRate?: number }) | null)?.frameRate;
    const frameLine = `${rate} frames a second (slowest ${worst})${typeof aim === "number" ? ` of ${Math.round(aim)}` : ""}`;
    if (mode === "frame rate") {
      draw([frameLine]);
      return;
    }
    const info = world.renderer.info;
    const recent = problems.recent().slice(-3);
    draw([
      frameLine,
      `${info.render.calls} draws   ${Math.round(info.render.triangles / 1000)}k triangles`,
      `${info.memory.textures} textures   ${info.memory.geometries} geometries`,
      `${experience.machine.state}${experience.machine.isTransitioning ? " (moving)" : ""}   plate ${experience.currentPlateId}`,
      `audio ${experience.mixer.state}   uncaught ${problems.uncaught}`,
      ...(recent.length > 0 ? recent.map((line) => `!${line}`) : ["no problems"]),
    ]);
  };
  // Once a frame, from the same loop that runs the experience.
  world.getSystem(ExperienceSystem)?.eachFrame.add(tick);
}
