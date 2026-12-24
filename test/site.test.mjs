// SPDX-License-Identifier: GPL-3.0-only
// Tests of the website: node --test test/ (playwright-core with the system's Chromium; CHROMIUM=/path to choose one).
// GPXCAM_DIR is the gpxcam-t1000e checkout whose README.md and docs/page.css the site must agree with.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";

import { chromium } from "playwright-core";

import { REGIONS, galleryPlaces, mapBlock } from "../tools/map.mjs";
import { SITE, loadImages, serveSite } from "../tools/serve.mjs";

const GPXCAM = process.env.GPXCAM_DIR || new URL("../../gpxcam-t1000e/", import.meta.url).pathname;
const CHROMIUM = process.env.CHROMIUM ||
  ["/usr/bin/chromium-browser", "/usr/bin/chromium", "/usr/bin/google-chrome"].find((path) => existsSync(path));
const TOOL = "https://tomaszbojanowski.github.io/gpxcam-t1000e/";
const PAGES = ["index.html", "card/index.html"];
const COUNTER = "https://licznik.bojanowski.me";
const policy = (scripts) => `default-src 'none'; ${scripts}style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'`;
const WIDTHS = [320, 360, 768, 1280];
const FIRST_VIEW_BYTES = 450_000; // a computer's first view, before scrolling
const PAGE_BYTES = 2_500_000; // the whole page on a phone with a dense screen (3x), every image loaded
const SCHEMES = ["light", "dark"];

const read = (path) => readFileSync(join(SITE, path), "utf8");
const html = read("index.html");
const css = read("style.css");

// ---- Text of HTML and Markdown, compared as words ----

const decode = (text) => text.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<")
  .replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const htmlText = (part) => decode(part.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
const markdownText = (part) => part.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*`]/g, "")
  .replace(/\s+/g, " ").trim();

function readmeSection(heading) {
  const readme = readFileSync(join(GPXCAM, "README.md"), "utf8");
  const start = readme.indexOf(`\n## ${heading}\n`);
  assert.ok(start >= 0, `README.md has "## ${heading}"`);
  return readme.slice(start, readme.indexOf("\n## ", start + 1));
}

// ---- Colours ----

// The custom properties of the light :root and of the dark one, as { light: {name: value}, dark: {...} }.
function themeVariables(style) {
  const plain = style.replace(/\/\*[\s\S]*?\*\//g, "");
  const block = (text) => Object.fromEntries([...text.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  const light = block(/:root\s*\{([^}]*)\}/.exec(plain)[1]);
  const dark = /prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]*)\}/.exec(plain);
  return { light, dark: { ...light, ...block(dark[1]) } };
}

function rgba(value) {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(1);
  const parts = /^rgba\(([^)]+)\)$/.exec(value)[1].split(",").map(Number);
  return parts;
}
const over = (top, base) => top.slice(0, 3).map((c, i) => c * top[3] + base[i] * (1 - top[3])).concat(1);
function contrast(a, b) {
  const luminance = (c) => c.slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

// ---- Image files ----

function jpegInfo(data) {
  const markers = [];
  let size = null;
  for (let at = 2; at < data.length && data[at] === 0xff;) {
    const marker = data[at + 1];
    if (marker === 0xda) break; // the image data
    const length = data.readUInt16BE(at + 2);
    markers.push(marker);
    if (marker >= 0xc0 && marker <= 0xc3) size = [data.readUInt16BE(at + 7), data.readUInt16BE(at + 5)];
    at += 2 + length;
  }
  return { markers, size };
}

function webpInfo(data) {
  const chunks = [];
  for (let at = 12; at < data.length;) {
    const length = data.readUInt32LE(at + 4);
    chunks.push(data.toString("latin1", at, at + 4));
    at += 8 + length + (length & 1);
  }
  // The extended format (VP8X: transparency) gives the canvas and flags for ICC, EXIF and XMP; a plain lossy file has
  // its frame header after the RIFF header, the chunk header and the start code.
  if (chunks[0] === "VP8X") {
    return { chunks, flags: data[20], size: [1 + data.readUIntLE(24, 3), 1 + data.readUIntLE(27, 3)] };
  }
  return { chunks, flags: 0, size: [data.readUInt16LE(26) & 0x3fff, data.readUInt16LE(28) & 0x3fff] };
}

// The images of the page and the previews of the site shown elsewhere, as paths in site/.
const siteImages = () => ["images", "preview"].flatMap((dir) => readdirSync(join(SITE, dir)).map((name) => `${dir}/${name}`));

// ---- The files, read as text ----

test("the only scripts are the visit counter's, on the main page; no inline styles; the policy allows nothing else", () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 2);
  assert.ok(scripts[0][1].includes(` src="${COUNTER}/licz.js"`));
  const hash = createHash("sha256").update(scripts[1][2]).digest("base64");
  const policies = {
    "index.html": policy(`script-src ${COUNTER} 'sha256-${hash}'; connect-src ${COUNTER}; `),
    "card/index.html": policy(""),
  };
  for (const page of PAGES) {
    const text = read(page);
    assert.doesNotMatch(text, /\son[a-z]+=|\sstyle=|javascript:|<style/i, page);
    assert.equal(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(text)?.[1], policies[page], page);
  }
  assert.doesNotMatch(read("card/index.html"), /<script/i);
});

