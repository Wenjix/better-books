import { expect, it } from "vitest";
import { rows, rowWidth } from "./sheet.js";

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
