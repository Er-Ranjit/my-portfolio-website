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

function applySecurityHeaders(req, res, next) {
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
}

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

module.exports = { applySecurityHeaders, getSeoSiteBase, requireSameOriginApiRequest };
