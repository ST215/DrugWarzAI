#!/usr/bin/env node
/**
 * Generates a CartoDB Dark Matter world map screenshot and computes
 * Web Mercator percentage coordinates for all game cities.
 *
 * Usage: node scripts/capture-map.mjs
 * Output: assets/map-world.webp + LOCATION_COORDS block printed to stdout
 */

import { chromium } from 'playwright';
import { writeFileSync, unlinkSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

// ---- Real-world city coordinates (lat, lng) ----
const CITIES = {
  miami:     { lat: 25.76,  lng: -80.19  },
  nyc:       { lat: 40.71,  lng: -74.01  },
  la:        { lat: 34.05,  lng: -118.24 },
  chicago:   { lat: 41.88,  lng: -87.63  },
  detroit:   { lat: 42.33,  lng: -83.05  },
  atlanta:   { lat: 33.75,  lng: -84.39  },
  houston:   { lat: 29.76,  lng: -95.37  },
  portland:  { lat: 45.52,  lng: -122.68 },
  medellin:  { lat: 6.25,   lng: -75.56  },
  bogota:    { lat: 4.71,   lng: -74.07  },
  caracas:   { lat: 10.48,  lng: -66.90  },
  tijuana:   { lat: 32.51,  lng: -117.04 },
  sinaloa:   { lat: 24.81,  lng: -107.39 },
  kabul:     { lat: 34.53,  lng: 69.17   },
  kandahar:  { lat: 31.63,  lng: 65.71   },
  bangkok:   { lat: 13.76,  lng: 100.50  },
  amsterdam: { lat: 52.37,  lng: 4.90    },
  marseille: { lat: 43.30,  lng: 5.37    },
  lagos:     { lat: 6.52,   lng: 3.38    },
};

// ---- Web Mercator projection helpers ----

/** Convert latitude to Mercator Y (normalized 0-1, 0=north pole area, 1=south pole area) */
function latToMercatorY(lat) {
  const latRad = (lat * Math.PI) / 180;
  const mercN = Math.log(Math.tan(Math.PI / 4 + latRad / 2));
  return (1 - mercN / Math.PI) / 2;
}

/** Convert longitude to X (normalized 0-1, linear) */
function lngToX(lng) {
  return (lng + 180) / 360;
}

/** Convert a city's lat/lng to percentage position within the rendered map bounds */
function cityToPercent(lat, lng, bounds) {
  const xMin = lngToX(bounds.west);
  const xMax = lngToX(bounds.east);
  const yMin = latToMercatorY(bounds.north); // north = smaller Y in Mercator
  const yMax = latToMercatorY(bounds.south); // south = larger Y in Mercator

  const x = ((lngToX(lng) - xMin) / (xMax - xMin)) * 100;
  const y = ((latToMercatorY(lat) - yMin) / (yMax - yMin)) * 100;

  return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
}

// ---- Capture dimensions ----
const MAP_WIDTH = 1600;
const MAP_HEIGHT = 600;

// ---- Compute bounding box with padding ----
const allLats = Object.values(CITIES).map(c => c.lat);
const allLngs = Object.values(CITIES).map(c => c.lng);
const PAD = 5; // degrees of padding around extreme cities

const sw = [Math.min(...allLats) - PAD, Math.min(...allLngs) - PAD];
const ne = [Math.max(...allLats) + PAD, Math.max(...allLngs) + PAD];

// ---- HTML template with Leaflet + CartoDB Dark Matter tiles ----
const html = `<!DOCTYPE html>
<html><head>
<meta charset="utf-8">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"><\/script>
<style>
  * { margin: 0; padding: 0; }
  #map { width: ${MAP_WIDTH}px; height: ${MAP_HEIGHT}px; }
  .leaflet-control-attribution,
  .leaflet-control-zoom { display: none !important; }
</style>
</head><body>
<div id="map"></div>
<script>
  const map = L.map('map', {
    zoomControl: false,
    attributionControl: false,
    fadeAnimation: false,
  });

  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png', {
    maxZoom: 19,
    subdomains: 'abcd',
  }).addTo(map);

  map.fitBounds(${JSON.stringify([sw, ne])});

  window.__mapReady = false;
  map.whenReady(() => {
    // Wait for tiles to finish loading
    setTimeout(() => {
      const b = map.getBounds();
      window.__renderedBounds = {
        north: b.getNorth(),
        south: b.getSouth(),
        east: b.getEast(),
        west: b.getWest(),
      };
      window.__mapReady = true;
    }, 4000);
  });
<\/script>
</body></html>`;

// ---- Main ----
async function main() {
  console.log('Launching browser...');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setViewportSize({ width: MAP_WIDTH, height: MAP_HEIGHT });

  console.log('Loading Leaflet map with CartoDB Dark Matter tiles...');
  await page.setContent(html, { waitUntil: 'networkidle' });

  console.log('Waiting for tiles to render...');
  await page.waitForFunction(() => window.__mapReady === true, { timeout: 30000 });

  const renderedBounds = await page.evaluate(() => window.__renderedBounds);
  console.log('Rendered bounds:', renderedBounds);

  console.log('Taking screenshot...');
  const mapEl = page.locator('#map');
  const pngBuffer = await mapEl.screenshot({ type: 'png' });

  const tmpPng = join(ROOT, 'public', 'assets', 'map-world-tmp.png');
  const finalWebp = join(ROOT, 'public', 'assets', 'map-world.webp');
  writeFileSync(tmpPng, pngBuffer);

  console.log('Converting to WebP...');
  execSync(`cwebp -q 85 "${tmpPng}" -o "${finalWebp}"`);
  unlinkSync(tmpPng);
  console.log(`Wrote ${finalWebp}`);

  await browser.close();

  // ---- Compute and print coordinates ----
  const groups = {
    '// USA': ['miami', 'nyc', 'la', 'chicago', 'detroit', 'atlanta', 'houston', 'portland'],
    '// Latin America': ['medellin', 'bogota', 'caracas', 'tijuana', 'sinaloa'],
    '// Middle East / Asia': ['kabul', 'kandahar', 'bangkok'],
    '// Europe': ['amsterdam', 'marseille'],
    '// Africa': ['lagos'],
  };

  console.log('\n// ---- Copy-paste into js/data.ts (replace LOCATION_COORDS) ----');
  console.log('export const LOCATION_COORDS: Record<string, { x: number; y: number }> = {');
  for (const [comment, ids] of Object.entries(groups)) {
    console.log(`  ${comment}`);
    for (const id of ids) {
      const c = cityToPercent(CITIES[id].lat, CITIES[id].lng, renderedBounds);
      console.log(`  ${(id + ':').padEnd(12)}{ x: ${c.x}, y: ${c.y} },`);
    }
  }
  console.log('};');
}

main().catch(err => {
  console.error('Failed:', err);
  process.exit(1);
});
