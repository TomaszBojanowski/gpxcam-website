// SPDX-License-Identifier: GPL-3.0-only
// The site/ folder over HTTP on 127.0.0.1, as GitHub Pages serves it (a folder gives its index.html), for the tests
// and the screenshots. Resolves to { server, origin }.
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const SITE = fileURLToPath(new URL("../site/", import.meta.url));

const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp",
  ".jpg": "image/jpeg", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
};

async function file(urlPath) {
  const path = normalize(join(SITE, decodeURIComponent(urlPath)));
  if (!path.startsWith(SITE.replace(/[\\/]$/, "") + sep) && path !== SITE.replace(/[\\/]$/, "")) return null;
  const info = await stat(path).catch(() => null);
  if (info?.isDirectory()) return file(join(urlPath, "index.html"));
  return info?.isFile() ? path : null;
}

// Brings every image into view once, so that the lazy ones load too, waits until all have loaded, and puts the page
// and its rows to swipe back at their start.
export async function loadImages(page) {
  for (const image of await page.locator("img").all()) await image.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth > 0));
  await page.evaluate(() => {
    for (const row of document.querySelectorAll(".gallery, .carry")) row.scrollLeft = 0;
    window.scrollTo(0, 0);
  });
}

export function serveSite() {
  const server = createServer(async (request, response) => {
    const path = await file(new URL(request.url, "http://localhost").pathname);
    if (!path || !TYPES[extname(path)]) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "Content-Type": TYPES[extname(path)] }).end(await readFile(path));
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () =>
    resolve({ server, origin: `http://127.0.0.1:${server.address().port}` })));
}
