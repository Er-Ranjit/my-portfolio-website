const { performance } = require("node:perf_hooks");
const initializationStartedAt = performance.now();
const express = require("express");
const chatRoutes = require("../routes/chat");
const {
  applySecurityHeaders,
  requireSameOriginApiRequest,
} = require("../lib/securityMiddleware");

const app = express();

app.set("trust proxy", process.env.NODE_ENV === "production" ? 1 : false);
app.disable("x-powered-by");
app.use(applySecurityHeaders);
app.use(["/chat", "/api/chat"], requireSameOriginApiRequest);
app.use(["/chat", "/api/chat"], express.json({ limit: "32kb" }));
app.use(["/chat", "/api/chat"], chatRoutes);
app.locals.serverlessInitializationMs = performance.now() - initializationStartedAt;

app.use((req, res) => {
  res.status(404).json({ success: false, message: "Route Not Found" });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === "entity.too.large") {
    return res.status(413).json({ success: false, message: "Request is too large." });
  }
  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({ success: false, message: "Request body must be valid JSON." });
  }
  console.error("Chat request failed:", error.name || "Error");
  return res.status(500).json({ success: false, message: "Internal Server Error" });
});

module.exports = app;
