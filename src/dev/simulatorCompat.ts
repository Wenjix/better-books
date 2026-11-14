/**
 * Desktop simulator only. Import this before the world is created.
 *
 * Current desktop Chromium ships the WebXR Layers API, so Three.js tries to
 * build its XR render target with the browser's native `XRWebGLBinding`. The
 * simulator's session is an emulated object, the native constructor rejects
 * it, and entering XR fails. Hiding the binding makes Three.js take its
 * classic `XRWebGLLayer` path, which the simulator does emulate.
 *
 * The simulator runtime is injected by the Vite dev server and is never part
 * of a production build, so on a real headset this does nothing.
 */
if ("IWER_DEVICE" in window) {
  (globalThis as { XRWebGLBinding?: unknown }).XRWebGLBinding = undefined;
}

export {};
