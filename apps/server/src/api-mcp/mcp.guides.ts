import { defaultCss } from '../bundle/bundledCss.js';
import { defaultDemoHtml } from '../bundle/bundledDemoHtml.js';

/**
 * Agent-facing Ontime guidance documents.
 *
 * These markdown resources teach agents rundown craft (ontime://style-guide), timing (ontime://guide/timing),
 * Ontime's view ecosystem (ontime://views) and how to customise views (ontime://views/customise).
 * Guidance should be concise and clear — verbosity distracts agents and users alike. Keep each document short.
 */

// The palette mirrors the editor colour picker swatches in
// apps/client/src/common/components/input/colour-input/SwatchSelect.tsx — keep in sync.
export const ONTIME_STYLE_GUIDE_MARKDOWN = `# Ontime rundown style guide

Conventions for tidy, scannable rundowns. Read before creating or restyling a rundown. Follow the user's own conventions when they have them; otherwise prefer these. When communicating with the user, be concise — short proposals beat long explanations.

## Structure

- Group events into blocks matching the show's segments; 10+ ungrouped events is a wall — propose groups.
- Set \`targetDuration\` on a group whose segment has an agreed length: the editor shows the group over or under it, and the runtime report measures the group against it. It does not change playback.
- Use \`milestone\` for non-timed markers (doors open, broadcast start), not zero-duration events.
- A \`delay\` entry is an announced change to the plan, never padding and not a record of running late (see \`ontime://guide/timing\`).
- Schedule changeovers and buffers as real events (grey; orange when technical), not invisible gaps — 5–10 min between major segments stops one overrun cascading through the day.
- Model contingency segments as \`skip: true\` events: visible in the rundown, excluded from playback, one edit to activate.
- Before show day, duplicate the rundown for rehearsal so the show copy stays clean.

## Colours

Prefer Ontime's default palette — the editor's swatches — so colours look native. Each hue has a dark/light tone pair:

| Hue | Dark | Light | Use |
| --- | --- | --- | --- |
| Red | \`#ED3333\` | \`#FF7878\` | attention: curfews, hard deadlines, broadcast-critical |
| Orange | \`#FFAB33\` | \`#FFCC78\` | technical changeovers, resets |
| Green | \`#339E4E\` | \`#77C785\` | normal show content |
| Blue | \`#3E75E8\` | \`#779BE7\` | normal show content |
| Violet | \`#8064E1\` | \`#A790F5\` | normal show content |
| Grey | \`#9d9d9d\` | \`#ececec\` | breaks, housekeeping |

- Normal segments use the calm hues (green, blue, violet). Reserve red for what genuinely needs attention and orange for changeovers.
- Use tones for hierarchy: dark tone on a group, the light tone of the same hue on its child events.
- One convention per project, applied consistently.

## Cues and titles

- Cues follow ONE convention per rundown: numeric (\`1, 2, 3\` or \`10, 20, 30\`, leaving room for insertions), semantic (\`Preset\`, \`Key 1\`, \`Lunch\`), or a deliberate mix. Dense technical shows often prefix by department (\`LX1\`, \`SND2\`, \`VID3\`). Match what the rundown already uses; ask if nothing is established.
- Cues are automation handles — external systems (Companion, OSC/HTTP) trigger events by cue name. Keep them unique and stable; warn before renaming cues on an existing show.
- Title = what happens on stage, under ~50 characters. Department/tech data goes in custom fields; \`note\` is for free-text human context.

## Custom fields

- Structured per-department data (camera, graphics, audio, speaker) belongs in custom fields — one per department, coloured to match. This powers the cuesheet and operator views.
- Reuse existing fields; never create near-duplicates (\`Cam\`, \`camera\`, \`Cameras\`).
- Data repeated in titles or notes ("CAM 2") is a sign it belongs in a custom field.
- Write values to be scannable mid-show: "CAM 2 close-up", not sentences.

## Timing

- \`linkStart\` events inside a block so schedule edits propagate.
- \`flag\` sparingly — it marks critical moments and dilutes with overuse. Flags show in the editor and cuesheet, not on the operator or display views.
- Warning and danger thresholds come from the project settings, as a time remaining or a percentage of each event's duration. Set \`timeWarning\` / \`timeDanger\` (ms remaining) on an event only when it needs its own values, eg: where a moderator would signal the speaker to wrap; \`null\` returns it to the inherited thresholds.
- Hard out? Backtime: build the closing items from the end with \`timeEnd\` + \`duration\` (Ontime calculates \`timeStart\`), protect their ends with \`timeStrategy: lock-end\`, and use \`countToEnd\` for true curfew items.

After tidying, read \`ontime://views\` and suggest views that use the new structure.
`;

