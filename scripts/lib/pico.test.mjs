import { describe, expect, it } from "vitest";
import { isLocalhostUrl, parsePicoArgs, planPicoCommands, toManifestUrl } from "./pico.mjs";

describe("pico CLI helper planning", () => {
  it("detects localhost URLs and builds manifest URLs cleanly", () => {
    expect(isLocalhostUrl("https://localhost:8081/?debug=1")).toBe(true);
    expect(isLocalhostUrl("http://127.0.0.1:4173/")).toBe(true);
    expect(isLocalhostUrl("https://genii.example.com/")).toBe(false);
    expect(toManifestUrl("https://localhost:8081/?debug=1")).toBe(
      "https://localhost:8081/manifest.webmanifest",
    );
    expect(toManifestUrl("https://example.com/reader/index.html")).toBe(
      "https://example.com/reader/manifest.webmanifest",
    );
    expect(toManifestUrl("https://example.com/custom.webmanifest")).toBe(
      "https://example.com/custom.webmanifest",
    );
  });

  it("sets up adb reverse automatically when opening a localhost URL", () => {
    const parsed = parsePicoArgs(["open", "https://localhost:8081/?debug=1", "--device", "emulator-5554"]);
    expect(planPicoCommands(parsed)).toEqual({
      steps: [
        ["adb", "reverse", "tcp:8081", "tcp:8081", "--device", "emulator-5554"],
        ["url", "launch", "--url", "https://localhost:8081/?debug=1", "--device", "emulator-5554"],
      ],
    });
  });

  it("launches PICO WebApp mode without adb reverse for remote HTTPS URLs", () => {
    const parsed = parsePicoArgs(["open", "https://example.com/reader/", "--webapp"], {
      PICO_CLI_DEVICE: "PA8110MGH2210000G",
    });
    expect(planPicoCommands(parsed)).toEqual({
      steps: [
        [
          "url",
          "launch",
          "--manifest-url",
          "https://example.com/reader/manifest.webmanifest",
          "--device",
          "PA8110MGH2210000G",
        ],
      ],
    });
  });

  it("plans screenshot, reverse, logs, and rejects invalid ports or URLs", () => {
    expect(planPicoCommands(parsePicoArgs(["screenshot", "output/view.png", "--spatial"]))).toEqual({
      out: "output/view.png",
      steps: [["capture", "screenshot", "--spatial", "--size", "1920x1080", "--out", "output/view.png", "--replace"]],
    });
    expect(planPicoCommands(parsePicoArgs(["logs", "--lines", "50", "-d", "emulator-5554"]))).toEqual({
      steps: [["log", "--lines", "50", "--device", "emulator-5554"]],
    });
    expect(planPicoCommands(parsePicoArgs(["reverse", "99999"]))).toHaveProperty("error");
    expect(planPicoCommands(parsePicoArgs(["open", "not-a-url"]))).toHaveProperty("error");
  });
});