test("headings go in order, and every image has its alt text and size", () => {
  const levels = [...html.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
  assert.equal(levels.filter((level) => level === 1).length, 1);
  levels.reduce((previous, level) => {
    assert.ok(level <= previous + 1, `h${level} after h${previous}`);
    return level;
  });
  for (const image of html.matchAll(/<img\b[^>]*>/g)) {
    assert.match(image[0], /\salt="[^"]+"/, image[0]);
    assert.match(image[0], /\swidth="\d+" height="\d+"/, image[0]);
  }
});

test("links inside the site lead somewhere: every #anchor has its id, every file exists", () => {
  // The app's screenshot, too small on a phone, opens whole.
  assert.match(html, /<a href="images\/app-state-light\.webp"[^>]*>\s*<picture>\s*<source srcset="images\/app-state-dark\.webp"/);
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  for (const [, anchor] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(anchor), `#${anchor}`);
  for (const page of PAGES) {
    const folder = page.includes("/") ? page.slice(0, page.lastIndexOf("/") + 1) : "";
    const text = read(page);
    const local = [...text.matchAll(/(?:href|src)="(?!https?:|#|mailto:)([^"]+)"/g)].map((m) => m[1])
      .concat([...text.matchAll(/srcset="([^"]+)"/g)].flatMap((m) => m[1].split(",").map((s) => s.trim().split(" ")[0])));
    for (const path of local) assert.ok(existsSync(join(SITE, folder, path)), `${page}: ${path}`);
  }
});

test("the camera table and the list of what the card does are the README's", () => {
  const rows = readmeSection("Cameras").split("\n").filter((line) => line.startsWith("|") && !/^\|[-| ]+\|$/.test(line))
    .map((line) => line.slice(1, -1).split("|").map(markdownText));
  const cameras = /<section id="cameras"[\s\S]*?<\/section>/.exec(html)[0]; // not the comparison with a phone app
  const siteRows = [...cameras.matchAll(/<tr>([\s\S]*?)<\/tr>/g)]
    .map((row) => [...row[1].matchAll(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((cell) => htmlText(cell[2])));
  assert.deepEqual(siteRows, rows);

  const bullets = readmeSection("What it does").split("\n- ").slice(1).map((item) => markdownText(item.split("\n\n")[0]));
  const points = /<ul class="points">([\s\S]*?)<\/ul>/.exec(html)[1];
  assert.deepEqual([...points.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => htmlText(m[1])), bullets);
});

test("the colours and radii are the card page's, in both themes", () => {
  const site = themeVariables(css);
  const card = themeVariables(readFileSync(join(GPXCAM, "docs/page.css"), "utf8"));
  const own = ["--wrap", "--gutter", "--paper", "--ink", "--print-shadow", "--grain", "--photo-dim"]; // the site's own
  for (const theme of ["light", "dark"]) {
    for (const [name, value] of Object.entries(site[theme])) {
      if (own.includes(name)) continue;
      assert.equal(value, card[theme][name], `${name}, ${theme}`);
    }
  }
});

test("text and edges stand out enough in both themes (WCAG AA)", () => {
  for (const [theme, c] of Object.entries(themeVariables(css))) {
    const [bg, panel] = [rgba(c["--bg"]), rgba(c["--panel"])];
    const callout = over(rgba(c["--accent-tint"]), panel);
    for (const [ground, name] of [[bg, "page"], [panel, "card"], [callout, "callout"]]) {
      for (const text of ["--text", "--muted", "--link"]) {
        assert.ok(contrast(rgba(c[text]), ground) >= 4.5, `${text} on the ${name}, ${theme}`);
      }
    }
    for (const [ground, name] of [[bg, "page"], [panel, "card"]]) { // the buttons and the badge; none in the callout
      assert.ok(contrast(rgba(c["--field-line"]), ground) >= 3, `edges on the ${name}, ${theme}`); // WCAG 1.4.11
    }
    assert.ok(contrast(rgba(c["--accent-text"]), rgba(c["--accent"])) >= 4.5, `the main button, ${theme}`);
    assert.ok(contrast(rgba(c["--ink"]), rgba(c["--paper"])) >= 4.5, `handwriting on a print, ${theme}`);
  }
});

test("no serial numbers, addresses or positions on the site", () => {
  for (const page of PAGES) {
    const text = read(page).replace(/ data-website-id="[^"]*"/, ""); // the counter's id of this site
    assert.doesNotMatch(text, /\b([0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b/i, `${page}: a Bluetooth address`);
    assert.doesNotMatch(text, /\b\d{4,5}\.\d{2,}\s*,?\s*[NSEW]\b/, `${page}: an NMEA position`);
    assert.doesNotMatch(text, /\b-?\d{1,3}\.\d{5,}\b/, `${page}: a position in degrees`);
    assert.doesNotMatch(text, /\b[0-9a-f]{10,}\b/i, `${page}: a long hex number`);
  }
});

test("the photos carry no metadata, and each srcset width is the file's", () => {
  for (const name of siteImages()) {
    const data = readFileSync(join(SITE, name));
    if (name.endsWith(".jpg")) {
      // Only the JFIF header (APP0); no EXIF or XMP (APP1), ICC (APP2), IPTC (APP13) or comments.
      assert.deepEqual(jpegInfo(data).markers.filter((m) => m >= 0xe1 && m <= 0xef || m === 0xfe), [], name);
    } else if (name.endsWith(".svg")) {
      // The paper's grain: a drawing only, nothing it could load or run.
      assert.doesNotMatch(data.toString("utf8"), /<metadata|<script|<image|href=|url\((?!#)/, name);
    } else {
      // The image alone, lossy or lossless: no EXIF, XMP or ICC chunks.
      const { chunks, flags } = webpInfo(data);
      assert.deepEqual(chunks.filter((chunk) => !["VP8X", "ALPH", "VP8 ", "VP8L"].includes(chunk)), [], name);
      assert.equal(flags & (0x20 | 0x08 | 0x04), 0, `${name}: ICC, EXIF or XMP flagged`);
    }
  }
  const sets = [...html.matchAll(/srcset="([^"]+)"/g)].flatMap((m) => m[1].split(",").map((s) => s.trim().split(" ")))
    .filter((entry) => entry.length === 2); // the photo's widths; the app's screenshot has one file per theme
  assert.ok(sets.length > 0);
  for (const [path, width] of sets) {
    const data = readFileSync(join(SITE, path));
    const size = path.endsWith(".jpg") ? jpegInfo(data).size : webpInfo(data).size;
    assert.equal(`${size[0]}w`, width, path);
  }
});

test("every file in images/ is used by a page or the stylesheet", () => {
  const used = PAGES.map(read).join("\n") + css;
  for (const name of siteImages().filter((path) => path.startsWith("images/"))) assert.ok(used.includes(name), name);
});

// ---- The pages in Chromium ----

let browser;
let site;
before(async () => {
  site = await serveSite();
  browser = await chromium.launch({ executablePath: CHROMIUM });
});
after(async () => {
  await browser?.close();
  site?.server.close();
});

// Opens a page with every request outside the site recorded and refused.
async function open(path, width, scheme) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: scheme });
  const seen = { outside: [], failed: [], errors: [] };
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(site.origin)) return route.continue();
    seen.outside.push(url);
    return route.abort();
  });
  const page = await context.newPage();
  page.on("console", (message) => message.type() === "error" && seen.errors.push(message.text()));
  page.on("response", (response) => response.status() >= 400 && seen.failed.push(`${response.status()} ${response.url()}`));
  await page.goto(site.origin + path, { waitUntil: "load" });
  return { context, page, seen };
}

test("at 320, 360, 768 and 1280 px in both themes: no sideways scrolling, only the site's own files and the "
  + "counter, no other errors", async () => {
  for (const width of WIDTHS) {
    for (const scheme of SCHEMES) {
      const { context, page, seen } = await open("/", width, scheme);
      await loadImages(page);
      const [scroll, view] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
      assert.ok(scroll <= view, `${width} px, ${scheme}: ${scroll} px wide`);
      assert.deepEqual(seen, { outside: [`${COUNTER}/licz.js`], failed: [],
        errors: ["Failed to load resource: net::ERR_FAILED"] }, `${width} px, ${scheme}`); // the counter, refused by open()
      await context.close();
    }
  }
});

test("the first view: at 1280 × 800 the name, the description and the buttons beside the pile of prints; on a phone the "
  + "pile above the name", async () => {
  const inView = (box, height) => box.y >= 0 && box.y + box.height <= height;
  for (const scheme of SCHEMES) {
    const { context, page } = await open("/", 1280, scheme);
    for (const part of [".intro h1", ".intro .lead", ".intro .lead + p", ".intro .actions", ".pile-top"]) {
      const box = await page.locator(part).boundingBox();
      assert.ok(inView(box, 800), `${part}, ${scheme}: ${box.y}–${box.y + box.height} px`);
    }
    const [intro, pile] = [await page.locator(".intro").boundingBox(), await page.locator(".pile").boundingBox()];
    assert.ok(pile.x >= intro.x + intro.width, `the pile beside the text, ${scheme}`);
    await context.close();
  }
  const { context, page } = await open("/", 390, "light");
  const [top, name] = [await page.locator(".pile-top").boundingBox(), await page.locator(".intro h1").boundingBox()];
  assert.ok(top.y >= 0 && top.y + top.height <= name.y && inView(name, 844), `phone: print ${top.y}, name ${name.y} px`);
  await context.close();
});

test("Misia's print lies on top of the pile, and no text over its photo", async () => {
  for (const width of [360, 1280]) {
    const { context, page } = await open("/", width, "light");
    const box = await page.locator(".pile-top img").boundingBox();
    for (const fx of [0.1, 0.5, 0.9]) {
      for (const fy of [0.1, 0.5, 0.9]) {
        const alt = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.alt,
          [box.x + box.width * fx, box.y + box.height * fy]);
        assert.match(alt ?? "", /^Misia/, `${width} px at ${fx}, ${fy}`);
      }
    }
    await context.close();
  }
});

test("the handwriting is the site's own Caveat, with its licence, and the only font fetched", async () => {
  assert.deepEqual([...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1].replace(/\s+/g, " ").trim()),
    ['font-family: "Caveat"; src: url(fonts/caveat.woff2) format("woff2"); font-weight: 500; font-display: swap;']);
  assert.match(read("fonts/OFL.txt"), /SIL Open Font License, Version 1\.1/);
  for (const scheme of SCHEMES) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: scheme });
    const fonts = [];
    context.on("request", (request) => request.resourceType() === "font" && fonts.push(request.url()));
    const page = await context.newPage();
    await page.goto(site.origin + "/", { waitUntil: "load" });
    assert.ok((await page.evaluate(() => document.fonts.load('500 23px "Caveat"'))).length > 0, `the font loaded, ${scheme}`);
    assert.deepEqual(fonts, [`${site.origin}/fonts/caveat.woff2`], scheme);
    for (const caption of await page.locator(".print figcaption, .print .caption").all()) {
      assert.match(await caption.evaluate((element) => getComputedStyle(element).fontFamily), /^"?Caveat"?,/, scheme);
    }
    await context.close();
  }
});

