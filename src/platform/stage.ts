import { Interactable, World } from "@iwsdk/core";
import { Group } from "three";

/**
 * The two roots that all of our content hangs from.
 *
 * `stage` holds everything that can be pinched, plus light props. It is the
 * only object we register with IWSDK as interactable: in XR the input system
 * raycasts that entity's subtree and nothing else. Its children are plain
 * Three.js objects, so IWSDK's transform system never reparents them.
 *
 * `backdrop` holds heavy, non-interactive visuals (the relief, a splat). It is
 * outside the interactable subtree, so it is never raycast and IWSDK never
 * builds a BVH for it.
 */
export interface Stage {
  stage: Group;
  backdrop: Group;
}

export function createStage(world: World): Stage {
  const stage = new Group();
  stage.name = "stage";
  world
    .createTransformEntity(stage, { persistent: true })
    .addComponent(Interactable);

  // IWSDK has just set `pointerEvents = "auto"` on the root, which every
  // descendant would inherit. Turn it off here; each PinchTarget opts in.
  stage.pointerEvents = "none";

  const backdrop = new Group();
  backdrop.name = "backdrop";
  backdrop.pointerEvents = "none";
  world.scene.add(backdrop);

  return { stage, backdrop };
}
