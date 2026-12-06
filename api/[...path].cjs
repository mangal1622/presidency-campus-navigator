const path = require("path");

// Resolve server/index.js from the project root (works both locally and on Vercel)
const serverPath = path.join(__dirname, "..", "server", "index.js");

// Reuse the Express app from server/index.js
const app = require(serverPath);

// Export the Express app for Vercel
module.exports = app;