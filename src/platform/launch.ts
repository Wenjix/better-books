import {
  buildSessionInit,
  normalizeReferenceSpec,
  resolveReferenceSpaceType,
  SessionMode,
  type World,
} from "@iwsdk/core";

const EYE_OPTIONAL_FEATURES = ["gaze-tracking", "eye-tracking", "eye-gaze-interaction"] as const;

function isUnsupportedFeatureError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  return typeof error === "object" && error !== null && (error as { name?: string }).name === "NotSupportedError";
}

/** IWSDK 0.2.2 launchXR returns void and drops requestSession rejections.
 * Use its session options and reference-space negotiation so Retry can report failure. */
export async function enterSession(world: World): Promise<void> {
  const options = world.xrDefaults ?? {};
  const ref = normalizeReferenceSpec(options.referenceSpace);
  const baseInit = buildSessionInit(options);
  // 0.2.2 predates IWSDK's gazeTracking flag. Request Quest and OpenXR/PICO eye tokens as optional.
  const init: XRSessionInit = {
    ...baseInit,
    optionalFeatures: [...new Set([...(baseInit.optionalFeatures ?? []), ...EYE_OPTIONAL_FEATURES])],
  };
  let session: XRSession;
  try {
    session = await navigator.xr!.requestSession(SessionMode.ImmersiveVR, init);
  } catch (error) {
    // User denials (NotAllowedError) surface immediately so Retry works without double-prompting.
    // Older Chromium/WebXR builds that reject unknown optional tokens fall back to standard W3C features.
    if (!isUnsupportedFeatureError(error)) throw error;
    session = await navigator.xr!.requestSession(SessionMode.ImmersiveVR, baseInit);
  }
  try {
    const type = await resolveReferenceSpaceType(session, ref.type, ref.required ? [] : ref.fallbackOrder);
    world.renderer.xr.setReferenceSpaceType(type);
    await world.renderer.xr.setSession(session);
    world.session = session;
    session.addEventListener(
      "end",
      () => {
        if (world.session === session) world.session = undefined;
      },
      { once: true },
    );
  } catch (error) {
    await session.end();
    throw error;
  }
}
