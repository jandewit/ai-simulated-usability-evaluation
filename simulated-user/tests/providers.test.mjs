import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { VisionAnalyzer } from "../dist/visionAnalyzer.js";
import { SusEvaluator } from "../dist/susEvaluator.js";
import { VisionProvider } from "../dist/visionProvider.js";

test("providers send screenshots and evaluate both parts of a session", async (t) => {
  const requests = [];
  const responses = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push({ path: req.url, body: JSON.parse(body) });
    const response = responses.shift();
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(response));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const previousOpenAI = process.env.OPENAI_BASE_URL;
  const previousAnthropic = process.env.ANTHROPIC_BASE_URL;
  process.env.OPENAI_BASE_URL = `${baseUrl}/v1`;
  process.env.ANTHROPIC_BASE_URL = baseUrl;
  const directory = mkdtempSync(path.join(tmpdir(), "simulated-user-test-"));
  const screenshot = path.join(directory, "test.png");
  writeFileSync(screenshot, "test image");
  t.after(async () => {
    if (previousOpenAI === undefined) delete process.env.OPENAI_BASE_URL;
    else process.env.OPENAI_BASE_URL = previousOpenAI;
    if (previousAnthropic === undefined) delete process.env.ANTHROPIC_BASE_URL;
    else process.env.ANTHROPIC_BASE_URL = previousAnthropic;
    rmSync(screenshot);
    rmdirSync(directory);
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  });

  const action = JSON.stringify({
    action: { type: "none", reasoning: "Done", confidence: 0.9 },
    attentionPoints: [{ x: 30, y: 40, intensity: 0.8, description: "Page" }],
  });
  const questionnaire = JSON.stringify({
    participantResponses: { P1: "No", P2: "No problems", P3: "Stopped" },
    questions: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [String(i + 1), 3])),
    analysis: "Mixed experience",
  });
  const openai = (content) => ({ choices: [{ message: { content }, finish_reason: "stop" }] });
  const anthropic = (content, stop_reason = "end_turn") => ({
    id: "msg_test", type: "message", role: "assistant", model: "test",
    content, stop_reason, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 },
  });

  await t.test("OpenAI remains the default and retries an empty action response", async () => {
    responses.push(openai(null), openai(action), openai(questionnaire));
    const result = await new VisionAnalyzer("test-key").analyzeScreenshot(screenshot, "Find checkout");
    const sus = await new SusEvaluator("test-key").evaluateSessionUsability(screenshot, []);
    assert.equal(result.action.action, "none");
    assert.equal(result.attentionPoints.length, 1);
    assert.equal(sus.score, 50);
    assert.equal(requests.length, 3);
    assert.equal(requests[0].path, "/v1/chat/completions");
    assert.equal(requests[0].body.model, "gpt-6.1-terra");
    assert.equal(requests[0].body.max_completion_tokens, 4096);
    assert.equal(requests[2].body.max_completion_tokens, 2048);
    assert.equal(requests[0].body.messages[0].content[0].image_url.url, `data:image/png;base64,${Buffer.from("test image").toString("base64")}`);
    assert.match(requests[0].body.messages[0].content[1].text, /Find checkout/);
  });

  await t.test("Claude uses its image format, configurable model and both token budgets", async () => {
    requests.length = 0;
    responses.push(
      anthropic([{ type: "text", text: action }]),
      anthropic([{ type: "text", text: questionnaire }]),
    );
    const result = await new VisionAnalyzer("test-key", {}, "anthropic", "claude-custom").analyzeScreenshot(screenshot);
    const sus = await new SusEvaluator("test-key", "anthropic", "claude-custom").evaluateSessionUsability(screenshot, []);
    assert.equal(result.action.action, "none");
    assert.equal(sus.participantResponses.P1, "No");
    assert.equal(sus.score, 50);
    assert.equal(requests.length, 2);
    assert.equal(requests[0].path, "/v1/messages");
    assert.equal(requests[0].body.model, "claude-custom");
    assert.equal(requests[0].body.max_tokens, 4096);
    assert.equal(requests[1].body.max_tokens, 2048);
    assert.deepEqual(requests[0].body.messages[0].content[0], {
      type: "image", source: { type: "base64", media_type: "image/png", data: Buffer.from("test image").toString("base64") },
    });
  });

  await t.test("Claude surfaces truncated and empty responses", async () => {
    requests.length = 0;
    responses.push(anthropic([{ type: "text", text: "partial" }], "max_tokens"), anthropic([], "end_turn"));
    const provider = new VisionProvider("test-key", "anthropic");
    await assert.rejects(provider.analyze("image", "prompt", 10), /max_tokens/);
    const response = await provider.analyze("image", "prompt", 10);
    assert.equal(response.content, null);
    assert.equal(response.reason, "end_turn");
    assert.equal(requests[0].body.model, "claude-sonnet-5-5");
  });
});

test("CLI rejects invalid provider and missing selected key", () => {
  const env = {
    ...process.env,
    TARGET_URL: "https://example.test",
    OPENAI_API_KEY: "unused-test-key",
    ANTHROPIC_API_KEY: "",
  };
  const invalid = spawnSync(process.execPath, ["dist/main.js"], {
    env: { ...env, AI_PROVIDER: "invalid" }, encoding: "utf8",
  });
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /AI_PROVIDER must be/);
  const missing = spawnSync(process.execPath, ["dist/main.js"], {
    env: { ...env, AI_PROVIDER: "anthropic" }, encoding: "utf8",
  });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /ANTHROPIC_API_KEY.*required/);
});
