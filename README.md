# NØRTH-BLACK-OPS

## Repository status

This repository now contains the **v1.1.2 single-file application entry point** (`index.html`) plus the **v1.2.0 Hunting Intelligence design/research specification**. The app is the supplied v1.1.2 source; v1.2.0 research features are not yet integrated as live functionality.

The v1.2.0 bundle supplied for publication describes an interactive prototype with three visual directions (AEGIS, ABYSS and FIELD OPS), hunting opportunity scoring, suspected camps, small-gang timelines and fleet-fight alerts.

### Important limitations

- The v1.2.0 prototype data (scores, killmail counts, participants, timestamps and map geometry) is synthetic.
- Its map is schematic, not a verified EVE stargate map.
- The design lab does not connect to CCP ESI or zKillboard.
- It does not update or replace the v1.1.2 production website.
- The supplied archive contains the v1.1.2 single-file application as `NORTH-BLACK-OPS-index-v1.1.2.html`; it is now published as the repository-root `index.html`.
- The design-lab preview images and original ZIP bundle have not been separately committed. The root app is the supplied v1.1.2 HTML; no new ESI integration is claimed.

## Published documentation

- [Hunting intelligence model](docs/HUNTING-INTELLIGENCE-MODEL.md)
- [Theme options](docs/THEME-OPTIONS.md)
- [Theme decision](THEME-DECISION.md)
- [Changelog](CHANGELOG.md)
- [Prototype test report](TEST-REPORT.txt)

## Direction

AEGIS is the recommended visual foundation. Production integration should extend the existing AEGIS application rather than replace it with a separate design laboratory.

Public ESI aggregates and public killmail feeds must be presented with source age, confidence and provenance. Inferred camps and engagements must remain labelled as suspected/classified events, not confirmed CCP telemetry.
