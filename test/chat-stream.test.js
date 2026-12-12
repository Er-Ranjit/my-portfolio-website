const assert = require("node:assert/strict");
const { once } = require("node:events");
const Module = require("node:module");
const test = require("node:test");

const geminiPath = require.resolve("../gemini");
const geminiMock = new Module(geminiPath);
const chatCalls = [];
geminiMock.filename = geminiPath;
geminiMock.loaded = true;
const mockChat = async () => "unused non-stream response";
mockChat.stream = async function* stream(message, history) {
  chatCalls.push({ message, history });
  await new Promise((resolve) => setTimeout(resolve, 25));
  yield "First ";
  await new Promise((resolve) => setTimeout(resolve, 25));
  if (message === "simulate stream error") throw new Error("private provider details");
  yield "chunk.";
  return {
    model: "mock-model",
    sdkInitializationMs: 1,
    providerMs: 50,
    firstTokenMs: 25,
    usageMetadata: { promptTokenCount: 34, candidatesTokenCount: 5, totalTokenCount: 39 },
  };
};
geminiMock.exports = mockChat;
require.cache[geminiPath] = geminiMock;

const app = require("../api/chat");
let server;
let origin;

test.before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  origin = `http://127.0.0.1:${server.address().port}`;
  process.env.SITE_URL = origin;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  delete require.cache[geminiPath];
});

async function postChat(body, headers = {}) {
  return fetch(`${origin}/chat`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin,
      accept: "text/event-stream",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

test("the dedicated chat function initializes without MongoDB, Blog, or the Gemini SDK", () => {
  assert.equal(require.cache[require.resolve("mongoose")], undefined);
  assert.equal(require.cache[require.resolve("../models/Blog")], undefined);
  assert.equal(require.cache[require.resolve("@google/genai")], undefined);
  assert.ok(app.locals.serverlessInitializationMs >= 0);
});

test("the chat function streams progressively and logs Gemini token usage", async (t) => {
  const responseLogs = [];
  const originalInfo = console.info;
  console.info = (...args) => responseLogs.push(args.join(" "));
  t.after(() => { console.info = originalInfo; });

  chatCalls.length = 0;
  const response = await postChat({ message: "tell me a story", history: [] });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/event-stream/);
  assert.match(response.headers.get("content-security-policy"), /connect-src 'self'/);
  assert.equal(response.headers.get("x-powered-by"), null);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const firstFrame = decoder.decode((await reader.read()).value);
  assert.match(firstFrame, /event: start/);
  assert.doesNotMatch(firstFrame, /event: delta/);
  const remaining = await new Response(new ReadableStream({
    async pull(controller) {
      const { value, done } = await reader.read();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    cancel() { return reader.cancel(); },
  })).text();
  assert.match(remaining, /event: delta\ndata: \{"text":"First "\}/);
  assert.match(remaining, /event: delta\ndata: \{"text":"chunk\."\}/);
  assert.match(remaining, /event: done/);
  assert.match(responseLogs.join("\n"), /promptTokens=34.*responseTokens=5.*totalTokens=39/);
  assert.deepEqual(chatCalls[0], { message: "tell me a story", history: [] });
});

test("curated no-history FAQs are served immediately and conversation-dependent prompts bypass cache", async () => {
  const priorCalls = chatCalls.length;
  const faq = await postChat({ message: "What technologies does Ranjit work with?", history: [] });
  const faqBody = await faq.text();
  assert.match(faqBody, /event: delta/);
  assert.match(faqBody, /React/);
  assert.equal(chatCalls.length, priorCalls);

  const contextual = await postChat({
    message: "What technologies does Ranjit work with?",
    history: [{ role: "user", text: "Earlier context" }],
  });
  assert.match(await contextual.text(), /event: done/);
  assert.equal(chatCalls.length, priorCalls + 1);
});

test("cross-origin requests are blocked and streamed errors do not reveal provider details", async () => {
  const priorCalls = chatCalls.length;
  const blocked = await postChat({ message: "test", history: [] }, { origin: "https://not-the-site.invalid" });
  assert.equal(blocked.status, 403);
  assert.equal(chatCalls.length, priorCalls);

  const failed = await postChat({ message: "simulate stream error", history: [] });
  assert.equal(failed.status, 200);
  const body = await failed.text();
  assert.match(body, /event: error/);
  assert.doesNotMatch(body, /private provider details/);
});
