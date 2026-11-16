import { describe, expect, it } from "vitest";
import { quietFor } from "./overlays.js";

describe("quietFor: one overlay at a time", () => {
  it("leaves everything up when nothing is open", () => {
    expect(quietFor({ noteOpen: false, pickerOpen: false })).toEqual({ ribbon: false, rings: "none", markLabels: false });
  });

  it("hides the ribbon and every ring while the list of marks is open", () => {
    expect(quietFor({ noteOpen: false, pickerOpen: true })).toEqual({ ribbon: true, rings: "all", markLabels: false });
  });

  it("hides the ribbon, the other rings and the mark labels while a note is open, and keeps the note's own ring", () => {
    expect(quietFor({ noteOpen: true, pickerOpen: false })).toEqual({ ribbon: true, rings: "others", markLabels: true });
  });

  it("hides every ring if both were somehow open at once", () => {
    expect(quietFor({ noteOpen: true, pickerOpen: true }).rings).toBe("all");
  });
});