export const ONTIME_VIEWS_MARKDOWN = `# Ontime views and sharing guide

Ontime renders the rundown into role-specific views at \`http://<host>:<port>/<view>\`. Recommend the right view when the user mentions a role, device, or sharing need. Paths are relative to the address the user opens Ontime at. Prefer sharing live view links over exporting static documents — everyone sees the current version, ending the conflicting-copies problem of circulated spreadsheets.

| View | Path | For |
| --- | --- | --- |
| Timer | \`/timer\` | speakers/presenters on stage: time left, the current and next title, messages |
| Backstage | \`/backstage\` | crew following schedule + notes |
| Operator | \`/op\` | department operators on phone/tablet |
| Cuesheet | \`/cuesheet\` | cross-department table editing |
| Timeline | \`/timeline\` | producers, whole-show overview |
| Countdown | \`/countdown\` | following selected events or a group |
| Teleprompter | \`/teleprompter\` | presenters reading a script |
| Studio clock | \`/studio\` | on-air studio environments |
| Project info | \`/info\` | sharing event logistics widely |

Most views are configured via URL parameters (editor and cuesheet in-app); the view's cog icon exposes the options and encodes them into the URL.

## Operator view parameters

- \`main\` / \`secondary-src\`: the two text lines — \`title\`, \`note\`, or \`custom-<fieldKey>\`.
- \`subscribe=<fieldKey>\`: highlight a custom field (repeatable).
- \`shouldEdit=true\`: long-press editing of the highlighted field.
- \`hidePast=true\`, \`showStart=true\`: trim and annotate the list.

Example for a camera operator:
\`/op?main=title&secondary-src=custom-Camera&subscribe=Camera&hidePast=true\`

Offer a link like this after creating a department custom field.

## Timer view parameters

Per-screen look, without changing other screens:
- \`keyColour\`, \`timerColour\`: background and timer colour as hex without \`#\`, eg: \`keyColour=0b1f3a\`. \`timerColour\` also replaces the warning and danger colours.
- \`font\`: a font installed on the screen's device.
- \`hideClock\`, \`hideCards\`, \`hideProgress\`, \`hideMessage\`, \`hideSecondary\`, \`hideLogo\`: \`=true\` hides that element.

Example for a branded stage screen without the clock:
\`/timer?keyColour=0b1f3a&timerColour=ff7a1a&hideClock=true\`

## URL presets

Presets save a configured view under a short alias, optionally shown in the nav menu:
- \`/<alias>\` opens the view with the preset's options.
- \`/preset/<alias>\` opens it with the options hidden, so the screen cannot reconfigure it. Cuesheet and custom view presets always open this way.

Offer to save a configured view as a preset. After the user agrees, use \`ontime_create_url_preset\` (also \`ontime_list_url_presets\`, \`ontime_update_url_preset\`), or they can manage presets in **Editor → Settings → Sharing and access → URL presets**.
Docs: https://docs.getontime.no/features/url-presets/

## Custom views

For branding or layouts beyond the built-in options: a single \`index.html\`, uploaded with \`ontime_upload_custom_view\` or in **Editor → Settings → Views → Custom views**, which Ontime serves at \`/external/<name>/\`; it can use Ontime's APIs for live data. To list one in the nav menu, create a URL preset with target \`external/<name>\` and \`displayInNav\`. Recommend for sponsor branding, unusual layouts, or LED wall graphics.
Change one with \`ontime_edit_custom_view\`, then ask the user to reload the screens which show it. To restyle views or write a custom view, read \`ontime://views/customise\`.
Docs: https://docs.getontime.no/features/custom-views/
`;

