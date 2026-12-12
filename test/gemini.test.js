const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");
const test = require("node:test");

const geminiPath = require.resolve("../gemini");
const sdkPath = require.resolve("@google/genai");
const originalGemini = require.cache[geminiPath];
const originalSdk = require.cache[sdkPath];
const originalApiKey = process.env.GEMINI_API_KEY;
const originalModel = process.env.GEMINI_MODEL;
const sdkInstances = [];
const requests = [];
let nextSdkError = null;

class MockGoogleGenAI {
  constructor(options) {
    this.options = options;
    this.models = {
      async generateContentStream(request) {
        requests.push(request);
        if (nextSdkError) {
          const error = nextSdkError;
          nextSdkError = null;
          throw error;
        }
        return (async function* () {
          yield { text: "Mock Gemini response" };
          yield {
            usageMetadata: {
              promptTokenCount: 100,
              responseTokenCount: 4,
              totalTokenCount: 104,
            },
          };
        }());
      },
    };
    sdkInstances.push(this);
  }
}

const sdkModule = new Module(sdkPath);
sdkModule.filename = sdkPath;
sdkModule.loaded = true;
sdkModule.exports = { GoogleGenAI: MockGoogleGenAI };
require.cache[sdkPath] = sdkModule;
delete require.cache[geminiPath];
process.env.GEMINI_API_KEY = "unit-test-only-key";
delete process.env.GEMINI_MODEL;
const chat = require("../gemini");

test.after(() => {
  if (originalGemini) require.cache[geminiPath] = originalGemini;
  else delete require.cache[geminiPath];
  if (originalSdk) require.cache[sdkPath] = originalSdk;
  else delete require.cache[sdkPath];
  if (originalApiKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalApiKey;
  if (originalModel === undefined) delete process.env.GEMINI_MODEL;
  else process.env.GEMINI_MODEL = originalModel;
});

test("Gemini uses the configured trimmed model, one attempt, and a deadline below Vercel's limit", async () => {
  const vercelConfig = require(path.join(__dirname, "..", "vercel.json"));
  process.env.GEMINI_MODEL = "  gemini-2.5-flash  ";
  requests.length = 0;

  assert.equal(await chat("A test question"), "Mock Gemini response");
  assert.equal(sdkInstances.length, 1);
  assert.equal(sdkInstances[0].options.apiKey, "unit-test-only-key");
  assert.equal(sdkInstances[0].options.httpOptions.timeout, 50_000);
  assert.deepEqual(sdkInstances[0].options.httpOptions.retryOptions, { attempts: 1 });
  assert.equal(requests[0].model, "gemini-2.5-flash");
  assert.equal(requests[0].config.thinkingConfig.thinkingLevel, "minimal");
  assert.ok(requests[0].config.abortSignal instanceof AbortSignal);
  assert.equal(requests[0].config.abortSignal.aborted, false);
  assert.ok(sdkInstances[0].options.httpOptions.timeout < vercelConfig.functions["api/index.js"].maxDuration * 1000);
  assert.equal(requests.length, 1);
});

test("Gemini defaults an empty model setting and maps SDK aborts to a safe timeout error", async () => {
  process.env.GEMINI_MODEL = "  ";
  requests.length = 0;
  assert.equal(await chat("Use the default model"), "Mock Gemini response");
  assert.equal(requests[0].model, "gemini-3.5-flash-lite");

  const sdkError = new Error("provider internals must not be shown");
  sdkError.name = "AbortError";
  nextSdkError = sdkError;
  await assert.rejects(chat("Timeout test"), (error) => (
    error.name === "TimeoutError"
    && error.code === "GEMINI_REQUEST_TIMEOUT"
    && !error.message.includes("provider internals")
  ));
});

test("Gemini rejects missing API credentials before making an SDK request", async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  const callsBefore = requests.length;
  try {
    await assert.rejects(chat("Should not be sent"), { code: "GEMINI_API_KEY_MISSING" });
    assert.equal(requests.length, callsBefore);
  } finally {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
});
