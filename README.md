# gpxcam-website

The website of [gpxcam](https://github.com/TomaszBojanowski/gpxcam-t1000e), firmware for the SenseCAP T1000-E
that gives a Panasonic LUMIX camera the position from the card's GPS: https://gpxcam.bojanowski.me

Plain HTML and CSS in `site/`, with one handwriting font of its own. The only scripts are a cookie-free visit counter
on my own server (licznik.bojanowski.me); nothing else is loaded from other sites.
Light and dark follow the system. `/card/` sends visitors on to the card page, which stays at
https://tomaszbojanowski.github.io/gpxcam-t1000e/.

## Tests

```
npm install
npm test
```

The tests open the site in Chromium (the system's; `CHROMIUM=/path` to choose one) and need a checkout of
gpxcam-t1000e next to this one (or `GPXCAM_DIR=/path`): the camera table and the list of what the card does must be
those of its README.md, and the colours those of its card page. `npm run screenshots -- <folder>` saves whole-page
screenshots for review. `npm run live` checks the published site and every link to another site; GitHub runs it
once a week.

After a change to the gallery, `node tools/map.mjs` redraws the map "Where they were taken" from it (a dot at
the centre of each region the prints name); the tests say when the page's map is out of date. After a change to the
top of the page, `npm run previews` makes its previews again (Chromium and ImageMagick).

## License

The code and the text: GNU GPL v3.0, see [LICENSE](LICENSE); so are the drawings of the paper's grain
(`site/images/grain-*.svg`) and the screenshots of the desktop app (`site/images/app-state-*.webp`).
The photos (`site/images/misia-*`, `site/images/zaragoza-*`, `site/images/bardenas-*`, `site/images/basque-*`,
`site/images/javier-*`, `site/images/sos-*`, `site/images/card-camera-*`, `site/images/carry-*`) and the previews of
the site made from them (`site/preview/*`: for gpxcam-t1000e's README and for shared links) © Tomasz Bojanowski, all
rights reserved; they are not covered by the GPL.
The icons of my other apps (`site/apps/*`): Harvest and Beam CC BY-SA 4.0, the others GNU GPL v3.0 or later.
The outlines on the map: Natural Earth, admin-0 countries 1:50m (public domain, https://www.naturalearthdata.com),
simplified in `tools/map.mjs`.
The font Caveat (`site/fonts/caveat.woff2`, cut to the characters the site uses): SIL Open Font License 1.1, see
[site/fonts/OFL.txt](site/fonts/OFL.txt).
