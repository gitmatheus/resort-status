# 00 - Website overview (resortstatus.com, repo `is-stevens-open`)

Purpose: describe the existing website and server that the new Expo app will consume and later replace. Read this first, then 01 (resorts), 02 (sources), 03 (API), 09 (risks).
All paths are relative to the source repo `is-stevens-open`. That repo is read-only reference. Facts were checked against source on 2026-12-08 (HEAD `678dc0f`, branch `main`).

## What the product is

- A single Express server with a vanilla-JS page. It answers "is resort X open and is it worth going" for 5 Washington ski resorts. The resorts are in `ALL_RESORT_KEYS`: `stevens-pass`, `crystal-mountain`, `summit-snoqualmie`, `white-pass`, `mt-baker` (`src/core/resorts/types/index.ts:14-19`).
- **Canonical domain:** `resortstatus.com`, with alias `www.resortstatus.com` (`src/core/config.ts:156-157`). The legacy per-resort domains (stevenspass.info, crystalmountain.info) redirect there via DNS (`src/middleware/resort-domain-redirect.ts:1-13`, which is now a pass-through).
- **Heroku app:** still named `is-stevens-pass-open` (`design/refactors/mobile-app/context/production-deploy-runbook.md:7`).
- **The page shows:**
  - status hero (road + resort)
  - lifts and terrain
  - weather station
  - 7-day elevation forecast
  - recent snow
  - NWS alerts
  - WSDOT road alerts and road cameras
  - resort webcams
  - commute ETA
  - power outages
  - Reddit reports
  - rule-based "advisor" for today and tomorrow, with an optional Claude narrative layer
- **Product decisions already made for the app** (not re-decided here): public app on both stores; home is a morning-of cross-resort comparison; the backend extends this server with `/api/v3`; same data sources plus server-side kill switches; the web build later replaces this site; v1 adds on-device favorites and push alerts (Heroku Postgres token store, Expo push).

## Stack

| Item | Value | Evidence |
|---|---|---|
| Runtime | Node **24.x**, npm 11.x (`engines`). `.nvmrc` says **18**, which is stale and should be fixed or ignored. | `package.json` engines; `.nvmrc` |
| Language | TypeScript to CommonJS, ES2020, `src` to `dist` | `tsconfig.json` (`outDir ./dist`, `rootDir ./src`) |
| Server | Express 4, helmet 8, compression, express-rate-limit 7 | `package.json` dependencies; `src/core/server.ts:21-26` |
| Other runtime deps | `@anthropic-ai/sdk` (advisor narrative), `geotiff` (NOHRSC raster), `node-fetch` (declared but **not imported**; code uses Node global `fetch`) | `package.json`; grep finds no `node-fetch` import in `src` |
| Frontend | Vanilla JS `public/app.js` (1957 lines) + `public/header-actions.js`, plus a browser bundle `public/ui-helper.js` built from compiled `dist/helpers/*` by `scripts/build-ui-helper-browser.js` | `scripts/build-ui-helper-browser.js:13-39` |
| CSS | Sass `src/styles/main.scss` to `public/styles.css` | `package.json` `build:css` |
| DB | None. All state is in process memory. | see Caching |
| Tests | Custom runner `ts-node scripts/run-tests.ts` over `tests/*.test.ts` | `package.json` `test`; `scripts/run-tests.ts:11+` |

## Build and deploy

| Step | Detail |
|---|---|
| Procfile | `web: npm start`, which runs `node dist/core/server.js` (`Procfile`; `package.json` `start`) |
| Heroku build | `heroku-postbuild` runs `npm run build`, which is `build:light` (sass + `tsc` + ui-helper bundle) and then `npm run test`. **A failing test fails the deploy.** |
| Deploy command | `npm run deploy` runs `git push --force-with-lease heroku HEAD:main` (`package.json`) |
| Dev | `npm run dev` (sass watch + `ts-node-dev src/core/server.ts`) |
| Ignored build output | `dist/`, `public/styles.css`, `public/ui-helper.js` (`.gitignore`) |
| dotenv | Loaded only if installed; it is a devDependency, so it is absent on Heroku (`src/core/server.ts:13-19`) |
| Prod detection | `NODE_ENV === "production"`. Anything else enables dev scenarios and `?devTime`, and exposes error messages in 500s (`src/core/server.ts:145-155, 658-666`) |

