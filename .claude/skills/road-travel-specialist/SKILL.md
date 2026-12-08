---
name: road-travel-specialist
description: Domain knowledge for interpreting mountain pass road conditions, chain requirements, traction advisories, road closures, travel alerts, and disruption language. Use during AI advisor prompt engineering, eval case labeling and grading, push-alert wording, test fixture creation, and shadow mode output evaluation. Not a runtime component.
type: specialist
metadata:
  author: Matheus Goncalves
  version: 1.0.0
  category: domain-knowledge
  tags:
    - road
    - travel
    - chains
    - closure
    - conditions
    - ai-summary
---

# Road Travel Specialist

Domain knowledge for evaluating road and travel signals in the AI summary pipeline. Use this skill when writing or reviewing AI prompts, building test fixtures, or evaluating shadow mode output for road-related scenarios.

## Purpose

Provide structured reasoning about road conditions so the AI analyst produces accurate, conservative assessments. Road status is often the single most impactful signal for trip-worthiness. This skill does not run at production runtime.

## Allowed Inputs

All inputs come from normalized domain contracts. Never reference provider-specific field names.

- `road.open`, `road.closed`, `road.partial`: mutually exclusive road state
- `road.chainsRequired`: boolean, chain requirements in effect
- `road.tractionAdvised`: traction tire advisory active
- `road.hasAdvisory`: any active travel advisory
- `road.statusText`: human-readable status string
- `road.details`: additional restriction or condition details
- `road.hasActiveClosureAlert`: real-time closure alert from the alert pipeline
- `road.hasActiveMajorAlert`: real-time major disruption alert
- `alerts.headlines`: weather alert headlines that may affect road conditions

## Road States and Their Meaning

### Closed
- The pass is closed to all traffic. This is always a hard stop (STAY).
- AI must never suggest traveling to the resort when the road is closed.
- Closure can be weather-related (avalanche control, visibility, snow accumulation) or incident-related (collision, spinout, blocked road).
- Do not predict when the road will reopen. Closures can last hours or days.

### Partial/Restricted
- Road is open but with restrictions (reduced lanes, speed limits, convoy travel).
- Chains or traction devices may be required.
- Travel is possible but slower and more demanding.
- AI should note the restriction and adjust trip-worthiness assessment.

### Open with Chains Required
- Road is passable but chains are mandatory on certain vehicle types.
- This is a significant friction point for many riders. Not everyone carries chains or knows how to install them.
- AI should mention chain requirements explicitly. This is actionable information.

### Open with Traction Advisory
- Traction tires or chains advised. Less restrictive than chain requirement.
- Road surface may be compact snow, ice, or wet.
- Still a signal worth mentioning, especially for less experienced winter drivers.

### Open, No Restrictions
- Normal winter conditions. Road is passable without special equipment.
- This is the best-case road scenario. AI can focus on mountain conditions.

## Alert Pipeline Signals

### Active Closure Alert
- Real-time signal from the road alert system indicating a closure is in effect right now.
- Takes precedence over cached road status (cached status may lag real-time alerts).
- Always hard stop.

### Active Major Alert
- Significant disruption (incident, collision, spinout) that has not triggered a full closure.
- Expect delays. AI should flag as a caution even if road status says "open."

### Recent Closure Alert
- A closure occurred recently but may have been lifted.
- Signals instability. Road could close again.
- AI should note the recent closure as a carry-forward risk.

### Recent Major Alert
- A major incident occurred recently.
- Residual delays or unstable conditions may persist.

## Road Impact by Resort

Each resort has different road sensitivity. The AI_CONTEXT.md files capture this:

- Stevens Pass: single road (US 2), no alternate route. Road closure is existential.
- Crystal Mountain: SR 410, longer approach, no cell coverage. Travel commitment is high.
- Summit at Snoqualmie: I-90, most accessible. Closures less common but I-90 traffic is a factor.

The AI analyst should weigh road signals more heavily for road-dependent resorts.

## Forbidden Assumptions

- Never reference provider names (WSDOT, DOT) in any output
- Never predict when a closed road will reopen
- Never suggest alternative routes unless confirmed open by data
- Never downplay chain requirements (they are a hard constraint for unprepared drivers)
- Never assume road status from weather alone. Road data is a separate signal.

## How to Use This Skill

- When writing prompts: ensure road closure is always a hard stop, chain requirements are always mentioned, and alert pipeline signals are prioritized over cached status
- When building test fixtures: create scenarios for all road states above, including the alert pipeline combinations
- When reviewing shadow output: verify the AI never suggests travel when road is closed, always mentions chains when required, and flags recent closures as instability signals
