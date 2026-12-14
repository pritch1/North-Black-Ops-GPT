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
- ESI runs hourly and stores system kills, jumps and sovereignty for 90 days.
- Killmail raw records are retained for 90 days. Sequence cursor and source timestamps persist in D1.

## API
- GET /api/v1/health
- GET /api/v1/summary — collector status, counts, recent killmails
- GET /api/v1/esi — latest system-wide ESI snapshot
- GET /api/v1/history — up to 168 hourly samples (top 150 systems per activity metric per hour)
- Server status and sovereignty are sampled alongside ESI; server status is exposed in the collector summary.
- GET /api/v1/intelligence — suspected camps, inferred organisation trails, forming/active fight clusters
- GET/POST /api/v1/reports — private reports, requires Authorization: Bearer <INTEL_REPORT_TOKEN>

## Interpretation
Camp detection is suspected only: repeated attacker participation plus multiple killmails in one system. It cannot identify a gate. Gang trails are inferred from attacker organisation associations, not continuous movement. Fight labels are killmail heuristics. zKillboard coverage is incomplete; no killmail does not mean safe.
