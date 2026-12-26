# Server test fixtures

Shared data for server tests, and snapshots of what the server does with it. Tests that need a realistic show reuse
these files, so a change to one shows in every test that reads it.

A snapshot under `__snapshots__/` changes only in a commit that says why. Update them with
`pnpm --filter ontime-server test:pipeline src/__tests__/fixtures src/__tests__/splits.integration.test.ts -u` and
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

Events with an end action are avoided, since their action runs on a timer outside the samples. Roll states come in a
later change.

## Splits

`splits/` holds two servers that were linked and then edited separately, starting from the same fixture project. Each
split lists the requests made on each side, with `at` as the time since the split. The edits run in that order, `at` is
never waited on, it is the change time heal will compare.

The test applies each side's edits to a fresh copy of the base project and works out what that side changed, by heal
unit: whole entries, the layout of each rundown (order and group entries) and project sections. Each changed unit
carries the `at` of the last edit that changed it. `splits/` snapshots show, for each side, the fields of each unit that
differ from the base.

`expectedHeal.conflicts` lists the units changed on both sides and the side heal keeps: the higher of (at, node id), so
on a tie the higher node id. Units changed on one side are taken as they are, and what is lost is the other side's
version of each conflict. The test checks that the conflicts are exactly the units both sides changed, and that each
kept side follows from the recorded times. `expectedHeal.groups` records where heal must place entries, where that is
the case under test. A test running the splits on two servers must give them the node ids in `splits/split.ts`.

Today's DELETE also removes the id from the layout. A delete changes only the entry, so an id removed from a layout
because it was deleted on that side is not a layout change.

| Plan | Split                      | Notes                                                                                                                                                                                                                                           |
| ---- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| H1   | `oneSideEdits`             |                                                                                                                                                                                                                                                 |
| H2   | `sameEntryDifferentFields` |                                                                                                                                                                                                                                                 |
| H3   | `sameEntrySameTime`        |                                                                                                                                                                                                                                                 |
| H4   | `bothReorder`              | A's layout wins and has no place for B's new entry, which heal appends to its group. Adding an entry before a linked event moves the linked event's start, so that entry counts as changed too                                                  |
| H5a  | `deleteThenEdit`           | The revived entry, mid-group, comes back where it was                                                                                                                                                                                           |
| H5b  | `editThenDelete`           |                                                                                                                                                                                                                                                 |
| H6   | `longPrepSmallFix`         | A edits last overall, B's fix is the later change to the conflicting entry                                                                                                                                                                      |
| H7   | `spreadsheetImport`        | A spreadsheet import into a rundown is an edit, not a load. A merge that provides duration resets a lock-end entry to lock-duration, so `awards` counts as changed though its data in the sheet is the same                                     |
| H8   | `settingsAndFieldRename`   | Changes with V1 (stable custom field ids): a rename will touch only the custom field definitions, and B's value will survive. Today B's value on an entry the rename did not touch is in no conflict, so it is in neither `lost[]` nor the copy |
