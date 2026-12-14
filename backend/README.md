# Persistent intelligence backend

## Provision once
1. Cloudflare D1 database `nbo-intelligence` is provisioned in the EU region.
2. Worker `north-black-ops-intel` is deployed and bound to D1.
3. workers.dev subdomain `northblackops` is enabled.
4. Cron collection runs every minute for R2Z2 and hourly for ESI.
5. Worker secret `INTEL_REPORT_TOKEN` is provisioned. Enter its value in the private report token field in AEGIS when submitting or viewing private reports.
6. AEGIS defaults to the deployed Worker URL and refreshes backend intelligence automatically.

## Collection
- R2Z2 runs once per minute. It bootstraps from the documented sequence pointer, then reads sequential files (maximum 30 per invocation). At the live edge, a 404 ends the run without advancing; the next run retries the same sequence. Killmail IDs are deduplicated.
- Historical recovery runs alongside the live R2Z2 collector every minute. It indexes one daily R2Z2 archive at a time, beginning 90 days behind UTC today, and queues ID/hash pairs in D1. It resolves up to 30 queued hashes per run through the public ESI killmail endpoint (three concurrent requests maximum), deduplicates against live-feed records, retries transient errors up to five times, records permanent failures/missing killmails, and exposes progress in `/api/v1/summary`. Archive ingestion is incremental to avoid large archive downloads or request bursts.
- ESI runs hourly and stores the union of systems appearing in kills, jumps or sovereignty, so traffic-only systems are retained. Requests calculate the ESI compatibility date using CCP's 11:00 UTC rollover, avoiding future-date rejections before downtime. System kills, jumps and sovereignty are kept for 90 days; server status is sampled alongside them.
- Up to 168 hourly samples are served to the map. Each hour retains the top 150 systems for kill activity and top 150 for traffic in the compact history response.
- Killmail raw records are retained for 90 days. Sequence cursor and source timestamps persist in D1.

## API
- GET /api/v1/health
- GET /api/v1/summary — collector status, archive backfill progress, counts, recent killmails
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
