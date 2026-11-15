import { describe, expect, it } from "vitest";
import { strongEtag } from "./etag.js";

describe("strongEtag", () => {
  it("leaves a strong ETag as it is", () => {
    expect(strongEtag('"f8dd01a401c769bf1ab5786e5b3a4b10"')).toBe('"f8dd01a401c769bf1ab5786e5b3a4b10"');
  });
  it("gives the stored ETag for the weak one a compressed read comes back with", () => {
    expect(strongEtag('W/"f8dd01a401c769bf1ab5786e5b3a4b10"')).toBe('"f8dd01a401c769bf1ab5786e5b3a4b10"');
  });
  it("has nothing to give for a missing ETag", () => {
    expect(strongEtag("")).toBeNull();
    expect(strongEtag(null)).toBeNull();
  });
});
