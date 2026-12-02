import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { SimulatedUser } from "../dist/simulatedUser.js";
import { SusEvaluator } from "../dist/susEvaluator.js";
import { VisionAnalyzer } from "../dist/visionAnalyzer.js";

const responses = {
  participantResponses: { P1: "I'm not sure", P2: "The bag was confusing.", P3: "I ran out of steps." },
  questions: { 1: 4, 2: 2, 3: 4, 4: 2, 5: 4, 6: 2, 7: 4, 8: 2, 9: 4, 10: 2 },
  analysis: "Some parts were confusing.",
};

function mockClient(instance, result, inspect = () => {}) {
  instance.client = {
    chat: {
      completions: {
        create: async (request) => {
          inspect(request);
          return { choices: [{ message: { content: JSON.stringify(result) } }] };
        },
      },
    },
  };
}

test("participant questionnaire includes persona, session context, responses and SUS score", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "questionnaire-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const screenshot = path.join(dir, "final.png");
  fs.writeFileSync(screenshot, "image");
  const evaluator = new SusEvaluator("test");
  mockClient(evaluator, responses, (request) => {
    const prompt = request.messages[0].content[1].text;
    assert.match(prompt, /not a usability expert/);
    assert.match(prompt, /P1\. Were you able to complete the purchase/);
    assert.match(prompt, /P2\. Please describe any problems/);
    assert.match(prompt, /P3\. If you stopped before finishing/);
    assert.match(prompt, /Session ended: Stopped because of uncertainty/);
    assert.match(prompt, /User's goal: Buy a laptop/);
  });
  const result = await evaluator.evaluateSessionUsability(screenshot, [], "Buy a laptop", "Stopped because of uncertainty");
  assert.deepEqual(result.participantResponses, responses.participantResponses);
  assert.equal(result.score, 75);

  mockClient(evaluator, { ...responses, participantResponses: { ...responses.participantResponses, P1: "Maybe" } });
  await assert.rejects(evaluator.evaluateSessionUsability(screenshot, []), /Invalid participant questionnaire responses/);
  mockClient(evaluator, { ...responses, questions: { ...responses.questions, 1: 6 } });
  await assert.rejects(evaluator.evaluateSessionUsability(screenshot, []), /Invalid SUS questionnaire responses/);
});

test("navigation uses the participant persona and only supplied test data", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vision-prompt-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const screenshot = path.join(dir, "page.png");
  fs.writeFileSync(screenshot, "image");
  const analyzer = new VisionAnalyzer("test", { email: "test@example.com" });
  mockClient(analyzer, { action: { type: "none", confidence: 1, reasoning: "Done" }, attentionPoints: [] }, (request) => {
    const prompt = request.messages[0].content[1].text;
    assert.match(prompt, /not a usability expert/);
    assert.match(prompt, /email: test@example\.com/);
    assert.match(prompt, /Never invent form data/);
    assert.doesNotMatch(prompt, /undefined/);
  });
  await analyzer.analyzeScreenshot(screenshot, "Buy a laptop");
});

test("session evaluates the final screenshot and saves escaped participant answers", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "session-report-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const user = new SimulatedUser({ targetUrl: "https://example.test", apiKey: "test", outputDir: dir, maxIterations: 1 });
  let finalScreenshot;
  user.browserController = {
    launch: async () => {},
    navigate: async () => {},
    close: async () => {},
    takeScreenshot: async (filename) => {
      finalScreenshot = path.join(dir, filename);
      return finalScreenshot;
    },
  };
  user.executeIteration = async () => ({
    iteration: 1, timestamp: "now", screenshotPath: "before.png",
    action: { action: "click", reasoning: "Checkout", confidence: 1 },
    attentionPoints: [],
  });
  user.susEvaluator = {
    evaluateSessionUsability: async (screenshot, steps, goal, reason) => {
      assert.equal(screenshot, path.join(dir, "screenshot_final.png"));
      assert.equal(steps[0].screenshotPath, "before.png");
      assert.match(goal, /cheapest Apple laptop/);
      assert.equal(reason, undefined);
      return { ...responses, participantResponses: { ...responses.participantResponses, P2: "<confusing & unclear>" }, score: 75, adjective: "good", timestamp: "now" };
    },
  };
  const session = await user.run();
  assert.equal(finalScreenshot, path.join(dir, "screenshot_final.png"));
  assert.equal(session.susEvaluation.participantResponses.P2, "<confusing & unclear>");
  const json = JSON.parse(fs.readFileSync(path.join(dir, "session_report.json"), "utf8"));
  assert.equal(json.susEvaluation.participantResponses.P1, "I'm not sure");
  const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
  assert.match(html, /&lt;confusing &amp; unclear&gt;/);
});
