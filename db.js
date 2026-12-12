const mongoose = require("mongoose");
require("dotenv").config();

mongoose.connect(process.env.MONGODB_URI)
.then(async () => {
    console.log("✅ MongoDB Atlas Connected");
    try {
        const { seedBlogArticles } = require("./scripts/seed-blog");
        const result = await seedBlogArticles();
        console.log(`Knowledge Hub content ready (${result.upsertedCount || 0} articles added).`);
    } catch (error) {
        console.error("Knowledge Hub seeding failed:", error.name || "Error");
    }
})
.catch((err) => {
    console.error("MongoDB connection failed:", err.name || "Error", err.code || "");
});