// Bundles the server and every dependency into one file, dist/index.js, so it runs
// anywhere (including Vercel) without a node_modules folder next to it.
import { build } from "esbuild";

await build({
  entryPoints: ["src/index.ts"],
  outfile: "dist/index.js",
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node18",
  sourcemap: true,
  logLevel: "info",
});
