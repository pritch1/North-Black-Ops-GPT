# NØRTH-BLACK-OPS

## AEGIS Map Command — v1.5.0

The repository root `index.html` is now the AEGIS production application. AEGIS is the permanent design direction: map-first command cockpit, tactical graphite surfaces, lime hunting signals, amber camp warnings, violet gang tracking and red fleet-fight alerts.

### Data reliability

- **90-day archive recovery:** daily zKillboard archive indexes are processed incrementally alongside the live feed, with ESI hash resolution, deduplication, retries and visible progress in AEGIS source health.

### Command interface

- **Map command:** the existing CCP SDE-backed New Eden map, system search, projection controls and true-space jump-range planning remain in place.
- **Hunting queue:** ranked opportunity candidates, suspected camps and activity clusters, with a separate confidence label and data age.
- **Map tags:** `HUNT`, `CAMP?`, `ACTIVITY`, `GANG TRACK` and `FLEET FIGHT` labels are drawn at observed solar-system locations.
- **Small-gang timeline:** public killmail clusters are grouped by dominant corporation/alliance and show systems observed plus the last-seen system. This is an inferred association, not continuous pilot tracking.
- **Fleet-fight alert:** forming and active engagements are highlighted in the alert strip. The **ARM ALERTS** control starts the optional public R2Z2 feed and requests browser-notification permission.
- **Existing tools:** Black Ops routing, jump fuel, fatigue timers, private Hunters relay, Intel, Kills and PULSE remain available.

### Public-data behaviour and limits

- **CCP ESI:** system kills and jumps are hourly system aggregates. The app refreshes the current public snapshot on page load, stores at most one historical sample per UTC hour, and keeps up to 168 hours of compact history in that browser. ESI does not identify a character or the gate where an event occurred.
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

 
## Persistent intelligence backend (v1.5)

The optional Cloudflare Worker and D1 backend adds always-on collection without changing the GitHub Pages map host.

- R2Z2 sequence collector: scheduled every minute, stores deduplicated raw killmail records and the last processed sequence in D1. It starts with a small recent bootstrap window, then advances sequentially. At the live edge it stops on the first 404 and waits for the next scheduled invocation; it never skips a sequence.
- ESI collector: hourly snapshots of system kills, jumps and sovereignty, with 90-day retention.
- Intelligence API: recent killmails, latest ESI snapshot, 168-hour ESI history, suspected multi-indicator camps, 24-hour organisation-associated trails and 10-minute forming/active fight clusters.
- Next-system watch tags: adjacent systems to the last inferred organisation sighting, ranked using hourly traffic and loss signals. These are low-confidence route hypotheses, not movement confirmations.
- Separate map assessments: hunting opportunity, hostile exposure and Black Ops suitability. Suitability remains unassessed until a jump origin/hull range is known.
- Private human reports: separate D1 table and token-protected read/write API. Public API responses never include private reports.
- Provenance: source and collection timestamps are returned independently. ESI remains hourly system-wide data; zKillboard remains incomplete public killmail coverage. Sovereignty ownership and server status are sampled; wars are not yet ingested.

### Backend setup

1. Create a Cloudflare D1 database named `nbo-intelligence`.
2. Copy its database ID into `backend/wrangler.toml`.
3. In the GitHub repository, add Actions secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The API token needs Workers Scripts: Edit and D1: Edit.
4. Add the Worker secret `INTEL_REPORT_TOKEN` (a long random value) using `npx wrangler secret put INTEL_REPORT_TOKEN --config backend/wrangler.toml`.
5. Run the **Deploy intelligence backend** GitHub Actions workflow, or deploy from `backend/` with Wrangler.
6. Open PULSE in AEGIS, enter the deployed `workers.dev` URL in **INTELLIGENCE API URL**, and connect.

Apply the initial schema once with:
```sh
npx wrangler d1 execute nbo-intelligence --remote --file=backend/schema.sql --config backend/wrangler.toml
```

The backend is not active until a Cloudflare account, D1 database, GitHub deployment secrets and the report token are configured. No credentials are stored in this repository. See `backend/README.md`.
