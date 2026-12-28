# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Seeded Station atlas fixture, narrated deterministic handoff demo, generated MCP config, and console notes/evidence
- 0.3 console first-run guidance, role queues, task search/sort, refresh, claim-expiry recovery and clearer recovery text
- Reliability tests for pagination boundaries, retries and transport consistency
- Work-package README, scanner classification and packaging notes
- Docs search result navigation and generated section anchors for the adoption path
- Live Cursor agent CLI workflow notes, local source links, and a working-tree distribution copy
- MCP write tools no longer advertise themselves as unconditionally idempotent
- First-run path starts HTTP before the demo, copies keys without printing them, and shows project tasks before the create-task form
- Wrong Node versions stop with a recovery message before SQLite loads. The live agent path uses an isolated workspace and fixture

### Added in 0.2

- Local headless work service under `repo-map/work` with projects, tasks, dependencies, claims, review and activity
- JSON lines, loopback HTTP and MCP transports over one command layer
- Human console, landing page and generated documentation site
- Backup, restore and seed commands for a local workspace
- Work-package CI for typecheck, build, tests, docs and restore

### Changed

- Root README describes the local work product and console workflow
