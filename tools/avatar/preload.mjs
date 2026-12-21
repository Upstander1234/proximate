// preload.mjs: sprite layers load on demand in the game; Node tools that render synchronously read them from disk first.
import fs from "node:fs";
import path from "node:path";

export const preload = (idx) => idx.preloadSprites(async (url) => {
  if (url.startsWith("data:")) return url;
  const file = path.join(process.cwd(), url.split("?")[0]);
  return `data:image/${path.extname(file).slice(1)};base64,${fs.readFileSync(file).toString("base64")}`;
});
