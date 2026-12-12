const Subscriber = require("../models/Subscriber");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SUCCESS_MESSAGE = "Thanks for subscribing. If this address was already subscribed, no duplicate was added.";

function createNewsletterController({
  SubscriberModel = Subscriber,
  logger = console,
  maxRequests = 5,
  windowMs = 60 * 60 * 1000,
  now = Date.now,
} = {}) {
  const requestWindows = new Map();

  async function subscribe(req, res) {
    const currentTime = now();
    for (const [ip, window] of requestWindows) {
      if (window.expiresAt <= currentTime) requestWindows.delete(ip);
    }

    const ip = req.ip || req.socket.remoteAddress || "unknown";
    let window = requestWindows.get(ip);
    if (!window || window.expiresAt <= currentTime) {
      if (requestWindows.size >= 5000) requestWindows.delete(requestWindows.keys().next().value);
      window = { count: 0, expiresAt: currentTime + windowMs };
      requestWindows.set(ip, window);
    }
    if (window.count >= maxRequests) {
      res.set("Retry-After", String(Math.max(1, Math.ceil((window.expiresAt - currentTime) / 1000))));
      return res.status(429).json({ success: false, message: "Too many subscription attempts. Please try again later." });
    }
    window.count += 1;

    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (email.length > 254 || !EMAIL_PATTERN.test(email) || req.body?.consent !== true) {
      return res.status(400).json({ success: false, message: "Enter a valid email address and confirm subscription." });
    }
    if (SubscriberModel.db?.readyState !== 1) {
      return res.status(503).json({ success: false, message: "Newsletter subscriptions are temporarily unavailable." });
    }

    try {
      await SubscriberModel.init();
      const result = await SubscriberModel.updateOne(
        { email },
        { $setOnInsert: { email, consentGiven: true, source: "blog", subscribedAt: new Date(currentTime) } },
        { upsert: true, runValidators: true },
      );
      const inserted = result.upsertedCount === 1 || Boolean(result.upsertedId);
      return res.status(inserted ? 201 : 200).json({ success: true, message: SUCCESS_MESSAGE });
    } catch (error) {
      if (error.code === 11000) return res.status(200).json({ success: true, message: SUCCESS_MESSAGE });
      logger.error("Newsletter subscription failed:", error.name || "Error");
      return res.status(500).json({ success: false, message: "Newsletter subscriptions are temporarily unavailable." });
    }
  }

  return { subscribe };
}

module.exports = { createNewsletterController };