test("each print of the gallery says on its back that gpxcam located it, and names a whole region", () => {
  const backs = [...html.matchAll(/<div class="back">([\s\S]*?)<\/div>/g)].map((m) =>
    Object.fromEntries([...m[1].matchAll(/<dt>([^<]+)<\/dt><dd>([^<]+)<\/dd>/g)].map((d) => [d[1], d[2]])));
  assert.ok(backs.length >= 6, `${backs.length} backs`);
  for (const back of backs) {
    assert.deepEqual(Object.keys(back), ["Camera", "Lens", "Taken", "Position", "Region"]);
    assert.equal(back.Position, "located by gpxcam");
    assert.ok(back.Region in REGIONS, `${back.Region}: a whole region of tools/map.mjs, never a town`);
  }
});

test("the map has a dot at the centre of each region the gallery names, numbered as in its legend", () => {
  const start = html.indexOf("<!-- map: made by tools/map.mjs from the gallery -->");
  assert.ok(start >= 0, "the map's comments");
  const end = html.indexOf("<!-- /map -->") + "<!-- /map -->".length;
  assert.equal(html.slice(start, end), mapBlock(html), "the page's map as node tools/map.mjs makes it");
  const regions = [...new Set(galleryPlaces(html).map((print) => print.region))];
  assert.equal((html.slice(start, end).match(/<g class="dot">/g) || []).length, regions.length);
});

