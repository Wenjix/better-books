import type { World } from "@iwsdk/core";
import { TUNABLES, onTunablesChange } from "../tunables.js";

/**
 * The two settings that trade sharpness for frame rate in the headset, taken
 * from the tunables so they can be set from the URL on a borrowed device:
 * ?framebufferScale=0.8&foveation=1.
 *
 * The framebuffer's size is fixed when a session starts, so a new scale waits
 * for the next session. Foveation can change while one is running.
 */
export function followXrQuality(world: World): void {
  const xr = world.renderer.xr;
  const apply = (): void => {
    const scale = Math.min(2, Math.max(0.3, TUNABLES.framebufferScale));
    if (!xr.isPresenting) xr.setFramebufferScaleFactor(scale);
    xr.setFoveation(Math.min(1, Math.max(0, TUNABLES.foveation)));
  };
  apply();
  onTunablesChange(apply);
  // A scale changed while a session was running could not be applied then: do it as the session ends.
  xr.addEventListener("sessionend", apply);
}
