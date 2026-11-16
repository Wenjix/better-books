import { describe, expect, it } from "vitest";
import { refusal } from "./auditions.js";

const local = { method: "GET", host: "localhost:8081", remoteAddress: "127.0.0.1" };
const keep = { ...local, method: "POST", origin: "https://localhost:8081", contentType: "application/json", secFetchSite: "same-origin" };

describe("who the audition helper answers", () => {
  it("answers the audition page itself, on this machine", () => {
    expect(refusal(local)).toBeNull();
    expect(refusal(keep)).toBeNull();
    expect(refusal({ ...keep, remoteAddress: "::1" })).toBeNull();
    expect(refusal({ ...keep, remoteAddress: "::ffff:127.0.0.1" })).toBeNull();
  });

  it("answers nobody else on the network: the dev server listens on every interface", () => {
    expect(refusal({ ...local, remoteAddress: "192.168.4.77" })).toMatch(/this machine/);
    expect(refusal({ ...keep, remoteAddress: "10.0.0.5" })).toMatch(/this machine/);
    expect(refusal({ ...local, remoteAddress: undefined })).toMatch(/this machine/);
  });

  it("refuses a request that another site's page made in the owner's browser", () => {
    expect(refusal({ ...keep, origin: "https://example.com", secFetchSite: "cross-site" })).toMatch(/another site/);
    expect(refusal({ ...keep, origin: "https://example.com", secFetchSite: undefined })).toMatch(/another site/);
    expect(refusal({ ...keep, secFetchSite: "cross-site" })).toMatch(/another site/);
    // Reading the list or a take from another site's page is refused too.
    expect(refusal({ ...local, origin: "https://example.com" })).toMatch(/another site/);
    expect(refusal({ ...local, secFetchSite: "same-site" })).toMatch(/another site/);
  });

  it("takes a change only as JSON, which a page on another site cannot send without asking first", () => {
    expect(refusal({ ...keep, contentType: "text/plain" })).toMatch(/JSON/);
    expect(refusal({ ...keep, contentType: undefined })).toMatch(/JSON/);
    expect(refusal({ ...keep, contentType: "application/json; charset=utf-8" })).toBeNull();
  });

  it("still answers a plain local request with no origin, such as a check from the command line", () => {
    expect(refusal({ ...keep, origin: undefined, secFetchSite: undefined })).toBeNull();
  });
});
