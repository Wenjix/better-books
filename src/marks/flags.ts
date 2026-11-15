/**
 * Likes are built but switched off. Set FEATURE_LIKES=1 in the environment to
 * switch them on: the build and the service both read it. Off, there is no
 * trace of them in the scene and the service answers 404.
 */
declare const __FEATURE_LIKES__: boolean | undefined;

export const FEATURE_LIKES: boolean = typeof __FEATURE_LIKES__ !== "undefined" && __FEATURE_LIKES__ === true;
