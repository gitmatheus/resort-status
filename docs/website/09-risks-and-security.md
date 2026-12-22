# 09 - Risks: legal, security, privacy, operational

Purpose: what could get the app pulled, the server abused, or the owner exposed, with evidence. It ends with an owner action list.
This is not legal advice. Store-policy items are marked "verify against current guidelines". Paths are relative to `is-stevens-open`. No credential values appear here, only file paths, commit hashes and env var names.

## Legal

### What the site's terms claim (`public/terms.html`, "Last updated: March 2026", :56)

| Claim | Line | Reality |
|---|---|---|
| "independently operated and is not affiliated with any resort, government agency..." | :65 | Accurate. Keep it in the app (store listing + about screen). |
| "All data is sourced from official public sources including state transportation agencies, the National Weather Service, and official resort reports" | :73 | **Inaccurate.** It also uses Reddit, OpenSnow-branded data via Vail's cache with a spoofed Origin, an undocumented PSE endpoint, Synoptic data via a token scraped from weather.gov, and HTML scraping (see 02). Rewrite before the store launch. |
| Prohibits "automated scraping", bots, and training AI on the site's data | :96-111 | The site itself scrapes and uses tokens it was not issued. This is an inconsistency a complainant could cite. |
| "APIs ... are internal and not intended for third-party consumption" | :119 | The app becomes a first-party consumer. Fine, but v3 should still not be marketed as public. |

The terms have no privacy section, although GA is loaded. See Privacy.

### Per-source legal exposure (from 02)

| Tier | Sources | Main risk | Mitigation |
|---|---|---|---|
| Risky | `src.vail-terrain`, `src.opensnow` (spoofed `Origin: https://www.stevenspass.com`, `src/resorts/stevens/providers/resort-status.ts:184-185`; `src/fetchers/forecast/opensnow/snow-forecast.ts:179-180`) | Vail or OpenSnow C&D; "unauthorized access" framing because of header spoofing | Kill switch; seek permission or a licensed feed; stop spoofing Origin |
| Risky | `src.wrh-synoptic` (token from `weather.gov/source/wrh/apiKey.js`, spoofed weather.gov Origin) (`src/fetchers/snowfall/nws-wrh/nws-wrh-timeseries.ts:456-558, 950-955`) | Synoptic ToS; using a token issued to NWS | Get our own Synoptic key (free tier exists; verify) or use SNOTEL only |
| Risky | `src.whitepass-html`, `src.mtbaker-html` | Resort site ToS; brittle | Kill switch; ask the resorts |
| Risky (until verified) | `src.mtnpowder` (`CRYSTAL_MOUNTAIN_REPORT_BEARER_TOKEN`) | Provenance of the token is undocumented. If it was lifted from the resort site, use is unauthorized. | Owner to confirm the token source |
| Tolerated-undocumented | Summit reportpal, Vail snow report, PSE outage map, Brownrice, Verkada | Endpoint changes or blocks | Kill switch |
| Official-keyed | WSDOT, Google Routes, Reddit, Anthropic | Licence terms for redistribution in a commercial app. Reddit Data API terms in particular. | Verify Reddit and Google Maps terms (display of Routes-derived ETA without a Google map may have attribution rules) |
| Official-public | NWS, NOHRSC, SNOTEL, Chelan PUD ArcGIS, Open-Meteo | Open-Meteo free tier is **non-commercial**; verify against the app's monetization | Paid Open-Meteo plan or NWS-only |

### Trademarks, logos, photos

| Item | Finding | Evidence |
|---|---|---|
| Resort names | Used as the PWA `appName` per resort ("Stevens Pass Status", "Crystal Mountain Status", "Summit at Snoqualmie Status", "White Pass Status", "Mt. Baker Status", "Whistler Blackcomb Status"). Resort names are trademarks. | `src/resorts/*/assets/config.ts` (`appName`) |
| `src/resorts/stevens/assets/header/logo.png` (500x500) | Visually checked: a generic mountain/road/bird illustration, **not** the Stevens Pass logo. Also present for Crystal. Neither appears to be referenced by code (grep). | file; grep for `header/logo.png` finds no refs |
| `src/resorts/*/assets/body/seasonal-closure.jpg` (1200x676) | Landscape photos (the Crystal one shows Mt Rainier). **Provenance undocumented**; no EXIF credit found. | files; commits `abc1ac0`, `1c5a05e` |
| `src/resorts/*/assets/resort.ico`, `header/header-overlay.*`, `brand/mark.svg` | Provenance undocumented. Overlays may be derived from resort maps; not verified. | files |
| `public/assets/logos/resortstatus.com/*`, `public/assets/lifts/*` | ResortStatus own branding and lift icons; provenance undocumented | dir listing |
| Provenance doc | None found (grep for licence/credit/copyright under assets and design/logos) | n/a |

