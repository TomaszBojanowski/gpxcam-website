// SPDX-License-Identifier: GPL-3.0-only
// The site as it is published, and every link to another site: node --test test/live.test.mjs (needs the internet).
// Run once a week by .github/workflows/live.yml.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { SITE } from "../tools/serve.mjs";

const HOME = "https://gpxcam.bojanowski.me/";
const TOOL = "https://tomaszbojanowski.github.io/gpxcam-t1000e/";
const REPO = "https://github.com/TomaszBojanowski/gpxcam-t1000e";
const RAW = "https://raw.githubusercontent.com/TomaszBojanowski/gpxcam-t1000e/main/";
const PAGES = ["index.html", "card/index.html"];
// buymeacoffee.com answers scripts 403 whatever the page; a page that is gone is still a 404 there.
const REFUSES_SCRIPTS = ["https://buymeacoffee.com/"];

const get = (url, options = {}) => fetch(url, { signal: AbortSignal.timeout(20000), ...options });

// GitHub's anchor of a heading: lower case, without punctuation, spaces as hyphens.
const anchor = (heading) => heading.trim().toLowerCase().replace(/[^\w\- ]/g, "").replace(/ /g, "-");
async function readmeAnchors(path) {
  const text = await (await get(RAW + path)).text();
  return new Set([...text.matchAll(/^#{1,6} (.+)$/gm)].map((m) => anchor(m[1])));
}

test("every link to another site answers, and each #section of a README it names exists", async () => {
  const links = new Set(PAGES.flatMap((page) => [...readFileSync(join(SITE, page), "utf8")
    .matchAll(/(?:href|content)="(?:0; url=)?(https:\/\/[^"]+)"/g)].map((m) => m[1])));
  for (const url of links) {
    const response = await get(url);
    const refused = response.status === 403 && REFUSES_SCRIPTS.some((prefix) => url.startsWith(prefix));
    assert.ok(response.ok || refused, `${response.status} ${url}`);
  }
  const readmes = { [REPO]: "README.md", [`${REPO}/tree/main/app`]: "app/README.md" };
  for (const url of links) {
    const [page, section] = url.split("#");
    if (!section || !readmes[page]) continue;
    assert.ok((await readmeAnchors(readmes[page])).has(section), url);
  }
});

test("the card page stays at its own address, as gpxcam card", async () => {
  const response = await get(TOOL);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /<title>gpxcam card<\/title>/);
});

test("the site is served over HTTPS only, as in this checkout, and its old address leads to it", async () => {
  for (const [from, to] of [["http://gpxcam.bojanowski.me/", HOME],
    ["https://tomaszbojanowski.github.io/gpxcam-website/", HOME]]) {
    const response = await get(from, { redirect: "manual" });
    assert.equal(response.status, 301, from);
    assert.equal(response.headers.get("location"), to, from);
  }
  for (const page of PAGES) {
    const response = await get(HOME + page.replace(/index\.html$/, ""));
    assert.equal(response.status, 200, page);
    assert.equal(await response.text(), readFileSync(join(SITE, page), "utf8"), page);
  }
});
