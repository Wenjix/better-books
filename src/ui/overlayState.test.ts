import { expect, it } from "vitest";
import { OverlayState } from "./overlayState.js";
import { DemoSocialStore } from "../social/store.js";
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

it("opens single comments, filters multiple spots and keeps the draft with its author and spot", () => {
  const ui = new OverlayState();
  const marks = new DemoSocialStore(null).list("hess");
  ui.chooseFriend("you", marks);
  expect([ui.task, ui.filter, ui.selected]).toEqual(["friends", "you", ""]);
  ui.chooseFriend("maya", marks);
  expect([ui.task, ui.filter, ui.selected]).toEqual(["thought", "maya", "hess-maya"]);
  ui.task = "reply";
  ui.reply = 2;
  ui.chooseFriend("leo", marks);
  expect([ui.task, ui.filter, ui.selected, ui.reply]).toEqual(["friends", "leo", "", null]);
  ui.openComment(marks.find((m) => m.id === "leo-ridge")!);
  expect([ui.task, ui.selected, ui.reply]).toEqual(["thought", "leo-ridge", null]);
  ui.browseAs("maya", null);
  ui.chooseFriend("maya", marks);
  expect([ui.task, ui.reply]).toEqual(["thought", null]);
  ui.browseAs("you", null);
  ui.chooseFriend("maya", marks);
  expect([ui.task, ui.reply]).toEqual(["reply", 2]);
  ui.leave(() => ui.browse(null));
  ui.confirm(false);
  expect([ui.selected, ui.reply]).toEqual(["hess-maya", 2]);
  ui.leave(() => ui.browse(null));
  ui.confirm(true);
  ui.chooseFriend("maya", marks);
  expect([ui.task, ui.reply]).toEqual(["thought", null]);
});

it("asks before leaving the painting while a reply is parked, keeps it on Keep editing and drops it only on discard", () => {
  const ui = new OverlayState();
  const marks = new DemoSocialStore(null).list("hess");
  const maya = marks.find((m) => m.id === "hess-maya")!;
  ui.openComment(maya);
  ui.task = "reply";
  ui.reply = 1;
  // Back to tools: the reply is parked with its comment and the painting is quiet again.
  ui.browse(null);
  ui.clearTask();
  expect([ui.task, ui.drafting]).toEqual(["explore", false]);
  // A task inside the painting does not ask: the reply stays parked.
  let inside = 0;
  ui.leave(() => inside++);
  expect([inside, ui.menu]).toEqual([1, null]);
  // Leaving the painting asks.
  let left = 0;
  ui.leavePainting(() => left++);
  expect([left, ui.menu]).toEqual([0, "discard"]);
  ui.confirm(false);
  expect([left, ui.menu]).toEqual([0, null]);
  ui.openComment(maya);
  expect([ui.task, ui.reply]).toEqual(["reply", 1]);
  ui.browse(null);
  ui.clearTask();
  ui.leavePainting(() => left++);
  ui.confirm(true);
  expect(left).toBe(1);
  ui.openComment(maya);
  expect([ui.task, ui.reply]).toEqual(["thought", null]);
  // With nothing parked, nothing to ask.
  ui.clearTask();
  ui.leavePainting(() => left++);
  expect([left, ui.menu]).toEqual([2, null]);
});
