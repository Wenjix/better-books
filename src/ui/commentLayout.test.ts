import { describe, expect, it } from "vitest";
import { MathUtils, Vector3 } from "three";
import { SEAT } from "../config.js";
import { CARD, commentLayout } from "./commentLayout.js";
import { DISTANCE, rows } from "./sheet.js";

const eye = new Vector3(0, SEAT.eyeHeight, 0);
const up = new Vector3(0, 1, 0);
const forward = new Vector3(0, 0, -1);
describe("comment placement on the wrapped painting", () => {
  it("keeps every corner inside the reading cone, above the rail, at near and far relief depths", () => {
    for (const z of [1.3, 2.4, 9, 15]) {
      for (const x of [-1.4, -0.43, 0, 0.035, 0.34, 1.4]) {
        for (const y of [-0.8, -0.21, 0, 0.1, 0.8]) {
          const portrait = new Vector3(x * z, SEAT.eyeHeight + y * z, -z);
          const pose = commentLayout(portrait);
          expect(Math.abs(MathUtils.radToDeg(pose.yaw))).toBeCloseTo(12);
          for (const dx of [-CARD.width / 2, CARD.width / 2]) {
            for (const dy of [-CARD.height / 2, CARD.height / 2]) {
              const corner = new Vector3(dx, dy, 0).multiplyScalar(pose.size).applyAxisAngle(up, pose.yaw)
                .add(pose.position).sub(eye);
              expect(corner.angleTo(forward)).toBeLessThan(MathUtils.degToRad(20));
              expect(corner.y * DISTANCE / -corner.z).toBeGreaterThan(rows[2] + 0.118 / 2 + 0.024);
            }
          }
          const edge = pose.edge.clone().sub(pose.position).applyAxisAngle(up, -pose.yaw).divideScalar(pose.size);
          expect(edge.z).toBeCloseTo(0);
          expect(Math.max(Math.abs(edge.x) * 2 / CARD.width, Math.abs(edge.y) * 2 / CARD.height)).toBeCloseTo(1);
        }
      }
    }
  });
  it("keeps separated face targets at their true spots and docks on the detail’s side", () => {
    for (const x of [-0.8, 0.8]) {
      const portrait = new Vector3(6 * x, SEAT.eyeHeight - 0.8, -6);
      const { badge, position, edge } = commentLayout(portrait);
      expect(badge.distanceTo(portrait)).toBeLessThan(0.00001);
      expect(Math.sign(position.x)).toBe(Math.sign(x));
      expect(Math.sign(edge.x - position.x)).toBe(Math.sign(x));
    }
  });
});
