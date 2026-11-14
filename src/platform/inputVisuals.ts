import { AssetManager, World } from "@iwsdk/core";
import {
  CapsuleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Object3D,
} from "three";

/**
 * Serve the hand and controller visuals from our own files.
 *
 * Out of the box IWSDK downloads these models from a public CDN the moment a
 * hand or controller connects. Nothing in this build may depend on a
 * third-party server at runtime, so the loader that the input rig uses is
 * replaced here:
 *
 *   - Hands load the generic hand model that ships in /public/input-profiles.
 *   - Controllers get a plain stand-in shape made in code. The official
 *     controller models print the maker's logo on the system button, and this
 *     build ships no brand marks.
 */

type GltfLike = { scene: Object3D };
type InputAssetLoader = { loadGLTF(path: string): Promise<GltfLike> };

const HAND_MODEL = /\/generic-hand\/(left|right)\.glb$/;

function makeControllerStandIn(): Group {
  // A short rounded handle, lying along the grip's pointing axis.
  const handle = new Mesh(
    new CapsuleGeometry(0.016, 0.085, 6, 16),
    new MeshBasicMaterial({ color: 0x4a4640 }),
  );
  handle.rotation.x = Math.PI / 2;
  handle.position.z = 0.02;
  const group = new Group();
  group.add(handle);
  return group;
}

export function useLocalInputVisuals(world: World): void {
  const loader: InputAssetLoader = {
    loadGLTF(path) {
      const hand = HAND_MODEL.exec(path);
      if (hand) {
        return AssetManager.loadGLTF(
          `./input-profiles/generic-hand/${hand[1]}.glb`,
        );
      }
      return Promise.resolve({ scene: makeControllerStandIn() });
    },
  };

  const { controller, hand } = world.input.visualAdapters;
  for (const adapter of [
    controller.left,
    controller.right,
    hand.left,
    hand.right,
  ]) {
    // `assetLoader` is a constructor parameter IWSDK does not expose in its types.
    (adapter as unknown as { assetLoader: InputAssetLoader }).assetLoader =
      loader;
  }
}
