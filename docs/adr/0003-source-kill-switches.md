# ADR-0003: Same data sources as the website, behind server-side kill switches

- Status: accepted (owner decision D4)
- Date: 2026-12-08
- Decisions: D1, D4

## Context

- Several sources are undocumented or internal endpoints: Vail `cache.snow.com` (lifts and OpenSnow), the mtnpowder feed (bearer token), the Synoptic token extracted from weather.gov's `apiKey.js`, PSE's outage endpoint, and HTML scrapes (White Pass, Mt Baker). Full risk table: `docs/website/02-data-sources.md` and `09-risks-and-security.md`.
- A public store listing (D1) raises the chance of an IP complaint, a takedown request or a blocked feed.
- Store releases take days, and old app versions stay installed. Hiding a section must therefore not require an app update.

## Decision

- Ship with the same sources the website uses.
- Every source and every UI section gets a **kill-switch id** (e.g. `src.vail-terrain`, `section.reddit`), stored in server config and served in `/api/v3/config`.
- When a switch is off:
  - the server stops fetching that source;
  - it omits the dependent fields;
  - the app (and the web build) hides the section cleanly, with no error state and no empty card;
  - the advisor treats the missing data as missing, not as bad conditions.

## Consequences

- **Positive:** a takedown is handled within minutes by a config change, and old app versions comply too.
- **Negative:**
  - Every section must handle "absent" as a first-class state; the tests cover it.
  - The legal risk stays real until permissions are obtained.
- **Follow-ups:**
  - S1 implements the switch registry and the `/api/v3/config` payload.
  - Each UI slice adds a "switch off" test per section.
  - Owner: decide whether to ask resorts for permission, and rotate any credential flagged in `09-risks-and-security.md`.
- **Revisit if:** a source owner objects, a resort offers an official feed, or the store review raises it.
