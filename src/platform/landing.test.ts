import { describe, expect, it } from "vitest";
import { isHeadsetUserAgent } from "./landing.js";

describe("isHeadsetUserAgent", () => {
  it("recognises Meta Quest and PICO headset browsers and WebApp runtimes", () => {
    const quest =
      "Mozilla/5.0 (X11; Linux x86_64; Quest 3) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/35.2.0.0.55 Chrome/128.0.6613.146 VR Safari/537.36";
    const pico4 =
      "Mozilla/5.0 (X11; Linux x86_64; PICO 4 OS5.4.0 like Quest) AppleWebKit/537.36 (KHTML, like Gecko) PicoBrowser/3.3.22 Chrome/105.0.5195.68 VR Safari/537.36 OculusBrowser/7.0";
    const picoOs6Native =
      "Mozilla/5.0 (X11; Linux x86_64; PICO 6 OS6.0.0) AppleWebKit/537.36 (KHTML, like Gecko) PicoBrowser/5.0.0 Chrome/138.0.7204.55 VR Safari/537.36";
    const picoWebApp =
      "Mozilla/5.0 (Linux; Android 14; PICO 4U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 PicoWebApp/1.0 Safari/537.36";

    expect(isHeadsetUserAgent(quest)).toBe(true);
    expect(isHeadsetUserAgent(pico4)).toBe(true);
    expect(isHeadsetUserAgent(picoOs6Native)).toBe(true);
    expect(isHeadsetUserAgent(picoWebApp)).toBe(true);
  });

  it("ignores desktop and phone browsers", () => {
    const macChrome =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36";
    const iosSafari =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
    const androidChrome =
      "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36";

    expect(isHeadsetUserAgent(macChrome)).toBe(false);
    expect(isHeadsetUserAgent(iosSafari)).toBe(false);
    expect(isHeadsetUserAgent(androidChrome)).toBe(false);
  });
});
