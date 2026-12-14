# Persistent intelligence backend

## Provision once
1. Create a Cloudflare D1 database named `nbo-intelligence`.
2. Copy its database ID into `backend/wrangler.toml` (replace the placeholder).
3. Add GitHub Actions secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. Token permissions: Workers Scripts Edit and D1 Edit.
4. Deploy with the **Deploy intelligence backend** workflow.
5. Set the Worker secret: `npx wrangler secret put INTEL_REPORT_TOKEN --config backend/wrangler.toml`.
6. In AEGIS > PULSE, save the deployed Worker URL under **INTELLIGENCE API URL**.

## Collection
- R2Z2 runs once per minute. It bootstraps once from the documented sequence pointer, then reads sequential files (maximum 30 per invocation). At the live edge, the first 404 ends the run without advancing; the next run retries the same sequence after at least one minute. Killmail IDs are deduplicated.
- ESI runs hourly and stores the union of systems appearing in kills, jumps or sovereignty, so traffic-only systems are retained. System kills, jumps and sovereignty are kept for 90 days; server status is sampled alongside them.
- Up to 168 hourly samples are served to the map. Each hour retains the top 150 systems for kill activity and top 150 for traffic in the compact history response.
- Killmail raw records are retained for 90 days. Sequence cursor and source timestamps persist in D1.

## API
- GET /api/v1/health
- GET /api/v1/summary — collector status, counts, recent killmails
- GET /api/v1/esi — latest system-wide ESI snapshot
- GET /api/v1/history — up to 168 hourly samples (top 150 systems per activity metric per hour)
- Server status and sovereignty are sampled alongside ESI; server status is exposed in the collector summary.
- GET /api/v1/intelligence — suspected camps (60-minute evidence window), inferred organisation trails (24-hour window), forming/active fight clusters (10-minute window)
- GET/POST /api/v1/reports — private reports, requires Authorization: Bearer <INTEL_REPORT_TOKEN>

## Interpretation
Camp detection is suspected only: repeated attacker participation plus multiple killmails in one system. It cannot identify a gate. Gang trails are inferred from attacker organisation associations, not continuous movement. Fight labels are killmail heuristics. zKillboard coverage is incomplete; no killmail does not mean safe.

## Not yet included
- No initial 90-day killmail backfill is performed; persistent history begins when the collector is provisioned. The collector stores forward from its recent R2Z2 bootstrap.
- Daily R2Z2 archive recovery for a cursor older than the ephemeral retention window is not yet automated.
- ESI war relationships are not yet collected. Current political context is hourly sovereignty ownership only.
- Prediction feedback storage is provisioned, but automatic prediction outcome evaluation and score calibration are not active yet.
