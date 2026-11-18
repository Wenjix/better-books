import {
  buildSessionInit,
  normalizeReferenceSpec,
  resolveReferenceSpaceType,
  SessionMode,
  type World,
} from "@iwsdk/core";

/** IWSDK 0.2.2 launchXR returns void and drops requestSession rejections.
 * Use its session options and reference-space negotiation so Retry can report failure. */
export async function enterSession(world: World): Promise<void> {
  const options = world.xrDefaults ?? {};
  const ref = normalizeReferenceSpec(options.referenceSpace);
  const session = await navigator.xr!.requestSession(SessionMode.ImmersiveVR, buildSessionInit(options));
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
