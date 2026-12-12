const express = require("express");
const router = express.Router();

const chat = require("../gemini");
const MAX_MESSAGE_LENGTH = 2000;
const MAX_HISTORY_ITEMS = 12;
const MAX_HISTORY_LENGTH = 2000;
const CHAT_RATE_LIMIT = 10;
const CHAT_RATE_WINDOW_MS = 15 * 60 * 1000;
const requestWindows = new Map();

function limitChatRequests(req, res, next) {
  const now = Date.now();
  for (const [ip, window] of requestWindows) {
    if (window.expiresAt <= now) requestWindows.delete(ip);
  }

  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const window = requestWindows.get(ip);
  if (!window || window.expiresAt <= now) {
    if (requestWindows.size >= 5000) {
      requestWindows.delete(requestWindows.keys().next().value);
    }
    requestWindows.set(ip, { count: 1, expiresAt: now + CHAT_RATE_WINDOW_MS });
    return next();
  }

  if (window.count >= CHAT_RATE_LIMIT) {
    res.set("Retry-After", String(Math.ceil((window.expiresAt - now) / 1000)));
    return res.status(429).json({ success: false, message: "Too many assistant requests. Please try again later." });
  }

  window.count += 1;
  return next();
}

router.post("/", limitChatRequests, async (req, res) => {
  const startedAt = Date.now();
  try {
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!message) {
      return res.status(400).json({ success: false, message: "Enter a message to continue." });
    }
    if (message.length > MAX_MESSAGE_LENGTH) {
      return res.status(413).json({ success: false, message: "Please keep messages under 2,000 characters." });
    }

    const history = Array.isArray(req.body?.history)
      ? req.body.history
          .filter((item) => item && ["user", "assistant"].includes(item.role) && typeof item.text === "string")
          .slice(-MAX_HISTORY_ITEMS)
          .map((item) => ({ role: item.role, text: item.text.trim().slice(0, MAX_HISTORY_LENGTH) }))
          .filter((item) => item.text.length > 0)
      : [];

    const reply = await chat(message, history);
    return res.json({ success: true, reply });
  } catch (error) {
    const status = Number(error.status || error.statusCode);
    const rawCode = typeof error.code === "string" ? error.code : "";
    const code = /^[A-Z0-9_-]{1,40}$/i.test(rawCode) ? rawCode : "";
    const timedOut = error.code === "GEMINI_REQUEST_TIMEOUT"
      || ["TimeoutError", "AbortError", "RequestTimeoutError"].includes(error.name);
    console.error(
      "Portfolio assistant request failed:",
      error.name || "Error",
      Number.isFinite(status) ? status : "",
      code,
      `durationMs=${Date.now() - startedAt}`,
    );
    if (error.code === "GEMINI_API_KEY_MISSING") {
      return res.status(503).json({ success: false, message: "The assistant is not configured on the server. Please try again later." });
    }
    if (error.code === "GEMINI_EMPTY_RESPONSE") {
      return res.status(502).json({ success: false, message: "The assistant returned an empty response. Please try again." });
    }
    if (timedOut) {
      return res.status(504).json({ success: false, message: "The assistant took too long to respond. Please try again." });
    }
    return res.status(503).json({ success: false, message: "The assistant is temporarily unavailable. Please try again." });
  }
});

module.exports = router;
