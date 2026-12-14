# NØRTH-BLACK-OPS

## AEGIS Map Command — v1.3.0

The repository root `index.html` is now the AEGIS production application. AEGIS is the permanent design direction: map-first command cockpit, tactical graphite surfaces, lime hunting signals, amber camp warnings, violet gang tracking and red fleet-fight alerts.

### Command interface

- **Map command:** the existing CCP SDE-backed New Eden map, system search, projection controls and true-space jump-range planning remain in place.
- **Hunting queue:** ranked opportunity candidates, suspected camps and activity clusters, with a separate confidence label and data age.
- **Map tags:** `HUNT`, `CAMP?`, `ACTIVITY`, `GANG TRACK` and `FLEET FIGHT` labels are drawn at observed solar-system locations.
- **Small-gang timeline:** public killmail clusters are grouped by dominant corporation/alliance and show systems observed plus the last-seen system. This is an inferred association, not continuous pilot tracking.
- **Fleet-fight alert:** forming and active engagements are highlighted in the alert strip. The **ARM ALERTS** control starts the optional public R2Z2 feed and requests browser-notification permission.
- **Existing tools:** Black Ops routing, jump fuel, fatigue timers, private Hunters relay, Intel, Kills and PULSE remain available.

### Public-data behaviour and limits

- **CCP ESI:** system kills and jumps are hourly system aggregates. The app takes a public sample on first load when no local sample history exists, limits sampling to once per UTC hour, and stores up to 168 hours of compact history in that browser. ESI does not identify a character or the gate where an event occurred.
- **Hunting index (0–100):** a relative opportunity ranking, not a probability of finding or killing a target. It weights NPC activity (30), ship/pod-loss signal (25), traffic (15), repeated hourly activity (15) and selected-hull jump-range access (15). Missing history or an unset origin contributes no points for that factor. Scores are normalized against the current candidate set.
- **Confidence:** shown separately from score and based on the number of locally retained hourly samples for that system. A new browser or a single sample will normally show low confidence.
- **Camp/activity tags:** suspected camps use a system-level ESI signal (at least 3 ship kills plus a pod kill); larger ship-kill totals are shown as activity clusters. These are not gate-confirmed camps.
- **Small gangs:** inferred from at least 2 public killmails in 30 minutes and 3–15 distinct attackers. Cross-system tracking associates killmails by the dominant attacker corporation/alliance and reports the last-seen system. It can mis-group unrelated pilots from the same organisation.
- **Fleet fights:** forming requires at least 3 killmails in 5 minutes, 12 distinct pilots and 2 sides. Active requires at least 8 killmails in 10 minutes, 20 distinct pilots and 2 sides. These are configurable heuristics in the application, not official CCP classifications.
- **R2Z2:** optional, browser-side public feed. It runs only while the page is open and may be unavailable where browser CORS or the service blocks access.
- **No server-side collector:** public data is fetched in the browser; history and local markers are stored in that browser. There is no central database or shared live-intelligence backend in this release.
- **Private Hunters data:** remains a separate, opt-in private relay. It is not merged into the public ESI/killmail feed.

### Deployment

A GitHub Actions workflow deploys the repository root to GitHub Pages on pushes to `main` and on manual dispatch. Check the **Actions** tab for the deployment run and its published page URL.

See [AEGIS implementation and operating notes](docs/AEGIS-DEPLOYMENT.md), [hunting intelligence model](docs/HUNTING-INTELLIGENCE-MODEL.md), [theme options](docs/THEME-OPTIONS.md), [theme decision](THEME-DECISION.md), [changelog](CHANGELOG.md) and [test report](TEST-REPORT.txt).
