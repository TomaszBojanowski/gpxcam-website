// SPDX-License-Identifier: GPL-3.0-only
// The previews of the site shown elsewhere: node tools/previews.mjs (needs Chromium and ImageMagick's magick).
// Writes site/preview/readme.webp (the pile of prints alone, 1280 px wide, on a transparent background that suits
// both of GitHub's themes, for gpxcam-t1000e's README, whose own text stands above it) and og.jpg (1200 × 630, the
// picture of a shared link), all without metadata.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright-core";

import { serveSite } from "./serve.mjs";

const OUT = fileURLToPath(new URL("../site/preview/", import.meta.url));
const CHROMIUM = process.env.CHROMIUM ||
  ["/usr/bin/chromium-browser", "/usr/bin/chromium", "/usr/bin/google-chrome"].find((path) => existsSync(path));
const SHARE = { width: 1200, height: 630 };
// 640 CSS px around the pile at 2x: 1280 px, sharp on dense screens; the margin leaves room for the shadows before the
// empty rows are cut.
const PILE = { width: 640, margin: 80, scale: 2 };

// The pile of prints alone, light, with its tilted corners and shadows on a transparent background, as a PNG.
async function pile(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: PILE.scale,
    colorScheme: "light" });
  await page.goto(origin + "/", { waitUntil: "load" });
  await page.evaluate(() => document.fonts.load('500 23px "Caveat"'));
  await page.evaluate(() => {
    document.documentElement.style.background = document.body.style.background = "none";
    // Only the pile shows: the text and the menu beside and below it would come into the picture.
    document.body.style.visibility = "hidden";
    document.querySelector(".pile").style.visibility = "visible";
  });
  const box = await page.locator(".pile").boundingBox();
  const top = Math.max(0, box.y - PILE.margin);
  const png = await page.screenshot({ animations: "disabled", omitBackground: true, clip: {
    x: box.x + box.width / 2 - PILE.width / 2, y: top,
    width: PILE.width, height: box.y + box.height + PILE.margin - top } });
  await page.close();
  return png;
}

// The picture of a shared link: the light page's top alone, centred in 1200 × 630, on the page's own paper, without
// the buttons and the menu, which cannot be clicked in a picture.
async function share(browser, origin) {
  const page = await browser.newPage({ viewport: { width: SHARE.width, height: SHARE.height }, colorScheme: "light" });
  await page.goto(origin + "/", { waitUntil: "load" });
  await page.evaluate(() => document.fonts.load('500 23px "Caveat"'));
  await page.evaluate((height) => {
    for (const part of [".toc", ".actions"]) document.querySelector(part).style.display = "none";
    const hero = document.querySelector(".hero");
    const content = hero.getBoundingClientRect().height - parseFloat(getComputedStyle(hero).paddingTop);
    hero.style.paddingTop = `${Math.max(0, (height - content) / 2)}px`;
  }, SHARE.height);
  const png = await page.screenshot({ animations: "disabled" });
  await page.close();
  return png;
}

const magick = (png, ...args) => execFileSync("magick", ["png:-", "-strip", ...args], { input: png });

mkdirSync(OUT, { recursive: true });
const site = await serveSite();
const browser = await chromium.launch({ executablePath: CHROMIUM });
try {
  // Cut to the prints and their shadow: the rows above and below with nothing visible (under 3 % opaque) go; the
  // width, 1280 px, stays.
  magick(await pile(browser, site.origin), "-define", "trim:edges=north,south", "-fuzz", "3%", "-trim", "+repage",
    "-quality", "80", join(OUT, "readme.webp"));
  magick(await share(browser, site.origin), "-quality", "84", "-interlace", "JPEG", join(OUT, "og.jpg"));
} finally {
  await browser.close();
  site.server.close();
}
