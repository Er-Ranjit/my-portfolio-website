const express = require("express");
const path = require("path");
const fs = require("fs/promises");
const crypto = require("crypto");
const zlib = require("zlib");
const { promisify } = require("util");

const Contact = require("./models/Contact");
const Blog = require("./models/Blog");
const chatRoutes = require("./routes/chat");
const createBlogRouter = require("./routes/blog");
const createNewsletterRouter = require("./routes/newsletter");
const { createBlogController } = require("./controllers/blogController");
const { createEmailService } = require("./email/service");

const app = express();
app.locals.emailService = createEmailService();
const PORT = process.env.PORT || 4000;
const publicDirectory = path.join(__dirname, "public");
const brotliCompress = promisify(zlib.brotliCompress);
const gzipCompress = promisify(zlib.gzip);
const encodedAssetCache = new Map();

// Production is deployed behind one trusted reverse proxy. In development,
// do not trust caller-supplied forwarded headers.
app.set("trust proxy", process.env.NODE_ENV === "production" ? 1 : false);
app.disable("x-powered-by");

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com",
  "font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com",
  "img-src 'self'",
  "connect-src 'self'",
  "frame-src 'none'",
  "manifest-src 'self'",
  "worker-src 'self'",
].join("; ");

app.use((req, res, next) => {
  res.set({
    "Content-Security-Policy": contentSecurityPolicy,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "X-Permitted-Cross-Domain-Policies": "none",
  });
  if (process.env.NODE_ENV === "production" && req.secure) {
    res.set("Strict-Transport-Security", "max-age=15552000");
  }
  next();
});

function requireSameOriginApiRequest(req, res, next) {
  const origin = req.get("origin");
  if (!origin) return next();

  try {
    const configuredSite = getSeoSiteBase();
    const expectedOrigin = configuredSite
      ? new URL(configuredSite).origin
      : new URL(`${req.protocol}://${req.get("host")}`).origin;
    if (new URL(origin).origin !== expectedOrigin) {
      return res.status(403).json({ success: false, message: "Cross-origin requests are not allowed." });
    }
  } catch {
    return res.status(403).json({ success: false, message: "Request origin is invalid." });
  }
  return next();
}

app.use(["/contact", "/chat", "/api/blog", "/api/newsletter"], requireSameOriginApiRequest);

// Middlewares
app.use("/chat", express.json({ limit: "32kb" }));
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: false, limit: "10kb", parameterLimit: 20 }));
app.use("/api/blog", createBlogRouter());
app.use("/api/newsletter", createNewsletterRouter());

// Canonical and sitemap URLs must use the real deployment origin. Configure
// SITE_URL (for example, https://portfolio.example) in the hosting environment.
function getSeoSiteBase() {
  if (!process.env.SITE_URL) return null;
  try {
    const url = new URL(process.env.SITE_URL);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) return null;
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
}

const seoPages = new Map([
  ["/", ""],
  ["/index.html", ""],
  ["/blog.html", "/blog.html"],
  ["/agentiai.html", "/agentiai.html"],
]);

function escapeHtmlAttribute(value) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeXmlText(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function requestAcceptsEncoding(req, encoding) {
  const accepted = (req.get("accept-encoding") || "").split(",").map((item) => item.trim().split(";"));
  const match = accepted.find(([name]) => name === encoding);
  return Boolean(match && Number((match[1] || "q=1").replace(/^q=/, "")) > 0);
}

async function sendCompressedText(req, res, source, contentType, cacheControl) {
  let body = source;
  let encoding = "identity";

  if (source.length >= 512) {
    if (requestAcceptsEncoding(req, "br")) encoding = "br";
    else if (requestAcceptsEncoding(req, "gzip")) encoding = "gzip";
  }

  if (encoding !== "identity") {
    const cacheKey = `${crypto.createHash("sha1").update(source).digest("hex")}:${encoding}`;
    body = encodedAssetCache.get(cacheKey);
    if (!body) {
      body = encoding === "br"
        ? await brotliCompress(source, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } })
        : await gzipCompress(source, { level: zlib.constants.Z_BEST_SPEED });
      encodedAssetCache.set(cacheKey, body);
      if (encodedAssetCache.size > 64) encodedAssetCache.delete(encodedAssetCache.keys().next().value);
    }
  }

  const etag = `"${crypto.createHash("sha1").update(body).digest("hex")}"`;
  res.set({
    "Content-Type": contentType,
    "Cache-Control": cacheControl,
    "Vary": "Accept-Encoding",
    "ETag": etag,
  });
  if (encoding !== "identity") res.set("Content-Encoding", encoding);

  if ((req.get("if-none-match") || "").split(/\s*,\s*/).includes(etag)) {
    return res.status(304).end();
  }
  if (req.method === "HEAD") return res.status(200).end();
  return res.status(200).send(body);
}

