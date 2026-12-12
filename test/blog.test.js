const assert = require("node:assert/strict");
const { once } = require("node:events");
const express = require("express");
const test = require("node:test");

const { articles } = require("../data/blogArticles");
const Blog = require("../models/Blog");
const Subscriber = require("../models/Subscriber");
const { createBlogController } = require("../controllers/blogController");
const { highlightCode, renderArticleContent } = require("../lib/blogPresentation");
const createBlogRouter = require("../routes/blog");
const { createNewsletterController } = require("../controllers/newsletterController");
const createNewsletterRouter = require("../routes/newsletter");
const { seedBlogArticles } = require("../scripts/seed-blog");

function makeQuery(items) {
  const query = {
    selectedFields: "",
    sortFields: null,
    skipCount: 0,
    limitCount: Infinity,
    select(fields) { this.selectedFields = fields; return this; },
    sort(fields) { this.sortFields = fields; return this; },
    skip(value) { this.skipCount = value; return this; },
    limit(value) { this.limitCount = value; return this; },
    lean() {
      let output = [...items];
      if (this.sortFields) {
        const entries = Object.entries(this.sortFields);
        output.sort((left, right) => {
          for (const [field, direction] of entries) {
            const a = left[field] instanceof Date ? left[field].getTime() : left[field];
            const b = right[field] instanceof Date ? right[field].getTime() : right[field];
            if (a < b) return -1 * direction;
            if (a > b) return 1 * direction;
          }
          return 0;
        });
      }
      return Promise.resolve(output.slice(this.skipCount, this.skipCount + this.limitCount));
    },
  };
  return query;
}

function createBlogModel(seed = articles) {
  const documents = seed.map((article, index) => ({
    ...article,
    _id: String(index + 1).padStart(24, "0"),
    publishedAt: new Date(article.publishedAt),
    updatedAt: new Date(article.updatedAt),
    isPublished: true,
    views: index,
  }));
  const model = {
    db: { readyState: 1 },
    find(filter = {}) {
      let result = documents.filter((article) => {
        if (filter.isPublished !== undefined && article.isPublished !== filter.isPublished) return false;
        if (filter.featured !== undefined && article.featured !== filter.featured) return false;
        if (filter.category && article.category !== filter.category) return false;
        if (filter.slug?.$ne && article.slug === filter.slug.$ne) return false;
        if (typeof filter.slug === "string" && article.slug !== filter.slug) return false;
        if (filter.$text) {
          const terms = filter.$text.$search.toLowerCase().split(/\s+/);
          const articleBody = article.content
            .flatMap((block) => [block.text, block.code, ...(block.items || [])])
            .filter(Boolean)
            .join(" ");
          const haystack = `${article.title} ${article.excerpt} ${article.tags.join(" ")} ${articleBody}`.toLowerCase();
          if (!terms.some((term) => haystack.includes(term))) return false;
        }
        return true;
      });
      return makeQuery(result);
    },
    findOne(filter = {}) {
      const result = this.find(filter);
      const originalLean = result.lean;
      result.lean = function leanOne() {
        return originalLean.call(this).then((items) => items[0] || null);
      };
      return result;
    },
    findOneAndUpdate(filter, update) {
      const article = documents.find((item) => item.slug === filter.slug && item.isPublished === filter.isPublished);
      if (article && update.$inc?.views) article.views += update.$inc.views;
      const query = makeQuery(article ? [article] : []);
      const originalLean = query.lean;
      query.lean = function leanOne() {
        return originalLean.call(this).then((items) => items[0] || null);
      };
      return query;
    },
    countDocuments(filter = {}) {
      return Promise.resolve(this.find(filter).lean().then((items) => items.length));
    },
  };
  return { model, documents };
}

function createSubscriberModel() {
  const records = new Map();
  return {
    records,
    db: { readyState: 1 },
    async init() {},
    async updateOne(filter, update) {
      if (records.has(filter.email)) return { matchedCount: 1, upsertedCount: 0 };
      records.set(filter.email, update.$setOnInsert);
      return { matchedCount: 0, upsertedCount: 1, upsertedId: "subscriber-1" };
    },
  };
}

