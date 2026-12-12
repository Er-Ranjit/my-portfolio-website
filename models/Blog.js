const mongoose = require("mongoose");
const { categories } = require("../data/blogArticles");

const resourceSchema = new mongoose.Schema({
  label: { type: String, required: true, trim: true, maxlength: 120 },
  url: {
    type: String,
    required: true,
    match: /^https:\/\/[^\s]+$/i,
    maxlength: 2048,
  },
}, { _id: false });

const contentBlockSchema = new mongoose.Schema({
  type: { type: String, required: true, enum: ["paragraph", "heading", "code", "list"] },
  text: { type: String, trim: true, maxlength: 5000 },
  level: { type: Number, min: 2, max: 3 },
  language: { type: String, trim: true, maxlength: 30 },
  code: { type: String, maxlength: 20000 },
  items: { type: [String], default: undefined },
}, { _id: false });

contentBlockSchema.pre("validate", function validateBlock() {
  const valid = this.type === "paragraph"
    ? Boolean(this.text?.trim())
    : this.type === "heading"
      ? Boolean(this.text?.trim()) && [2, 3].includes(this.level)
      : this.type === "code"
        ? typeof this.code === "string" && Boolean(this.language?.trim())
        : this.type === "list"
          ? Array.isArray(this.items) && this.items.length > 0 && this.items.every((item) => typeof item === "string" && item.trim())
          : false;
  if (!valid) this.invalidate("type", "Content block is incomplete.");
});

const authorSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  bio: { type: String, required: true, trim: true, maxlength: 500 },
}, { _id: false });

const blogSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, minlength: 8, maxlength: 160 },
  slug: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
    match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    maxlength: 180,
  },
  category: { type: String, required: true, trim: true, enum: categories },
  excerpt: { type: String, required: true, trim: true, minlength: 40, maxlength: 320 },
  author: { type: authorSchema, required: true },
  publishedAt: { type: Date, required: true },
  updatedAt: { type: Date, required: true },
  readTime: { type: Number, required: true, min: 1, max: 90 },
  image: { type: String, required: true, match: /^\/[a-z0-9/_\-.]+$/i, maxlength: 300 },
  imageAlt: { type: String, required: true, trim: true, maxlength: 160 },
  tags: { type: [String], default: [], validate: [(tags) => tags.length <= 12, "Too many tags."] },
  featured: { type: Boolean, default: false },
  isPublished: { type: Boolean, default: true, index: true },
  views: { type: Number, default: 0, min: 0 },
  content: {
    type: [contentBlockSchema],
    required: true,
    validate: [(blocks) => blocks.length > 0 && blocks.length <= 80, "Article content must contain 1 to 80 blocks."],
  },
  resources: { type: [resourceSchema], default: [] },
}, { timestamps: true, strict: "throw" });

blogSchema.index({ slug: 1 }, { unique: true });
blogSchema.index({
  title: "text",
  excerpt: "text",
  tags: "text",
  "content.text": "text",
  "content.code": "text",
  "resources.label": "text",
}, { default_language: "english", language_override: "searchLanguage" });
blogSchema.index({ isPublished: 1, category: 1, publishedAt: -1 });
blogSchema.index({ isPublished: 1, views: -1, publishedAt: -1 });

module.exports = mongoose.models.Blog || mongoose.model("Blog", blogSchema);
