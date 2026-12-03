// SPDX-License-Identifier: GPL-3.0-only
// The map "Where they were taken", made from the gallery: a simple drawing of each country with a numbered dot at the
// centre of each region a print names, and the legend. node tools/map.mjs writes it into site/index.html between the
// map comments; node tools/map.mjs --check only says whether the page has it as the gallery now asks.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Outlines drawn by hand, simplified (longitude, latitude); each region's dot stands at its rough centre, never where
// a photo was taken.
const COUNTRIES = {
  Spain: {
    scale: 34,
    outline: [[-9.25, 43.0], [-8.4, 43.37], [-7.85, 43.77], [-6.0, 43.58], [-3.8, 43.47], [-2.95, 43.42], [-1.98, 43.33],
      [-1.78, 43.37], [-1.4, 43.05], [-0.7, 42.8], [0.5, 42.7], [1.5, 42.5], [2.3, 42.45], [3.3, 42.3], [3.1, 41.85], [2.2, 41.4],
      [1.25, 41.1], [0.9, 40.7], [-0.05, 40.0], [-0.35, 39.45], [0.2, 38.75], [-0.48, 38.35], [-0.98, 37.6], [-1.65, 37.35],
      [-2.2, 36.75], [-3.5, 36.72], [-4.4, 36.7], [-5.35, 36.13], [-5.6, 36.0], [-6.3, 36.5], [-6.95, 37.2], [-7.9, 37.0],
      [-8.99, 37.02], [-8.87, 37.95], [-9.4, 38.7], [-9.4, 39.35], [-8.9, 40.4], [-8.7, 41.15], [-8.85, 42.2]],
    lines: [],
  },
  Poland: {
    scale: 40,
    outline: [[14.22, 53.93], [14.45, 53.93], [15.0, 54.05], [15.58, 54.18], [16.41, 54.44], [16.86, 54.59], [17.56, 54.76],
      [18.33, 54.83], [18.42, 54.72], [18.55, 54.52], [18.66, 54.4], [19.0, 54.36], [19.45, 54.38], [19.65, 54.45], [20.6, 54.38],
      [21.5, 54.33], [22.79, 54.36], [23.25, 54.25], [23.5, 53.94], [23.92, 53.55], [23.9, 53.15], [23.6, 52.7], [23.18, 52.28],
      [23.66, 52.08], [23.7, 51.6], [23.6, 51.5], [24.1, 50.9], [24.0, 50.6], [23.5, 50.4], [23.0, 50.1], [22.6, 49.6], [22.56, 49.08],
      [22.0, 49.2], [21.0, 49.42], [20.3, 49.36], [19.95, 49.22], [19.4, 49.6], [18.85, 49.52], [18.55, 49.92], [18.0, 50.02],
      [17.65, 50.27], [17.3, 50.28], [16.85, 50.2], [16.6, 50.6], [16.2, 50.65], [15.8, 50.75], [15.0, 51.0], [14.82, 50.87],
      [15.0, 51.25], [14.7, 51.6], [14.75, 52.1], [14.6, 52.6], [14.15, 52.9], [14.4, 53.3]],
    lines: [[[18.42, 54.72], [18.62, 54.66], [18.8, 54.6]]], // the Hel Peninsula
  },
};
export const REGIONS = {
  "Aragon, Spain": { country: "Spain", centre: [-0.7, 41.5] },
  "Navarre, Spain": { country: "Spain", centre: [-1.65, 42.6] },
  "Basque Country, Spain": { country: "Spain", centre: [-2.55, 43.05] },
  "Pomerania, Poland": { country: "Poland", centre: [17.9, 54.15] },
};

const PAGE = fileURLToPath(new URL("../site/index.html", import.meta.url));
const START = "<!-- map: made by tools/map.mjs from the gallery -->";
const END = "<!-- /map -->";
const PANEL = { width: 360, height: 330, gap: 40, top: 34 };

// The gallery's prints in order: the region on each back and the place before the date in its caption.
export function galleryPlaces(html) {
  return [...html.matchAll(/<span class="caption">([^·<]+)·[\s\S]*?<dt>Region<\/dt><dd>([^<]+)<\/dd>/g)]
    .map((m) => ({ place: m[1].trim(), region: m[2] }));
}

function panel(name, dots, left) {
  const { scale, outline, lines } = COUNTRIES[name];
  const lons = outline.map((p) => p[0]);
  const lats = outline.map((p) => p[1]);
  const cos = Math.cos((((Math.min(...lats) + Math.max(...lats)) / 2) * Math.PI) / 180);
  const width = (Math.max(...lons) - Math.min(...lons)) * cos * scale;
  const x0 = left + (PANEL.width - width) / 2;
  const at = ([lon, lat]) => [x0 + (lon - Math.min(...lons)) * cos * scale, PANEL.top + (Math.max(...lats) - lat) * scale];
  const path = (points) => points.map(at).map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return [`<text class="map-label" x="${(left + PANEL.width / 2).toFixed(0)}" y="20">${name}</text>`,
    `<path class="land" d="${path(outline)} Z"/>`, ...lines.map((line) => `<path class="spit" d="${path(line)}"/>`),
    ...dots.map(({ number, centre }) => {
      const [x, y] = at(centre);
      return `<g class="dot"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="12"/>`
        + `<text x="${x.toFixed(1)}" y="${(y + 5).toFixed(1)}">${number}</text></g>`;
    })];
}

// The map and its legend for these prints: one dot per region, numbered in the gallery's order.
export function mapBlock(html) {
  const regions = [];
  for (const { place, region } of galleryPlaces(html)) {
    let entry = regions.find((r) => r.region === region);
    if (!entry) regions.push(entry = { region, places: [] });
    entry.places.push(place);
  }
  const countries = [...new Set(regions.map(({ region }) => REGIONS[region].country))];
  const svg = countries.flatMap((country, i) => panel(country, regions
    .map(({ region }, n) => ({ number: n + 1, region, centre: REGIONS[region].centre }))
    .filter(({ region }) => REGIONS[region].country === country), i * (PANEL.width + PANEL.gap)));
  const width = countries.length * PANEL.width + (countries.length - 1) * PANEL.gap;
  const legend = regions.map(({ region, places }) => {
    const counted = [...new Set(places)].map((place) => {
      const n = places.filter((p) => p === place).length;
      return n > 1 ? `${place} (${n})` : place;
    });
    return `<li>${region} – ${counted.join(", ")}</li>`;
  });
  return [START, '<div class="map-grid">',
    `<svg class="map" viewBox="0 0 ${width} ${PANEL.height}" role="img" aria-labelledby="map-drawing">`,
    `<title id="map-drawing">A drawing of ${countries.join(" and ")} with a numbered dot in each region where the photos were taken</title>`,
    ...svg, "</svg>", '<ol class="legend">', ...legend, "</ol>", "</div>", END].join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const html = readFileSync(PAGE, "utf8");
  const start = html.indexOf(START);
  const end = html.indexOf(END) + END.length;
  if (start < 0 || end < END.length) throw new Error("site/index.html has no map comments");
  const next = html.slice(0, start) + mapBlock(html) + html.slice(end);
  if (process.argv.includes("--check")) {
    console.log(next === html ? "map: as the gallery asks" : "map: differs from the gallery (run node tools/map.mjs)");
    process.exit(next === html ? 0 : 1);
  }
  writeFileSync(PAGE, next);
}