async function createTestServer({ blogModel, subscriberModel, rateLimitOptions } = {}) {
  const app = express();
  app.use(express.json());
  if (blogModel) {
    app.use("/api/blog", createBlogRouter({ BlogModel: blogModel, logger: { error() {} } }));
    app.locals.getSeoSiteBase = () => "https://knowledge.example";
    app.get("/blog/:slug", createBlogController({ BlogModel: blogModel, logger: { error() {} } }).renderArticlePage);
  }
  if (subscriberModel) {
    app.use("/api/newsletter", createNewsletterRouter({
      SubscriberModel: subscriberModel,
      logger: { error() {} },
      ...rateLimitOptions,
    }));
  }
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

test("the seed contains twelve unique, complete, original articles", async () => {
  assert.equal(articles.length, 12);
  assert.equal(new Set(articles.map((article) => article.slug)).size, 12);
  assert.equal(articles.filter((article) => article.featured).length, 1);
  assert.ok(articles.every((article) => article.content.length >= 7 && article.resources.length > 0));
  assert.ok(articles.every((article) => article.content.every((block) => ["paragraph", "heading", "code", "list"].includes(block.type))));
  await Promise.all(articles.map((article) => new Blog({
    ...article,
    publishedAt: new Date(article.publishedAt),
    updatedAt: new Date(article.updatedAt),
  }).validate()));
});

test("the article text index does not interpret code-language fields as text-language overrides", () => {
  const textIndex = Blog.schema.indexes().find(([keys]) => Object.values(keys).includes("text"));
  assert.ok(textIndex);
  assert.equal(textIndex[1].language_override, "searchLanguage");
});

test("the seed is idempotent and only inserts missing slugs", async (t) => {
  const originalInit = Blog.init;
  const originalBulkWrite = Blog.bulkWrite;
  let operations = [];
  Blog.init = async () => Blog;
  Blog.bulkWrite = async (value) => {
    operations = value;
    return { upsertedCount: articles.length };
  };
  t.after(() => {
    Blog.init = originalInit;
    Blog.bulkWrite = originalBulkWrite;
  });

  const result = await seedBlogArticles();
  assert.equal(result.upsertedCount, 12);
  assert.equal(operations.length, 12);
  assert.equal(operations[0].updateOne.filter.slug, articles[0].slug);
  assert.deepEqual(Object.keys(operations[0].updateOne.update), ["$setOnInsert"]);
  assert.equal(operations[0].updateOne.timestamps, false);
});

test("code rendering highlights syntax while escaping untrusted markup", () => {
  const highlighted = highlightCode("const value = '<script>alert(1)</script>'; // safe", "javascript");
  assert.match(highlighted, /class="hljs-keyword">const/);
  assert.match(highlighted, /&lt;script&gt;/);
  assert.doesNotMatch(highlighted, /<script>/);

  const rendered = renderArticleContent([
    { type: "heading", level: 2, text: "A section" },
    { type: "paragraph", text: "<img src=x onerror=alert(1)>" },
    { type: "code", language: "javascript", code: "const value = 1;" },
  ]);
  assert.match(rendered.html, /id="a-section"/);
  assert.match(rendered.html, /&lt;img/);
  assert.match(rendered.html, /<pre tabindex="0">/);
  assert.equal(rendered.toc[0].text, "A section");
});

test("the public blog API validates queries and applies search, category, sort, and pagination", async (t) => {
  const { model } = createBlogModel();
  const { server, baseUrl } = await createTestServer({ blogModel: model });
  t.after(() => server.close());

  const response = await fetch(`${baseUrl}/api/blog?search=boundaries&category=MERN%20Stack&page=1&limit=1`);
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.success, true);
  assert.equal(payload.articles.length, 1);
  assert.equal(payload.articles[0].slug, "mern-application-boundaries");
  assert.equal(payload.pagination.total, 1);
  assert.ok(payload.categories.includes("PHP"));

  const contentSearch = await fetch(`${baseUrl}/api/blog?search=readonly`);
  assert.equal(contentSearch.status, 200);
  assert.equal((await contentSearch.json()).articles[0].slug, "php-typed-boundaries-reliable-apis");

  const invalid = await fetch(`${baseUrl}/api/blog?sort=views.$where`);
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).success, false);

  const invalidCategory = await fetch(`${baseUrl}/api/blog?category=%24where`);
  assert.equal(invalidCategory.status, 400);
});

