const mongoose = require("mongoose");

const subscriberSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    maxlength: 254,
    match: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
  },
  consentGiven: { type: Boolean, required: true, default: true },
  subscribedAt: { type: Date, required: true, default: Date.now },
  source: { type: String, required: true, default: "blog", enum: ["blog"] },
}, { timestamps: true, strict: "throw" });

subscriberSchema.index({ email: 1 }, { unique: true });

module.exports = mongoose.models.Subscriber || mongoose.model("Subscriber", subscriberSchema);
