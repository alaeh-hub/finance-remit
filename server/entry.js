// Vercel entrypoint. The real server is bundled into dist/index.js by `npm run build`
// (all dependencies inlined), so this file only hands that Express app to Vercel.
const server = require("./dist/index.js");
module.exports = server.default || server;
