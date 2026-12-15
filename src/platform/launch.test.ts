import { afterEach, describe, expect, it, vi } from "vitest";
import type { World } from "@iwsdk/core";

vi.mock("@iwsdk/core", () => ({
  SessionMode: { ImmersiveVR: "immersive-vr" },
  buildSessionInit: (opts: { features?: { handTracking?: boolean; layers?: boolean } }) => ({
    requiredFeatures: [],
    optionalFeatures: [
      "local-floor",
      "bounded-floor",
      ...(opts.features?.layers ? ["layers"] : []),
      ...(opts.features?.handTracking ? ["hand-tracking"] : []),
    ],
  }),
  normalizeReferenceSpec: () => ({
    type: "local-floor",
    required: false,
    fallbackOrder: ["local", "viewer"],
  }),
  resolveReferenceSpaceType: async () => "local-floor",
}));

import { enterSession } from "./launch.js";

function makeFakeSession(): XRSession {
  const listeners = new Map<string, Set<EventListener>>();
  return {
    requestReferenceSpace: vi.fn(async () => ({})),
    end: vi.fn(async () => {}),
    addEventListener: vi.fn((type: string, cb: EventListener) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(cb);
    }),
  } as unknown as XRSession;
}

function makeFakeWorld(): World {
  return {
    xrDefaults: {
      features: { handTracking: true, layers: true },
    },
    renderer: {
      xr: {
        setReferenceSpaceType: vi.fn(),
        setSession: vi.fn(async () => {}),
      },
    },
    session: undefined,
  } as unknown as World;
}

describe("enterSession", () => {
  const originalNavigator = globalThis.navigator;

  afterEach(() => {
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: originalNavigator,
    });
  });

  it("requests Quest and OpenXR/PICO eye tokens as optional features", async () => {
    const session = makeFakeSession();
    const requestSession = vi.fn(async (_mode: string, _init?: XRSessionInit) => session);
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { xr: { requestSession } },
    });

    const world = makeFakeWorld();
    await enterSession(world);

    expect(requestSession).toHaveBeenCalledTimes(1);
    const init = requestSession.mock.calls[0]?.[1];
    expect(init?.optionalFeatures).toEqual(
      expect.arrayContaining(["hand-tracking", "layers", "gaze-tracking", "eye-tracking", "eye-gaze-interaction"]),
    );
    expect(world.session).toBe(session);
  });

  it("retries once with standard W3C features if a browser rejects unknown optional eye tokens", async () => {
    const session = makeFakeSession();
    const unsupported = Object.assign(new Error("Unsupported feature"), { name: "NotSupportedError" });
    const requestSession = vi
      .fn<(mode: string, init?: XRSessionInit) => Promise<XRSession>>()
      .mockRejectedValueOnce(unsupported)
      .mockResolvedValueOnce(session);
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { xr: { requestSession } },
    });

    const world = makeFakeWorld();
    await enterSession(world);

    expect(requestSession).toHaveBeenCalledTimes(2);
    const secondInit = requestSession.mock.calls[1]?.[1];
    expect(secondInit?.optionalFeatures).toContain("hand-tracking");
    expect(secondInit?.optionalFeatures).not.toContain("gaze-tracking");
    expect(secondInit?.optionalFeatures).not.toContain("eye-gaze-interaction");
  });

  it("surfaces NotAllowedError immediately without double-prompting the reader", async () => {
    const denied = Object.assign(new Error("Permission denied"), { name: "NotAllowedError" });
    const requestSession = vi.fn(async () => {
      throw denied;
    });
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { xr: { requestSession } },
    });

    const world = makeFakeWorld();
    await expect(enterSession(world)).rejects.toBe(denied);
    expect(requestSession).toHaveBeenCalledTimes(1);
  });
});
