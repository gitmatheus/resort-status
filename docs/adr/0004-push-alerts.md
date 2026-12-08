# ADR-0004: Push alerts with Expo Notifications and a Postgres device registry

- Status: proposed (D6 decided by the owner; the mechanism is Claude's call. The Heroku add-on is paid and needs owner authorization)
- Date: 2026-12-08
- Decisions: D6 (v1 includes push alerts), D7 (AI cost cap), D8 (bounded AI verdicts)

## Context

- v1 includes push alerts. Candidates: overnight powder, pass closed or chains required, and "GO" verdict for a favorite resort.
- The server has no database today (in-memory only).
- There are no user accounts. Favorites live on the device.
- AI cost must not scale with users (D7).

## Decision

- **Delivery:** use Expo Notifications through Expo's push service, which fronts FCM and APNs. The app registers an Expo push token with an anonymous per-install id.
- **Storage:** a new Heroku Postgres database in `is-stevens-open` holds:
  - `devices` (install id, push token, platform, locale, created/last-seen);
  - `alert_subscriptions` (install id, resort key, alert type, quiet hours);
  - later, the AI shadow-recorder tables (`docs/ai/03-eval-plan.md`).

  Use the smallest viable plan.
- **Triggering:** the existing scheduler compares each cycle's normalized state with the previous one and emits events (new snow ≥ threshold, pass status change, verdict change).
  - Fan-out is per subscription.
  - Each alert reuses the **stored** verdict and facts; no AI call per user.
  - Every alert type has a per-device daily cap and respects quiet hours.
- **Privacy:**
  - No personal data.
  - Unsubscribing deletes the rows.
  - Tokens that Expo reports invalid are pruned.

## Consequences

- **Positive:** native push on both stores, and server cost that's independent of the AI.
- **Negative:**
  - This is the server's first stateful component, so it needs migrations, backups and a DB client.
  - It depends on Expo's push service.
- **Follow-ups:**
  - S6 implements it, after `/api/v3` (S1).
  - The S0.5 shadow recorder may land first and share the same DB.
  - Owner: authorize the Heroku Postgres add-on, the Expo/EAS account and the APNs key.
- **Revisit if:** web push becomes a requirement for the web build, or Expo's push limits or pricing change.