test("featured, trending, and article routes expose only published content", async (t) => {
  const { model, documents } = createBlogModel();
  const { server, baseUrl } = await createTestServer({ blogModel: model });
  t.after(() => server.close());

  const featured = await fetch(`${baseUrl}/api/blog/featured`);
  assert.equal(featured.status, 200);
  assert.equal((await featured.json()).article.slug, "gemini-api-express-safe-integration");

  const trending = await fetch(`${baseUrl}/api/blog/trending`);
  assert.equal(trending.status, 200);
  const trendingPayload = await trending.json();
  assert.equal(trendingPayload.articles[0].slug, "stable-pagination-growing-collections");
  assert.equal(trendingPayload.articles.length, 4);

  const detail = await fetch(`${baseUrl}/api/blog/php-typed-boundaries-reliable-apis`);
  assert.equal(detail.status, 200);
  assert.equal((await detail.json()).article.slug, "php-typed-boundaries-reliable-apis");

  const missing = await fetch(`${baseUrl}/api/blog/not-published`);
  assert.equal(missing.status, 404);
  assert.equal(documents[0].views, 0);
});

test("article pages increment views and safely render metadata, contents, code, and related links", async (t) => {
  const article = {
    ...articles[0],
    slug: "safe-rendering-test",
    title: "<script>alert(1)</script> Safe rendering test",
    content: [
      { type: "heading", level: 2, text: "Stored content" },
      { type: "paragraph", text: "<img src=x onerror=alert(1)>" },
      { type: "code", language: "javascript", code: "const answer = 42;" },
    ],
    views: 10,
  };
  const relatedArticle = { ...articles[1], slug: "related-php-topic", category: article.category };
  const { model, documents } = createBlogModel([article, relatedArticle]);
  documents[0].views = 10;
  const { server, baseUrl } = await createTestServer({ blogModel: model });
  t.after(() => server.close());

  const response = await fetch(`${baseUrl}/blog/safe-rendering-test`);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /application\/ld\+json/);
  assert.match(html, /"@type":"BlogPosting"/);
  assert.match(html, /https:\/\/knowledge\.example\/blog\/safe-rendering-test/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(html, /<img src=x onerror=/i);
  assert.match(html, /class="hljs-keyword">const/);
  assert.match(html, /href="\/blog\/related-php-topic"/);
  assert.equal(documents[0].views, 11);
});

test("article pages recommend related categories using shared topic tags", async (t) => {
  const { model } = createBlogModel();
  const { server, baseUrl } = await createTestServer({ blogModel: model });
  t.after(() => server.close());

  const response = await fetch(`${baseUrl}/blog/wordpress-plugin-security-capabilities-nonces`);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /href="\/blog\/secure-public-apis-validation-output-encoding"/);
  assert.match(html, /href="\/blog\/php-typed-boundaries-reliable-apis"/);
});

test("newsletter validation, case-normalized duplicate prevention, and rate limiting work", async (t) => {
  const subscriberModel = createSubscriberModel();
  const { server, baseUrl } = await createTestServer({
    subscriberModel,
    rateLimitOptions: { maxRequests: 3, windowMs: 60_000 },
  });
  t.after(() => server.close());

  const subscribe = (body) => fetch(`${baseUrl}/api/newsletter`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const invalid = await subscribe({ email: "not-an-email", consent: true });
  assert.equal(invalid.status, 400);

  const first = await subscribe({ email: "Reader@Example.com", consent: true });
  assert.equal(first.status, 201);
  const duplicate = await subscribe({ email: "reader@example.com", consent: true });
  assert.equal(duplicate.status, 200);
  assert.equal(subscriberModel.records.size, 1);
  assert.equal(subscriberModel.records.has("reader@example.com"), true);

  const limited = await subscribe({ email: "another@example.com", consent: true });
  assert.equal(limited.status, 429);
  assert.ok(limited.headers.get("retry-after"));
});

test("blog routes report database unavailability instead of returning empty success", async (t) => {
  const { model } = createBlogModel();
  model.db.readyState = 0;
  const { server, baseUrl } = await createTestServer({ blogModel: model });
  t.after(() => server.close());

  const response = await fetch(`${baseUrl}/api/blog`);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).success, false);
});
