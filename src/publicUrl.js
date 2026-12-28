// publicUrl.js: the URL of a file in public/. Vite's `base: "./"` does not touch paths built in code,
// so a literal "/models/..." 404s when the build is hosted in a subfolder (itch.io). Anything that is
// not a root path (http, data, blob, already relative) comes back unchanged.
const BASE = import.meta.env?.BASE_URL ?? "/";

export const publicUrl = (path) => (path?.startsWith("/") && !path.startsWith("//") ? BASE + path.slice(1) : path);