## Repo map

| Path | Content |
|---|---|
| `src/core/` | Server entry (`server.ts`), config getters (`config.ts`), in-memory cache (`cache.ts`), status orchestration (`status-service.ts`), status resolver (`resolver.ts`), commute (`commute.ts`), dev scenarios, host policy, shared types (`types.ts`) |
| `src/core/resorts/` | Resort registries and contracts: `types/`, `config/`, `context/` (request to resort resolution), `scheduling/`, `cameras/`, `road/`, `road-cameras/`, `reddit/`, `snowfall/`, `weather/`, `forecast/`, `style/`, `ui/`, `providers/types.ts` |
| `src/core/road-alerts/` | WSDOT alert normalizer, corridor matcher, deduper, assessor |
| `src/core/domains/main/` | resortstatus.com PWA config and icons |
| `src/resorts/<resort>/` | Per-resort config, providers, assets, theme (see 01-resorts) |
| `src/fetchers/` | Upstream clients: `resort/` (router), `road/` (WSDOT conditions, cameras, Brownrice), `road-alerts/`, `forecast/` (NOAA, NWS alerts, Open-Meteo, OpenSnow), `snowfall/` (NOHRSC, WRH/Synoptic, SNOTEL, snow report router), `infrastructure/power/` (Chelan PUD, PSE), `community/reddit/` |
| `src/services/` | Domain services: `ai-summary/` (Claude layer + sanitizer), `alerts/`, `elevation-forecast/`, `resort-operations/`, `road/`, `snowfall/`, `weather/`, `shared/` |
| `src/advisor/` | Rule-based GO/STAY advisor engine |
| `src/routes/` | Route modules: status, advice, commute, road cameras, refresh, cache status, Reddit OAuth |
| `src/middleware/` | Shared-secret middleware; domain redirect (no-op) |
| `src/scheduling/` | Background scheduler and operating windows |
| `src/helpers/` | Mostly **browser** UI code (tiles, notices, cameras, formatting), compiled into `public/ui-helper.js`; plus `time.ts` and `timezone.ts` |
| `src/styles/` | Sass partials |
| `src/fixtures/dev-scenarios/` | JSON fixtures for `?scenario=` |
| `public/` | `index.html`, `app.js`, `header-actions.js`, `sw.js`, `terms.html`, `robots.txt`, `assets/` (lift icons, ResortStatus logos) |
| `scripts/` | Test runner, ui-helper bundler, env switcher, status snapshot script |
| `tests/` | Unit and integration tests and HTML/JSON fixtures |
| `docs/` | Older human docs. Partly stale (see Junk). |
| `design/` | Specs, audits, onboarding plans. Listed in `.gitignore` but 45 files are tracked. |
| `.claude/`, `.cursor/`, `.vscode/` | Agent and IDE config. `.claude/settings.local.json` is **tracked** (see 09). |

## Request to resort resolution

Function: `resolveResortContextForRequest` (`src/core/resorts/context/resort-context-resolver.ts:190-264`). The first match wins:

| Order | Source | Rule | Line |
|---|---|---|---|
| 1 | `?resortKey=` query, then `x-resort-key` header | Lower-cased. Must be in `ALL_RESORT_KEYS` (else 400 `invalid_resort_key`) and in `ALLOWED_RESORT_KEYS` (else 400 `resort_not_allowed`). | :120-126, 198-222 |
| 2 | Host header mapped via `RESORT_DOMAIN_MAP` (JSON or `host=key` CSV) | Must be allowed | :68-118, 224-244 |
| 3 | `resortKey` cookie, set by the resort picker for 1 year (`public/header-actions.js:260`) | Silently ignored if invalid | :128-134, 246-258 |
| 4 | none | 422 `missing_resort_key` with `allowedResortKeys` + hints | :136-151, 260-263 |

