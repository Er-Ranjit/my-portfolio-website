const app = require("../server");
const { connectDatabase } = require("../db");
const { createServerlessHandler } = require("../lib/serverlessHandler");

module.exports = createServerlessHandler({ app, connectDatabase });
