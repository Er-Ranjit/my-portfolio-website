const { categories } = require("../data/blogArticles");
const Blog = require("../models/Blog");
const renderBlogArticlePage = require("../views/blogArticlePage");

const ARTICLE_LIST_FIELDS = "title slug category excerpt author publishedAt updatedAt readTime image imageAlt tags featured views";
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isDatabaseReady(model) {
  return model.db?.readyState === 1;
}

function errorResponse(res, logger, operation, error) {
  logger.error(`${operation} failed:`, error.name || "Error");
  return res.status(500).json({ success: false, message: "Blog content is temporarily unavailable." });
}

function parseInteger(value, fallback, maximum) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= maximum ? parsed : null;
}

function toPublicArticle(article) {
  return {
    title: article.title,
    slug: article.slug,
    category: article.category,
    excerpt: article.excerpt,
    author: article.author,
    publishedAt: article.publishedAt,
    updatedAt: article.updatedAt,
    readTime: article.readTime,
    image: article.image,
    imageAlt: article.imageAlt,
    tags: article.tags,
    featured: article.featured,
    views: article.views,
  };
}

function getSharedTagCount(article, candidate) {
  const articleTags = new Set(
    (article.tags || [])
      .flatMap((tag) => tag.toLowerCase().split(/[^a-z0-9]+/))
      .filter(Boolean),
  );
  return (candidate.tags || []).reduce((count, tag) => (
    count + tag.toLowerCase().split(/[^a-z0-9]+/).filter((part) => articleTags.has(part)).length
  ), 0);
}

