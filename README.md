# Drug Warz

A modern browser-based reimagining of the classic Drug Wars game. Built with zero frameworks — just vanilla JavaScript, anime.js for animations, and pure CSS.

## Play

Open `index.html` in a browser via a local server:

```bash
npx serve .
```

Then visit `http://localhost:3000`.

## Game Modes

- **Classic** — 30 days to make your fortune. Pay off your debt, stack cash, and survive.
- **Endless** — No time limit. Build your empire and climb the leaderboard.

## Features

- **19 locations** across the US, Latin America, Europe, the Middle East, and Southeast Asia
- **12 drugs** from weed to fentanyl, each with unique price ranges and risk levels
- **Combat system** — encounters with police, gangs, cartels, and military. Fight, run, or bribe.
- **Weapons** — from switchblades to RPGs
- **Properties** — buy stash houses, trap houses, warehouses, and mansions for storage and passive income
- **Plug system** — hire underlings to sell drugs for you. They earn cash but might get busted or run off.
- **Federal heat** — moving fentanyl builds heat. Outside the US, this triggers military strikes.
- **Loan shark** — 10% daily interest. Pay it off or get beaten.
- **Bank** — stash your cash safely
- **Persistent saves** and high scores via LocalStorage
- **Responsive** — works on all viewports from mobile to ultrawide
- **Sound effects** — procedurally generated via Web Audio API

## Tech Stack

| Tech | Usage |
|------|-------|
| Vanilla JavaScript (ES Modules) | Game engine, UI rendering, state management |
| anime.js v4 | Screen transitions, UI animations, effects |
| CSS3 Custom Properties | Theming, responsive layout, animations |
| Canvas API | Background particle effects |
| Web Audio API | Procedural sound effects (no audio files) |
| LocalStorage API | Save games and high scores |

## Project Structure

```
├── index.html          # Entry point
├── css/
│   └── main.css        # All styles
├── js/
│   ├── app.js          # Main application, routing, event wiring
│   ├── game.js         # Game engine (state, buy/sell, travel, combat, plugs)
│   ├── ui.js           # UI rendering (all screens and components)
│   ├── data.js         # Game data (drugs, locations, weapons, properties, etc.)
│   └── animations.js   # anime.js integration, particles, sound effects
├── package.json
└── README.md
```

## License

MIT

## Contributing

Open source. PRs welcome.