- **Allowed set:** `ALLOWED_RESORT_KEYS` is a CSV. If it is empty or has no valid keys, all resorts are allowed (:54-66).
- **"Active" resort:** the first allowed key. It drives legacy `/api/*` routes and the scheduler clock (`src/core/server.ts:77`; `src/scheduling/background-scheduler.ts:85`).
- **`GET /` with no resolution:** dev mode redirects to `?resortKey=<first>`; production silently uses the active resort (`src/core/server.ts:470-480`).

## Scheduling loop (summary; details in 02)

- **Unified loop:** `src/scheduling/background-scheduler.ts:174-188`, slots computed by `getNextRefreshInfo` (`src/scheduling/operating-windows.ts:346-408`).
  - Active window 03:00-23:30 local, every 20 min; 5 min during the 08:00-10:00 peak. Quiet hours: one refresh at 00:05 local (status and recent snow, rules only: no decider, AI summary, commute or camera probe), so the cards of the new day show until 03:00.
  - **The clock uses only the first allowed resort's schedule.** Per-resort peak windows (White Pass 07:30, Mt Baker 07:00) do not change server timing.
- **Per-resort cycle, run in parallel across allowed resorts** (`background-scheduler.ts:106-165`), in this order:
  1. `getStatus(force)`
  2. recent snow intervals
  3. advisor (and the AI layer)
  4. commute
  5. road-camera health
- **Fixed jobs:** NWS points every 6 d, NWS stations every 11 h, WSDOT camera metadata every 24 h, NOHRSC daily at 03:00 PT (`background-scheduler.ts:198-329`).
- **Startup:** the initial refresh runs after `INITIAL_REFRESH_DELAY_MS` (5 s) (`background-scheduler.ts:343-412`; `config.ts:1005-1006`).
- **`SEASON_OVER` resorts:** skipped everywhere (`background-scheduler.ts:75-82, 107-111`).

## Caching

**Server** (`src/core/cache.ts`; full detail in 02):

| Layer | Behavior |
|---|---|
| Core maps | Per-resort `Map`s for road, resort, full status, road alerts and power (`cache.ts:31-36`) |
| TTL | Every TTL getter returns `getCacheTTL()`: 5 min peak / 20 min active / 12 h quiet (`cache.ts:55-78`; `operating-windows.ts:277-289`). Power has a fixed 5 min. |
| Expiry | An expired entry is deleted on read; the core layer has no stale-serve (per subagent read of `cache.ts:165-190`). |
| Fetcher caches | Each fetcher module keeps its own stale fallback (see 02). |
| Lifetime | Process memory only. A restart or deploy empties every cache, and the first requests after boot can see an empty or `UNKNOWN` state until the initial refresh completes. |
| Multi-resort keying | A missing resort key throws in multi-resort mode (`cache.ts:101-112`). |

**Client:**

| Store | Key / name | Purpose | Evidence |
|---|---|---|---|
| IndexedDB | DB `resortStatusClientCache` v1, store `resortSnapshots`, key `resort-status:<resortKey>` | Read-through snapshot of a full resort page, TTL 10 min, schema version 1 | `src/helpers/ui-cache/resort-snapshot-cache.ts:10-21` |
| localStorage | `unitPreference` (imperial/metric; the URL param wins) | Unit toggle | `src/helpers/unit-preference.ts:9-51` |
| localStorage | `devResortKey` | Dev resort picker sync | `public/header-actions.js:261-263` |
| sessionStorage | Notice read-state hashes per resort | Bell "read" state | `src/helpers/ui-notices/notice-read-cache.ts:6-20`; `src/helpers/ui-cache/session-store.ts` |
| Cookie | `resortKey`, 1 year, SameSite=Lax | Resort selection | `public/header-actions.js:260` |
| Cookie | `reddit_oauth_state` (httpOnly, 10 min) | OAuth CSRF state (admin flow) | `src/routes/redditAuthRoute.ts:19-20, 163-170` |

## PWA

- **Manifest:** generated dynamically at `GET /manifest.webmanifest`, standalone, from `resortStatusWebAppConfig` (`src/core/server.ts:356-372`; `src/core/domains/main/config.ts`).
- **Service worker** `public/sw.js`:
  - cache `resort-info-v8` (:14)
  - network-only for `/api/*` and HTML (:76-123)
  - cache-first for immutable assets (:125-150)
  - served `no-store` (`server.ts:435-440`)
