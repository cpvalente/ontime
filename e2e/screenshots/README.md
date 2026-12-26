# Product screenshots

Run from the repository root after installing dependencies and the Playwright Chromium browser:

```sh
pnpm --filter ontime-ui build
node e2e/screenshots/capture.mjs
```

The command starts a separate server on a free port with a temporary data directory, loads the
built-in demo project, stages playback, and captures the navigation views and supplemental examples at 1920 × 1080.
The server and temporary data directory are cleaned up when the command finishes.

Set `CAPTURE_SCALE=2` for 3840 × 2160 images, the size of the documentation view screenshots.

Outputs go to `automated-screenshots/demo/` (ignored by Git): fifteen numbered PNGs, an HTML gallery,
an overview image, and a JSON report. The editor has a capture for Run, for Edit and for Run with the table.
On failure, the last browser screen is saved as `failure.png`.

## Keep the demo as the source

Improve `apps/server/src/models/demoProject.ts` and `demoRundowns.ts` when the demo lacks useful
content. The capture script must not patch the demo project or rundown. It verifies that capture
leaves those unchanged. Only runtime controls and supported view options are configured:

- Playback history starts with Pre-show Countdown and Welcome, followed by Session 1.
- Session 2 is the next flagged event; the titles in the editor show the time until it.
- Auxiliary timers use short names: Q&A, Break and Reset. Only Q&A runs; Break and Reset are ready but stopped.
- Run and Edit use List view; Run table and Run delayed use Table view.
- Each editor capture reveals the current event through the app's navigation and checks it sits near the top.
  Edit also scrolls the list, since navigation leaves an event which is already in view where it is.
- Operator shows notes and the Video Notes custom field; Countdown subscribes to the upcoming demo events, and the single-event capture only to Lunch.
- Every table hides the Script custom field, whose presenter scripts would stretch its rows; the teleprompter reads it.
- The shared teleprompter script is built while staging, so its reading position sits at the loaded event before the runtime baseline is taken. Teleprompter uses the default local role, paused on the Session 1 script.
- The secondary message asks the speaker to slow down for the interpreters.
- The main timer message is empty and disabled; only the secondary message is enabled, using the default Timer view.
- Timeline uses fixed-size mode to show the whole rundown, with event notes as secondary text.
- Controls are blurred before capture so no input or button has a focus outline.

The clock is fixed at **17 October 2026, 11:32:45 Europe/Oslo**, with **27:15** remaining in Session 1.
`clock.mjs` overrides Date only in the spawned screenshot server, leaving normal server behaviour
unchanged. In the browser, Playwright fixes `Date` and an init script freezes `performance.now()`,
which the client adds to the server's clock to tick locally: the displayed clock and animated progress
stay exactly where the server published them, however long a capture takes. Capture
checks the displayed clock, the upcoming flag, image loading, browser errors, and identical runtime
state before and after the set, including restoration after the delayed scenario.

## Website and documentation coverage

The default run produces **15 captures**: the eleven standard views above, two supplemental
feature examples, the Teleprompter view and a single-event Countdown. Use the standard captures for both the website and the documentation's plain
view screenshots; no second set is needed for documentation. Keep existing filenames 01–14 stable; new captures are appended.

| Capture                         | Intended use                                                  | Staged state                                                                                                       |
| ------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 01–11: standard views           | Website view gallery and unannotated documentation view pages | Approved on-time demo profile                                                                                      |
| 12: Cuesheet — Video department | Website collaboration example                                 | Edit mode; schedule, notes and Video Notes visible; Audio Notes and PowerPoint fields hidden through table options |
| 13: Editor — Run delayed        | Website delay-management example                              | Run table with Show delayed times enabled and five minutes added to Session 1                                      |
| 14: Teleprompter                | Documentation view page                                       | Local role showing only the loaded event, the Session 1 script paused with the reading marker on its first line    |
| 15: Countdown — single event    | Documentation view page                                       | Countdown subscribed to Lunch only, with no secondary text                                                         |

The department example configures visible columns only; it does not represent a restricted-access
sharing preset. Widen Title and Note by 200px each and Video Notes by 300px using the table
resize handles so the useful columns fill the frame. Keep the populated demo content and clear
focus after menus have closed and clock refreshes have finished.

The delayed example keeps the same fixed clock, flags, auxiliary timers and messages. Its remaining
time is **32:15**, with five minutes added and later expected times. The script checks the offset
and expected finish, records each capture's scenario and runtime, removes the added time after
capture, and requires the final runtime to match the original baseline. Project/rundown data stays
unchanged throughout. Review both supplemental images as well as the core visual checks above.

Multiple-rundown examples and annotated documentation images are outside this set. Updating image
placements on the website or documentation is a separate task; generating these files does not
publish them.