export const ONTIME_TIMING_MARKDOWN = `# Ontime timing

## Three times

- **Planned**: \`timeStart\`, \`timeEnd\` and \`duration\` in the rundown.
- **Delayed**: planned plus the delay entries before the event (\`delay\` on the event). These are the times the crew was told.
- **Expected**: when it will happen now, the delayed times moved by the offset. Gaps before an event can absorb lateness.

## Offset

Positive is behind schedule (late, over). Negative is ahead (early, under). It is measured from the delayed times, and is \`offset.current\` in \`ontime_get_timer_state\`. It is only known while an event runs: with nothing started it is 0, which does not mean the show is on time.

- **Reset offset** (editor playback controls): accept where the show is and measure from now. The expected times of what follows keep the shift and the rundown is not edited. How late the show is against the plan is then the expected minus the delayed times, from \`ontime_get_schedule_projection\`.
- **Plan** (shown after a reset): measure from the plan again.

## Delay or offset

A delay entry is an announced change to the plan. It moves the start of the events after it until a gap or a count to end event absorbs it. Delays add up, and the gap before an event absorbs up to its length, also of a delay placed right before that event: 8 minutes before an event with a 5 minute gap moves it 3. Gaps never absorb a negative delay. Applying a delay writes the new times into the plan: expected times and offset do not change, except for an event which cannot be planned at its announced start and stays on its plan. Running late is offset, not a delay entry: do not add one unless the user is announcing new times.

## Count to end

A hard deadline: the event ends at its planned \`timeEnd\`. Delays never move it, and starting late leaves less time.

## Flags and group targets

- A flag marks a critical event. The editor and cuesheet overview count down to the planned and expected start of the next one; automations can read it.
- A group's \`targetDuration\` is the agreed length of a segment. The editor shows the scheduled duration over or under it, and the report compares the actual time with it. It changes nothing on air.

## Units

- Times of day (\`timeStart\`, \`timeEnd\`, clock): ms from midnight.
- Durations, delays and offsets: ms, offsets and delays can be negative.
- \`expectedGroupEnd\`, \`expectedFlagStart\`, \`expectedRundownEnd\`: ms from midnight of the show's current day, past 24 h (86400000) for a later day.

## Which tool

- Where are we now, how late, what is live and next: \`ontime_get_timer_state\`.
- When will something happen, will we land on time, what if we cut or extend something: \`ontime_get_schedule_projection\`, with \`whatIf\` to try a change without editing. A cut also shortens the plan: compare its expected end with the planned end from before the cut.
- What actually happened: \`ontime_get_report\`.
`;

/**
 * Builds ontime://views/customise around the user's current CSS override
 */
export function makeViewsCustomiseMarkdown(userCss: string, overrideEnabled: boolean): string {
  const currentCss =
    userCss.trim() === defaultCss.trim()
      ? 'Unchanged from the example CSS.'
      : `\`\`\`css
${userCss.trim()}
\`\`\``;

  return `# Customising Ontime views

Users ask to change how their screens look; they rarely know how Ontime does it. Pick the narrowest tool for the request:

1. **One screen**: use the view's URL options (see \`ontime://views\`), eg: \`/timer?keyColour=0b1f3a&timerColour=ff7a1a\`. Give the link; it changes only the screens that open it and is undone by dropping the options. Paths are relative to the address the user opens Ontime at.
2. **Every screen of a view, or every screen**: apply CSS with \`ontime_set_css_override\`. It changes the display views, the operator view and URL presets of them at once, not the editor, cuesheet or custom views.
3. **A layout the views cannot give**: build a custom view from \`ontime://views/custom-view-template\` and \`ontime://views/data\`.

Talk about the result, not the code: say what will look different and on which screens. Do not show CSS unless the user asks for it.

## Restyle with CSS

1. The example CSS below is a sample light theme, not Ontime's defaults: copy only the variables and rules the change needs, never the whole example. Its \`--*-override\` variables in \`:root\` cover colours, fonts and the timer states for every view.
2. To change one view only, scope rules under its root class: \`.stage-timer\` (timer), \`.backstage\`, \`.countdown\`, \`.studio\` and \`.project\` (project info). If you can browse, open the view (eg: \`/timer\`) and inspect its DOM for the elements to change.
3. Before your first change, note the user's CSS and on/off state below: that is the original. Build on it rather than replacing it, unless they ask to start over. If it is off, it may be old: ask whether to bring it back or start with only the new rules. Re-read this resource before each change, as the user may have edited the CSS since.
4. Apply it with \`ontime_set_css_override\`. Open screens update without a reload. While a show is running or loaded the tool refuses: ask the user whether to change the screens on air before retrying with \`force\`. Undoing on air needs \`force\` too.
5. Ask the user to look at their screens and say whether to keep the change. To undo, apply the original CSS and on/off state, unless the user asks to undo only the latest change. If you no longer have the original, eg: in a new conversation, say so and offer \`enabled: false\` for Ontime's default look. The user can also turn the override off or edit it in **Editor → Settings → Views → View settings**.

Global classes, element nesting and \`--*-override\` variables of the display views are stable within a major version. Other selectors, and the timeline, cuesheet, operator and editor views, may change in any release.

## Example CSS

\`\`\`css
${defaultCss.trim()}
\`\`\`

## The user's current CSS override

${overrideEnabled ? 'It is on: the screens show it now.' : "It is off: the screens show Ontime's default look, not this CSS."}

${currentCss}
`;
}