app.get("/robots.txt", (req, res) => {
  const siteBase = getSeoSiteBase();
  const sitemapDirective = siteBase ? `Sitemap: ${siteBase}/sitemap.xml\n` : "";
  res.type("text/plain").send(`User-agent: *\nAllow: /\n${sitemapDirective}`);
});

app.get("/sitemap.xml", (req, res) => {
  const siteBase = getSeoSiteBase();
  if (!siteBase) {
    return res.status(503).type("text/plain").send("Set a valid SITE_URL deployment variable to publish the sitemap.");
  }

  if (Blog.db.readyState !== 1) {
    return res.status(503).type("text/plain").send("The article sitemap is temporarily unavailable.");
  }

  Blog.find({ isPublished: true })
    .select("slug updatedAt")
    .sort({ publishedAt: -1 })
    .lean()
    .then((articles) => {
      const fixedUrls = ["", "/blog.html", "/agentiai.html"]
        .map((route) => `  <url><loc>${escapeXmlText(`${siteBase}${route}`)}</loc></url>`);
      const articleUrls = articles.map((article) => {
        const lastModified = article.updatedAt
          ? `<lastmod>${new Date(article.updatedAt).toISOString()}</lastmod>`
          : "";
        return `  <url><loc>${escapeXmlText(`${siteBase}/blog/${article.slug}`)}</loc>${lastModified}</url>`;
      });
      return res.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...fixedUrls, ...articleUrls].join("\n")}\n</urlset>`);
    })
    .catch((error) => {
      console.error("Article sitemap generation failed:", error.name || "Error");
      if (!res.headersSent) res.status(503).type("text/plain").send("The article sitemap is temporarily unavailable.");
    });
});

app.locals.getSeoSiteBase = getSeoSiteBase;

// Serve public pages with deployment-aware absolute canonical and social URLs.
// If SITE_URL is not configured, omit those URL tags rather than emitting a
// localhost URL or guessing a production domain.
app.use(async (req, res, next) => {
  const pagePath = req.path === "/" ? "/" : req.path.toLowerCase();
  if (!seoPages.has(pagePath)) return next();

  try {
    const htmlFile = pagePath === "/" ? "index.html" : pagePath.slice(1);
    let html = await fs.readFile(path.join(__dirname, "public", htmlFile), "utf8");
    const siteBase = getSeoSiteBase();

    if (siteBase) {
      const canonicalUrl = `${siteBase}${seoPages.get(pagePath)}`;
      html = html
        .replaceAll("{{CANONICAL_URL}}", escapeHtmlAttribute(canonicalUrl))
        .replaceAll("{{SITE_ORIGIN}}", escapeHtmlAttribute(siteBase));
    } else {
      html = html.replace(/\s*(?:<link|<meta)\b[^>]*data-seo-url[^>]*\/?>/gi, "");
    }

    await sendCompressedText(req, res, Buffer.from(html), "text/html; charset=utf-8", "public, max-age=0, must-revalidate");
  } catch (error) {
    next(error);
  }
});

// Compress text assets using Node's built-in Brotli/gzip encoders. Raster
// images and fonts are already compressed and are left untouched.
app.use(async (req, res, next) => {
  if (!['GET', 'HEAD'].includes(req.method)) return next();
  let requestPath;
  try {
    requestPath = decodeURIComponent(req.path);
  } catch {
    return next();
  }

  const extension = path.extname(requestPath).toLowerCase();
  const contentTypes = {
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".svg": "image/svg+xml",
    ".xml": "application/xml; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
  };
  if (!contentTypes[extension]) return next();

  const filePath = path.resolve(publicDirectory, `.${requestPath}`);
  if (!filePath.startsWith(`${publicDirectory}${path.sep}`)) return next();

  try {
    const source = await fs.readFile(filePath);
    const cacheControl = extension === ".html" ? "public, max-age=0, must-revalidate" : "public, max-age=3600";
    await sendCompressedText(req, res, source, contentTypes[extension], cacheControl);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EISDIR") return next();
    next(error);
  }
});

app.get("/blog/:slug", createBlogController().renderArticlePage);

// Static Files
app.use(express.static(publicDirectory, { maxAge: "1d" }));

// Home Route
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Contact API
const recentContactSubmissions = new Map();
const pendingContactSubmissions = new Map();
const CONTACT_DEDUPE_WINDOW_MS = 10 * 60 * 1000;
const contactRequestWindows = new Map();
const CONTACT_RATE_WINDOW_MS = 15 * 60 * 1000;
const CONTACT_RATE_LIMIT = 10;

function limitContactRequests(req, res, next) {
  const now = Date.now();
  for (const [ip, window] of contactRequestWindows) {
    if (window.expiresAt <= now) contactRequestWindows.delete(ip);
  }

  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const window = contactRequestWindows.get(ip);
  if (!window || window.expiresAt <= now) {
    if (contactRequestWindows.size >= 5000) {
      contactRequestWindows.delete(contactRequestWindows.keys().next().value);
    }
    contactRequestWindows.set(ip, { count: 1, expiresAt: now + CONTACT_RATE_WINDOW_MS });
    return next();
  }

  if (window.count >= CONTACT_RATE_LIMIT) {
    res.set("Retry-After", String(Math.ceil((window.expiresAt - now) / 1000)));
    return res.status(429).json({ success: false, message: "Too many messages. Please try again later." });
  }

  window.count += 1;
  return next();
}

app.post("/contact", limitContactRequests, async (req, res) => {
  try {
    const raw = req.body || {};
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    const email = typeof raw.email === "string" ? raw.email.trim().toLowerCase() : "";
    const message = typeof raw.message === "string" ? raw.message.trim() : "";

    if (!name || !email || !message) {
      return res.status(400).json({
        success: false,
        message: "All fields are required.",
      });
    }

    if (name.length < 2 || name.length > 100) {
      return res.status(400).json({ success: false, message: "Name must be between 2 and 100 characters." });
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return res.status(400).json({ success: false, message: "Enter a valid email address." });
    }
    if (message.length < 10 || message.length > 5000) {
      return res.status(400).json({ success: false, message: "Message must be between 10 and 5000 characters." });
    }

    const now = Date.now();
    for (const [key, expiresAt] of recentContactSubmissions) {
      if (expiresAt <= now) recentContactSubmissions.delete(key);
    }
    const fingerprint = crypto
      .createHash("sha256")
      .update(`${name.toLowerCase()}\0${email}\0${message}`)
      .digest("hex");

    if (recentContactSubmissions.has(fingerprint)) {
      return res.status(200).json({ success: true, duplicate: true, message: "This message was already received." });
    }
    if (pendingContactSubmissions.has(fingerprint)) {
      await pendingContactSubmissions.get(fingerprint);
      return res.status(200).json({ success: true, duplicate: true, message: "This message was already received." });
    }

    const newContact = new Contact({
      name,
      email,
      message,
    });

    const saveOperation = newContact.save();
    pendingContactSubmissions.set(fingerprint, saveOperation);
    try {
      await saveOperation;
      recentContactSubmissions.set(fingerprint, Date.now() + CONTACT_DEDUPE_WINDOW_MS);
      if (recentContactSubmissions.size > 1000) {
        const oldestKey = recentContactSubmissions.keys().next().value;
        recentContactSubmissions.delete(oldestKey);
      }
    } finally {
      if (pendingContactSubmissions.get(fingerprint) === saveOperation) {
        pendingContactSubmissions.delete(fingerprint);
      }
    }

    try {
      await app.locals.emailService.sendContactNotifications({ name, email, message }, fingerprint);
    } catch (emailError) {
      // Email delivery must not change the successful database submission result.
      console.error("Contact email delivery failed:", emailError.name || "Error");
    }

    res.status(201).json({
      success: true,
      message: "Contact received successfully.",
    });
  } catch (error) {
    console.error("Contact submission failed:", error.name || "Error");

    res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
});

// AI Chat Route
app.use("/chat", chatRoutes);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route Not Found",
  });
});

// Keep parser and unexpected request errors in the API's JSON format without
// returning Express stack traces to clients.
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === "entity.too.large") {
    return res.status(413).json({ success: false, message: "Request is too large." });
  }
  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({ success: false, message: "Request body must be valid JSON." });
  }
  console.error("Request failed:", error.name || "Error");
  return res.status(500).json({ success: false, message: "Internal Server Error" });
});

// Start Server
if (require.main === module) {
  const { initializeDatabase } = require("./db");
  initializeDatabase().catch((error) => {
    console.error("MongoDB initialization failed:", error.name || "Error", error.code || "");
  });
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;
