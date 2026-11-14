import { describe, expect, it } from "vitest";
import { Presence } from "./presence.js";

function fakeDocument() {
  return Object.assign(new EventTarget(), { hidden: false });
}

function fakeSession(visibilityState = "visible") {
  return Object.assign(new EventTarget(), { visibilityState });
}

function setup() {
  const doc = fakeDocument();
  const presence = new Presence(doc);
  const seen: boolean[] = [];
  presence.onChange((present) => seen.push(present));
  return { doc, presence, seen };
}

describe("Presence", () => {
  it("is present in a visible tab with no headset session", () => {
    expect(setup().presence.isPresent).toBe(true);
  });

  it("is lost when the tab is hidden and returns when it is shown", () => {
    const { doc, presence, seen } = setup();
    doc.hidden = true;
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(presence.isPresent).toBe(false);
    doc.hidden = false;
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(seen).toEqual([false, true]);
  });

  it("is lost when the headset comes off and returns when it goes back on", () => {
    const { presence, seen } = setup();
    const session = fakeSession();
    presence.attachSession(session);
    session.visibilityState = "hidden";
    session.dispatchEvent(new Event("visibilitychange"));
    expect(presence.isPresent).toBe(false);
    session.visibilityState = "visible";
    session.dispatchEvent(new Event("visibilitychange"));
    expect(seen).toEqual([false, true]);
  });

  it("is lost while a system menu covers the session", () => {
    const { presence } = setup();
    const session = fakeSession();
    presence.attachSession(session);
    session.visibilityState = "visible-blurred";
    session.dispatchEvent(new Event("visibilitychange"));
    expect(presence.isPresent).toBe(false);
  });

  it("goes back to following the tab when the session ends", () => {
    const { presence, seen } = setup();
    const session = fakeSession("hidden");
    presence.attachSession(session);
    expect(presence.isPresent).toBe(false);
    session.dispatchEvent(new Event("end"));
    expect(presence.isPresent).toBe(true);
    expect(seen).toEqual([false, true]);
  });

  it("stops listening to a session once another replaces it", () => {
    const { presence, seen } = setup();
    const first = fakeSession();
    presence.attachSession(first);
    presence.attachSession(fakeSession());
    first.visibilityState = "hidden";
    first.dispatchEvent(new Event("visibilitychange"));
    expect(presence.isPresent).toBe(true);
    expect(seen).toEqual([]);
  });

  it("reports a change once, not on every event", () => {
    const { doc, seen } = setup();
    doc.hidden = true;
    doc.dispatchEvent(new Event("visibilitychange"));
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(seen).toEqual([false]);
  });
});
