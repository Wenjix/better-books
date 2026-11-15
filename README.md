# The Borodino Plate

An illustrated edition of *War and Peace* where the plate opens. A seated, hands-only WebXR scene for Meta Quest, about 3½ minutes long. It also runs in a desktop browser with a mouse.

Status: **M3, notes and sound.** A book lies open on a lamp-lit stand. A pinch turns the page and the chapter is read aloud. A pinch on the plate lifts it off the page to hang flat at its real size; it then opens into a relief with real depth and wraps round the viewer. Inside, a few rings glow on details of the painting and each opens a short note. Wind, distant guns and interface sounds play through one mixer. A pinch on the book closes the plate. The narration, the plate images, their depth maps and every sound are placeholders. Marks and the second plate are not built yet.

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
npm test             # unit tests for the logic and the offline scripts
npm run typecheck    # tsc, no output
npm run depth -- <file.exr>   # turn a float EXR depth map into the 16-bit PNG the build reads
npm run check:content         # fail if the content under public/content breaks a rule
npm run placeholders # write any placeholder asset that is missing
npm run third-party  # refresh the dependency tables in THIRD_PARTY.md
```

### Debug switches

Add these to the URL. None of them is on by default.

| Parameter | What it does |
| --- | --- |
| `?plate=test` | Load `content/plates/test` instead of the plate `book.json` names. Any plate folder works; no code changes. |
| `?state=inside` | Start in a state (`book`, `page`, `plate`, `inside`), skipping the animations. |
| `?open=0.5` | Start inside with the relief this far open, 0 to 1. |
| `?debug` | Desktop only: a panel with a slider for every tunable, a **depth only** switch, cut or stretch at depth edges, head-offset sliders to see parallax without a headset, and a statistics line (frame rate, draw calls, the relief's draw calls and vertex count, GPU resource counts). |

They combine: `https://localhost:8081/?plate=test&state=inside&debug`.

### Tunables

`src/tunables.ts` holds the numbers worth tuning by eye: the canvas distance `D0`, `near`, `far`, the coverage angle, the depth-edge threshold, the blur, and every duration in the lift, hold, open and close sequence. Save the file while `npm run dev` is running and the values apply at once, without a reload. The debug panel moves the same values.

## Content

Everything shown or spoken is a static file under `public/content`. Nothing is fetched from a service.

| File | What it holds |
| --- | --- |
| `book.json` | Every string on the pages: title page, half-title, the page text as paragraphs, and which plate faces it. |
| `page.wav` | The narration for the page. **Placeholder: silence.** Any format the browser plays will do; name it in `book.json`. |
| `page.timing.json` | When words begin, so the right line lights up. **Placeholder: an even pace.** |
| `plates/<id>/meta.json` | The plate: see the contract below. |
| `plates/<id>/plate.jpg` | The painting. **Placeholder: a plain landscape.** |
| `plates/<id>/depth.png` | Its depth map, 16-bit greyscale. **Placeholder: sky over a ground ramp.** |
| `plates/<id>/notes.json` | Its notes, if `meta.json` names the file. |
| `plates/test/` | A test plate: bold shapes standing at three distances, with a matching depth map and three notes. |

`npm run placeholders` regenerates any placeholder that is missing. It never overwrites a file unless you pass `--force`.

### A plate

```json
{
  "id": "hess",
  "title": "The Battle of Borodino",
  "artist": "Peter von Hess",
  "year": 1843,
  "image": "plate.jpg",
  "widthCm": 355,
  "heightCm": 200,
  "scene": "relief",
  "depth": { "file": "depth.png", "bits": 16, "whiteIsFar": true },
  "notes": "notes.json"
}
```

- `image` and `depth` must share the same framing and proportions. `widthCm` and `heightCm` describe the picture as supplied, after any crop; the flat canvas hangs at that size.
- The picture should be no larger than 4096 px on its long side. A larger one is drawn at 4096 with a console warning.
- Depth must be 16-bit. An 8-bit depth map is refused at load, because it shows as steps.

### Notes

`notes.json` is a list of at most four notes:

```json
[{ "id": "tree", "u": 0.2, "v": 0.4, "text": "At most twenty-five words.", "source": "Where the claim comes from." }]
```

`u` and `v` say where on the picture the note is pinned, from 0 to 1. They are image coordinates, as an image editor shows them: `u` from the left edge, **`v` from the top edge**. `source` is required. It is never shown in the headset; it is for the credits.

A ring appears on each point three seconds after the plate has opened. The ring is about 1.5° across and takes a pinch anywhere within 4°. A note opens about 2 m away, inside 20° of straight ahead, never over its own ring. It closes on a pinch anywhere, a second pinch of its ring, or after 8 seconds. While it is open the voice waits.

### Checking content

`npm run check:content` reads everything under `public/content` and fails, with one line per problem, when:

