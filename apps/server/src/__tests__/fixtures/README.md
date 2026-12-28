# Server test fixtures

Shared data for server tests, and snapshots of what the server does with it. Tests that need a realistic show reuse
these files, so a change to one shows in every test that reads it.

A snapshot under `__snapshots__/` changes only in a commit that says why. Update them with
`pnpm --filter ontime-server test:pipeline src/__tests__/fixtures -u` and
review the diff. CI fails on a missing or changed snapshot.

## Projects

`projects/` holds whole projects at the current version, typed as `DatabaseModel` so a schema change breaks the
typecheck instead of leaving a stale file. Load one into a test server with `loadFixtureProject(server, name)`.

| Project         | What it is for                                                                                                                                                                                                                            |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `threeEvents`   | The smallest show: three events back to back                                                                                                                                                                                              |
| `allEntryTypes` | A conference day with every entry type, event option and custom field type: groups (one empty), milestones and delays at the top level and in a group, count to end, load next and play next, skipped, linked, lock end, a second rundown |
| `multiday`      | An overnight show running into the second and third day                                                                                                                                                                                   |
| `needsRepair`   | The broken references a corrupt file can hold: an entry in no list, a group in a group, a missing nested id, a repeated id                                                                                                                |
| `largeProject`  | `makeLargeProject()`, 2,000 events with long notes, larger than one websocket message (256 KB inbound limit)                                                                                                                              |

Built from the current factories, a valid project parses to itself: nothing repaired, migrated or dropped. A server
serves each one back the same. Snapshots, per project:

- `metadata/`: the times, days, delays and gaps each rundown derives for its entries, and its playable order.
- `repair/`: what the parser reports while repairing `needsRepair`.

## Restore points

`restorePoints.ts` holds saved playback states (`RuntimeRestore`) on the fixture projects. The test resumes from each
one as the app does at startup, then updates the timer at fixed instants. `resume/` records the timer, offset, loaded
events and phase at each instant. Updating at every third instant, with the clock a few milliseconds late, must give the
same values at the instants both share. What the runtime saves after resuming must read back as the restore point.

Events which move on when they finish are avoided, since their automation runs outside the samples.
