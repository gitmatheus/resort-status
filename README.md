# ResortStatus app

ResortStatus helps PNW riders answer one question each morning: **which mountain today?** It compares conditions, roads and lift status across resorts, gives a 7-day forecast by elevation, and offers an AI-assisted go/stay suggestion. The app ships for iOS, Android and the web (resortstatus.com) from one Expo codebase.

Status: **discovery and documentation**. There is no app code yet.

## Where things are

| Path | What |
|---|---|
| `docs/superpowers/specs/` | Design spec and decision table (start here) |
| `docs/app/feature-map.md` | Website feature → app screen → release |
| `docs/website/` | Everything known about the current website: stack, resorts, data sources, API, UI, forecast spec, copy, UX debt, risks |
| `docs/website/assets/forecast-heat-reference.json` | Locked forecast heat colors, extracted from the website source |
| `docs/ai/` | AI advisor: current pipeline, target architecture, cost model, eval plan, migration notes |
| `docs/adr/` | Architecture decisions |
| `docs/progress/` | Checkpoints for resuming work |

The backend is the existing server in the `is-stevens-open` repo, which will be extended with `/api/v3`.