/**
 * Builds ontime://views/custom-view-template with the upload rules
 */
export function makeCustomViewTemplateMarkdown(customViewMaxSizeMb: number): string {
  return `# Custom view template

For layouts the built-in views cannot give. Start from the template below, which shows everything Ontime's websocket sends. \`ontime://views/data\` explains it.
- One \`index.html\` file, at most ${customViewMaxSizeMb} MB, with only inline \`<script>\` and \`<style>\`: no external scripts, stylesheets or iframes.
- Screens may have no internet access: remove the template's remote logo and links, and keep images inline.
- Upload it with \`ontime_upload_custom_view\`, or the user can in **Editor → Settings → Views → Custom views**, under a name of lowercase letters, numbers and dashes. It is served at \`/external/<name>/\` and belongs to the loaded project.
- A view is sandboxed and cannot read the cookie: it must connect with \`window.ontimeToken\`, which Ontime writes in the page (the template does). It has the rights of the login or link which opens the view.
- Another project may have its own view under the same name: reload the page on a \`refetch\` message whose target is \`all\` (the template does).

\`\`\`html
${defaultDemoHtml.trim()}
\`\`\`
`;
}

export const ONTIME_VIEW_DATA_MARKDOWN = `# Live data for a custom view

What a custom view receives from Ontime and what it may send.

## Connect

Every address is under the same base as the page, which has a path of its own in Ontime Cloud. Always build it:

\`\`\`js
const base = location.host + location.pathname.split('/external/')[0];
const secure = location.protocol === 'https:' ? 's' : '';
const socket = new WebSocket(\`ws\${secure}://\${base}/ws?token=\${window.ontimeToken}\`);
const getData = (path) =>
  fetch(\`http\${secure}://\${base}/data/\${path}\`, { headers: { Authorization: \`Bearer \${window.ontimeToken}\` } }).then((response) => response.json());
\`\`\`

Ontime writes \`window.ontimeToken\` in the page. It has the rights of the login or link which opened the view, and is empty when Ontime has no password. When the socket closes, wait a second and connect again. Show that the data is old while it is disconnected.

A view which stays empty on an Ontime with a password was probably made for an older version: it opens \`/ws\` without a token, or reads the token from its own address. Change it to \`window.ontimeToken\`.

## Messages

Each message is JSON, \`{ tag, payload }\`. Ignore the tags you do not use.
- \`runtime-data\`: the first one has every field below, the next ones **only the fields which changed**. Merge each into what you have: \`state = { ...state, ...payload }\`. A field always comes whole.
- \`refetch\`: \`payload.target\` says what to fetch again, eg \`rundown\`, \`custom-fields\`, \`project-data\`. On \`all\`, reload the page.
- \`client-init\`: \`payload.access\` is \`write\` or \`read\`. With \`read\`, hide controls: Ontime ignores commands.

## Fields of runtime-data

All times are in milliseconds. A time of day counts from midnight where Ontime runs, so compare it with \`clock\` and never with the clock of the browser.

- \`clock\`: time of day now.
- \`timer\`:
  - \`playback\`: \`stop\`, \`armed\` (loaded, not started), \`play\`, \`pause\`, \`roll\`.
  - \`phase\`: \`none\`, \`default\`, \`warning\`, \`danger\`, \`overtime\`, \`pending\` (roll waits for the start of \`eventNow\`, which is not live yet: \`secondaryTimer\` is the time until then). Colour by phase, it follows the thresholds of the event.
  - \`current\`: time left, negative in overtime. \`elapsed\`, \`duration\`, \`addedTime\`: lengths. \`startedAt\`, \`expectedFinish\`: times of day.
  - \`timeWarning\`, \`timeDanger\`: the time left at which those phases begin.
  - Everything but \`playback\`, \`phase\` and \`addedTime\` is null when nothing is loaded.
- \`eventNow\`, \`eventNext\`, \`eventFlag\` (the next flagged event): an event or null. All are null while nothing is loaded, also \`eventNext\`: the first event is then in \`rundowns/current\`. \`id\`, \`cue\`, \`title\`, \`note\`, \`colour\` (hex or empty), \`timeStart\`, \`timeEnd\`, \`duration\`, \`delay\`, \`countToEnd\` (it ends at \`timeEnd\`, however late it starts), \`triggers\` (\`{ cycle, automationId }\`, the automations it starts), \`timerType\`, what the timer of the event shows (\`count-down\`: time left, \`count-up\`: \`elapsed\`, \`clock\`: the time of day, \`none\`: nothing), and \`custom\`, the values of the custom fields by key. A field without a value is missing or empty. The keys are in \`ontime://project/custom-fields\`.
- \`groupNow\`: the group of the live event or null, with \`title\` and \`colour\`.
- \`offset\`: \`absolute\`, positive is behind schedule. \`expectedRundownEnd\`, \`expectedGroupEnd\`, \`expectedFlagStart\`: times of day or null.
- \`rundown\`: \`selectedEventIndex\` (from 0, or null), \`numEvents\`, \`plannedStart\`, \`plannedEnd\`, \`actualStart\`.
- Any time of day in \`timer\`, \`offset\` and \`rundown\` can be past 24 h (86400000) for a later day: take the remainder before showing one.
- \`message\`: \`timer.text\` with \`timer.visible\`, \`timer.blink\` and \`timer.blackout\` (hide everything). \`timer.secondarySource\` is what to show beside the timer: \`aux1\`, \`aux2\`, \`aux3\` (that aux timer), \`secondary\` (the text in \`message.secondary\`) or null, nothing. The text stays there while it is hidden, so always check the source. With \`timer.swap\` it takes the main place and the timer goes beside it.
- \`auxtimer1\`, \`auxtimer2\`, \`auxtimer3\`: \`name\`, \`current\`, \`duration\`, \`playback\` (\`start\`, \`pause\`, \`stop\`), \`direction\` (\`count-up\`, \`count-down\`). Count \`current\` on in its direction while it plays.
- Ontime sends more, eg for its teleprompter. Ignore what is not listed here.

## Count timers

Count on from the last \`timer\` you received, also while the socket is disconnected. How often Ontime sends one may change, so never wait for the next one to move the screen:

\`\`\`js
// receivedAt = performance.now(), set whenever a message has \`timer\`
function timeLeft({ timer }, receivedAt) {
  // roll waits: this is the time until eventNow starts
  if (timer.phase === 'pending') return Math.max(timer.secondaryTimer - (performance.now() - receivedAt), 0);
  if (timer.current === null || (timer.playback !== 'play' && timer.playback !== 'roll')) return timer.current;
  const left = timer.current - (performance.now() - receivedAt);
  // roll waits at 0 for what comes next, other events for a second, since an automation may start the next one
  const waits = timer.playback === 'roll' || left > -1000;
  return waits && timer.current >= 0 ? Math.max(left, 0) : left;
}
\`\`\`

- Draw it a few times a second. Count \`clock\` on in the same way, from when \`clock\` was received.
- Round what is left up to whole seconds, \`Math.ceil(ms / 1000)\`, as the views of Ontime do, so 0 shows when the time is up. Round \`elapsed\` and \`clock\` down.
- With nothing loaded show \`--:--\`, not 0.

## More data

\`getData()\` reads what the socket does not send, once and again on \`refetch\`:
- \`rundowns/current\`: \`flatOrder\` (ids in order) and \`entries\` by id, with \`type\` \`event\`, \`group\`, \`delay\` or \`milestone\`. Leave out events with \`skip\`.
- \`custom-fields\`: the fields with their \`key\`, \`label\` and \`colour\`.
- \`project-data\`: \`title\`, \`description\`, \`info\` and more. Show the title of the show from here, do not write it in the page. \`logo\` is a file name or null, shown with \`<img src="../../user/logo/<logo>">\`. For a sponsor or brand, ask the user to set it in the project settings: an image from the internet may not load at the venue.

## Commands

A view opened with write access can control the show. Only add controls the user asked for. Send \`JSON.stringify({ tag, payload })\`:
- Playback: tags \`start\`, \`pause\`, \`stop\`, \`roll\`, \`load\`. \`start\` and \`load\` take \`'next'\`, \`'previous'\`, \`{ id }\` or \`{ cue }\`. \`start\` without a payload starts the loaded event, or resumes a paused one.
- \`addtime\` with \`{ add: 60000 }\` or \`{ remove: 60000 }\`.
- \`message\` with \`{ timer: { text, visible } }\`, or \`{ secondary, timer: { secondarySource: 'secondary' } }\`, null to hide it.
- \`auxtimer\` with \`{ 1: 'start' }\`, \`'pause'\` or \`'stop'\`.

## Before you hand it over

- Handle \`eventNow\` as null: a screen is often on before the show.
- Size text with \`vw\` and \`vh\`, long titles included. It is read from far away.
- Tell warning, danger and overtime apart by more than colour.
`;
