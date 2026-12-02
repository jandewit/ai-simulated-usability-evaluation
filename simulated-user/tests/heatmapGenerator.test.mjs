import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { HeatmapGenerator } from "../dist/heatmapGenerator.js";

test("heatmap overlay uses the real screenshot aspect ratio", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "heatmap-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const png = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);
  png.writeUInt32BE(1280, 16);
  png.writeUInt32BE(720, 20);
  const screenshot = path.join(dir, "shot.png");
  fs.writeFileSync(screenshot, png);

  const svgPath = path.join(dir, "heat.svg");
  HeatmapGenerator.generateHeatmapOverlay(screenshot, [{ x: 50, y: 50, intensity: 1, description: "x" }], svgPath);

  const svg = fs.readFileSync(svgPath, "utf8");
  assert.match(svg, /viewBox="0 0 100 56\.25"/);
  assert.match(svg, /cy="28\.125"/);
});