test("links and the app's screenshot open and the prints turn with the counter and without it, and the counter gets "
  + "their names", async () => {
  const prints = ["zaragoza", "bardenas", "wybrzeze", "cypel", "sos", "misia-jalowiec", "misia", "javier"];
  for (const reachable of [true, false]) {
    const { context, page, seen } = await open("/", 1280, "light");
    const counted = [];
    await page.exposeFunction("counted", (name) => counted.push(name));
    if (reachable) {
      await page.route(`${COUNTER}/licz.js`, (route) => route.fulfill({
        contentType: "text/javascript", body: "window.umami = { track: (name) => counted(name) };" }));
    }
    await page.reload({ waitUntil: "load" });
    for (const print of await page.locator(".gallery details").all()) {
      await print.locator("summary").click();
      assert.equal(await print.getAttribute("open"), "");
    }
    for (const [link, target] of [[".app-shot a", `${site.origin}/images/app-state-light.webp`], ["footer li:nth-child(2) a", TOOL]]) {
      await page.goto(site.origin + "/", { waitUntil: "load" });
      const request = page.waitForRequest(target);
      await page.locator(link).click();
      await request;
    }
    assert.ok(seen.outside.includes(TOOL));
    assert.deepEqual(counted, reachable
      ? [...prints.map((name) => `obrazek-${name}`), "obrazek-aplikacja", "ustawienia-karty"] : []);
    await context.close();
  }
});

