import assert from "node:assert/strict";
import os from "node:os";
import { test } from "node:test";
import { BrowserController } from "../dist/browserController.js";

test("coordinate clicks hit the target, not a nearby DOM element", async (t) => {
  const controller = new BrowserController(os.tmpdir());
  await controller.launch(true);
  t.after(() => controller.close());

  const page = controller.page;
  await page.setContent(`
    <body style="margin:0">
      <div id="target" style="position:absolute;left:400px;top:300px;width:200px;height:60px"></div>
      <button id="cookies" style="position:absolute;left:100px;top:300px;width:150px;height:60px">Cookies settings</button>
    </body>
    <script>
      window.clicked = [];
      document.getElementById("target").onclick = () => window.clicked.push("target");
      document.getElementById("cookies").onclick = () => window.clicked.push("cookies");
    </script>`);
  const { width, height } = page.viewportSize();

  await controller.executeAction({
    action: "click",
    target: "Find your laptop button",
    reasoning: "test",
    confidence: 1,
    coordinates: { x: (500 / width) * 100, y: (330 / height) * 100 },
  });

  assert.deepEqual(await page.evaluate(() => window.clicked), ["target"]);
});

test("a target described by name is clicked even when the coordinates are off", async (t) => {
  const controller = new BrowserController(os.tmpdir());
  await controller.launch(true);
  t.after(() => controller.close());

  const page = controller.page;
  await page.setContent(`
    <body style="margin:0">
      <div style="position:absolute;left:80px;top:400px;width:300px;height:60px">APPLE</div>
      <button style="position:absolute;left:350px;top:600px;width:40px;height:40px" aria-label="Add MacBook Air 13&quot; to bag">+</button>
      <button style="position:absolute;left:670px;top:600px;width:40px;height:40px" aria-label="Add ThinkPad X1 to bag">+</button>
      <button style="position:absolute;left:100px;top:100px;width:150px;height:40px">Cookies settings</button>
    </body>
    <script>
      window.clicked = [];
      document.querySelectorAll("button").forEach((b) => b.onclick = () => window.clicked.push(b.getAttribute("aria-label") || b.textContent));
    </script>`);
  const { width, height } = page.viewportSize();

  await controller.executeAction({
    action: "click",
    target: "Add-to-cart button on the first laptop card",
    reasoning: "test",
    confidence: 1,
    coordinates: { x: (320 / width) * 100, y: (525 / height) * 100 },
  });

  assert.deepEqual(await page.evaluate(() => window.clicked), ['Add MacBook Air 13" to bag']);
});

test("scrolling falls back to the mouse wheel on pages that scroll internally", async (t) => {
  const controller = new BrowserController(os.tmpdir());
  await controller.launch(true);
  t.after(() => controller.close());

  const page = controller.page;
  await page.setContent(`
    <body style="margin:0;overflow:hidden"><canvas width="1280" height="720"></canvas></body>
    <script>
      window.wheelDeltas = [];
      window.addEventListener("wheel", (e) => window.wheelDeltas.push(e.deltaY));
    </script>`);

  await controller.executeAction({ action: "scroll", value: "down", reasoning: "test", confidence: 1 });

  assert.deepEqual(await page.evaluate(() => window.wheelDeltas), [300]);
});

test("coordinate clicks are relative to the full page when it scrolls", async (t) => {
  const controller = new BrowserController(os.tmpdir());
  await controller.launch(true);
  t.after(() => controller.close());

  const page = controller.page;
  await page.setContent(`
    <body style="margin:0;height:2000px">
      <button id="cookies" style="position:fixed;left:100px;top:300px;width:150px;height:60px">Cookies settings</button>
      <div id="target" style="position:absolute;left:400px;top:1500px;width:200px;height:60px"></div>
    </body>
    <script>
      window.clicked = [];
      document.getElementById("target").onclick = () => window.clicked.push("target");
      document.getElementById("cookies").onclick = () => window.clicked.push("cookies");
    </script>`);
  const { width } = page.viewportSize();

  await controller.executeAction({
    action: "click",
    target: "Find your laptop button",
    reasoning: "test",
    confidence: 1,
    coordinates: { x: (500 / width) * 100, y: (1530 / 2000) * 100 },
  });

  assert.deepEqual(await page.evaluate(() => window.clicked), ["target"]);
});
