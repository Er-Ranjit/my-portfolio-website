const express = require("express");
const { createBlogController } = require("../controllers/blogController");

function createBlogRouter(options) {
  const router = express.Router();
  const controller = createBlogController(options);

  router.get("/", controller.list);
  router.get("/featured", controller.featured);
  router.get("/trending", controller.trending);
  router.get("/:slug", controller.getBySlug);

  return router;
}

module.exports = createBlogRouter;
