const assert = require("node:assert/strict");
const { once } = require("node:events");
const Module = require("node:module");
const test = require("node:test");

const geminiPath = require.resolve("../gemini");
const geminiMock = new Module(geminiPath);
const chatCalls = [];
geminiMock.filename = geminiPath;
geminiMock.loaded = true;
geminiMock.exports = async (message, history) => {
  chatCalls.push({ message, history });
  if (message === "simulate timeout") {
    const error = new Error("upstream timeout");
    error.name = "TimeoutError";
    throw error;
  }
  if (message === "simulate bounded Gemini timeout") {
    const error = new Error("Gemini request exceeded its bounded deadline.");
    error.name = "TimeoutError";
    error.code = "GEMINI_REQUEST_TIMEOUT";
    throw error;
  }
  if (message === "simulate failure") {
    const error = new Error("upstream failure");
    error.status = 429;
    error.code = "RESOURCE_EXHAUSTED";
    throw error;
  }
  if (message === "simulate missing configuration") {
    const error = new Error("missing provider key");
    error.code = "GEMINI_API_KEY_MISSING";
    throw error;
  }
  if (message === "simulate empty response") {
    const error = new Error("empty provider reply");
    error.code = "GEMINI_EMPTY_RESPONSE";
    throw error;
  }
  return `Mock reply: ${message}`;
};
geminiMock.exports.stream = async function* (message, history) {
  chatCalls.push({ message, history });
  yield "Mock ";
  yield "stream reply";
  return {
    model: "mock-model",
    providerMs: 1,
    firstTokenMs: 1,
    usageMetadata: { promptTokenCount: 12, responseTokenCount: 4, totalTokenCount: 16 },
  };
};
require.cache[geminiPath] = geminiMock;

const app = require("../server");
let server;
let origin;

test.before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  origin = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
});

async function postChat(body, headers = {}) {
  return fetch(`${origin}/chat`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

test("the Express app accepts same-origin chat and forwards sanitized context", async () => {
  chatCalls.length = 0;
  const response = await postChat({
    message: "  hello  ",
    history: [
      { role: "system", text: "not trusted" },
      { role: "user", text: "  previous question  " },
      { role: "assistant", text: "previous answer" },
    ],
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, reply: "Mock reply: hello" });
  assert.deepEqual(chatCalls, [{
    message: "hello",
    history: [
      { role: "user", text: "previous question" },
      { role: "assistant", text: "previous answer" },
    ],
  }]);
  assert.match(response.headers.get("content-security-policy"), /connect-src 'self'/);
  assert.equal(response.headers.get("x-powered-by"), null);
});

test("the Express app streams response text and retains request history", async () => {
  chatCalls.length = 0;
  const response = await postChat({
    message: "hello",
    history: [{ role: "user", text: "previous question" }],
  }, { accept: "text/event-stream" });

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/event-stream/);
  const body = await response.text();
  assert.match(body, /event: start/);
  assert.match(body, /event: delta\ndata: \{"text":"Mock "\}/);
  assert.match(body, /event: delta\ndata: \{"text":"stream reply"\}/);
  assert.match(body, /event: done/);
  assert.deepEqual(chatCalls, [{
    message: "hello",
    history: [{ role: "user", text: "previous question" }],
  }]);
});

test("the Express app rejects cross-origin chat before invoking Gemini", async () => {
  chatCalls.length = 0;
  const response = await postChat({ message: "hello" }, { origin: "https://not-the-site.invalid" });

  assert.equal(response.status, 403);
  assert.equal((await response.json()).success, false);
  assert.equal(chatCalls.length, 0);
});

test("the Express app returns useful status codes for timeout and provider failures", async () => {
  const timeoutResponse = await postChat({ message: "simulate timeout" });
  assert.equal(timeoutResponse.status, 504);
  assert.match((await timeoutResponse.json()).message, /too long/i);

  const boundedTimeoutResponse = await postChat({ message: "simulate bounded Gemini timeout" });
  assert.equal(boundedTimeoutResponse.status, 504);
  assert.match((await boundedTimeoutResponse.json()).message, /too long/i);

  const failureResponse = await postChat({ message: "simulate failure" });
  assert.equal(failureResponse.status, 503);
  assert.match((await failureResponse.json()).message, /temporarily unavailable/i);

  const configurationResponse = await postChat({ message: "simulate missing configuration" });
  assert.equal(configurationResponse.status, 503);
  assert.match((await configurationResponse.json()).message, /not configured/i);

  const emptyResponse = await postChat({ message: "simulate empty response" });
  assert.equal(emptyResponse.status, 502);
  assert.match((await emptyResponse.json()).message, /empty response/i);
});
