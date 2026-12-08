# Feature map: website → app

Every website capability, where it lives in the app, and when it ships. Releases: **v1** (parity + favorites + push, D6), **v1.1**, **later**, **drop**. Screen names are working names; Impeccable `shape` (Phase C) may change the layout but not the scope. Website details: `docs/website/05-ui-inventory.md`. Endpoint sketch: `docs/website/03-data-model-and-api.md`.

## Screens (proposal)

| Screen | Job | Primary data | `/api/v3` (proposal) |
|---|---|---|---|
| **Home: Today** | Morning-of answer: where to go (D2). All resorts ranked, favorites pinned first. | Per resort: verdict + support text, new snow 24h, road status/chains, lifts or terrain open, freshness | `GET /api/v3/overview?day=today` |
| **Resort detail** | Everything about one mountain | Status, verdict + reasons, snow (recent + depths), weather by elevation, lifts/trails, road + cams, alerts, power, community | `GET /api/v3/resorts/:key` |
| **Forecast** | 7-day by elevation, with the **locked heat colors (D9)** | Elevation forecast periods | `GET /api/v3/resorts/:key/forecast` |
| **Alerts settings** | Opt in to push per resort and type | Subscriptions | `POST/DELETE /api/v3/devices`, `PUT /api/v3/devices/:id/subscriptions` |
| **Settings** | Units, resort order, about, terms, privacy, data sources | Local + config | `GET /api/v3/config` |

"Tomorrow" is a toggle on Home and Resort detail (`?day=tomorrow`), replacing the website's after-close relabeling.

## Capability map

| Website capability | Website location | App location | Release | Notes |
|---|---|---|---|---|
| Resort status (open/closed/season over) | header, body status class | Home row + Detail header | v1 | Season over → a dedicated quiet state, not a full-page photo |
| "Should I go?" verdict + support text | At-a-Glance advisor tile | Home row (verdict + 5–8 words) | v1 | From the bounded-AI pipeline (D8); one source for verdict, reasons and prose |
| Advisor modal (today/tomorrow tabs, reasons, cautions, narrative) | Advisor modal | Detail "Why" section | v1 | Shows reasons rendered from codes + "data checked at" stamp |
| Current weather by elevation | Weather tile + snapshot modal | Detail: Conditions | v1 | Base/Mid/Peak |
| Today's forecast summary | Today's Forecast tile | Detail: Conditions header | v1 | |
| 7-day elevation forecast grid | Forecast modal | **Forecast screen** | v1 | D9 colors locked. Legend, label size, °F bins and the day-boundary blend are open for owner decision |
| Recent snow (3/6/24/72h, depths, source) | Recent Snow tile + modal | Home (24h) + Detail: Snow | v1 | |
| Lift counts + per-lift status | Lifts tile + modal | Home (open/total) + Detail: Lifts | v1 | Behind kill switches for resort feeds (D4) |
| Trails & grooming | Trails modal | Detail: Lifts & Trails | v1 | Mt Baker has no trail data |
| Terrain % | not shown | Home + Detail | v1 | Data exists (`terrainPercent`) but the site never shows it |
| Road / pass conditions (both directions, restrictions) | Travel tile + modal | Home (road chip) + Detail: Getting there | v1 | WSDOT |
| Road alerts | Road modal | Detail: Getting there | v1 | |
| Commute ETA (origin → resort) | Travel tile | Detail: Getting there | v1.1 | Fixed origins today; per-user origin later would need location consent |
| Road cameras | Road cams modal | Detail: Getting there → cams | v1 | Proxied images |
| Mountain webcams | utility row | Detail: Cams | v1 | Provider mix (HLS, Verkada, YouTube): verify embed terms in each store |
| Parking link | utility row | Detail: links | v1 | External link |
| NWS weather alerts | alerts tile | Detail banner + Home badge | v1 | |
| Power outage status | in advisor/status | Detail: Conditions (only when there's an outage) | v1 | Kill switch (PSE endpoint is internal) |
| Reddit community posts | Reddit tile + modal | Detail: Community | v1.1 | Kill switch; check Reddit API terms for app use |
| Resort notices + bell | header bell | Detail banner; Home badge | v1 | Read state on device |
| Manual resort alert / custom general message | config env | Banner | v1 | From `/api/v3/config` |
| Resort switcher | header popover / sheet | Home list (no switcher needed) | v1 | No full page reload |
| °F / °C | settings | Settings | v1 | Also governs forecast labels; heat bins stay Celsius-keyed unless the owner decides otherwise |
| Weather effects overlay (snow/rain animation) | body | drop or later | later | Only if Impeccable `delight` justifies it; respect reduced motion |
| Off-season page | full page | quiet state per resort | v1 | |
| Donation links (PayPal/Venmo) | footer | **web only** until store rules are checked | v1 (web) | Apple restrictions on external donation links: see `docs/website/09-risks-and-security.md` |
| PWA install | manifest + sw | web build | v1 (web) | |
| Google Analytics | gtag | Privacy-respecting analytics: decision pending | later | Needs privacy-label entries in both stores |
| Offline snapshot | IndexedDB 10 min | On-device cache with "last updated" stamp | v1 | |
| Dev scenarios (`?scenario=`, `?devTime=`) | server dev mode | Dev builds only | v1 (dev) | Great for screenshots and tests |

## New in the app

| Capability | Release | Notes |
|---|---|---|
| Favorites + home order | v1 | On device, no account (D6) |
| Push alerts: powder overnight, pass closed/chains, verdict GO for a favorite | v1 | ADR-0004; reuses stored verdicts, no per-user AI (D7) |
| Global "updated at" + pull to refresh | v1 | The website has neither |
| Home-screen widget | later | Owner deferred |
| Avalanche (NWAC) | later | Not implemented on the website; only via an official/permitted feed |
| More resorts (BC, Oregon) | later | `drivebc` / `weather-ca` are scaffolded only |

## Kill-switch behavior (D4)

Every row backed by a non-official source hides cleanly when its switch is off. Switch ids are defined in `docs/website/02-data-sources.md`.
