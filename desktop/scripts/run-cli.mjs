// Starts the bundled CLI under Electron's built-in Node (ELECTRON_RUN_AS_NODE=1).
// Setting defaultApp makes argument parsers treat argv like plain Node.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

process.defaultApp = true;
const here = path.dirname(fileURLToPath(import.meta.url));
const entry = path.join(here, "node_modules", "paperclipai", "dist", "index.js");
await import(pathToFileURL(entry).href);
