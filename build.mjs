// Bundles src/view.js into one self-contained dist/view.html (the MCP App UI).
import { build } from "esbuild";
import fs from "node:fs/promises";

const result = await build({
  entryPoints: ["src/view.js"],
  bundle: true,
  format: "iife",
  minify: true,
  write: false,
});
const js = result.outputFiles[0].text.replace(/<\/script>/gi, "<\\/script>");
const html = (await fs.readFile("src/view.html", "utf-8")).replace(
  '<script type="module" src="./view.js"></script>',
  () => `<script>${js}</script>`
);
await fs.mkdir("dist", { recursive: true });
await fs.writeFile("dist/view.html", html);
console.log("Built dist/view.html", html.length, "bytes");
