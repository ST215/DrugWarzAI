<p align="center">
  <a href="https://drugwarz.st215.workers.dev">
    <img src="assets/og-image.jpg" alt="Drug Warz AI" width="720">
  </a>
</p>

<h1 align="center">Drug Warz AI</h1>

<p align="center">
  <strong>Buy Low. Sell High. Survive.</strong><br>
  A modern browser reimagining of the classic <a href="https://drugwarz.st215.workers.dev/history/">Drug Wars</a> game.<br>
  Zero frameworks. Pure JavaScript. No installs.
</p>

<p align="center">
  <a href="https://drugwarz.st215.workers.dev"><img src="https://img.shields.io/badge/Play%20Now-drugwarz.st215.workers.dev-4a9eff?style=for-the-badge" alt="Play Now"></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=fff" alt="TypeScript">
  <img src="https://img.shields.io/badge/CSS3-Custom%20Properties-1572B6?logo=css3&logoColor=fff" alt="CSS3">
  <img src="https://img.shields.io/badge/Astro-v7-BC52EE?logo=astro&logoColor=fff" alt="Astro">
  <img src="https://img.shields.io/badge/anime.js-v4.3-E91E63?logo=data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PGNpcmNsZSBjeD0iMTIiIGN5PSIxMiIgcj0iMTAiIGZpbGw9IiNFOTFFNjMiLz48L3N2Zz4=&logoColor=fff" alt="anime.js">
  <img src="https://img.shields.io/badge/Bun-1.3-f9f1e1?logo=bun&logoColor=14151a" alt="Bun">
  <img src="https://img.shields.io/badge/Playwright-1.58-2EAD33?logo=playwright&logoColor=fff" alt="Playwright">
  <img src="https://img.shields.io/badge/Cloudflare%20Pages-Deployed-F38020?logo=cloudflarepages&logoColor=fff" alt="Cloudflare Pages">
  <img src="https://img.shields.io/badge/GoatCounter-Analytics-9954ed?logo=data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PGNpcmNsZSBjeD0iMTIiIGN5PSIxMiIgcj0iMTAiIGZpbGw9IiM5OTU0ZWQiLz48L3N2Zz4=&logoColor=fff" alt="GoatCounter">
  <img src="https://img.shields.io/github/license/ST215/DrugWarzAI" alt="License">
</p>

---

## About

Drug Warz AI is a free, open-source browser game inspired by the 1984 DOS classic *Drug Wars* by John E. Dell. Trade drugs across 19 cities spanning the US, Latin America, Europe, and Asia. Hire underlings, negotiate with NPC dealers, fight cartels, claim territories, and build your empire — all from your browser with no downloads, accounts, or installs.

The entire game runs client-side with zero backend. Your save data lives in your browser's LocalStorage. The codebase is intentionally minimal: TypeScript modules, one animation library, and pure CSS. The travel map is a real CartoDB Dark Matter cartographic map with hand-mapped city coordinates. 304 automated tests (unit + simulation) keep the game engine stable.

