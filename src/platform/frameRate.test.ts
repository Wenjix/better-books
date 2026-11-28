import type { World } from "@iwsdk/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TUNABLES } from "../tunables.js";
import { FrameRateGovernor, followFrameRate, requestedRate } from "./frameRate.js";

/** Feed `seconds` of frames, each `ms` long, and return the first rate asked for. */
function run(governor: FrameRateGovernor, ms: number, seconds: number): number | null {
  let asked: number | null = null;
  for (let t = 0; t < seconds; t += ms / 1000) asked ??= governor.sample(ms / 1000);
  return asked;
}

/** A frame that takes `cost` ms is shown at the next refresh after it: this is how long it lasts at `rate`. */
const shown = (cost: number, rate: number): number => Math.ceil(cost / (1000 / rate) - 1e-9) * (1000 / rate);

describe("FrameRateGovernor", () => {
  it("leaves the rate alone while frames arrive on time", () => {
    const governor = new FrameRateGovernor(90, [72, 80, 90, 120]);
    expect(run(governor, 1000 / 90, 30)).toBeNull();
    expect(governor.rate).toBe(90);
  });

  it("asks for the lowest rate it may once frames have been late for two windows running", () => {
    const governor = new FrameRateGovernor(90, [60, 72, 80, 90, 120]);
    // Every frame takes two refreshes: the scene cannot hold 90.
    expect(run(governor, shown(12, 90), 5)).toBeNull();
    expect(run(governor, shown(12, 90), 6)).toBe(72);
    expect(governor.rate).toBe(72);
  });

  it("stays at the lower rate when frames arrive on time there, and decides nothing more", () => {
    const governor = new FrameRateGovernor(90, [72, 80, 90]);
    expect(run(governor, shown(12, 90), 11)).toBe(72);
    expect(run(governor, shown(12, 72), 12)).toBeNull();
    // Whatever happens later, the one trial has been made.
    expect(run(governor, shown(40, 72), 60)).toBeNull();
    expect(governor.rate).toBe(72);
  });

  it("goes back when the lower rate is no better: more frames a second were shown before", () => {
    const governor = new FrameRateGovernor(90, [72, 80, 90]);
    // Sixteen milliseconds a frame: 45 a second at 90, and only 36 a second at 72.
    expect(run(governor, shown(16, 90), 11)).toBe(72);
    expect(run(governor, shown(16, 72), 12)).toBe(90);
    expect(governor.rate).toBe(90);
    expect(run(governor, shown(16, 90), 60)).toBeNull();
  });

  it("stays at the lower rate when its frames, though late, come sooner than they did", () => {
    const governor = new FrameRateGovernor(90, [72, 80, 90]);
    // Twenty-five milliseconds a frame: 30 a second at 90, 36 a second at 72.
    expect(run(governor, shown(25, 90), 11)).toBe(72);
    expect(run(governor, shown(25, 72), 60)).toBeNull();
    expect(governor.rate).toBe(72);
  });

  it("does not act on one bad window: a plate being put on the GPU is not a slow scene", () => {
    const governor = new FrameRateGovernor(90, [72, 90]);
    run(governor, 1000 / 90, 5);
    expect(run(governor, 2000 / 90, 3)).toBeNull();
    expect(run(governor, 1000 / 90, 12)).toBeNull();
    expect(governor.rate).toBe(90);
  });

  it("never goes below the floor, however late the frames, and never raises a low rate", () => {
    const atFloor = new FrameRateGovernor(72, [60, 72, 90]);
    expect(run(atFloor, 40, 60)).toBeNull();
    expect(atFloor.rate).toBe(72);
    const below = new FrameRateGovernor(60, [60, 72, 90]);
    expect(run(below, 40, 60)).toBeNull();
    expect(below.rate).toBe(60);
  });

  it("takes a long gap for a pause, not a slow frame, and starts measuring afresh", () => {
    const governor = new FrameRateGovernor(90, [72, 90]);
    run(governor, 2000 / 90, 4.5);
    // The headset came off for a while.
    expect(governor.sample(3)).toBeNull();
    // Back on: the late frames from before the pause no longer count.
    expect(run(governor, 2000 / 90, 4.5)).toBeNull();
    expect(governor.rate).toBe(90);
  });

  it("ignores the first moments, when shaders and textures are still arriving", () => {
    // Late for five and a half seconds, then on time. Counted from the start that is two bad
    // windows; counted from after the first two seconds it is one, and the rate stands.
    const governor = new FrameRateGovernor(90, [72, 90]);
    expect(run(governor, 2000 / 90, 5.5)).toBeNull();
    expect(run(governor, 1000 / 90, 30)).toBeNull();
    expect(governor.rate).toBe(90);
  });
});

