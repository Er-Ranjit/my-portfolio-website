function needsDatabase(method, pathname) {
  const isRead = method === "GET" || method === "HEAD";
  if (method === "POST" && (pathname === "/contact" || pathname === "/api/newsletter")) return true;
  if (isRead && pathname === "/sitemap.xml") return true;
  if (isRead && (/^\/api\/blog(?:\/|$)/.test(pathname) || /^\/blog\/[^/]+$/.test(pathname))) return true;
  return false;
}

function createServerlessHandler({ app, connectDatabase, logger = console }) {
  return async function serverlessHandler(req, res) {
    const pathname = new URL(req.url || "/", "http://localhost").pathname;
    if (!needsDatabase(req.method, pathname)) return app(req, res);

    try {
      await connectDatabase();
    } catch (error) {
      logger.error("Serverless database connection failed:", error.name || "Error", error.code || "");
      res.statusCode = 503;
      if (pathname === "/sitemap.xml") {
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end("The article sitemap is temporarily unavailable.");
      } else if (/^\/blog\/[^/]+$/.test(pathname)) {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end("<!doctype html><title>Knowledge Hub unavailable | ARL.Solution</title><p>Blog content is temporarily unavailable. Please try again later.</p>");
      } else {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ success: false, message: "The service is temporarily unavailable." }));
      }
      return;
    }

    return app(req, res);
  };
}

module.exports = { createServerlessHandler, needsDatabase };
