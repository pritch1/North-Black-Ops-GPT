# NØRTH-BLACK-OPS — Hunting Intelligence Model

**Research snapshot:** 13 December 2026  
**Prototype status:** v1.2.0 design/research material; synthetic demo data  
**Purpose:** specify a transparent public-data hunting model and its map tags, timelines and alerts before production integration.

## 1. Public information sources

### CCP ESI — system activity
The research identifies the public `universe/system_kills` and `universe/system_jumps` endpoints.

- System kills provide hourly per-system NPC kills, ship kills and pod kills.
- System jumps provide ship-jump counts per system for the previous hour.
- These are aggregate system-level observations, not per-character or per-gate telemetry; routes may be cached for up to 3600 seconds.
- NPC kills are a ratting-activity proxy, not proof that a particular pilot is ratting.
- Ship/pod kills provide system danger and recent PvP context.
- System jumps provide traffic context, not observed counts for an individual stargate.
- Use ETags where supported and respect ESI caching and error budgets.

### zKillboard R2Z2 — killmail stream
The research recommends the documented R2Z2 feed rather than website scraping.

- `ephemeral/sequence.json` exposes a global monotonically increasing sequence pointer.
- The pointer advances in batches of 51 killmails.
- Fetch `ephemeral/{sequence}.json` objects in order; records contain raw ESI killmail data, zKillboard metadata, upload time and sequence information.
- Feed files remain available for at least 24 hours.
- After a 404, wait at least six seconds before retrying. The documented limit is 15 requests/second/IP and a non-empty User-Agent is required.
- Maintain a durable sequence cursor, deduplicate by `killmail_id + hash`, process incrementally and use a bounded replay buffer for reconnects.

### zKillboard query and related-battle endpoints
The research notes that the query endpoint returns up to 200 newest results, is documented with a one-hour client cache, and supports system, region, ship and time filters. Killmails less than five minutes old are withheld, so it is not the immediate-alert source.

The related-battle endpoint has a documented ten-minute server cache. Use it as a correlation/cross-check after an event forms, not as the sole live trigger.

## 2. Hunting opportunity score

The proposed score is a **ranked opportunity index**, not a percentage chance of getting a kill. Start at 0–100 and compare candidate systems against similar systems in the same region/time bucket.

| Input | Weight | Meaning |
|---|---:|---|
| Ratting activity pattern | 30 | NPC-kill activity against regional baseline and repeated matching UTC-hour patterns. |
| Recent target/loss signals | 25 | Killmail evidence involving likely PvE hulls, isolated/repeated losses or recurring target groups. Hull type alone is not proof of ratting. |
| Traffic exposure | 15 | ESI system jumps and weighted neighbouring-system activity. |
| Repeat activity window | 15 | Whether relevant activity recurs in the same UTC windows across historical samples. |
| Black Ops access/staging | 15 | True-space distance from selected jump origin, selected hull/JDC range, cyno eligibility and staging options. |
| Risk modifiers | up to -20 | Hostile fleet activity, suspected approach camps, avoid markers, cyno restrictions, escape options and stale data. |

### Ranking rules
1. Apply hard eligibility first: exclude high-security systems as jump destinations and respect actual hull/JDC true-space reach.
2. Calculate components only from available observations. Missing data is unknown, not zero risk.
3. Normalize regional activity with percentiles or robust baselines rather than one global absolute threshold.
4. Apply risk deductions after the positive suitability score.
5. Rank candidates meeting configured minimum confidence; show low-confidence candidates explicitly.
6. Explain the main positive and negative factors. Do not describe the index as machine-learning output.

### Confidence is separate from score
- **High:** R2Z2 is caught up/recent, ESI snapshot age is known, and enough hourly history exists.
- **Medium:** some recent stream evidence exists, but history, source freshness or participant coverage is incomplete.
- **Low:** only one hourly aggregate, sparse killmails or assumed time-of-day shape supports the candidate.

Show source age and coverage next to every score. Stale inputs should reduce confidence rather than silently carry forward an old number.