test("a print of the gallery turns over with the keyboard, shows its back, and turns back", async () => {
  const { context, page } = await open("/", 1280, "light");
  const print = page.locator(".gallery details").first();
  await print.locator("summary").focus();
  await page.keyboard.press("Enter");
  assert.equal(await print.getAttribute("open"), "");
  assert.ok(await print.locator(".back").isVisible());
  assert.ok(!(await print.locator("summary img").isVisible()));
  await page.keyboard.press("Enter");
  assert.equal(await print.getAttribute("open"), null);
  assert.ok(await print.locator("summary img").isVisible());
  await context.close();
});

test("a print turns with a short motion, and without one when less motion is asked for", async () => {
  for (const [motion, expected] of [["no-preference", "turn"], ["reduce", "none"]]) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: motion });
    const page = await context.newPage();
    await page.goto(site.origin + "/", { waitUntil: "load" });
    const print = page.locator(".gallery details").first();
    await print.locator("summary").click();
    assert.equal(await print.locator(".back").evaluate((back) => getComputedStyle(back).animationName), expected, motion);
    await context.close();
  }
});

test("on a phone the gallery and How you carry it scroll sideways, not the page; on a computer neither", async () => {
  for (const [width, sideways] of [[390, true], [1280, false]]) {
    const { context, page } = await open("/", width, "light");
    for (const row of [".gallery", ".carry"]) {
      const [overflow, inner, outer] = await page.locator(row).evaluate((list) =>
        [getComputedStyle(list).overflowX, list.scrollWidth, list.clientWidth]);
      assert.equal(overflow === "auto" && inner > outer, sideways,
        `${row}, ${width} px: ${overflow}, ${inner} in ${outer}`);
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${width} px`);
    await context.close();
  }
});

test("How you carry it: three prints, each with its photo, and the menu on a computer leads there", async () => {
  const { context, page } = await open("/", 1280, "light");
  await loadImages(page);
  const prints = await page.locator("#carry figure").evaluateAll((figures) => figures.map((figure) => {
    const image = figure.querySelector("img");
    return [figure.querySelector("figcaption").textContent, image.complete && image.naturalWidth > 0];
  }));
  assert.deepEqual(prints, [["on a bag", true], ["on its clip", true], ["the GPS icon on the camera", true]]);
  assert.ok(await page.getByRole("link", { name: "How you carry it" }).isVisible());
  await context.close();
});

test("every image of the site has its licence in the README", () => {
  const section = readFileSync(new URL("../README.md", import.meta.url), "utf8").split("## License")[1];
  const patterns = [...section.matchAll(/`(site\/(?:images|preview)\/[^`]+)`/g)]
    .map((m) => new RegExp(`^${m[1].replace(/[.]/g, "\\.").replace(/\*/g, "[^/]*")}$`));
  for (const name of siteImages()) {
    assert.ok(patterns.some((pattern) => pattern.test(`site/${name}`)), name);
  }
});

test("the first view and the whole page stay light", async () => {
  const weigh = async (width, height, scale, scroll) => {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale });
    let bytes = 0;
    context.on("response", async (response) => { bytes += (await response.body().catch(() => Buffer.alloc(0))).length; });
    const page = await context.newPage();
    await page.goto(site.origin + "/", { waitUntil: "networkidle" });
    if (scroll) await loadImages(page);
    await page.waitForLoadState("networkidle");
    await context.close();
    return bytes;
  };
  const first = await weigh(1280, 800, 1, false);
  assert.ok(first <= FIRST_VIEW_BYTES, `first view ${first} B`);
  const whole = await weigh(390, 844, 3, true);
  assert.ok(whole <= PAGE_BYTES, `whole page ${whole} B`);
});

