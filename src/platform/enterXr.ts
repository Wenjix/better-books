import { VisibilityState, World } from "@iwsdk/core";

/**
 * The page-level controls: an "Enter VR" button, shown only where a headset
 * session is possible, and a one-line hint for desktop visitors that goes
 * away at the first press.
 */
export async function setupPageControls(world: World): Promise<void> {
  const button = document.getElementById("enter-vr") as HTMLButtonElement | null;
  const hint = document.getElementById("hint");

  let supported = false;
  try {
    supported =
      (await navigator.xr?.isSessionSupported("immersive-vr")) ?? false;
  } catch {
    supported = false;
  }

  if (button && supported) {
    button.addEventListener("click", () => world.launchXR());
  }

  let hintDismissed = false;
  const refresh = (): void => {
    const onPage = world.visibilityState.value === VisibilityState.NonImmersive;
    if (button) button.hidden = !(supported && onPage);
    if (hint) hint.hidden = hintDismissed || !onPage;
  };

  world.renderer.domElement.addEventListener(
    "pointerdown",
    () => {
      hintDismissed = true;
      refresh();
    },
    { once: true },
  );
  world.visibilityState.subscribe(refresh);
}
