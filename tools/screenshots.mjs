// SPDX-License-Identifier: GPL-3.0-only
// Whole-page screenshots of the site for review: node tools/screenshots.mjs <folder>
// Writes desktop-light.png, desktop-dark.png (1280 px) and phone-light.png, phone-dark.png (390 px at 2x).
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

import { chromium } from "playwright-core";

import { loadImages, serveSite } from "./serve.mjs";

const out = process.argv[2];
if (!out) throw new Error("usage: node tools/screenshots.mjs <folder>");
mkdirSync(out, { recursive: true });
const CHROMIUM = process.env.CHROMIUM ||
  ["/usr/bin/chromium-browser", "/usr/bin/chromium", "/usr/bin/google-chrome"].find((path) => existsSync(path));
const SCREENS = { desktop: { width: 1280, height: 800, scale: 1 }, phone: { width: 390, height: 844, scale: 2 } };

const site = await serveSite();
const browser = await chromium.launch({ executablePath: CHROMIUM });
try {
  for (const [screen, { width, height, scale }] of Object.entries(SCREENS)) {
    for (const scheme of ["light", "dark"]) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, colorScheme: scheme });
      const page = await context.newPage();
      await page.goto(site.origin + "/", { waitUntil: "load" });
      await loadImages(page);
      await page.screenshot({ path: join(out, `${screen}-${scheme}.png`), fullPage: true });
      await context.close();
    }
  }
} finally {
  await browser.close();
  site.server.close();
}
