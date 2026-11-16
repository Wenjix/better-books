import { describe, expect, it } from "vitest";
import { properNouns } from "./names.mjs";

describe("properNouns", () => {
  it("lists a capitalised word that does not begin a sentence", () => {
    expect(properNouns(["Mounting the steps to the knoll Pierre looked at the scene."])).toEqual([{ name: "Pierre", count: 1 }]);
  });

  it("does not list the word that merely begins a sentence", () => {
    const found = properNouns(["It was the same panorama. Nearer at hand glittered cornfields. There were troops."]);
    expect(found).toEqual([]);
  });

  it("counts every time a name is said, the start of a sentence included once it is known to be a name", () => {
    const found = properNouns(["Pierre looked. Behind Pierre the sun rose over Borodino, and Pierre's hat fell."]);
    expect(found).toEqual([
      { name: "Borodino", count: 1 },
      { name: "Pierre", count: 3 },
    ]);
  });

  it("keeps names of more than one word together", () => {
    expect(properNouns(["They rode with Prince Andrew to the Shevardino Redoubt."]).map((n) => n.name)).toEqual(["Prince Andrew", "Shevardino Redoubt"]);
  });

  it("leaves the pronoun I alone", () => {
    expect(properNouns(["Then I saw that I was alone."])).toEqual([]);
  });
});
