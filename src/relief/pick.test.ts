import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { vertexPoint } from "./math.js";
import { pickCanvas, pickSurface } from "./pick.js";

const P = { D0: 3, near: 2.4, far: 15, coverageDeg: 110, widthM: 3.55, heightM: 2 };
const EYE = new Vector3();
const SPOTS: [number, number][] = [[0.5, 0.5], [0.1, 0.2], [0.93, 0.8], [0.3, 0.97]];

describe("pickCanvas", () => {
  it("finds the point of the open picture that a ray from the eye passes through, at any depth", () => {
    for (const [u, v] of SPOTS) {
      for (const depth of [0, 0.4, 1]) {
        const through = vertexPoint(u, 1 - v, depth, 1, 1, P); // image v runs from the top
        const hit = pickCanvas(EYE, through.clone().normalize(), 1, P)!;
        expect(hit.u).toBeCloseTo(u, 5);
        expect(hit.v).toBeCloseTo(v, 5);
      }
    }
  });

  it("finds the point of the flat canvas the same way", () => {
    for (const [u, v] of SPOTS) {
      const through = vertexPoint(u, 1 - v, 0.5, 0, 1, P);
      const hit = pickCanvas(EYE, through.clone().normalize(), 0, P)!;
      expect(hit.u).toBeCloseTo(u, 5);
      expect(hit.v).toBeCloseTo(v, 5);
    }
  });

  it("works for a ray that starts at a hand, off to the side of the eye", () => {
    const hand = new Vector3(0.25, -0.3, -0.2);
    const target = vertexPoint(0.7, 0.4, 0.5, 1, 1, P);
    const hit = pickCanvas(hand, target.clone().sub(hand).normalize(), 1, P)!;
    expect(hit.u).toBeGreaterThan(0.6);
    expect(hit.u).toBeLessThan(0.8);
    expect(hit.v).toBeGreaterThan(0.5);
    expect(hit.v).toBeLessThan(0.7);
  });

  it("gives nothing for a ray that misses the picture", () => {
    expect(pickCanvas(EYE, new Vector3(0, 0, 1), 1, P)).toBeNull(); // straight behind
    expect(pickCanvas(EYE, new Vector3(0, 1, -0.2).normalize(), 1, P)).toBeNull(); // far above it
    expect(pickCanvas(EYE, new Vector3(1, 0, -0.2).normalize(), 0, P)).toBeNull(); // past the flat canvas's edge
  });

  it("gives nothing while the plate is part-way open", () => {
    expect(pickCanvas(EYE, new Vector3(0, 0, -1), 0.5, P)).toBeNull();
  });
});

describe("pickSurface", () => {
  // A surface whose depth changes smoothly across the picture.
  const depthAt = (u: number, v: number): number => 0.5 + 0.4 * Math.sin(u * 5) * Math.cos(v * 4);
  const surface = (u: number, v: number): Vector3 => vertexPoint(u, 1 - v, depthAt(u, v), 1, 1, P);
  const radiusAt = (u: number, v: number): number => Math.hypot(surface(u, v).x, surface(u, v).z);

  it("lands where a ray from a hand meets the surface itself", () => {
    const hand = new Vector3(0.25, -0.35, -0.2);
    for (const [u, v] of [[0.7, 0.4], [0.2, 0.6], [0.5, 0.15]]) {
      const aim = surface(u, v).sub(hand).normalize();
      const hit = pickSurface(hand, aim, 1, P, radiusAt)!;
      expect(hit.u).toBeCloseTo(u, 2);
      expect(hit.v).toBeCloseTo(v, 2);
    }
  });

  it("does better than the fixed stand-in for a near part of the picture", () => {
    const hand = new Vector3(0.25, -0.35, -0.2);
    const near = (): number => Math.hypot(vertexPoint(0.7, 0.6, 0, 1, 1, P).x, vertexPoint(0.7, 0.6, 0, 1, 1, P).z);
    const aim = vertexPoint(0.7, 0.6, 0, 1, 1, P).sub(hand).normalize();
    const rough = pickCanvas(hand, aim, 1, P)!;
    const fine = pickSurface(hand, aim, 1, P, near)!;
    expect(Math.abs(fine.v - 0.4)).toBeLessThan(Math.abs(rough.v - 0.4));
    expect(fine.u).toBeCloseTo(0.7, 4);
    expect(fine.v).toBeCloseTo(0.4, 4);
  });

  it("keeps the last point on the picture if a finer pass falls off the edge", () => {
    const hit = pickSurface(EYE, vertexPoint(0.999, 0.5, 0.5, 1, 1, P).normalize(), 1, P, radiusAt);
    expect(hit).not.toBeNull();
  });

  it("finds near paint at the edge of the picture, where the stand-in cylinder alone would miss", () => {
    const hand = new Vector3(0.3, -0.35, -0.2);
    const nearAt = (): number => Math.hypot(vertexPoint(0.5, 0.5, 0, 1, 1, P).x, vertexPoint(0.5, 0.5, 0, 1, 1, P).z);
    const aim = vertexPoint(0.012, 0.5, 0, 1, 1, P).sub(hand).normalize();   // near-depth paint by the left edge
    expect(pickCanvas(hand, aim, 1, P)).toBeNull();                          // the mid-depth stand-in says "off the picture"
    const hit = pickSurface(hand, aim, 1, P, nearAt)!;
    expect(hit).not.toBeNull();
    expect(hit.u).toBeCloseTo(0.012, 3);
  });

  it("gives nothing when the ray meets a stand-in but the surface is out of its reach", () => {
    const hand = new Vector3(0.3, -0.35, -0.2);
    const aim = vertexPoint(0.5, 0.5, 0.5, 1, 1, P).sub(hand).normalize();
    expect(pickCanvas(hand, aim, 1, P)).not.toBeNull();                       // the stand-in answers
    expect(pickSurface(hand, aim, 1, P, () => 0.1)).toBeNull();               // but the paint is a hand-span across
  });

  it("is null when the ray misses the picture", () => {
    expect(pickSurface(EYE, new Vector3(0, 0, 1), 1, P, radiusAt)).toBeNull();
  });
});