test("the menu: six entries on a phone, all of them in one line on a computer", async () => {
  const visible = async (page) => {
    const links = [];
    for (const link of await page.locator(".toc a").all()) {
      if (await link.isVisible()) links.push({ text: await link.textContent(), y: (await link.boundingBox()).y });
    }
    return links;
  };
  let { context, page } = await open("/", 390, "light");
  assert.deepEqual((await visible(page)).map((link) => link.text),
    ["What it is", "Cameras", "Photos", "Get started", "Desktop app", "Support"]);
  await context.close();
  ({ context, page } = await open("/", 1280, "light"));
  const links = await visible(page);
  assert.equal(links.length, await page.locator(".toc a").count());
  assert.equal(new Set(links.map((link) => link.y)).size, 1, "one line");
  await context.close();
});

test("the page shows photos only: no grey print waiting for one", () => {
  assert.doesNotMatch(html, /class="[^"]*\bplaceholder\b|photo to come|to deliver/i);
});

test("a shared link shows a preview: og:image is the site's own 1200 × 630 JPEG, with its size, alt and a large card", () => {
  const meta = (key) => new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)">`).exec(html)?.[1];
  assert.equal(meta("og:image"), "https://gpxcam.bojanowski.me/preview/og.jpg");
  assert.deepEqual([meta("og:image:width"), meta("og:image:height")], ["1200", "630"]);
  assert.ok(meta("og:image:alt"));
  assert.equal(meta("twitter:card"), "summary_large_image");
  assert.deepEqual(jpegInfo(readFileSync(join(SITE, "preview/og.jpg"))).size, [1200, 630]);
});

test("the preview gpxcam's README shows is here: one picture for both themes, transparent around, 1280 px wide", () => {
  const readme = readFileSync(join(GPXCAM, "README.md"), "utf8");
  for (const [, path] of readme.matchAll(/https:\/\/gpxcam\.bojanowski\.me\/([^"'()\s]+\.(?:webp|jpg|png))/g)) {
    assert.ok(existsSync(join(SITE, path)), path);
  }
  const { chunks, size } = webpInfo(readFileSync(join(SITE, "preview/readme.webp")));
  assert.equal(size[0], 1280);
  assert.ok(chunks.includes("ALPH"), "a transparent background");
});

test("the README preview is cropped to the prints and their shadow: no empty row at its top or bottom", async () => {
  const { context, page } = await open("/", 1280, "light");
  const edges = await page.evaluate(async () => {
    const image = new Image();
    image.src = "/preview/readme.webp";
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    const draw = canvas.getContext("2d");
    draw.drawImage(image, 0, 0);
    const opaque = (y) => draw.getImageData(0, y, image.width, 1).data.some((value, i) => i % 4 === 3 && value > 0);
    return [opaque(0), opaque(image.height - 1)];
  });
  assert.deepEqual(edges, [true, true]);
  await context.close();
});

test("/card/ sends the visitor on to the card page", async () => {
  const card = read("card/index.html");
  assert.match(card, new RegExp(`<meta http-equiv="refresh" content="0; url=${TOOL}">`));
  assert.match(card, new RegExp(`<a href="${TOOL}">`));
  const { context, seen } = await open("/card/", 360, "light");
  for (let waited = 0; seen.outside.length === 0 && waited < 5000; waited += 50) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  // Refused here, Chromium may ask once more from its error page: the same address.
  assert.deepEqual([...new Set(seen.outside)], [TOOL]);
  await context.close();
});
