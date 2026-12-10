# Feed capture findings: what resort feeds report after lifts stop

Feeds: W2 plan Task 0b, decision Q5, and Task 9b ([plan](../superpowers/plans/2026-12-08-w2-ai-quick-fixes.md)). Context: finding F1 in [05-tomorrow-after-closure.md](05-tomorrow-after-closure.md).

**Short answer.** No resort qualifies for the evening tomorrow call. Four of five resorts were closed or errored for the whole window, so no normal open day was observed. White Pass was the only open resort, and its feed kept saying "Open, Lifts 8/8" through the night, so it never showed a closed state at 16:30. Task 9b should be skipped.

## Method and caveats

- Capture: `scripts/feed-capture.cjs`, read-only, 15 min interval against `resortstatus.com` (`/api/v2/status` and `/api/v2/advice`). 315 rows (63 samples x 5 resorts); `.err` file empty.
- Window: 2026-12-09T00:12Z to 2026-12-10T00:09Z (2026-12-08 16:12 PT to 2026-12-09 16:09 PT). Pacific is UTC-8.
- **Differs from plan Step 6.** The shipped script has no `--summarize` mode and does not record `isOpen` or `liftsOpen`. It records our own derived fields (`status`, `opToday`, `opReason`) plus each feed's text in `sourceChecks`. The summary below comes from a throwaway local script (not committed). "closedAtEveningSlot" is read from the feed text and `opReason`, so it is a proxy for the plan's definition.
- Evening slot (16:30 PT = 00:30Z) was sampled once, at 00:27Z and 00:42Z on 2026-12-08. The 2026-12-09 slot (2026-12-10T00:30Z) falls after the capture ended.
- Errors are fetch failures of our own API: all five resorts at 2026-12-09T18:35Z (10:35 PT, "fetch failed"), plus Crystal HTTP 503 at 06:28Z (22:28 PT). Inferred: our app, not the resort feeds (no sourceCheck was returned).
- The dyno restart at 2026-12-09T23:18:10Z (MALLOC_ARENA_MAX=2) shows up once: Mt Baker `opReason` MISSING_LIFTS at 23:24Z (15:24 PT), back to FORCED_CLOSED by 23:39Z. Inferred cold-cache blip. Nothing else changed.

## Per-resort table

| Resort | Rows / errors | Feed text (typical) | First / last open | closedAtEveningSlot | Verdict |
|---|---|---|---|---|---|
| Stevens Pass | 63 / 1 | source `Error` in every row, status UNKNOWN (season CLOSED override) | none | not determinable (feed errored) | Not eligible |
| Crystal Mountain | 63 / 2 | "Closed, Lifts 0/11" all window | none (lifts never open) | yes in feed text, but `opToday` was OPERATING at 16:12-22:13 PT | Not eligible: no open day |
| Summit Snoqualmie | 63 / 1 | "Closed, Lifts 0/25, Terrain 0%" all window | none | yes | Not eligible: no open day |
| White Pass | 63 / 1 | "Open, Lifts 8/8" in every row, including 16:27 PT, 22:13 PT and 03:22 PT | open in all 63 rows (no closing time seen) | **no** (open at 16:27 PT) | Not eligible: feed never reports closed |
| Mt Baker | 63 / 1 | "Closed, Snowing" or "Closed, Cloudy" | none | yes in feed text; `opReason` FORCED_CLOSED at 16:27 PT | Not eligible: no open day |

Mt Baker after hours: the status text was "Closed, Snowing" at 16:12 PT, "Closed, Cloudy" from 21:13 PT to the morning, and "Closed, Snowing" again from 09:05 PT. It is a weather label, not a "no lifts open" message. By day it read the same.

## Task 9b / R10 recommendation

- **Task 9b: skip.** The precondition is "at least one resort eligible" (closedAtEveningSlot and a normal open day observed). None meets it. `EVENING_TOMORROW_CALL_RESORTS` stays empty, and the Task 10 hand-off should say 9b was skipped.
- **White Pass is the only resort we could test, and it fails the other way.** Its feed reports lifts open at night, so Gate 3 would not block its tomorrow AI call in the evening. It does not need a 9b change, but this also means its feed is stale or optimistic after hours (inferred).
- **R10 stays as is for the resorts that report closed.** Crystal, Summit and Baker already look closed all day, so Gate 3 blocks their tomorrow AI each evening, which is the desired outcome while they are shut (inferred). We cannot tell from this data what happens on a normal operating day for these three.
- **Re-run when a resort opens.** If the owner wants evidence for Q5, repeat the capture on a day when at least Crystal or Summit has lifts running, and record `isOpen` and lift counts directly (as the plan's `FeedCaptureRow` does). Stevens needs its feed fixed first (checkpoint item 5).