function createBlogController({ BlogModel = Blog, logger = console } = {}) {
  async function list(req, res) {
    if (!isDatabaseReady(BlogModel)) {
      return res.status(503).json({ success: false, message: "Blog content is unavailable until the database is connected." });
    }

    const page = parseInteger(req.query.page, 1, 100000);
    const limit = parseInteger(req.query.limit, 9, 24);
    if (!page || !limit) {
      return res.status(400).json({ success: false, message: "Page and limit must be positive integers within the supported range." });
    }

    const sortName = req.query.sort === undefined ? "newest" : req.query.sort;
    const sorts = {
      newest: { publishedAt: -1, _id: -1 },
      oldest: { publishedAt: 1, _id: 1 },
      popular: { views: -1, publishedAt: -1, _id: -1 },
      trending: { views: -1, publishedAt: -1, _id: -1 },
    };
    if (typeof sortName !== "string" || !sorts[sortName]) {
      return res.status(400).json({ success: false, message: "Choose a supported article sort order." });
    }

    const filter = { isPublished: true };
    if (req.query.category !== undefined && req.query.category !== "all") {
      if (typeof req.query.category !== "string" || !categories.includes(req.query.category)) {
        return res.status(400).json({ success: false, message: "Choose a valid article category." });
      }
      filter.category = req.query.category;
    }

    if (req.query.search !== undefined) {
      if (typeof req.query.search !== "string" || req.query.search.length > 100) {
        return res.status(400).json({ success: false, message: "Search must be 100 characters or fewer." });
      }
      const search = req.query.search.trim().replace(/["\\-]/g, " ").replace(/\s+/g, " ").trim();
      if (search) {
        filter.$text = { $search: search };
      }
    }

    try {
      const [articles, total] = await Promise.all([
        BlogModel.find(filter)
          .select(ARTICLE_LIST_FIELDS)
          .sort(sorts[sortName])
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        BlogModel.countDocuments(filter),
      ]);
      return res.json({
        success: true,
        articles: articles.map(toPublicArticle),
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
          hasPrevious: page > 1,
          hasNext: page * limit < total,
        },
        categories,
      });
    } catch (error) {
      return errorResponse(res, logger, "Blog listing", error);
    }
  }

  async function featured(_req, res) {
    if (!isDatabaseReady(BlogModel)) {
      return res.status(503).json({ success: false, message: "Blog content is unavailable until the database is connected." });
    }
    try {
      const article = await BlogModel.findOne({ isPublished: true, featured: true })
        .select(ARTICLE_LIST_FIELDS)
        .sort({ publishedAt: -1 })
        .lean();
      if (!article) return res.status(404).json({ success: false, message: "No featured article is available." });
      return res.json({ success: true, article: toPublicArticle(article) });
    } catch (error) {
      return errorResponse(res, logger, "Featured article lookup", error);
    }
  }

  async function trending(_req, res) {
    if (!isDatabaseReady(BlogModel)) {
      return res.status(503).json({ success: false, message: "Blog content is unavailable until the database is connected." });
    }
    try {
      const articles = await BlogModel.find({ isPublished: true })
        .select(ARTICLE_LIST_FIELDS)
        .sort({ views: -1, publishedAt: -1, _id: -1 })
        .limit(4)
        .lean();
      return res.json({ success: true, articles: articles.map(toPublicArticle) });
    } catch (error) {
      return errorResponse(res, logger, "Trending article lookup", error);
    }
  }

  async function getBySlug(req, res) {
    if (!SLUG_PATTERN.test(req.params.slug)) {
      return res.status(400).json({ success: false, message: "Article slug is invalid." });
    }
    if (!isDatabaseReady(BlogModel)) {
      return res.status(503).json({ success: false, message: "Blog content is unavailable until the database is connected." });
    }
    try {
      const article = await BlogModel.findOne({ slug: req.params.slug, isPublished: true }).lean();
      if (!article) return res.status(404).json({ success: false, message: "Article not found." });
      return res.json({ success: true, article });
    } catch (error) {
      return errorResponse(res, logger, "Article lookup", error);
    }
  }

  async function renderArticlePage(req, res) {
    if (!SLUG_PATTERN.test(req.params.slug)) {
      return res.status(404).type("text/html").send("<!doctype html><title>Article not found | ARL.Solution</title><p>Article not found. <a href=\"/blog.html\">Browse all articles</a>.</p>");
    }
    if (!isDatabaseReady(BlogModel)) {
      return res.status(503).type("text/html").send("<!doctype html><title>Knowledge Hub unavailable | ARL.Solution</title><p>Blog content is temporarily unavailable. Please try again later.</p>");
    }
    try {
      const article = await BlogModel.findOneAndUpdate(
        { slug: req.params.slug, isPublished: true },
        { $inc: { views: 1 } },
        { returnDocument: "after", runValidators: true },
      ).lean();
      if (!article) {
        return res.status(404).type("text/html").send("<!doctype html><title>Article not found | ARL.Solution</title><p>Article not found. <a href=\"/blog.html\">Browse all articles</a>.</p>");
      }

      const relatedCandidates = await BlogModel.find({
        isPublished: true,
        slug: { $ne: article.slug },
      })
        .select(ARTICLE_LIST_FIELDS)
        .sort({ publishedAt: -1, views: -1 })
        .limit(24)
        .lean();
      const relatedArticles = relatedCandidates
        .sort((left, right) => (
          Number(right.category === article.category) - Number(left.category === article.category)
          || getSharedTagCount(article, right) - getSharedTagCount(article, left)
        ))
        .slice(0, 3);
      const siteBase = req.app.locals.getSeoSiteBase?.() || "";
      return res
        .status(200)
        .type("html")
        .send(renderBlogArticlePage(article, relatedArticles.map(toPublicArticle), { siteBase }));
    } catch (error) {
      logger.error("Article page rendering failed:", error.name || "Error");
      return res.status(500).type("text/html").send("<!doctype html><title>Knowledge Hub error | ARL.Solution</title><p>Article content is temporarily unavailable.</p>");
    }
  }

  return { list, featured, trending, getBySlug, renderArticlePage };
}

module.exports = { createBlogController, isDatabaseReady, toPublicArticle };
