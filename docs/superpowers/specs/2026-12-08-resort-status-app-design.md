# ResortStatus app: design spec

- Date: 2026-12-08
- Status: approved plan; documentation phase
- Owner: ResortStatus owner
- Plan: `~/.claude/plans/mutable-mixing-breeze-of-423721ae-264e-432b-9b73-cfd20010a3da.md`

## Intent

resortstatus.com already answers "is my mountain open and is it worth going?" for five PNW resorts (Stevens Pass, Crystal Mountain, Summit at Snoqualmie, White Pass, Mt. Baker). Its data and advisor are useful, but the interface is dated and reads like a generic AI template. Its AI advisor also makes mistakes that cost trust.

The app keeps what works: the data pipeline, the 7-day elevation forecast and its temperature colors. It rebuilds the experience around the morning decision, **"which mountain today?"**, for iOS, Android and the web from one codebase. It also makes the advisor accurate and assertive within a fixed budget.

## Decisions

| # | Decision | Record |
|---|---|---|
| D1 | Public app on App Store + Google Play | ADR-0001 |
| D2 | Primary moment: morning-of "where do I go today?" → Home is a ranked comparison of all resorts | feature-map |
| D3 | Backend: extend the existing `is-stevens-open` server with `/api/v3`; no port | ADR-0002 |
| D4 | Same data sources as the website, behind server-side kill switches per source/section | ADR-0003 |
| D5 | Website mirrors the app, no drift → one Expo codebase for iOS, Android, web | ADR-0001 |
| D6 | v1 = website parity + favorites/home order (on device) + push alerts | ADR-0004, feature-map |
| D7 | AI: fewer mistakes, more assertive, ≤ $25/month with a hard cap | `docs/ai/02-cost-model.md` |
| D8 | Verdict owner: bounded AI. Hard stops in code; the AI picks within the allowed range; claims verified in code; fallback to rules | `docs/ai/01-target-architecture.md` |
| D9 | Forecast heat colors and their blended column transitions are locked on every surface | `docs/website/06-snow-forecast-spec.md` |
| D10 | **ASAP, before Stevens Pass opens: web first.** Security, bug and AI quick fixes on the current site first; then the new design ships as the website (Expo web build); the store apps follow | Delivery tracks below |
| D11 | Security and bug fixes in `is-stevens-open` are in scope, including the web repo | `docs/website/09-risks-and-security.md` |
| D12 | Heroku Postgres approved (owner runs the add-on command when the slice starts). The owner labels ~60–80 AI cases over 2–3 weeks | ADR-0004, `docs/ai/03-eval-plan.md` |

**Claude's calls, open to owner correction:**
- Expo + Expo Router with the web target.
- Expo push + Heroku Postgres.
- zod → OpenAPI → generated app types.
- Project skills in the repo, generic packs installed globally.
- **Launch advisor (from the builder check):** web and apps launch on the **quick-fixed** current advisor:
  - hard stops always win, and the AI can never override them;
  - the today/tomorrow leaks are fixed (`classifySkyQuality`, tomorrow payload);
  - stale verdicts are invalidated when facts change;
  - caching and dedup are fixed.

  The bounded-AI pipeline (D8) replaces it only after it passes the eval. Launch never waits on the eval. If the eval never passes, the quick-fixed advisor stays.
- **Home ranking:** favorites first, in the user's order. The rest are sorted by verdict tier, then 24h new snow, then terrain open. Computed in code with no AI call; copy says "best conditions", not "AI pick".
- **One advisor for web and app:** when a new pipeline goes live, `/api/v2` and `/api/v3` read the same verdict store, and the old path is retired. The $25 cap (D7) covers all AI spend, shadow runs included.
- **Web hosting:** the existing Express app on Heroku serves the Expo web export. Per-resort URLs (e.g. `/stevens-pass`), server-injected Open Graph tags and the PWA install are kept. No new host or account.

## Goals

- Answer "which mountain today?" in one screen, within seconds of opening the app, offline-tolerant, with a clear freshness stamp.
- Parity with every useful website capability (feature map), plus favorites and push.
- An advisor that's right more often and commits to a verdict: measured on an eval set, not asserted.
- One design system across iOS, Android and web, built with Impeccable and free of generic AI-UI tells.

## Non-goals (v1)

- User accounts, social features, trip planning, lodging and tickets.
- Widgets, avalanche data, resorts outside WA (later).
- Porting the backend or adding a new one.

## Anti-goals (failure even if it "works")

- The app looks like a template: glass cards, purple gradients, emoji headings, a CTA on every card.
- The advisor contradicts the data on screen, or mixes today and tomorrow.
- AI cost grows with downloads.
- A data-owner complaint forces an emergency store release (kill switches exist to prevent this).
- The forecast colors drift between platforms.

## Constraints

- Keys never leave the server. No per-user AI calls.
- Emulator before phone, with the same build. Owner authorization for accounts, paid add-ons, deploys and store actions.
- WCAG 2.2 AA, large text, reduced motion. Color is never the only cue.
- Store policies: privacy labels, donation-link rules, IP complaints (`docs/website/09-risks-and-security.md`).