describe("requestedRate", () => {
  it("asks for nothing unless a rate is wanted and the headset supports it", () => {
    expect(requestedRate(0, [72, 90])).toBeNull();
    expect(requestedRate(90, undefined)).toBeNull();
    expect(requestedRate(100, [72, 90])).toBeNull();
    expect(requestedRate(90, new Float32Array([72, 80, 90]))).toBe(90);
  });

  it("refuses a rate below the floor", () => {
    expect(requestedRate(60, [60, 72, 90])).toBeNull();
  });
});

describe("followFrameRate", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TUNABLES.targetFrameRate = 0;
  });

  /** A session whose rate changes when, and only when, the test settles what was asked of it. */
  function rig(rate = 90) {
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    vi.spyOn(console, "info").mockImplementation(() => {});
    const asks: { rate: number; settle: (accept: boolean) => Promise<void> }[] = [];
    const session = {
      frameRate: rate,
      supportedFrameRates: new Float32Array([72, 80, 90]),
      visibilityState: "visible",
      updateTargetFrameRate: (to: number) =>
        new Promise<void>((resolve, reject) => {
          asks.push({
            rate: to,
            settle: async (accept) => {
              if (accept) session.frameRate = to;
              if (accept) resolve();
              else reject(new Error("refused"));
              // Let the promise's handlers run.
              for (let i = 0; i < 5; i++) await Promise.resolve();
            },
          });
        }),
    };
    const holder: { session: typeof session | null } = { session };
    const world = { renderer: { xr: { getSession: () => holder.session } } } as unknown as World;
    const eachFrame = new Set<(dt: number) => void>();
    followFrameRate(world, eachFrame);
    const frames = (ms: number, seconds: number): void => {
      for (let t = 0; t < seconds; t += ms / 1000) {
        now += ms;
        for (const tick of eachFrame) tick(ms / 1000);
      }
    };
    return { session, holder, asks, frames };
  }

  it("asks once when frames keep arriving late, measures nothing while it waits, and settles at the rate that holds", async () => {
    const { asks, frames } = rig();
    frames(shown(12, 90), 12);
    expect(asks.map((ask) => ask.rate)).toEqual([72]);
    // Still unanswered: however late the frames, nothing more is asked.
    frames(shown(12, 90), 30);
    expect(asks).toHaveLength(1);
    await asks[0].settle(true);
    frames(shown(12, 72), 30);
    expect(asks).toHaveLength(1);
  });

  it("puts the rate back when the lower one proved no better", async () => {
    const { asks, frames } = rig();
    frames(shown(16, 90), 12);
    await asks[0].settle(true);
    frames(shown(16, 72), 12);
    expect(asks.map((ask) => ask.rate)).toEqual([72, 90]);
    await asks[1].settle(true);
    frames(shown(16, 90), 60);
    expect(asks).toHaveLength(2);
  });

  it("makes its one trial once in a session, whatever changes the rate afterwards", async () => {
    const { session, asks, frames } = rig();
    frames(shown(12, 90), 12);
    await asks[0].settle(true);
    frames(shown(12, 72), 12);
    // The system puts the rate up again by itself, and the frames are late again.
    session.frameRate = 90;
    frames(shown(12, 90), 60);
    expect(asks.map((ask) => ask.rate)).toEqual([72]);
  });

  it("leaves the session alone once the headset has refused", async () => {
    const { asks, frames } = rig();
    frames(shown(12, 90), 12);
    await asks[0].settle(false);
    frames(shown(12, 90), 60);
    expect(asks).toHaveLength(1);
  });

  it("starts afresh with a new session", async () => {
    const { session, holder, asks, frames } = rig();
    frames(shown(12, 90), 12);
    await asks[0].settle(false);
    holder.session = null;
    frames(16, 1);
    holder.session = { ...session, frameRate: 90 };
    frames(shown(12, 90), 12);
    expect(asks.map((ask) => ask.rate)).toEqual([72, 72]);
  });

  it("does not measure frames drawn under the system's own menu", () => {
    const { session, asks, frames } = rig();
    session.visibilityState = "visible-blurred";
    frames(shown(12, 90), 30);
    expect(asks).toHaveLength(0);
  });

  it("asks a new session for the rate wanted from the address, if the headset has it", () => {
    TUNABLES.targetFrameRate = 90;
    const { asks, frames } = rig(72);
    frames(1000 / 72, 0.1);
    expect(asks.map((ask) => ask.rate)).toEqual([90]);
  });

  it("does nothing where a session's rate cannot be changed", () => {
    const { session, asks, frames } = rig();
    (session as { supportedFrameRates?: Float32Array }).supportedFrameRates = undefined;
    frames(shown(12, 90), 30);
    expect(asks).toHaveLength(0);
  });
});