- **Asset routes:**
  - `GET /assets/domain/*`: resortstatus.com icons (`server.ts:375-389`)
  - `GET /assets/*`: resolves the resort from `?resortKey`, then context, then the active resort, and serves from `src/resorts/<dir>/assets` (`server.ts:392-426`). The directory map is hardcoded in `RESORT_WEB_APP_DIRS`.
- **HTML injection:** `GET /` patches `<title>`, OG/Twitter meta, favicon and `data-resort-key`, and injects `window.*` config (see 03).

## Analytics

- **Google Analytics 4:** `gtag.js` is loaded unconditionally in `public/index.html:5-17`, with no consent banner. CSP allows googletagmanager and google-analytics (`src/core/server.ts:242-252`).
- No other analytics or error reporting (no Sentry etc.) was found.

## Junk and stale files

| Item | State | Action for the new repo |
|---|---|---|
| `.sfdx/` | Salesforce tooling cache, untracked (`.gitignore` `.sfdx/*`) | Ignore |
| `FORDELETE` | Tracked. Contains a Codespaces URL and a curl line. | Do not copy |
| `.nvmrc` = 18 | Conflicts with `engines` 24.x | Use 24 |
| `README.md` | Still "Is Stevens Pass Open?", live site stevenspass.info, advisor GO/MAYBE/NO_GO (the real enum is GO..STAY, see 03) | Do not trust |
| `docs/architecture/data-sources.md` | 17 of 36 `src/` paths it cites no longer exist | Use 02-data-sources instead |
| `docs/architecture/overview.md` | 9/19 cited paths missing | Stale |
| `docs/development/code-structure.md` | 9/12 cited paths missing | Stale |
| `docs/security-endpoints.md`, `docs/features/webcams.md`, `docs/development/testing.md` | Cite missing paths | Stale |
| `design/modularity/resort-onboarding-playbook.md` | 5/34 paths missing; it cites `src/core/resorts/types.ts`, but the file is `types/index.ts` | Use with care |
| `design/refactors/mobile-app/context/multi-resort-migration-audit-temp.md` | Mixed: "Evidence" line numbers predate the refactor (e.g. `server.ts:96`), but the security findings are still useful | Cite cautiously |
| `src/core/types.ts:2` header | "Stevens Pass status system" | Cosmetic |
| `node-fetch` dependency | Unused | Drop |
| Dead config getters | `WSDOT_DAY/NIGHT_CACHE_TTL_MS`, `STEVENS_PASS_*_CACHE_TTL_MS`, `WSDOT_CAMERAS_HEALTH_INTERVAL_MS`, `NOHRSC_STALE_HOURS` (per subagent audit; see 02) | Do not port |
| `ResortElevations.altitude*Ft` | Holds **meters** (e.g. Stevens `lowMeters` 1232 is assigned to `altitudeLowFt`) (`src/resorts/stevens/config/resort-config.ts:15-23, 48-50`) | Rename in v3 |

## Carry into the app

- **Preserve:**
  - resort keys exactly as they are (`stevens-pass` etc.)
  - the resolution precedence (explicit key first) and the `x-resort-key` header
  - the America/Los_Angeles scheduling semantics
  - the 5/20/720-minute freshness tiers
- **v3 must expose resort config as JSON** instead of `window.*` injection. The app cannot read HTML-injected globals.
- **Persist hot caches** (Postgres or Redis) so a dyno restart does not blank the home comparison screen. Restarts already happen on every deploy and on every Heroku config-var change.
- **Fix the runtime pin:** Node 24 everywhere; drop the stale `.nvmrc` and the unused `node-fetch`.
- **Do not port** the `window.*` injection, the IndexedDB snapshot cache, or the service worker. Expo has its own cache layer. Keep the snapshot TTL idea (10 min) for offline-first home.
- **Replace GA** with a consented, store-compliant analytics choice, or remove it.
- **Fix server timing:** if earlier windows (Baker 07:00, White Pass 07:30) matter, the scheduler must schedule per resort.
