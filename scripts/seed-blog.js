const mongoose = require("mongoose");
const { articles } = require("../data/blogArticles");
const Blog = require("../models/Blog");

async function seedBlogArticles() {
  await Blog.init();
  await Promise.all(articles.map((article) => new Blog({
    ...article,
    publishedAt: new Date(article.publishedAt),
    updatedAt: new Date(article.updatedAt),
    isPublished: true,
    views: 0,
  }).validate()));

  const operations = articles.map((article) => ({
    updateOne: {
      filter: { slug: article.slug },
      update: {
        $setOnInsert: {
          ...article,
          publishedAt: new Date(article.publishedAt),
          updatedAt: new Date(article.updatedAt),
          isPublished: true,
          views: 0,
        },
      },
      upsert: true,
      timestamps: false,
    },
  }));
  return Blog.bulkWrite(operations, { ordered: false });
}

if (require.main === module) {
  require("dotenv").config();
  mongoose.connect(process.env.MONGODB_URI)
    .then(seedBlogArticles)
    .then((result) => {
      console.log(`Knowledge Hub seed checked: ${result.upsertedCount || 0} new articles.`);
      return mongoose.disconnect();
    })
    .catch(async (error) => {
      console.error("Knowledge Hub seeding failed:", error.name || "Error");
      await mongoose.disconnect().catch(() => {});
      process.exitCode = 1;
    });
}

module.exports = { seedBlogArticles };
