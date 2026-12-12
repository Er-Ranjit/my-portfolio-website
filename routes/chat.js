const express = require("express");
const { performance } = require("node:perf_hooks");
const router = express.Router();

const { getCachedPortfolioAnswer } = require("../lib/portfolioFaqCache");
const MAX_MESSAGE_LENGTH = 2000;
const MAX_HISTORY_ITEMS = 12;
const MAX_HISTORY_LENGTH = 2000;
const CHAT_RATE_LIMIT = 10;
const CHAT_RATE_WINDOW_MS = 15 * 60 * 1000;
const requestWindows = new Map();
let chatModule;

function getChatModule() {
  if (!chatModule) chatModule = require("../gemini");
  return chatModule;
}

function chatErrorMessage(error) {
  if (error.code === "GEMINI_API_KEY_MISSING") {
    return "The assistant is not configured on the server. Please try again later.";
  }
  if (error.code === "GEMINI_EMPTY_RESPONSE") {
    return "The assistant returned an empty response. Please try again.";
  }
  if (error.code === "GEMINI_REQUEST_TIMEOUT"
    || ["TimeoutError", "AbortError", "RequestTimeoutError"].includes(error.name)) {
    return "The assistant took too long to respond. Please try again.";
  }
  return "The assistant is temporarily unavailable. Please try again.";
}

function logChatFailure(error, startedAt, initMs) {
  const status = Number(error.status || error.statusCode);
  const rawCode = typeof error.code === "string" ? error.code : "";
  const code = /^[A-Z0-9_-]{1,40}$/i.test(rawCode) ? rawCode : "";
  console.error(
    "Portfolio assistant request failed:",
    error.name || "Error",
    Number.isFinite(status) ? status : "",
    code,
    `durationMs=${Math.round(performance.now() - startedAt)}`,
    `initMs=${Number.isFinite(initMs) ? Math.round(initMs) : "unknown"}`,
  );
}

function writeEvent(res, event, data) {
  if (res.destroyed || res.writableEnded) return Promise.resolve(false);
  const ready = res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  if (ready) return Promise.resolve(true);
  return new Promise((resolve) => {
    const cleanup = () => {
      res.off("drain", onDrain);
      res.off("close", onClose);
    };
    const onDrain = () => { cleanup(); resolve(true); };
    const onClose = () => { cleanup(); resolve(false); };
    res.once("drain", onDrain);
    res.once("close", onClose);
  });
}

async function respondWithStream(req, res, message, history, startedAt) {
  const initMs = req.app.locals.serverlessInitializationMs;
  const disconnectController = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) disconnectController.abort();
  };
  res.once("close", onClose);
  res.status(200).set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();

  try {
    if (!await writeEvent(res, "start", {})) return;
    const cachedAnswer = getCachedPortfolioAnswer(message, history);
    if (cachedAnswer) {
      await writeEvent(res, "delta", { text: cachedAnswer });
      await writeEvent(res, "done", {});
      console.info(
        "Portfolio assistant response completed:",
        "cacheHit=true",
        `initMs=${Number.isFinite(initMs) ? Math.round(initMs) : "unknown"}`,
        `firstTokenMs=${Math.round(performance.now() - startedAt)}`,
        `totalMs=${Math.round(performance.now() - startedAt)}`,
        "promptTokens=0",
      );
      return;
    }

    const iterator = getChatModule().stream(message, history, { signal: disconnectController.signal });
    let responseText = "";
    let firstTokenMs = null;
    let generation;
    while (true) {
      const result = await iterator.next();
      if (result.done) {
        generation = result.value;
        break;
      }
      if (typeof result.value !== "string" || !result.value) continue;
      responseText += result.value;
      if (firstTokenMs === null) firstTokenMs = performance.now() - startedAt;
      if (!await writeEvent(res, "delta", { text: result.value })) return;
    }
    if (!responseText.trim()) {
      const error = new Error("Gemini returned an empty response.");
      error.code = "GEMINI_EMPTY_RESPONSE";
      throw error;
    }

    const usage = generation?.usageMetadata || {};
    const responseTokenCount = usage.candidatesTokenCount ?? usage.responseTokenCount;
    console.info(
      "Portfolio assistant response completed:",
      `model=${generation?.model || "configured"}`,
      "cacheHit=false",
      `initMs=${Number.isFinite(initMs) ? Math.round(initMs) : "unknown"}`,
      `sdkInitMs=${Math.round(generation?.sdkInitializationMs || 0)}`,
      `providerMs=${Math.round(generation?.providerMs || 0)}`,
      `firstTokenMs=${firstTokenMs === null ? "unknown" : Math.round(firstTokenMs)}`,
      `totalMs=${Math.round(performance.now() - startedAt)}`,
      `promptTokens=${Number.isFinite(usage.promptTokenCount) ? usage.promptTokenCount : "unknown"}`,
      `responseTokens=${Number.isFinite(responseTokenCount) ? responseTokenCount : "unknown"}`,
      `totalTokens=${Number.isFinite(usage.totalTokenCount) ? usage.totalTokenCount : "unknown"}`,
    );
    await writeEvent(res, "done", {});
  } catch (error) {
    logChatFailure(error, startedAt, initMs);
    if (!res.destroyed && !res.writableEnded) {
      await writeEvent(res, "error", { message: chatErrorMessage(error) });
    }
  } finally {
    res.off("close", onClose);
    if (!res.writableEnded) res.end();
  }
}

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
  const startedAt = performance.now();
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

    if (req.get("accept")?.toLowerCase().includes("text/event-stream")) {
      return await respondWithStream(req, res, message, history, startedAt);
    }

    const reply = await getChatModule()(message, history);
    return res.json({ success: true, reply });
  } catch (error) {
    logChatFailure(error, startedAt, req.app.locals.serverlessInitializationMs);
    const status = error.code === "GEMINI_EMPTY_RESPONSE"
      ? 502
      : error.code === "GEMINI_API_KEY_MISSING"
        ? 503
        : ["TimeoutError", "AbortError", "RequestTimeoutError"].includes(error.name)
          ? 504
          : 503;
    return res.status(status).json({ success: false, message: chatErrorMessage(error) });
  }
});

module.exports = router;
