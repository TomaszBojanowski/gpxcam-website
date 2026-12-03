// SPDX-License-Identifier: GPL-3.0-only
// The map "Where they were taken", made from the gallery: a simple drawing of each country with a numbered dot at the
// centre of each region a print names, and the legend. node tools/map.mjs writes it into site/index.html between the
// map comments; node tools/map.mjs --check only says whether the page has it as the gallery now asks.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// The countries' outlines: Natural Earth, admin-0 countries 1:50m (public domain, naturalearthdata.com), simplified
// (Douglas–Peucker, 0.02°); Spain's mainland and the Balearic Islands. Each region's dot stands at its rough centre,
// never where a photo was taken.
const COUNTRIES = {
  Spain: {
    scale: 34,
    outlines: [
      [[-1.79, 43.41], [-1.79, 43.37], [-1.71, 43.31], [-1.41, 43.24], [-1.42, 43.15], [-1.48, 43.07], [-1.43,
      43.04], [-1.37, 43.04], [-1.3, 43.1], [-1.29, 43.06], [-1.18, 43.02], [-0.93, 42.95], [-0.76, 42.94], [-0.59,
      42.8], [-0.3, 42.83], [-0.04, 42.69], [0.2, 42.72], [0.26, 42.69], [0.63, 42.69], [0.65, 42.8], [0.7, 42.85],
      [1.35, 42.69], [1.43, 42.6], [1.45, 42.44], [1.71, 42.5], [1.93, 42.43], [1.99, 42.36], [2.2, 42.42], [2.65,
      42.34], [2.7, 42.41], [2.89, 42.46], [3.21, 42.43], [3.31, 42.29], [3.17, 42.26], [3.15, 42.16], [3.24,
      42.08], [3.25, 41.94], [3.0, 41.77], [2.31, 41.47], [2.08, 41.29], [1.03, 41.06], [0.71, 40.82], [0.8, 40.8],
      [0.89, 40.72], [0.72, 40.63], [0.6, 40.61], [0.36, 40.32], [-0.08, 39.88], [-0.33, 39.52], [-0.33, 39.42],
      [-0.2, 39.06], [-0.03, 38.89], [0.15, 38.82], [0.2, 38.76], [-0.05, 38.59], [-0.38, 38.44], [-0.52, 38.32],
      [-0.55, 38.2], [-0.65, 38.15], [-0.68, 37.99], [-0.81, 37.77], [-0.82, 37.71], [-0.72, 37.63], [-0.82, 37.58],
      [-1.33, 37.56], [-1.64, 37.39], [-1.8, 37.23], [-1.94, 36.95], [-2.11, 36.78], [-2.19, 36.75], [-2.31, 36.82],
      [-2.45, 36.83], [-2.6, 36.81], [-2.67, 36.75], [-2.79, 36.71], [-3.15, 36.76], [-3.43, 36.71], [-3.83, 36.76],
      [-4.37, 36.72], [-4.43, 36.7], [-4.67, 36.51], [-4.94, 36.5], [-5.17, 36.42], [-5.33, 36.24], [-5.36, 36.13],
      [-5.44, 36.15], [-5.46, 36.07], [-5.63, 36.03], [-5.81, 36.09], [-5.96, 36.18], [-6.04, 36.19], [-6.23,
      36.43], [-6.27, 36.6], [-6.38, 36.64], [-6.41, 36.73], [-6.33, 36.85], [-6.22, 36.91], [-6.32, 36.91], [-6.4,
      36.83], [-6.49, 36.95], [-6.88, 37.19], [-6.86, 37.28], [-6.97, 37.2], [-7.41, 37.18], [-7.5, 37.59], [-7.44,
      37.73], [-7.19, 38.01], [-7.02, 38.04], [-6.96, 38.19], [-7.11, 38.18], [-7.34, 38.46], [-7.28, 38.71],
      [-7.05, 38.91], [-7.0, 39.06], [-7.04, 39.11], [-7.17, 39.14], [-7.31, 39.34], [-7.34, 39.47], [-7.45, 39.54],
      [-7.54, 39.66], [-7.12, 39.68], [-7.04, 39.71], [-6.98, 39.8], [-6.9, 40.02], [-7.03, 40.17], [-7.01, 40.21],
      [-6.81, 40.34], [-6.85, 40.44], [-6.82, 40.65], [-6.84, 40.78], [-6.93, 41.01], [-6.78, 41.11], [-6.69,
      41.21], [-6.4, 41.38], [-6.21, 41.53], [-6.24, 41.6], [-6.31, 41.64], [-6.54, 41.67], [-6.56, 41.87], [-6.62,
      41.94], [-7.03, 41.95], [-7.15, 41.98], [-7.2, 41.96], [-7.21, 41.9], [-7.4, 41.83], [-7.69, 41.89], [-7.92,
      41.88], [-8.15, 41.81], [-8.22, 41.9], [-8.13, 42.02], [-8.21, 42.13], [-8.27, 42.14], [-8.59, 42.05], [-8.85,
      41.93], [-8.88, 41.95], [-8.89, 42.11], [-8.69, 42.27], [-8.82, 42.29], [-8.81, 42.33], [-8.73, 42.41],
      [-8.81, 42.47], [-8.81, 42.64], [-9.03, 42.59], [-9.04, 42.66], [-8.93, 42.8], [-9.04, 42.81], [-9.24, 42.98],
      [-9.18, 43.17], [-8.87, 43.33], [-8.67, 43.32], [-8.36, 43.4], [-8.25, 43.44], [-8.29, 43.54], [-8.26, 43.58],
      [-8.0, 43.69], [-7.85, 43.71], [-7.7, 43.76], [-7.59, 43.73], [-7.5, 43.74], [-7.26, 43.59], [-7.06, 43.55],
      [-6.9, 43.59], [-6.08, 43.59], [-5.85, 43.65], [-5.67, 43.58], [-5.32, 43.55], [-4.52, 43.42], [-4.31, 43.41],
      [-3.89, 43.5], [-3.77, 43.48], [-3.6, 43.52], [-3.05, 43.37], [-2.88, 43.45], [-2.61, 43.41], [-2.34, 43.33],
      [-1.99, 43.35]],
      [[3.15, 39.79], [3.24, 39.76], [3.4, 39.78], [3.45, 39.76], [3.46, 39.7], [3.24, 39.39], [3.07, 39.3], [2.8,
      39.39], [2.75, 39.51], [2.7, 39.54], [2.63, 39.56], [2.5, 39.48], [2.37, 39.57], [2.37, 39.61], [2.9, 39.91],
      [3.2, 39.96], [3.16, 39.92], [3.19, 39.86]],
      [[1.45, 38.92], [1.41, 38.86], [1.22, 38.9], [1.35, 39.08], [1.56, 39.12], [1.61, 39.09], [1.62, 39.04]],
      [[4.29, 39.84], [3.87, 39.96], [3.84, 39.98], [3.85, 40.06], [4.06, 40.08], [4.23, 40.03], [4.32, 39.92]],
      [[1.59, 38.67], [1.41, 38.67], [1.4, 38.71], [1.44, 38.77], [1.5, 38.71], [1.59, 38.7]]],
  },
  Poland: {
    scale: 40,
    outlines: [
      [[23.61, 51.52], [23.68, 51.39], [23.66, 51.31], [23.86, 51.13], [23.99, 50.94], [24.1, 50.87], [24.11,
      50.84], [23.98, 50.79], [24.05, 50.72], [24.09, 50.62], [24.09, 50.53], [23.97, 50.41], [23.71, 50.38],
      [23.04, 49.9], [22.71, 49.61], [22.65, 49.54], [22.73, 49.3], [22.71, 49.17], [22.85, 49.08], [22.81, 49.02],
      [22.02, 49.21], [21.97, 49.3], [21.89, 49.34], [21.64, 49.41], [21.08, 49.42], [21.0, 49.34], [20.87, 49.31],
      [20.62, 49.39], [20.36, 49.39], [20.16, 49.32], [20.06, 49.18], [19.92, 49.22], [19.76, 49.2], [19.79, 49.27],
      [19.77, 49.37], [19.63, 49.41], [19.44, 49.6], [19.25, 49.51], [19.15, 49.4], [18.97, 49.4], [18.94, 49.5],
      [18.83, 49.51], [18.81, 49.61], [18.59, 49.76], [18.56, 49.88], [18.35, 49.93], [18.31, 49.91], [18.03,
      50.04], [17.98, 50.0], [17.83, 49.98], [17.63, 50.12], [17.59, 50.16], [17.71, 50.19], [17.74, 50.23], [17.7,
      50.31], [17.42, 50.25], [17.15, 50.38], [16.88, 50.43], [16.99, 50.24], [16.64, 50.1], [16.33, 50.37], [16.21,
      50.42], [16.36, 50.5], [16.42, 50.57], [16.28, 50.66], [16.01, 50.61], [15.95, 50.67], [15.73, 50.74], [15.35,
      50.81], [15.28, 50.88], [15.26, 50.96], [14.99, 51.01], [14.98, 50.89], [14.81, 50.86], [14.96, 51.1], [15.02,
      51.25], [14.91, 51.46], [14.72, 51.52], [14.72, 51.66], [14.6, 51.83], [14.67, 51.9], [14.75, 52.08], [14.7,
      52.11], [14.68, 52.25], [14.62, 52.28], [14.55, 52.36], [14.62, 52.53], [14.51, 52.65], [14.13, 52.88],
      [14.14, 52.93], [14.37, 53.11], [14.41, 53.2], [14.41, 53.28], [14.26, 53.73], [14.58, 53.64], [14.55, 53.71],
      [14.56, 53.82], [14.21, 53.87], [14.2, 53.92], [14.21, 53.95], [14.38, 53.92], [15.29, 54.14], [16.19, 54.29],
      [16.56, 54.55], [16.89, 54.6], [17.26, 54.73], [18.09, 54.84], [18.32, 54.84], [18.76, 54.68], [18.8, 54.63],
      [18.44, 54.74], [18.67, 54.43], [18.98, 54.35], [19.41, 54.39], [19.6, 54.46], [22.17, 54.36], [22.73, 54.35],
      [22.82, 54.4], [22.89, 54.39], [23.45, 54.14], [23.48, 53.96], [23.6, 53.6], [23.79, 53.27], [23.89, 53.03],
      [23.92, 52.82], [23.9, 52.7], [23.41, 52.52], [23.18, 52.29], [23.6, 52.1], [23.65, 52.04], [23.61, 51.88],
      [23.63, 51.81], [23.54, 51.71], [23.54, 51.62]]],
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
  const { scale, outlines } = COUNTRIES[name];
  const lons = outlines.flat().map((p) => p[0]);
  const lats = outlines.flat().map((p) => p[1]);
  const cos = Math.cos((((Math.min(...lats) + Math.max(...lats)) / 2) * Math.PI) / 180);
  const width = (Math.max(...lons) - Math.min(...lons)) * cos * scale;
  const x0 = left + (PANEL.width - width) / 2;
  const at = ([lon, lat]) => [x0 + (lon - Math.min(...lons)) * cos * scale, PANEL.top + (Math.max(...lats) - lat) * scale];
  const path = (points) => points.map(at).map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return [`<text class="map-label" x="${(left + PANEL.width / 2).toFixed(0)}" y="20">${name}</text>`,
    ...outlines.map((outline) => `<path class="land" d="${path(outline)} Z"/>`),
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
