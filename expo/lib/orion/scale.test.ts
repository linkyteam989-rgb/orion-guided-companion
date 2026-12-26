import { describe, expect, it } from "vitest";

import { shotScale, toReal, toShot } from "./scale";

const screen = { width: 1080, height: 2400, screenshot: "x", nodes: [{ id: 0, bounds: [540, 1200, 1080, 2400] }] };

describe("screenshot coordinates", () => {
  it("reduces a tall screen so its longer side is 1440", () => {
    expect(shotScale(screen)).toBeCloseTo(0.6);
    expect(shotScale({ ...screen, width: 2400, height: 1080 })).toBeCloseTo(0.6);
  });

  it("keeps real pixels when there is no screenshot or the screen is small", () => {
    expect(shotScale({ ...screen, screenshot: null })).toBe(1);
    expect(shotScale({ width: 720, height: 1280, screenshot: "x" })).toBe(1);
  });

  it("shows the model sizes and bounds in screenshot pixels", () => {
    const shown = toShot(screen, 0.6);
    expect([shown.width, shown.height]).toEqual([648, 1440]);
    expect(shown.nodes[0]?.bounds).toEqual([324, 720, 648, 1440]);
  });

  it("turns a point picked on the screenshot back into the real point", () => {
    expect(toReal({ x: 324, y: 720, x2: null, y2: null }, 0.6)).toEqual({ x: 540, y: 1200, x2: null, y2: null });
  });
});