## 3. Event classification and tracking

Thresholds below are initial configurable operating defaults from the research, to be calibrated against real operating data.

### Camp — `CAMP SUSPECTED`
Candidate condition:
- At least three ship killmails in one system in a rolling window (initial default 20 minutes).
- At least one pod kill or repeated attacker group.
- Four or more distinct attackers / strong recurring attacker overlap.
- Supporting traffic or repeated victim-flow evidence.

**Critical limitation:** public killmails normally identify the solar system, not a verified gate or grid position. ESI jumps are system totals, not per-gate. The truthful default is `CAMP SUSPECTED · SYSTEM`; any likely gate is an estimate and must be labelled as such.

### Small gang — `SMALL GANG`
Candidate condition:
- Default 3–15 unique attacker characters in a rolling 30-minute window.
- At least two related killmails or a repeated participant cluster.
- Participant overlap by character, corporation or alliance.
- Sightings in the same or adjacent systems linked through the SDE stargate graph.

Track first seen, latest killmail, observed systems, identified pilots, corporations/alliances, ships, kills/losses and last-confirmed position. Between killmails, say **last seen**; do not imply continuous live location.

### Fleet fight — `ENGAGEMENT FORMING` / `FLEET FIGHT`
Initial escalation defaults:
- **Engagement forming:** 3+ killmails in 5 minutes, evidence of 2+ sides and 12+ distinct pilots.
- **Fleet fight:** 8+ killmails in 10 minutes and 20+ distinct pilots across 2+ organisations, or equivalent high-value sustained engagement.
- **Major fight:** configurable higher tier, e.g. 20+ killmails / 15 minutes, 40+ participants or configured ISK threshold.

These are classification heuristics, not official CCP states. Cluster by system/time, correlate participant and organisation overlap and nearby gate adjacency, then use related-battle data as a cross-check.

Lifecycle: Forming → Active → Cooling → Resolved / Archived. Keep a stable engagement ID and update participants, organisations, killmail rate, ISK value, systems and latest activity.

## 4. Map tags and alerts

- `HUNT 86`: opportunity index, confidence pip and data-age detail.
- `CAMP?`: suspected camp / repeated loss pattern; exact gate unconfirmed.
- `GANG 9`: small-gang track, pilot count and last-seen age.
- `FIGHT 26`: active engagement, participant count and escalation state.

Tags should coexist without hiding system labels. Selecting a tag opens its evidence and highlights the related timeline. Hunt, Camp, Gang and Fight filters should operate independently.

For fleet-fight visibility, the research recommends:
1. A high-priority red command-strip alert with system, state, pilots, killmail tempo, ISK, last activity and jump distance from the chosen origin.
2. A strong map halo/perimeter on the fight system, not an animated route line.
3. A timeline entry that remains visible after acknowledgement.
4. Browser notifications and optional sound, subject to user permission and alert preferences.
5. Deduplication by stable engagement ID, with escalation when the event crosses a higher threshold.

## 5. Data architecture

Keep public intelligence separate from the private Hunters relay.

| Component | Responsibility |
|---|---|
| ESI collector | Hourly system activity and traffic. |
| R2Z2 collector | Near-live killmail ingestion. |
| Historical store | Repeat patterns and gang timelines. |
| Intelligence processor | Camps, gangs, fights and hunting scores. |
| Map overlay | Tags, highlights and alerts. |

Every event should retain source, observed time, ingestion time, confidence and classification rationale. Never blend private relay observations into public-source claims.

## 6. Non-negotiable presentation rules

- Distinguish observed facts from inference.
- Show freshness and provenance.
- Use suspected/predicted labels when evidence is indirect.
- Do not claim a camp is on a particular gate from system-level public data alone.
- Do not imply continuous pilot tracking between confirmed sightings.
- A high hunting score means investigate the system; it does not establish that a target is present.

## Scope note

This file transcribes the supplied archive's proposed model into the repository documentation. It is a design specification, not implemented collectors, a live scoring engine, or proof of production behaviour.