### App store policies (verify against current guidelines)

| Topic | Risk | Note |
|---|---|---|
| Donation links | The site injects PayPal/Venmo links (`window.DONATION_CONSTANTS`; `src/core/config.ts:163-233`; `public/app.js:158-166, 347-387`). **Apple generally disallows in-app links or buttons to external donation pages unless the developer is an approved nonprofit**; Google Play has its own payments rules. | **Verify against current App Store Review Guidelines and Google Play payments policy.** Default for v1: hide donations in native builds; keep them in the web build only. |
| IP / trademark complaints | Both stores act on IP complaints and can remove an app. Resort names in titles or screenshots, resort photos, and logos raise exposure. | Use the neutral name "ResortStatus" only; no resort logos in the icon or screenshots; the server-side kill switch lets a source or resort be removed without a store release. |
| Third-party content | Reddit posts and YouTube embeds in-app | Verify Reddit's display terms and YouTube embed terms; consider shipping v1 with `section.reddit` off |
| Safety-critical framing | Road and avalanche-adjacent information | Keep the "verify with official channels" disclaimer (`public/terms.html:73-80`) in-app |

## Security

### Findings

| # | Sev | Finding | Evidence | Fix |
|---|---|---|---|---|
| S1 | **High** | **Literal credential in git history.** A 43-char string literal was assigned to `CRYSTAL_MOUNTAIN_REPORT_BEARER_TOKEN` in `src/resorts/crystal/providers/source-client.ts`. It was added in commits `9bc80eb` (2026-02-13, on `origin/refactor-modularity`) and `a99fb0d` (2026-02-13, merged #14), and removed from source in `3c92401` (2026-02-16). Both commits are on the GitHub `origin` remote. The value was not copied anywhere in these docs. | `git log -S 'const CRYSTAL_MOUNTAIN_REPORT_BEARER_TOKEN' --all`; also noted in `design/refactors/mobile-app/context/multi-resort-migration-audit-temp.md` §10.1 | **Resolved 2026-12-08:** the owner confirmed the token was already rotated. The GitHub repo is private (checked with `gh repo view`). No further action. |
| S2 | **High** | **Unauthenticated Reddit OAuth flow writes Heroku config vars.** Anyone can open `/auth/reddit`, authorize with their own Reddit account, and the callback PATCHes `REDDIT_REFRESH_TOKEN` through the Heroku API using `HEROKU_API_KEY`. Effects: the attacker's account replaces ours, and Heroku restarts the dyno, so it can be repeated as a DoS that wipes the in-memory cache. The fallback state `REDDIT_EXTERNAL_KEY` allows the callback without a cookie. | `src/routes/redditAuthRoute.ts:71-80, 126-146, 148-252`; registered on `publicRouter` (`src/core/server.ts:648`) | Put the routes behind `externalRequestsSecretMiddleware`, or remove them and do the OAuth dance offline. Scope `HEROKU_API_KEY` to the minimum (an authorization limited to the app). |
| S3 | **High (static analysis; not runtime-verified)** | **Probable reflected XSS on `GET /`.** `req.query.resortKey` is interpolated raw into the `href` attributes of favicon and apple-touch-icon and into OG/Twitter image URLs. In production an invalid key does not short-circuit (it falls back to the active resort), and CSP allows `'unsafe-inline'` scripts. | `src/core/server.ts:478-480, 492-507, 511, 524-539`; CSP `:242-247` | Validate `resortKey` against `ALL_RESORT_KEYS` before use, or HTML-escape it; remove `'unsafe-inline'` from `scriptSrc` (needs nonces for the GA snippet and the injected config). |
| S4 | Medium | **Token-bearing URL logged.** The Synoptic URL including `token=` goes into the thrown error and is then `console.error`ed. Heroku logs can retain it. | `src/fetchers/snowfall/nws-wrh/nws-wrh-timeseries.ts:518, 1062-1070` | Redact query params in error messages |
| S5 | Medium | **Credentials in query strings:** `bearer_token` (Crystal) and `AccessCode` (WSDOT) | `src/resorts/crystal/providers/source-client.ts:139-142`; `src/fetchers/road/conditions/wsdot/wsdot.ts:108`; `src/core/commute.ts:679` | These are upstream-imposed. Never log the full URL; add a log redaction helper. |
| S6 | Medium | Reddit token exchange errors include the upstream response body in the thrown error, which may be logged | `src/routes/redditAuthRoute.ts:116-121`; `src/fetchers/community/reddit/reddit-token.ts:75-79` | Log status only |
| S7 | Medium | **Brownrice TLS.** `rejectUnauthorized:false` is passed as `agent` to global `fetch` (undici), which ignores it. So that code is dead, but the probe **falls back to plain `http://`**. | `src/fetchers/road/cameras/brownrice/webcams.ts:28-31, 80-83` | Remove the agent; drop the http fallback, or accept it explicitly as a reachability check only |
| S8 | Low | **Camera image proxy (SSRF surface): mostly well guarded.** Guards: numeric ID only (`wsdot-road-cameras.ts:43-47`); ID must be in the curated metadata map (`wsdot-cameras.ts:1024`); host must be in an allowlist built from WSDOT `ImageURL`s (:878-880, 1034-1038); DNS must not resolve to private IPs (:882-922, 1045); same-host redirect only (:957-965); content-type allowlist and a 2 MB cap (:96, 984); rate-limited. The residual issue is a DNS-rebinding window, because the check and the fetch resolve separately. | as cited | Pin the resolved IP for the fetch, or accept the risk (the allowlist limits it to WSDOT hosts) |
| S9 | Low | Static asset traversal guard uses `startsWith(dir)` with no trailing separator. A sibling directory sharing the prefix would pass; none exists today. | `src/core/server.ts:376-383, 414-420` | Use `path.relative`, reject `..` |
| S10 | Low | `NODE_ENV` is the only prod switch. If it is unset, dev scenarios and `devTime` are live and 500 responses include `err.message`. | `src/core/server.ts:145-155, 658-666` | Fail closed in v3 (explicit `APP_ENV`) |
| S11 | Low | CSP: `imgSrc https:` (any host), `styleSrc 'unsafe-inline'` | `src/core/server.ts:236-257` | Tighten for the web build |
| S12 | Info | `.claude/settings.local.json` is **tracked in git** (not opened for this review) | `git ls-files .claude` | Owner: review its contents and history; untrack it |
| S13 | Info | Hardcoded donation defaults point to the owner's personal PayPal/Venmo; NWS/NOHRSC User-Agent embeds the owner's contact email and the legacy brand | `src/core/config.ts:163-164`; `src/fetchers/forecast/noaa/noaa.ts:40-41`; `src/fetchers/forecast/nws/nws-alerts.ts:22-23` | Move to config; use a project contact address |

### What is good (keep it)

- **Secrets via getters only:** env vars are read through the `config` class getters (`src/core/config.ts:285+`). `.env` is gitignored, and `.env.example` holds placeholders. Checked by pattern only; no values were printed.
- **Shared-secret header** `x-external-requests-secret`: fail-closed 503 when unset, constant-time compare (`src/middleware/external-requests-secret.ts:15-68`). The internal commute secret works the same way (`src/routes/commuteRoute.ts:139-152`).
- **Rate limits:** global, API, root, refresh and camera image (`src/core/server.ts:264-348`). Body limit 10 kb (:261-262).
- **Reddit OAuth state:** cookie httpOnly, SameSite=Lax, secure in prod, 10 min (`src/routes/redditAuthRoute.ts:163-170`).
- **Donation URLs:** validated as https and against a host allowlist (`src/core/config.ts:165-211`).

### Rate limiting caveat for the app

- **IP-keyed limits** (100/min global) will be shared by many phones behind carrier CGNAT. The v3 overview endpoint plus CDN caching should keep per-device calls to a handful; consider per-install keys.

## Privacy

| Item | Finding | Evidence |
|---|---|---|
| Analytics | GA4 `gtag.js` loaded unconditionally; no consent UI; no privacy policy | `public/index.html:5-17`; `public/terms.html` (no privacy section) |
| Cookies | `resortKey` (1 y, functional), `reddit_oauth_state` (admin flow), plus GA cookies | `public/header-actions.js:260`; `src/routes/redditAuthRoute.ts:170` |
| Accounts / PII | None. No user accounts, no DB. | `package.json` (no DB deps) |
| Client storage | IndexedDB snapshot, localStorage unit preference, sessionStorage notice state | see 00 |
| App v1 impact | Push tokens and alert preferences become the first stored personal data. A privacy policy is required for both stores, along with App Store privacy labels and the Google Play data-safety form. | Decision: Heroku Postgres token store |

## Operational

| Risk | Evidence | Impact |
|---|---|---|
| Single dyno, memory-only cache | `src/core/cache.ts:31-46`; scheduler in the web process (`src/core/server.ts:679-681`) | Every deploy or config change blanks the data until the initial refresh (5 s delay, then a full fan-out). Errors in the first cycle get cached. |
| Errors overwrite good data | `src/core/status-service.ts:247-249` | Upstream blip means hours of "Error" during quiet TTL (12 h) |
| Global NWS throttle | `src/fetchers/forecast/noaa/noaa.ts:129, 240-258` | One NWS failure pauses NWS for every resort for 60 s |
| Commute budget counter in memory | `src/core/commute.ts:235-254, 562` | A restart resets the daily cap, so Google overspend is possible |
| Scheduler uses the first resort's clock | `src/scheduling/background-scheduler.ts:85` | Per-resort peaks are ignored |
| No monitoring or alerting | No APM/Sentry dependency | Silent scraper breakage (regex parsers return nulls) |
| Tests gate deploys | `package.json` `heroku-postbuild` runs tests | Good, keep it. A flaky test also blocks an emergency fix, so kill switches must not need a deploy. |

## Owner action list

| # | Action | Why |
|---|---|---|
| 1 | ~~Rotate `CRYSTAL_MOUNTAIN_REPORT_BEARER_TOKEN`~~ Done (owner, before 2026-12-08). Still open: confirm how it was obtained and whether we may use it | S1 + legal tier of `src.mtnpowder` |
| 2 | Check whether `github.com/<owner>/is-stevens-open` is or was public. If yes, also consider history rewrite and assume the token leaked. | S1 |
| 3 | Lock down or remove `/auth/reddit*`. Rotate `HEROKU_API_KEY` to an app-scoped authorization. Check Heroku config-var history for unexpected `REDDIT_REFRESH_TOKEN` writes. | S2 |
| 4 | Approve a fix for the `resortKey` HTML injection on `GET /` (S3) before the web build goes wider | S3 |
| 5 | Decide per Risky source: keep behind a kill switch, seek permission, or replace. Candidates: Vail TerrainApi and OpenSnow (stop Origin spoofing), WRH/Synoptic (own key), White Pass and Mt Baker scraping. | Legal |
| 6 | Decide donations in native apps (recommend off in iOS/Android v1; web only) after checking current Apple and Google rules | Store policy |
| 7 | Rewrite the terms ("official public sources" claim) and publish a privacy policy covering GA, push tokens and storage | Legal / privacy |
| 8 | Confirm usage rights for the seasonal-closure photos, overlays and favicons, or replace them with owned or licensed images; add a provenance file | Trademark / IP |
| 9 | Verify licences: Open-Meteo (commercial use), Reddit Data API, Google Routes display/attribution, YouTube embeds | Legal |
| 10 | Review and untrack `.claude/settings.local.json` | S12 |
| 11 | Replace personal email and personal donation defaults in source with project-level values | S13 / privacy |

## Carry into the app

- **Kill switches are the legal safety valve.** They must work per source and per resort, live in the DB or config (no deploy, no dyno restart), and be read by the app from `/api/v3/config`.
- **Secrets:** keep the config-getter pattern; add log redaction for URLs; never put new credentials in query strings when the upstream allows headers.
- **Device registry (Postgres):** store only `installId`, push token, platform, app version, timezone and alert prefs. Delete on unregister and on Expo `DeviceNotRegistered`. Rate-limit by install ID.
- **The web build replacing this site** must drop `'unsafe-inline'`, GA-without-consent and HTML-in-payload (`RESORT_ALERT_*`).
- **Close S2/S3/S4 in this server before v3 ships**, because v3 extends this same process.
