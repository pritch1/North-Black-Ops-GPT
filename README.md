# NØRTH-BLACK-OPS

## Repository status

This repository currently publishes the **v1.2.0 Hunting Intelligence design/research specification**. It is not the production application release.

The v1.2.0 bundle supplied for publication describes an interactive prototype with three visual directions (AEGIS, ABYSS and FIELD OPS), hunting opportunity scoring, suspected camps, small-gang timelines and fleet-fight alerts.

### Important limitations

- The v1.2.0 prototype data (scores, killmail counts, participants, timestamps and map geometry) is synthetic.
- Its map is schematic, not a verified EVE stargate map.
- The design lab does not connect to CCP ESI or zKillboard.
- It does not update or replace the v1.1.2 production website.
- The supplied archive references an `index.html` entry point, but that file is absent from the archive. The archive contains a separate `NORTH-BLACK-OPS-index-v1.1.2.html` file.
- The current GitHub publication therefore records the research/specification and test notes; it must not be treated as a complete runnable release.

## Published documentation

- [Hunting intelligence model](docs/HUNTING-INTELLIGENCE-MODEL.md)
- [Theme options](docs/THEME-OPTIONS.md)
- [Theme decision](THEME-DECISION.md)
- [Changelog](CHANGELOG.md)
- [Prototype test report](TEST-REPORT.txt)

## Direction

AEGIS is the recommended visual foundation. Production integration should extend the existing AEGIS application rather than replace it with a separate design laboratory.

Public ESI aggregates and public killmail feeds must be presented with source age, confidence and provenance. Inferred camps and engagements must remain labelled as suspected/classified events, not confirmed CCP telemetry.
