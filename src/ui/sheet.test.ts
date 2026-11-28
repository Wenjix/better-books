import type { Mesh, MeshBasicMaterial } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Sheet, action, resumeAtBook, rows, rowWidth, shownAt } from "./sheet.js";

it("fits the full visible corners inside the seated cone with four-degree targets and clear ray gaps", () => {
  const distance = 1.4,
    height = 0.123;
  rows.forEach((y, index) => {
    const width = rowWidth(y, height);
    expect((Math.atan2(Math.hypot(width / 2, Math.abs(y) + height / 2), distance) * 180) / Math.PI).toBeLessThan(20);
    expect((2 * Math.atan2(height / 2, distance) * 180) / Math.PI).toBeGreaterThan(4);
    expect((2 * Math.atan2((width - 0.052) / 6, distance) * 180) / Math.PI).toBeGreaterThan(4);
    if (index) expect(rows[index - 1] - y - height).toBeGreaterThan(distance * Math.tan(Math.PI / 180));
  });
});

it("keeps Resume, at the book, inside the cone, clear of the menu's heading and a degree above its first row", () => {
  const distance = 1.4,
    width = 0.17,
    height = 0.112;
  const corner = Math.hypot(Math.abs(resumeAtBook.x) + width / 2, resumeAtBook.y + height / 2);
  expect((Math.atan2(corner, distance) * 180) / Math.PI).toBeLessThan(20);
  // The heading is a quarter of a metre wide, in the middle.
  expect(resumeAtBook.x + width / 2).toBeLessThan(-0.245 / 2 - 0.02);
  const firstRowTop = rows[0] + 0.123 / 2;
  expect(resumeAtBook.y - height / 2 - firstRowTop).toBeGreaterThan(distance * Math.tan(Math.PI / 180));
  // The open page's top edge lies below the second row: nothing of Resume is drawn across it.
  expect(resumeAtBook.y - height / 2).toBeGreaterThan(rows[1]);
});

it("brings a new tile up quickly, mostly at once, and leaves it fully shown", () => {
  expect(shownAt(0)).toBe(0);
  expect(shownAt(0.05)).toBeGreaterThan(0.7);
  expect(shownAt(0.14)).toBe(1);
  expect(shownAt(5)).toBe(1);
  expect(shownAt(-1)).toBe(0);
});

describe("Sheet", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Enough of a page for tiles to be drawn on: canvases that count themselves, and a context that takes any call. */
  function page() {
    const made = { canvases: 0 };
    const ctx = new Proxy(
      {},
      {
        get: (_target, name) => (name === "measureText" ? (text: string) => ({ width: text.length * 20 }) : () => {}),
        set: () => true,
      },
    );
    vi.stubGlobal("document", {
      createElement: () => {
        made.canvases += 1;
        return { width: 0, height: 0, getContext: () => ctx };
      },
      body: { style: {} },
    });
    vi.stubGlobal(
      "Image",
      class {
        naturalWidth = 0;
        onload: (() => void) | null = null;
        src = "";
      },
    );
    return made;
  }
  const noop = (): void => {};
  const material = (tile: Mesh): MeshBasicMaterial => tile.material as MeshBasicMaterial;
  /** Long enough for anything coming up to have come up. */
  const settle = (sheet: Sheet): void => {
    for (let i = 0; i < 5; i++) sheet.animate(0.05);
  };

  it("draws a tile's face once, and puts the same face up again when the panel returns", () => {
    const made = page();
    const sheet = new Sheet(false, noop);
    const first = material(sheet.tile(action("Close", noop), 0, 0, 0.4, 0.123)).map;
    const drawn = made.canvases;
    sheet.clear();
    sheet.tile(action("Help", noop), 0, 0, 0.4, 0.123);
    expect(made.canvases).toBe(drawn + 1);
    sheet.clear();
    expect(material(sheet.tile(action("Close", noop), 0, 0, 0.4, 0.123)).map).toBe(first);
    expect(made.canvases).toBe(drawn + 1);
    // The same words on a tile of another size, or chosen, are another picture.
    expect(material(sheet.tile(action("Close", noop), 0, 0.2, 0.3, 0.123)).map).not.toBe(first);
    expect(material(sheet.tile({ ...action("Close", noop), selected: true }, 0, 0.4, 0.4, 0.123)).map).not.toBe(first);
  });

  it("lets go of the faces longest out of use once there are many, and never of one that is on show", () => {
    page();
    const sheet = new Sheet(false, noop);
    const kept = vi.spyOn(material(sheet.tile(action("Stay", noop), 0, 0.3, 0.4, 0.123)).map!, "dispose");
    const oldest = vi.spyOn(material(sheet.tile(action("Panel 0", noop), 0, 0, 0.4, 0.123)).map!, "dispose");
    for (let i = 1; i <= 60; i++) {
      sheet.clear();
      sheet.tile(action("Stay", noop), 0, 0.3, 0.4, 0.123);
      sheet.tile(action(`Panel ${i}`, noop), 0, 0, 0.4, 0.123);
    }
    expect(oldest).toHaveBeenCalledTimes(1);
    expect(kept).not.toHaveBeenCalled();
    // The panel on show is whole: its own face was not let go under it.
    const latest = vi.spyOn(material(sheet.root.children[1] as Mesh).map!, "dispose");
    sheet.clear();
    expect(latest).not.toHaveBeenCalled();
  });

  it("brings a new tile up from nothing, leaves a tile that stays as it was, and only dips one whose words change in place", () => {
    page();
    const sheet = new Sheet(false, noop);
    sheet.tile(action("Like", noop), 0, 0, 0.4, 0.123);
    settle(sheet);
    sheet.clear();
    const stays = material(sheet.tile(action("Like", noop), 0, 0, 0.4, 0.123));
    const arrives = material(sheet.tile(action("Replies", noop), 0.5, 0, 0.4, 0.123));
    expect(stays.opacity).toBe(1);
    expect(arrives.opacity).toBe(0);
    sheet.animate(0.05);
    expect(arrives.opacity).toBeGreaterThan(0.7);
    settle(sheet);
    expect(arrives.opacity).toBe(1);
    sheet.clear();
    const swapped = material(sheet.tile(action("Liked", noop), 0, 0, 0.4, 0.123));
    expect(swapped.opacity).toBeGreaterThan(0.6);
    expect(swapped.opacity).toBeLessThan(1);
    settle(sheet);
    expect(swapped.opacity).toBe(1);
  });

  it("carries a tile on from where it had got to when its panel is redrawn at once", () => {
    page();
    const sheet = new Sheet(false, noop);
    sheet.tile(action("Note", noop), 0, 0, 0.4, 0.123);
    sheet.animate(0.03);
    const partWay = material(sheet.root.children[0] as Mesh).opacity;
    expect(partWay).toBeGreaterThan(0);
    expect(partWay).toBeLessThan(1);
    // The same panel put up again in the same moment, as when one choice redraws twice.
    sheet.clear();
    expect(material(sheet.tile(action("Note", noop), 0, 0, 0.4, 0.123)).opacity).toBeCloseTo(partWay);
  });

  it("puts Resume beside the heading at the book and in the footer in the painting", () => {
    page();
    const sheet = new Sheet(false, noop);
    sheet.resume(noop, true);
    sheet.resume(noop, false);
    const [atBook, inPainting] = sheet.root.children;
    expect([atBook.position.x, atBook.position.y]).toEqual([resumeAtBook.x, resumeAtBook.y]);
    expect(inPainting.position.y).toBe(rows[3]);
  });
});
