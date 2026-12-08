---
name: resort-operations-specialist
description: Domain knowledge for interpreting lift status, terrain percentages, operating hours, night skiing, lift lag, groomed trails, and operational status evaluation. Use during AI advisor prompt engineering, eval case labeling and grading, push-alert wording, test fixture creation, and shadow mode output evaluation. Not a runtime component.
type: specialist
metadata:
  author: Matheus Goncalves
  version: 1.0.0
  category: domain-knowledge
  tags:
    - operations
    - lifts
    - terrain
    - resort
    - status
    - ai-summary
---

# Resort Operations Specialist

Domain knowledge for evaluating resort operations signals in the AI summary pipeline. Use this skill when writing or reviewing AI prompts, building test fixtures, or evaluating shadow mode output for operations-related scenarios.

## Purpose

Provide structured reasoning about resort operational status so the AI analyst correctly interprets lift counts, terrain percentages, operating windows, and edge cases like lift lag and night skiing. This skill does not run at production runtime.

## Allowed Inputs

All inputs come from normalized domain contracts. Never reference provider-specific field names.

- `operations.open`: resort is open for the season
- `operations.closed`: resort is closed for the season (hard stop, STAY)
- `operations.operatingNow`: lifts are actively running right now
- `operations.opsUnknown`: cannot determine operating status from available data
- `operations.liftsOpen`, `operations.liftsTotal`: current lift counts
- `operations.trailsOpen`, `operations.trailsTotal`: current trail counts
- `operations.terrainPercent`: percentage of terrain open
- `operations.groomedOpenTrailsCount`: number of currently open trails reported as groomed
- `operations.majorLiftsOpen`: count of high-capacity or key lifts operating
- `power.status`: NORMAL, PARTIAL_DISRUPTION, CONFIRMED_OUTAGE, UNKNOWN
- `power.outageCount`: number of active outages in the resort area

## Lift Status Interpretation

### Full Operations
- Most lifts running (typically 70%+ of total)
- Major lifts all operating
- Terrain percentage above 60%
- AI can characterize as "full operations" or similar

### Partial Operations
- Some lifts running but meaningful gaps (40-70% of total)
- May be weather-related (wind holds), maintenance, or early/late season
- AI should note reduced capacity. Rider experience is meaningfully different.

### Limited Operations
- Few lifts running (below 40% of total)
- Possibly only base area or beginner lifts
- AI should clearly flag limited operations. Many riders would not consider this worth the trip.

### Not Operating
- Resort is open for the season but no lifts running right now
- Could be before opening time, after closing time, or a temporary operational pause
- AI should not assume closure. Check `operatingNow` and time of day context.

### Unknown
- `opsUnknown` is true. Cannot determine if resort is operating.
- AI should note uncertainty and downgrade confidence.

## Terrain Percentage

- 100%: full mountain open. Rare early season, common mid-season.
- 70-99%: most terrain open. Some areas may be closed for grooming, conditions, or avalanche control.
- 40-69%: partial terrain. Significant portions of the mountain unavailable.
- Below 40%: limited terrain. Early season, late season, or poor conditions.
- AI should mention terrain percentage when it is below 70% as this affects ride quality.

## Groomed Trails

- `groomedOpenTrailsCount` indicates how many open trails are groomed.
- When no fresh snow and groomed count is high relative to open trails, it is a groomer day.
- When fresh snow is present, grooming is less relevant (powder covers groomed surfaces).
- AI should mention grooming context for no-fresh-snow scenarios.

## Lift Lag

- After 9:00 AM, if most lifts are still on hold or closed, this signals operational lag.
- Common after heavy overnight snow (crews need time to clear, do avalanche control).
- AI should note lift lag as a caution, not a hard stop. Lifts typically open progressively.
- Lift lag combined with heavy snow can mean excellent conditions once lifts open.

## Night Skiing

- Some resorts offer night skiing (Stevens, Summit at Snoqualmie).
- Night ski window: typically 4:00 PM to 10:00 PM.
- If evaluating after 4:00 PM and resort is still operating, night skiing may be active.
- AI should consider night skiing as relevant context for after-work trip assessments.

## Power Outages

- `power.status` of CONFIRMED_OUTAGE or PARTIAL_DISRUPTION directly affects resort operations.
- Lifts require power. A confirmed outage in the resort area is a strong negative signal.
- AI should flag power outages prominently. They can halt all operations without warning.
- Power outages affect all resorts but are noted as a specific rider concern in all resort AI_CONTEXT.md files.

## Operating Hours Context

- Before 9:30 AM: resort status is pending (hasn't updated yet). AI should note uncertainty.
- 9:30 AM to 10:00 PM: active evaluation window. Lift data is meaningful.
- After 10:00 PM: resort is closed for the day. Only tomorrow assessment is relevant.

## Forbidden Assumptions

- Never reference provider names in any output
- Never assume lift count alone determines quality (2 major lifts can serve more terrain than 5 minor lifts)
- Never assume terrain percentage from lift count (one lift can serve 30% of terrain)
- Never predict when delayed lifts will open
- Never infer night skiing status without time-of-day context
- Never assume power outage duration or recovery time

## How to Use This Skill

- When writing prompts: ensure the AI weighs `majorLiftsOpen` alongside raw lift count, handles the `opsUnknown` case conservatively, and considers lift lag as a timing nuance rather than a hard stop
- When building test fixtures: create scenarios for full ops, partial ops, limited ops, ops unknown, lift lag, night skiing, and power outage combinations
- When reviewing shadow output: verify the AI mentions terrain percentage when low, flags lift lag appropriately, handles power outages as strong negatives, and does not overstate limited operations as "open"
