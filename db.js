const mongoose = require("mongoose");
require("dotenv").config();

let connectionPromise;

function connectDatabase() {
    if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose.connection);
    if (connectionPromise) return connectionPromise;
    if (mongoose.connection.readyState === 2) return mongoose.connection.asPromise();

    const uri = process.env.MONGODB_URI;
    if (!uri) {
        const error = new Error("MONGODB_URI is not configured.");
        error.code = "MONGODB_URI_MISSING";
        return Promise.reject(error);
    }

    connectionPromise = mongoose.connect(uri, {
        maxPoolSize: 10,
        minPoolSize: 0,
        serverSelectionTimeoutMS: 10000,
    })
        .then(() => mongoose.connection)
        .catch((error) => {
            connectionPromise = undefined;
            throw error;
        });
    return connectionPromise;
}

async function initializeDatabase() {
    await connectDatabase();
    console.log("MongoDB Atlas Connected");
    try {
        const { seedBlogArticles } = require("./scripts/seed-blog");
        const result = await seedBlogArticles();
        console.log(`Knowledge Hub content ready (${result.upsertedCount || 0} articles added).`);
    } catch (error) {
        console.error("Knowledge Hub seeding failed:", error.name || "Error");
    }
}

if (require.main === module) {
    initializeDatabase().catch((error) => {
        console.error("MongoDB connection failed:", error.name || "Error", error.code || "");
    });
}

module.exports = { connectDatabase, initializeDatabase };