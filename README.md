# The Borodino Plate

An illustrated edition of *War and Peace* where the plate opens. A seated, hands-only WebXR scene for Meta Quest, about 3½ minutes long. It also runs in a desktop browser with a mouse.

Status: **M1, book and page.** A book lies open on a lamp-lit stand. A pinch turns the page, the chapter is read aloud while the line being read lights up, and the reading pauses when the headset comes off. The narration and the plate image are placeholders. The plate cannot be opened yet.

## Run it

Node 20.19 or later.

```bash
npm install
npm run dev          # https://localhost:8081
```

`npm run dev` serves three ways of looking at the same build:

| Mode | How | Input |
| --- | --- | --- |
| Plain desktop | Open the page. Do nothing else. | Drag to look, click to pinch. |
| Headset simulator | Open the page on `localhost` and press **Enter VR** (or the simulator's own **Enter XR** pill). | The simulator's on-page hands and controllers. |
| Real headset | Open the `Network` URL from the dev server in the Quest browser and press **Enter VR**. Not yet tried on a device; expect a certificate warning for the local HTTPS address. | Point and pinch, or a controller trigger. |

The simulator is injected by the dev server only. To see exactly what a visitor without a headset gets:

```bash
npm run build && npm run preview
```

Other scripts:

```bash
npm test             # unit tests for the logic: state machine, timing, layout, narration, presence, geometry
npm run typecheck    # tsc, no output
npm run third-party  # refresh the dependency tables in THIRD_PARTY.md
```

## Content

Everything shown or spoken is a static file under `public/content`. Nothing is fetched from a service.

| File | What it holds |
| --- | --- |
| `book.json` | Every string on the pages: title page, half-title, the page text as paragraphs, and which plate faces it. |
| `page.wav` | The narration for the page. **Placeholder: silence.** Any format the browser plays will do; name it in `book.json`. |
| `page.timing.json` | When words begin, so the right line lights up. **Placeholder: an even pace.** |
| `plates/<id>/meta.json` | Title, painter, year, real canvas size in cm, scene type. |
| `plates/<id>/plate.jpg` | The painting. **Placeholder: a gradient.** |

`node scripts/make-placeholders.mjs` regenerates any placeholder that is missing. It never overwrites a file unless you pass `--force`.

### Timing a real recording

`page.timing.json` lists when words begin. Words are counted across the whole page text from 0; line breaks are not in the file, so the type can change without retiming.

```json
{ "duration": 44.3, "anchors": [[0.6, 0], [7.1, 16], [31.9, 81]] }
```

Each anchor is `[seconds, wordIndex]`. Words between two anchors are spread evenly. One anchor at the first word of each sentence follows a natural reading closely; one per word is exact. The file is checked on load. A mistake stops the experience at startup, with a console message that names the anchor.

### Page size

The legibility rule is 24 mm of em per metre of viewing distance. About 105 words at that size need a text block roughly 25 cm wide and 22 cm tall, so the book is a large folio: each page is about 30 × 32 cm. `src/book/geometry.test.ts` fails if any corner of a page is too far from the eye for its type size. Sizes and placement are in `src/config.ts`.

## Rules this build keeps

- **Point-and-pinch only.** Every interaction is a ray on a visible target plus a pinch. Use `PinchTarget` (`src/platform/pinch.ts`) for all of them; it also handles the mouse and controller cases. Do not listen for `click` directly: the pointer library drops any press longer than 300 ms.
- **One state machine** (`src/experience/machine.ts`) owns the states, the timed transitions between them, and which targets can be pinched. Nothing can be pinched during a transition.
- **Seated and fixed.** No locomotion, no grabbing. `SeatSystem` recentres the viewer on the seat when a session starts.
- **Nothing from third-party servers at runtime.** Hand models, fonts and content are served from this build.
- **Never wait on sound.** If the browser blocks audio, or the clip is missing, the page still reads along in silence.
- **Plate assets load in the page state, never before,** so the opening is not held up by them.
- **No brand names or logos** in the UI or in shipped assets.
- **Every third-party dependency and asset is listed** in [`THIRD_PARTY.md`](THIRD_PARTY.md).

## Layout

```
src/
  index.ts                 boot: world options, systems, the experience
  config.ts                every tunable number
  experience/
    machine.ts             the state machine
    experience.ts          the states so far (book, page) and what they drive
  book/
    book.ts                the book: three sheets, the page turn, the lit line, the plate print
    geometry.ts            where the book and its pages are; the curl of the turning leaf
    stand.ts               reading stand and lamp
    pageCanvas.ts          draws the printed pages
    pageMaterial.ts        paper shader with the band of light
    layout.ts              line breaking and justification
    timing.ts              narration timing file
    narration.ts           plays the clip, keeps time without it if it must
    fonts.ts               the book typeface
  content/
    content.ts             loads and checks the files under public/content
  platform/
    stage.ts               the two scene roots: pinchable content, and heavy backdrop
    pinch.ts               PinchTarget: the one interaction
    seat.ts                recentre on session start
    presence.ts            is the viewer there? (headset on, tab visible)
    desktopLook.ts         mouse and touch look when there is no headset
    inputVisuals.ts        local hand models, stand-in controllers
    enterXr.ts             the Enter VR button and the desktop hint
  dev/
    simulatorCompat.ts     lets the desktop simulator start a session
  gaussianSplatLoader.ts   from the starter kit, unchanged; not loaded until a splat scene needs it
  gaussianSplatAnimator.ts from the starter kit, unchanged
  uiPanel.ts               from the starter kit: keeps UI drawn over splats
public/content/            text, narration, plates (see Content)
public/input-profiles/     hand models (MIT)
scripts/
  make-placeholders.mjs    stand-in narration and plate image
  third-party.mjs          generates the tables in THIRD_PARTY.md
```

Content goes under the `stage` root if it can be pinched and under `backdrop` if it is heavy and only looked at. Only the stage is raycast.

## Credits

Started from the [SensAI WebXR world-models starter kit](https://github.com/V4C38/sensai-webxr-worldmodels) (MIT), which brings IWSDK, SparkJS and Three.js together with Vite. Its licence notice is in [`LICENSE`](LICENSE). Full list of third-party code and assets: [`THIRD_PARTY.md`](THIRD_PARTY.md).