## Approaches considered

| Area | Options | Chosen | Why |
|---|---|---|---|
| Backend | Extend existing server · new backend in a monorepo · extend now, migrate later | **Extend existing** (owner) | Fastest path to UI, no duplicated fetchers, one source of truth |
| Data legality | Audit first and ship official sources only · ship as the website does · official only, no lifts | **Ship as the website does + kill switches** (owner) | Parity now; takedowns handled by config |
| Client stack | Expo universal · native per platform · Capacitor/PWA | **Expo universal** | D5 needs web parity; right-on measurements favor Expo; PWA push is weak on iOS |
| Verdict owner | Bounded AI · rules decide, AI explains · build both and let the eval decide | **Bounded AI** (owner) | Assertive judgment inside code-enforced limits; root causes of the observed mistakes addressed directly |
| AI budget | ≤ $5 · ≤ $25 · ≤ $100 per month | **≤ $25** (owner) | Room for a stronger model on ~40–80 verdicts/day; chosen by eval |

## Knowledge base

| Topic | Doc |
|---|---|
| Overview, stack, repo map | `docs/website/00-overview.md` |
| Resorts | `docs/website/01-resorts.md` |
| Data sources, risk tiers, kill-switch ids | `docs/website/02-data-sources.md` |
| Data model, API, `/api/v3` sketch | `docs/website/03-data-model-and-api.md` |
| AI advisor (current) | `docs/website/04-ai-advisor.md` |
| UI inventory and tokens | `docs/website/05-ui-inventory.md` |
| Snow forecast spec (locked + open parts) | `docs/website/06-snow-forecast-spec.md` + `assets/forecast-heat-reference.json` |
| Copy and tone | `docs/website/07-copy-and-tone.md` |
| UX debt not to carry | `docs/website/08-ux-debt-dont-carry.md` |
| Risks and security | `docs/website/09-risks-and-security.md` |
| AI: current, target, cost, eval, migration | `docs/ai/00`–`04` |
| Feature map | `docs/app/feature-map.md` |
| ADRs | `docs/adr/0001`–`0004` |

## Delivery tracks (D10: web first; each slice gets its own plan, review and, for UI, an Impeccable audit)

Three tracks run in parallel where they don't share files.

**Track W: website fixes on the live site (`is-stevens-open`), first, deployable in days.**
- **W1 security:**
  - reflected XSS on `GET /` (`src/core/server.ts:492-507`): escape or allow-list `resortKey`, and tighten the CSP;
  - lock down `/auth/reddit*` (`src/routes/redditAuthRoute.ts`): require a secret, or disable in production;
  - Synoptic token in logs (`nws-wrh-timeseries.ts:518,1064`): redact;
  - untrack `.claude/settings.local.json`;
  - the rest of the S-items in `09-risks-and-security.md`.
- **W2 AI quick fixes:**
  - hard stops gate the AI, and the AI can't override them (road closed, extreme alert, not operating, power outage);
  - the UI shows one source (no mixing of AI and engine fields);
  - stale last-known-good is invalidated when facts change;
  - the `classifySkyQuality` today/tomorrow leak, and today-only fields removed from tomorrow's payload;
  - `nightSkiAvailable` made honest;
  - fixes for the "fresh snow" scrub, the cache prefix (no timestamp in the system prompt) and dedup (hash facts, not time);
  - the hedging lines removed from the prompt;
  - model migration per `docs/ai/04` (structured outputs, no `temperature`).
- **W3 bugs found in the docs:** `altitude*Ft` holds meters; the scheduler uses one resort's clock; the Night column misses 00–07; undefined CSS variables; the focus-return bug; and the rest as listed in `docs/website/*` "Carry into the app".
- **W4 shadow recorder** (Postgres, D12): store fact sheets and verdicts from day one; simple labeling page.

**Track D: design.** Phase C now: Impeccable `init` → PRODUCT.md, `document` the locked forecast tokens → DESIGN.md, `shape` Home / Resort detail / Forecast, and mockups for the owner. One question at a time.

**Track A: app and new website.**
1. **S0:** Expo scaffold (iOS/Android/web), checks, emulator verification, shared `forecast-heat` module with parity tests.
2. **S1:** `/api/v3` (overview, resort, forecast, config + kill switches, OpenAPI), built alongside S2–S4.
3. **S2:** Home. **S3:** Resort detail. **S4:** Forecast. **S5:** Favorites.
4. **S7 (moved up):** the Expo web export replaces the website frontend, served by Express. **This is the "new design on the web" milestone.**
5. **Store prep and review:** accounts, privacy labels, listings. Apps follow the web by about 1–2 weeks.
6. **S6:** push (Postgres, Expo push). Can land in the first store release or the update right after.

**Track AI:** the bounded pipeline (`docs/ai/01`), built against the recorder's data, swapped in only when it passes the eval within the $25 cap.

## Left to the builder

Component library choices within Expo (checked against maintenance), state and query library, animation library, exact folder layout, test runner setup: each recorded in an ADR when chosen.
