const express = require("express");
const { createNewsletterController } = require("../controllers/newsletterController");

function createNewsletterRouter(options) {
  const router = express.Router();
  const controller = createNewsletterController(options);

  router.post("/", controller.subscribe);

  return router;
}

module.exports = createNewsletterRouter;
