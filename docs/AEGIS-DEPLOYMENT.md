# AEGIS v1.3.0 — implementation and operating notes

## Operating surface

AEGIS extends the existing single-file application. It does not replace the CCP SDE map, jump-range planner, Black Ops route planner, fuel/fatigue tools, private Hunters relay, Intel or Kills panels.

The command layout adds:
- A top-level Hunting / BLOPS / Tracking / PULSE navigation strip.
- A high-visibility fleet-fight alert strip.
- A right-side intelligence queue with Opportunities, Events and Selected views.
- A map overlay for hunting candidates, ESI activity signals, gang tracks and qualifying fleet fights.
- A bottom operational timeline with Camp, Gang, Fight and Hunt filters.

Cards and timeline entries focus the corresponding solar system on the map.

## Hunting opportunity index

The index is a relative 0–100 ranking within the current ESI candidate set. It is not a probability or a promise that a target is present.

| Signal | Weight | Browser-side input |
|---|---:|---|
| Ratting pattern | 30 | NPC kills in the latest ESI system-kills snapshot |
| Recent target/loss signal | 25 | Ship kills plus a stronger pod-kill contribution |
| Traffic exposure | 15 | ESI system jumps |
| Repeat activity | 15 | Number of locally retained hourly samples showing NPC activity |
| Jump access | 15 | Whether the selected origin and hull put the system inside the current jump range |

Values are log-normalized against the candidates in the current snapshot. If no history exists, the repeat-activity component contributes zero. If no origin is selected, jump-access contributes zero and cards show **ACCESS UNCHECKED**. Confidence is displayed independently: fewer than 3 historical samples is Low; 3–7 is Low / Medium; 8 or more is Medium.

The app refreshes the current ESI snapshot on each page load. It adds a historical sample only if the current UTC hour has not already been sampled, and keeps up to 168 hours of compact local history.

## Camps and activity clusters

The browser tags:
- **CAMP SUSPECTED:** at least 3 ship kills and at least 1 pod kill in the ESI system aggregate.
- **ACTIVITY CLUSTER:** at least 6 ship kills in the ESI system aggregate.

These thresholds operate on an hourly system-level aggregate. They do not establish that a camp exists on a specific gate. Labels therefore remain suspected/system-level, not confirmed gate intelligence.

## Small-gang tracking

A local killmail cluster qualifies as a small-gang signal when at least 2 killmails occur in a 30-minute window and the cluster contains 3–15 distinct attackers.

For a cross-system trail, killmails are associated by the dominant attacker corporation/alliance in each killmail. The UI reports the systems observed and the system of the newest observed killmail as **last seen**. This is a useful trail, but it can merge unrelated pilots from the same organisation. It does not interpolate movement or claim a continuous location between killmails.

## Fleet-fight alerts

The classifier uses public R2Z2 killmails grouped by solar system:
- **FORMING:** at least 3 killmails in the last 5 minutes, at least 12 distinct pilots and at least 2 sides.
- **ACTIVE:** at least 8 killmails in the last 10 minutes, at least 20 distinct pilots and at least 2 sides.

The active state takes precedence when both thresholds are met. The map uses red fight tags and the alert strip becomes red and pulses. Clicking the strip focuses the system. **ARM ALERTS** starts the optional R2Z2 polling loop and requests browser notification permission; if permission is denied, the in-app alert remains available.

These are client-side heuristics, not official CCP battle classifications. The feed must be running and the browser must remain open.

## Data provenance and storage

| Signal | Source | Freshness / storage | What it does not prove |
|---|---|---|---|
| System kills and jumps | CCP ESI | Hourly aggregate; local 168-hour history | Character identity, gate position or exact event time |
| Camps/activity | Derived from ESI system kills | Snapshot age shown in queue | A confirmed gate camp |
| Small gangs | Public R2Z2 killmails | Last 30 minutes in the current browser session | Continuous pilot location or definitive gang membership |
| Fleet fights | Public R2Z2 killmails | Rolling 5/10-minute windows in current session | Official fleet classification |
| Private Hunters | Separate opt-in private relay | Relay-specific | Publicly available intelligence |

No server-side collector, shared database or cross-user public feed is included in v1.3.0. Local markers and sampled history stay in the browser. Private Hunters sharing remains separate from the public-data pipeline.

## GitHub Pages

The repository includes a workflow at `.github/workflows/pages.yml`. It builds the repository root and deploys it to GitHub Pages on pushes to `main` and manual workflow dispatch. Review the Actions run and its deployment URL after publishing. If the repository has not yet been configured for Pages with **GitHub Actions** as its build source, select that source in repository Settings → Pages.
