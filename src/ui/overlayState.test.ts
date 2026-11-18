import { expect, it } from "vitest";
import { OverlayState } from "./overlayState.js";
it("keeps a covered or hidden draft and hold until explicit discard", () => {
  const ui = new OverlayState();
  ui.task = "review";
  ui.spot = { u: 0.21, v: 0.72 };
  ui.menu = "more";
  ui.hidden = true;
  expect(ui.held).toBe(true);
  ui.hidden = false;
  let left = 0;
  ui.leave(() => left++);
  ui.confirm(false);
  expect([left, ui.task, ui.spot, ui.menu]).toEqual([0, "review", { u: 0.21, v: 0.72 }, "more"]);
  ui.leave(() => left++);
  ui.confirm(true);
  expect([left, ui.task, ui.spot, ui.held]).toEqual([1, "explore", null, false]);
});