**[Play it live at drugwarz.st215.workers.dev](https://drugwarz.st215.workers.dev)**

---

## Features

| | Feature | Description |
|---|---|---|
| :earth_africa: | **18 Cities** | Trade across NYC, Miami, Medellín, Bangkok, Amsterdam, Lagos, and more |
| :pill: | **12 Drugs** | From weed to fentanyl — each with unique price ranges, purity levels, and risk |
| :chart_with_upwards_trend: | **Bloomberg Market Terminal** | Real-time price tickers, sparkline charts, session high/low, and P&L tracking |
| :test_tube: | **Purity System** | Drug purity varies by city (source vs consumer). Purity directly affects your sell price |
| :handshake: | **NPC Dealers** | 8 named dealers with personalities. Ally, betray, or defeat them for territory control |
| :world_map: | **Territory System** | Defeat dealers in combat to claim cities with permanent 10% buy discounts |
| :moneybag: | **Wealth Events** | "Mo Money Mo Problems" — the richer you get, the more heat you attract |
| :crossed_swords: | **Combat** | Fight police, gangs, cartels, and military. Choose to attack, defend, flee, or bribe |
| :gun: | **Weapons & Armor** | Switchblades to RPGs. Gear up at the shop |
| :house: | **Properties** | Stash houses, trap houses, warehouses, and mansions for storage and passive income |
| :busts_in_silhouette: | **Crew System** | Hire street runners, corner dealers, and lieutenants to sell for you |
| :detective: | **Hunt Mechanic** | Track down plugs who fled with your cash (55% success rate) |
| :bank: | **Banking & Loans** | Deposit cash safely. Borrow from the loan shark — 10% daily interest |
| :bar_chart: | **Stats Tab** | Net worth chart, trading analytics, combat record, and full event log |
| :globe_with_meridians: | **5 Languages** | English, Deutsch, Español, Português, Français |
| :loud_sound: | **Procedural Audio** | Sound effects generated at runtime via Web Audio API — zero audio files |
| :iphone: | **Fully Responsive** | Works on mobile, tablet, and desktop |
| :floppy_disk: | **Persistent Saves** | Auto-save to LocalStorage with high score leaderboard |

---

## Tech Stack

This project is built with an intentionally minimal dependency footprint. No React, no Tailwind, no bundler — just the browser platform, TypeScript, and a handful of dependencies.

### Core

| Technology | Role | Details |
|---|---|---|
| [<img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=fff" alt="TypeScript">](https://www.typescriptlang.org/) | **Game Engine** | Strict-mode TypeScript compiled to ES2024+ modules. All game logic, state management, UI rendering, and event handling. Zero framework overhead. |
| [<img src="https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=fff" alt="CSS3">](https://developer.mozilla.org/en-US/docs/Web/CSS) | **Styling & Theming** | Pure CSS with custom properties for dark theme, flexbox/grid layouts, keyframe animations, and responsive design. No CSS framework. |
| [<img src="https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=fff" alt="HTML5">](https://developer.mozilla.org/en-US/docs/Web/HTML) | **Structure** | Semantic HTML5. The site pages are Astro components; the game page is a plain HTML shell. |

### Runtime Dependencies

| Technology | Role | Details |
|---|---|---|
| [<img src="https://img.shields.io/badge/anime.js_v4-E91E63?logo=data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PGNpcmNsZSBjeD0iMTIiIGN5PSIxMiIgcj0iMTAiIGZpbGw9IiNFOTFFNjMiLz48L3N2Zz4=&logoColor=fff" alt="anime.js">](https://animejs.com/) | **Animations** | Screen transitions, staggered UI entrances, ticker flashes, counter animations, and travel modal effects. The only runtime dependency. |

### Dev Dependencies

| Technology | Role | Details |
|---|---|---|
| [<img src="https://img.shields.io/badge/Astro_v7-BC52EE?logo=astro&logoColor=fff" alt="Astro">](https://astro.build/) | **Static Site Generator** | Builds the home page, history, blog (Markdown/MDX content collections) and the localized pages. The game itself is untouched vanilla TypeScript. |
| [<img src="https://img.shields.io/badge/Bun-f9f1e1?logo=bun&logoColor=14151a" alt="Bun">](https://bun.sh/) | **Runtime & Testing** | Bun-native runtime, package manager, and test runner. 304 unit + simulation tests via `bun:test`. Includes 4-strategy AI simulation harness for balance testing. |
| [<img src="https://img.shields.io/badge/Playwright-2EAD33?logo=playwright&logoColor=fff" alt="Playwright">](https://playwright.dev/) | **E2E & Map Capture** | End-to-end browser testing and automated CartoDB map screenshot generation (`scripts/capture-map.mjs`). |
| [<img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=fff" alt="TypeScript">](https://www.typescriptlang.org/) | **Type Safety** | Strict-mode compilation with full type coverage across game engine, UI, and test suites. |

### Map & Cartography

| Technology | Role | Details |
|---|---|---|
| [<img src="https://img.shields.io/badge/CARTO-2C2D72?logo=data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PGNpcmNsZSBjeD0iMTIiIGN5PSIxMiIgcj0iMTAiIGZpbGw9IiMyQzJENzIiLz48L3N2Zz4=&logoColor=fff" alt="CARTO">](https://carto.com/basemaps/) | **Dark Matter Tiles** | CartoDB Dark Matter (no labels) basemap tiles power the travel animation world map. Dark aesthetic, no text clutter. |
| [<img src="https://img.shields.io/badge/OpenStreetMap-7EBC6F?logo=openstreetmap&logoColor=fff" alt="OpenStreetMap">](https://www.openstreetmap.org/) | **Map Data** | CartoDB tiles are built on OpenStreetMap geographic data. |
| [<img src="https://img.shields.io/badge/Leaflet-199900?logo=leaflet&logoColor=fff" alt="Leaflet">](https://leafletjs.com/) | **Map Rendering** | Used in the `scripts/capture-map.mjs` Playwright pipeline to render tiles at the correct viewport/zoom before screenshot capture. |

### Browser APIs

| API | Role |
|---|---|
| [Canvas API](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API) | Background particle effects (`ParticleBackground` class) |
| [Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API) | Procedurally generated buy/sell/travel/alert sound effects — no audio files |
| [LocalStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage) | Persistent game saves, high scores, and settings |

### Infrastructure & Services

| Service | Role | Details |
|---|---|---|
| [<img src="https://img.shields.io/badge/Cloudflare_Pages-F38020?logo=cloudflarepages&logoColor=fff" alt="Cloudflare Pages">](https://pages.cloudflare.com/) | **Hosting & CDN** | Global edge deployment of the `dist/` build. Cloudflare Web Analytics included. |
| [<img src="https://img.shields.io/badge/GoatCounter-9954ed?logoColor=fff" alt="GoatCounter">](https://www.goatcounter.com/) | **Analytics** | Privacy-friendly, open-source web analytics. No cookies, GDPR-compliant. Powers the "players served" counter on the homepage. |
| [<img src="https://img.shields.io/badge/GitHub-181717?logo=github&logoColor=fff" alt="GitHub">](https://github.com/ST215/DrugWarzAI) | **Source Control** | Repository hosting and collaboration. |

### Templating & i18n

| Technology | Role |
|---|---|
| Custom i18n system | 5 languages (`/de/`, `/es/`, `/pt/`, `/fr/`). Site strings live in `src/i18n/*.json`; the game UI is translated in the browser by `js/i18n.ts`. Non-English text is machine-generated and labeled as such. |

### AI-Assisted Development

| Tool | Role |
|---|---|
| [Claude Code](https://claude.ai/claude-code) | AI pair programmer. Authored game engine, test suites, simulation harness, map capture pipeline, and coordinate picker tool. |

---

## Project Structure

```
DrugWarzAI/
├── js/                        # TypeScript source (compiled to JS)
│   ├── app.ts                 # Main application — routing, event wiring, screen management
│   ├── game.ts                # Game engine — state, buy/sell, travel, combat, plugs, events
│   ├── ui.ts                  # UI rendering — all screens, tabs, overlays, and charts
│   ├── data.ts                # Game data — drugs, locations, weapons, dealers, events, coords
│   ├── types.ts               # TypeScript type definitions
│   ├── animations.ts          # anime.js integration, procedural audio
│   ├── i18n.ts                # In-browser UI translation (+ i18n-de/es/pt/fr.ts)
│   ├── storylets.ts           # Story events (scenes, choices, follow-ups)
│   ├── arcs.ts                # Storylines: chapters about recurring characters, with endings
│   ├── story-kit.ts           # Shapes and helpers shared by storylets and arcs
│   ├── paint.ts               # Drawing kit: skylines, rain, neon, silhouettes, cars, water
│   ├── scenes.ts              # The pictures: story scenes, city skylines, title backdrop
│   ├── fx.ts                  # Cash bursts, confetti, fight tracers and sparks
│   ├── icons.ts               # Inline SVG icon set
│   └── __tests__/             # Test suites (bun:test)
│       ├── game-*.test.ts     # Unit tests (combat, trading, travel, finance, events, etc.)
│       ├── ui-rendering.test.ts
│       ├── helpers/
│       │   └── state-factory.ts
│       └── simulation/        # AI simulation harness
│           ├── simulator.ts   # 4 AI strategies, game runner, aggregation
│           ├── simulate.test.ts # Balance assertion tests (200 games × 4 strategies)
│           └── seeded-random.ts # Mulberry32 deterministic PRNG
├── tools/
│   ├── sim.ts                 # Headless balance simulator (bots play the real engine)
│   ├── screenshots.ts         # Playwright: captures game screenshots for the site and blog
│   └── vendor.ts              # Copies browser libraries (anime.js) into public/vendor
├── scripts/                   # Map tooling
│   ├── capture-map.mjs        # Playwright: renders CartoDB tiles → screenshots world map
│   └── map-coords.html        # Interactive coordinate picker (open in browser, click cities)
├── src/                       # Astro site (everything around the game)
│   ├── pages/                 # Routes: /, /[lang]/, /history/, /blog/, /game/
│   ├── components/            # Home, header/footer, GameShell, Figure, Callout…
│   ├── layouts/               # BaseLayout, PostLayout
│   ├── content/blog/          # Blog posts (.md/.mdx) and their images
│   ├── content/history/       # The history article, one file per language
│   ├── i18n/                  # Site strings (en, de, es, pt, fr)
│   ├── assets/shots/          # Homepage screenshots (optimized at build)
│   └── styles/site.css        # Site styles
├── public/                    # Served as-is
│   ├── css/main.css           # Game styles + fonts
│   ├── assets/                # Map, icons, social image
│   ├── js/                    # Compiled game (tsc output, not committed)
│   └── vendor/                # anime.js bundle (copied at build, not committed)
├── e2e/                       # Playwright end-to-end tests (game + site)
├── astro.config.mjs           # Astro configuration
├── tsconfig.json              # TypeScript config (strict mode)
├── tsconfig.build.json        # Compiles js/*.ts → public/js
├── bunfig.toml                # Bun test runner config
├── playwright.config.ts       # Playwright config
├── package.json
└── dist/                      # Build output (deploy target)
```

---

## Run Locally

```bash
# Clone
git clone https://github.com/ST215/DrugWarzAI.git
cd DrugWarzAI

# Install dependencies
bun install

# Development server with hot reload (TypeScript watch + Astro)
bun run dev

# Production build
bun run build

# Run tests (450+ unit and simulation tests)
bun test

# Browser tests (game + website)
bun run test:e2e

# Fresh screenshots for the homepage and blog (with `bun run dev` running)
bun run screenshots

# Build and deploy to Cloudflare Pages
bun run deploy

# Type check
bun run typecheck

# Regenerate world map from CartoDB tiles
bun scripts/capture-map.mjs
```

The dev server runs at `http://localhost:8080` (and on your local network, for testing on a phone). The production build outputs to `dist/`.

### Map Coordinate Workflow

The travel animation map uses a real CartoDB Dark Matter screenshot with hand-mapped city coordinates:

1. `scripts/capture-map.mjs` uses Playwright to render Leaflet + CartoDB tiles and screenshot the map
2. `scripts/map-coords.html` is an interactive tool — open in a browser, click each city on the map to record its percentage coordinates
3. Coordinates are pasted into `LOCATION_COORDS` in `js/data.ts`

---

## Game Modes

- **Classic** — 30 days to make your fortune. Pay off your $5,500 debt, stack cash, and survive.
- **Endless** — No time limit. Build your empire and climb the high score leaderboard.

---

## Acknowledgments

This project stands on the shoulders of incredible open-source work:

### The Original
- **[Drug Wars (1984)](https://en.wikipedia.org/wiki/Drug_Wars_(video_game))** by John E. Dell — the DOS classic that started it all

### Runtime
- **[anime.js](https://animejs.com/)** by [Julian Garnier](https://github.com/juliangarnier) — lightweight and powerful animation engine

### Cartography & Map Data
- **[OpenStreetMap](https://www.openstreetmap.org/)** — the free, open geographic database powering the world map. Map data &copy; OpenStreetMap contributors
- **[CARTO](https://carto.com/)** — CartoDB Dark Matter basemap tiles (dark, label-free) used for the travel animation map
- **[Leaflet](https://leafletjs.com/)** by [Volodymyr Agafonkin](https://github.com/mourner) — open-source interactive map library used in the map capture pipeline

### Build & Test
- **[TypeScript](https://www.typescriptlang.org/)** by Microsoft — strict-mode type safety across the entire codebase
- **[Bun](https://bun.sh/)** — all-in-one runtime, package manager, and test runner powering 304 unit and simulation tests
- **[Playwright](https://playwright.dev/)** by Microsoft — browser automation for E2E tests and automated map screenshot capture
- **[Astro](https://astro.build/)** — the static site generator behind the home page, history and blog
- **[Nunjucks](https://mozilla.github.io/nunjucks/)** by Mozilla — powerful templating for JavaScript

### Infrastructure
- **[Cloudflare Pages](https://pages.cloudflare.com/)** — fast, free global edge hosting
- **[GoatCounter](https://www.goatcounter.com/)** by [Martin Tournoij](https://github.com/arp242) — open-source, privacy-friendly analytics

### AI & Tooling
- **[Claude Code](https://claude.ai/claude-code)** by [Anthropic](https://www.anthropic.com/) — AI pair programmer that co-authored the game engine, test suites, simulation harness, and map tooling
- **[Shields.io](https://shields.io/)** — badges for open-source projects

---

## License

ISC

---

<p align="center">
  <a href="https://drugwarz.st215.workers.dev">
    <img src="https://img.shields.io/badge/Play%20Drug%20Warz-4a9eff?style=for-the-badge&logo=data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHRleHQgeT0iMTgiIGZvbnQtc2l6ZT0iMTgiPvCfjrI8L3RleHQ+PC9zdmc+&logoColor=fff" alt="Play Drug Warz">
  </a>
</p>