- a note has no source, runs past 25 words, sits outside the picture, or shares an id; or a plate has more than four notes;
- a file that another file names is missing;
- a picture is larger than 4096 px on its long side, or its proportions do not match `widthCm` and `heightCm`;
- a depth map is not a 16-bit greyscale PNG, or not in the picture's proportions;
- the timing file does not match the page text.

### Sound

One mixer, three buses under a master: narration, ambient and interface. Their gains are in `src/tunables.ts` (1.0, 0.35 and 0.5). The ambient bed follows how far the plate is open and ducks by half while the voice is speaking. Nothing makes a sound before the reader's first gesture, and everything falls silent when the headset comes off or the tab is hidden.

Every sound except the narration clip is synthesised in code as a placeholder (`src/sound/synth.ts`): wind, distant guns placed inside the canvas, and the page turn, lift, open, pinch and note sounds. No sound file is downloaded.

### Depth from an EXR

```bash
npm run depth -- path/to/depth.exr                # writes path/to/depth.depth.png and prints the "depth" entry
npm run depth -- path/to/depth.exr --plate hess   # writes the plate's depth.png and updates its meta.json
```

The command prints the size, channels, compression, minimum and maximum, mean, median, the 2nd and 98th percentiles, how many values are zero or not finite, and the medians of the top and bottom rows with a guess at which way depth runs. It normalises between the two percentiles, clamps the rest, and always writes white as far. If larger numbers in your file mean nearer, add `--flip`. `--channel <name>` picks a channel when the file has several; `--low` and `--high` set the range by hand. It reads scanline files in the compressions three.js's EXR reader supports (uncompressed, ZIP, RLE, PIZ, DWA); uncompressed and ZIP are covered by tests here.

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
- **From the seat, depth changes nothing.** Every vertex of the relief moves only along the line from the seated eye through its place on the flat canvas, so depth shows through head movement and stereo alone (`src/relief/math.ts`). The relief is one mesh and one draw call, driven by two uniforms.
- **Never wait on sound.** If the browser blocks audio, or the clip is missing, the page still reads along in silence.
- **Plate assets load in the page state, never before,** so the opening is not held up by them.
- **No brand names or logos** in the UI or in shipped assets.
- **Every third-party dependency and asset is listed** in [`THIRD_PARTY.md`](THIRD_PARTY.md).

## Layout

```
src/
  index.ts                 boot: world options, systems, the experience
  config.ts                layout fixed when the scene is built: seat, book, page
  tunables.ts              numbers to tune by eye, with hot reload: the relief and the sequence
  experience/
    machine.ts             the state machine
    experience.ts          the states so far (book, page, plate, inside) and what they drive
  relief/
    scene.ts               what the experience needs from the inside of a plate, including anchor(u, v)
    relief.ts              the plate as one mesh: lifts off the page, hangs flat, opens into depth
    math.ts                the same geometry on the CPU, tested: the same-ray rule, depth edges, anchoring
  notes/
    notes.ts               the rings on the painting and the note panel
    placement.ts           angles and sizes; where a note panel may go
  sound/
    mixer.ts               three buses under one master; starts on the first gesture
    gains.ts               the mixing rules as plain arithmetic
    synth.ts               placeholder sounds made in code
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
    content.ts             loads the files under public/content
    rules.ts               the rules content must follow: note length, picture size
    check.ts               checks a whole content folder against them
    png16.ts               reads 16-bit depth PNGs at full precision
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
    debugOptions.ts        the ?plate, ?state, ?open and ?debug switches
    debugPanel.ts          the desktop tunables and statistics panel, loaded only with ?debug
  gaussianSplatLoader.ts   from the starter kit, unchanged; not loaded until a splat scene needs it
  gaussianSplatAnimator.ts from the starter kit, unchanged
  uiPanel.ts               from the starter kit: keeps UI drawn over splats
public/content/            text, narration, plates (see Content)
public/input-profiles/     hand models (MIT)
scripts/
  check-content.mjs        npm run check:content
  depth.mjs                npm run depth: float EXR to 16-bit depth PNG
  make-placeholders.mjs    stand-in narration, plate images and depth maps
  third-party.mjs          generates the tables in THIRD_PARTY.md
  lib/                     EXR reading, PNG writing and depth statistics, with tests
```

Content goes under the `stage` root if it can be pinched and under `backdrop` if it is heavy and only looked at. Only the stage is raycast.

## Credits

Started from the [SensAI WebXR world-models starter kit](https://github.com/V4C38/sensai-webxr-worldmodels) (MIT), which brings IWSDK, SparkJS and Three.js together with Vite. Its licence notice is in [`LICENSE`](LICENSE). Full list of third-party code and assets: [`THIRD_PARTY.md`](THIRD_PARTY.md).
