const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const { once } = require("node:events");
const path = require("node:path");
const test = require("node:test");

const { createServerlessHandler, needsDatabase } = require("../lib/serverlessHandler");
const app = require("../server");

test("Vercel rewrites backend and dynamic SEO routes while leaving static assets alone", () => {
  const config = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "vercel.json"), "utf8"));
  const rewrites = new Map(config.rewrites.map(({ source, destination }) => [source, destination]));

  for (const route of [
    "/", "/index.html", "/contact", "/chat", "/api/:path*",
    "/blog/:slug", "/sitemap.xml", "/robots.txt",
  ]) {
    const expectedDestination = route === "/chat" ? "/api/chat" : "/api/index";
    assert.equal(rewrites.get(route), expectedDestination, `${route} should reach the Express function`);
  }
  assert.equal(config.functions["api/chat.js"].maxDuration, 60);
  assert.equal(
  config.functions["api/index.js"].includeFiles,
  "{public,views}/**"
);
  assert.equal(rewrites.has("/(.*)"), false, "static assets must not use a catch-all function rewrite");
});

test("only database-backed production routes connect MongoDB", () => {
  assert.equal(needsDatabase("POST", "/contact"), true);
  assert.equal(needsDatabase("POST", "/api/newsletter"), true);
  assert.equal(needsDatabase("GET", "/api/blog/featured"), true);
  assert.equal(needsDatabase("GET", "/blog/example-article"), true);
  assert.equal(needsDatabase("GET", "/sitemap.xml"), true);
  assert.equal(needsDatabase("GET", "/robots.txt"), false);
  assert.equal(needsDatabase("POST", "/chat"), false);
  assert.equal(needsDatabase("GET", "/style.css"), false);
});

test("the serverless handler reuses a successful connection and returns a safe 503 on failure", async () => {
  let connectionAttempts = 0;
  let appCalls = 0;
  const handler = createServerlessHandler({
    app() { appCalls += 1; },
    async connectDatabase() { connectionAttempts += 1; },
    logger: { error() {} },
  });
  const response = { setHeader() {}, end() {} };

  await handler({ method: "POST", url: "/contact" }, response);
  await handler({ method: "GET", url: "/chat" }, response);
  assert.equal(connectionAttempts, 1);
  assert.equal(appCalls, 2);

  let statusCode;
  let responseBody;
  const failingHandler = createServerlessHandler({
    app() { assert.fail("App should not run when the database is unavailable"); },
    async connectDatabase() { throw new Error("connection details must not be returned"); },
    logger: { error() {} },
  });
  await failingHandler({ method: "GET", url: "/api/blog" }, {
    set statusCode(value) { statusCode = value; },
    setHeader() {},
    end(value) { responseBody = value; },
  });
  assert.equal(statusCode, 503);
  assert.equal(JSON.parse(responseBody).message, "The service is temporarily unavailable.");
  assert.doesNotMatch(responseBody, /connection details/);
});

test("the wrapped Express app serves pages and validates backend requests without external services", async (t) => {
  let connectionAttempts = 0;
  const handler = createServerlessHandler({
    app,
    async connectDatabase() { connectionAttempts += 1; },
    logger: { error() {} },
  });
  const server = http.createServer(handler).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;

  const home = await fetch(origin);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /ARL\.Solution/);

  const robots = await fetch(`${origin}/robots.txt`);
  assert.equal(robots.status, 200);
  assert.match(robots.headers.get("content-type"), /text\/plain/);

  const asset = await fetch(`${origin}/style.css`);
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get("content-type"), /text\/css/);

  const invalidContact = await fetch(`${origin}/contact`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(invalidContact.status, 400);
  assert.equal(connectionAttempts, 1);

  const emptyChat = await fetch(`${origin}/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(emptyChat.status, 400);
  assert.equal(connectionAttempts, 1);
});
