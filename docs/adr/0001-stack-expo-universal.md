# ADR-0001: Expo (React Native) + Expo Router as one universal client

- Status: accepted (owner decisions D1, D5; stack choice by Claude, open to owner correction)
- Date: 2026-12-08
- Decisions: D1 (public on both stores), D5 (website must mirror the app and avoid drift)

## Context

- The app must ship on the App Store and Google Play (D1). The website must look and behave like the app, so updating one updates the other (D5).
- The current site is vanilla JS + Sass with no framework (`is-stevens-open/public/app.js`). Nothing in its frontend is reusable as-is.
- Evidence from the owner's other project (right-on, spike R0-08, emulator, API 37), measured rather than assumed:

| | Expo RN (SDK 58) | Capacitor 9 | PWA |
|---|---|---|---|
| Cold start, first frame / content ready (median) | 183 / 329 ms | 396 / 453 ms | 291 / 337 ms |
| Memory (PSS) | 66 MB | 85 MB | 114 MB |
| Offline video smoothness | pass | 103/364 frames dropped | pass |
| Local notification after process kill | delivered | delivered only with inexact alarms | unsupported without Web Push |

  Source: `right-on/docs/progress/checkpoint.md` and `right-on/spikes/r0-08/results/*.json`. The figures come from one emulator; the physical-device pass is still pending in that project.
- Push alerts are in v1 (D6). On iOS a PWA's push is limited and has no store presence.

## Decision

- Build one client with **Expo (React Native) + Expo Router**, targeting **iOS, Android and web**.
- The web build will eventually replace the website's frontend. The Express server keeps serving the API.
- Shared pure-TS modules hold logic that must render identically everywhere. The first is the locked forecast heat module (D9).

## Consequences

- **Positive:**
  - One codebase and one design system, with native performance and native push.
  - Right-on's emulator harness carries over (`.claude/skills/android-emulator-verify`).
- **Negative:**
  - Web output from React Native Web needs its own QA pass on every slice: SEO, keyboard, and desktop layouts.
  - Some native features (home-screen widgets, v1.1+) need per-platform code.
- **Follow-ups:**
  - S0 scaffolds the app and repeats the emulator measurements for this app.
  - Owner: Expo/EAS account, Apple developer and Google Play accounts when store prep starts.
- **Revisit if:**
  - the web build can't reach acceptable desktop UX or performance, or
  - the forecast heat strip can't be rendered at parity on native.
