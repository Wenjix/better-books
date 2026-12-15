# Genii Ex Libris

An illustrated edition of *War and Peace* for a seated reader on Meta Quest and PICO headsets. Reading unlocks a room you can keep. Inside the Borodino painting, you can discover a friend’s comment and watch a world model continue the scene. The WebXR reader also works with a desktop mouse.

Choose **Enter VR** in a headset. The right leaf tells you whether to look or point. Pinch when its corner lifts to keep the English Quay ballroom and start the Borodino narration. Pinch the illustration or **Open painting** above it. Inside, pinch empty paint or **•••** to reveal **Friends** and **Film**. Maya’s portrait opens her note. The triangle beside the portraits plays the ten-second film and returns you to that note. [Three-minute demo and capture notes](docs/three-minute-demo.md)

**Continue** restores your place, including visits saved through the former demo link. **Reading rooms** holds your ballroom for future books in this browser.

1. Open the Borodino illustration. Pinch empty paint or **•••**, then choose **Friends**.
2. Pinch **Maya** to open her comment. Pinch **Leo** and choose **Upper right** to see how two comments can belong to different details.
3. Choose **Back to tools → Leave a mark**. Pinch a detail, choose a phrase and **Share with demo friends**.
4. On the mark you just shared, choose **Preview as Maya**. Like it, choose a reply and post it. **Return to You** shows Maya’s words at the same spot.
5. Choose **Back to book** on Maya’s reply, then **Menu → Finish**. On the landing page, **Start again** restarts the book. **Reset demo activity** lets the presenter restore the fictional examples between audiences.

To see Borodino move, pinch **▶ Play world video**. From the bare painting, pinch empty paint or **•••** to reveal it. With Friends open, the same triangle sits just to the right of the four portraits. The ten-second film plays across the painting. Let it finish or pinch **← Return to painting** to pick up the same comment or reply draft.

Activity and reading progress stay on this device. [Portrait comment design](docs/portrait-comments.md) · [Meta’s hands design principles](docs/references/meta-hands-principles.md) · [Headset check](docs/headset-check.md) · [PICO headset & CLI workflow](docs/pico-headset.md)

## Run it

Node 20.19 or later.

```bash
npm install
npm run dev          # https://localhost:8081
```

`npm run dev` serves three ways of looking at the same build:

| Mode | How | Input |
| --- | --- | --- |
| Plain desktop | Open the page with `?mode=desktop` and press **Enter**. | Drag to look, click to pinch. |
| Headset simulator | Open the page on `localhost` and press **Enter VR**. | Starts with both hands. Aim either hand and click **Pinch** in its panel. The hand/gamepad icon beside Play switches input modes. |
| Real headset | Open the published HTTPS site in Meta Quest Browser or PICO Browser (or run `npm run pico -- open` on an attached PICO headset) and choose **Enter VR**. | With supported, permitted eye tracking, look at a target and pinch with either hand. Otherwise point and pinch. Controllers can select with the trigger. |

The landing page shows **Enter VR** for a headset and **Enter** in screen mode. **Starting VR…** appears while the headset session opens. A browser that cannot draw the book shows a recovery message and **Retry**. When a session ends the landing page returns.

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
npm run bundle:report         # what is in the first bundle, and where the large packages landed
npm run release -- status     # what is tagged and whether production is locked (see docs/release.md)
npm run snapshot -- <site>    # save a deployment's marks and counts as the build's fallback
npm run marks:purge -- dev    # clear every mark in one circle (see Marks)
npm run pico -- status        # check @picoxr/pico-cli, connected PICO headsets and emulator (see docs/pico-headset.md)
npm run pico -- open          # forward localhost:8081 and launch in PICO Browser (add --webapp for PICO WebApp mode)
```

### Debug switches

Add these to the URL. None of them is on by default.

| Parameter | What it does |
| --- | --- |
| `?plate=test` | Load `content/plates/test` instead of the plate `book.json` names. Any plate folder works; no code changes. |
| `?state=inside` | Start in a state (`book`, `page`, `plate`, `inside`, `walkin`), skipping the animations. `walkin` goes straight to the open plate's walk-in clip. |
| `?loop=1` | With `?state=walkin`: keep the clip going round until the page is reloaded, to judge it. |
| `?open=0.5` | Start inside with the relief this far open, 0 to 1. |
| `?debug=1` | The panels. On a desktop: a slider for every tunable, a **depth only** switch, cut or stretch at depth edges, head-offset sliders to see parallax without a headset, and a statistics line. In the headset: a panel up and to the left with frame rate (and the rate the headset is aiming for), draw calls, triangles, texture count, where the experience is, and the last three things that went wrong. |
| `?stats=1` | The frame rate alone, in the headset and on a desktop. |
| `?mode=desktop` | **Enter** starts the mouse mode even where a headset is on offer. |
| `?fail=depth` | Make a load fail, to watch the build step down: `image`, `depth`, `audio`, `sounds`, `marks`, `walkin`; commas for several. See below. |

They combine: `https://localhost:8081/?plate=test&state=inside&debug=1`.

### Tunables

`src/tunables.ts` holds the numbers worth tuning by eye: the canvas distance `D0`, `near`, `far`, the coverage angle, the depth-edge threshold, the blur, every duration in the lift, hold, open and close sequence, the fold, dark, hold and ribbon timings between plates, the gains, the sizes of rings, marks and glyphs, the book's reach and type size, the headset's framebuffer scale and foveation, and the frame rate to ask it for.

There are three ways to change one, and none needs a rebuild:

- **From the address**, by its own name: `?near=2.1&far=12&coverageDeg=96&openSeconds=3&framebufferScale=0.8&foveation=0.5`. This is how the build is tuned on a headset. A value of the wrong kind is refused and named on the panel, never guessed at. A number set this way wins over a plate's own, so either plate can be tuned on the spot.
- **In the file**, while `npm run dev` is running: save it and the values apply at once, without a reload.
- **With the sliders** of the desktop panel.

The book's reach (`bookDistanceM`), pitch (`bookPitchDeg`) and type size (`pageEmMm`) are read once, when the book is built: set them from the address.

In development the console warns when anything the reader must read or pinch is centred more than 20° from straight ahead (`src/dev/panelCheck.ts`).

## When something fails

Nothing in the build can strand a reader. Every load has a deadline, and a load that fails or runs out of time steps down to less instead of stopping. There is no blank scene and no promise left unhandled.

| What fails | Deadline | What the reader gets | To see it |
| --- | --- | --- | --- |
| The book's own files (`book.json`) | 8 s | The first page says the book did not arrive and to reload. | |
| The book face | 6 s | The pages are set in a system serif. | |
| The narration's timing file | 8 s | An even pace, so the lit line still moves. | |
| A plate's picture | 20 s | The reader stays on the page. One quiet line says the plate did not arrive; a pinch there asks again. | `?fail=image` (fails once, so the retry can be seen to work) |
| A plate's depth map | 12 s | The plate opens flat, with no depth. | `?fail=depth` |
| A plate's world (splat) | | Its relief; then flat if it has no depth. The world scene is not built, so today every world plate takes this step. | |
| A plate's notes | 6 s | The plate opens without notes. | |
| The plate a ribbon leads to | | No ribbon. | |
| Audio | never waited on | Silence, with the lit line on a timer. | `?fail=audio` |
| A recorded sound (the bed, a gun, a sound of the interface) | 15 s each, never waited on | The synthesised sound it replaces is used. | `?fail=sounds` (none is asked for) |
| The marks service | 2 s | The snapshot and the marks on this device. | `?fail=marks` |
| A plate's walk-in clip | 20 s in the background | The toolbar offers **Retry world video** if loading fails. A stalled playback returns to the painting. | `?fail=walkin` |

Each step down is written to the console as one line of information beginning `[step down]`, and kept for the in-headset panel. Anything the page fails to catch is counted there too (`uncaught`), so a run can be shown to have had none (`src/platform/problems.ts`). The fault flags make the failure inside the build, not by breaking a request, so nothing else clutters the console.

## Starting, stopping and picking up again

- **Ready in well under five seconds.** On a connection throttled to 20 Mbps with an empty cache, the production build's book is ready about 0.55 s after the page begins to load, having fetched 0.86 MB. The time is logged (`[boot] The book was ready … ms after the page began to load.`) and kept on `<html data-ready-ms>`.
- **The first bundle is the book.** The splat renderer is reached only through a dynamic import, by a plate whose scene type is `world` (`src/world/world.ts`). `npm run build` prints where it landed and fails if it is ever in the first bundle. The physics engine the framework carries is not fetched either.
- **A visit can be continued.** The state, the plate, the narration's position and the plates opened are saved as the reader goes (`borodino-plate-progress`, on the device). After a reload, or after a session ends, the first page offers **Continue** and **Start again**. Continue lands in the same state and plate, with the narration within a second or two of where it was. Under the buttons one line says where the reader's place is kept and how many marks they have left (`src/experience/visitLine.ts`); in the demo it adds the likes and replies those marks have had.
- **The frame rate steps down before it stutters.** The headset's browser chooses the session's rate. If frames keep arriving late for several seconds, the build asks the session for the lowest rate it supports that is not below 72 a second, and writes a `[step down]` line (`src/platform/frameRate.ts`). If frames arrive on time there, it stays. If they are late there too and come no sooner than before, the lower rate was no help and the build puts the first rate back. That is the one trial a session gets, whatever changes the rate afterwards. Nothing happens while frames are on time, or where a session's rate cannot be changed. `?targetFrameRate=90` asks for a rate at the start of a session, to judge it on a headset.
- **Everything stops when nobody is there.** Headset off, system menu, or a hidden tab: the animations, timers and sound all stop, and carry on from the start of the line.
- **The book waits behind the first page.** Before the reader enters, and after a session ends, nothing in the book moves or sounds. Continue picks the voice up at the same word.

## The seat

The world is built round one seat. The viewer is placed on it when a session starts and whenever the headset reports that its reference space was reset. After that the build watches how far the head has moved across the floor. More than half a metre, and the world is put back under the reader, but only where it cannot be seen: in the dark between plates, or as they come back from an absence at the book. Never while a plate is up or open (`src/platform/drift.ts`).

## Content

Everything shown or spoken is a static file under `public/content`. None of it is fetched from a service; the only service is the one that keeps readers' marks (see Marks).

| File | What it holds |
| --- | --- |
| `book.json` | Every string on the pages: title page, half-title, the page text as paragraphs, and which plate faces it. |
| `page.mp3` | The narration for the page: a synthetic voice, made by `npm run narration`. Named in `book.json`. |
| `page.timing.json` | When each word begins, so the right line lights up. Made with the narration, from the times the voice came back with. |
| `audio/narration.json`, `audio/sfx.json` | What is wanted of the audio: the voice, model and settings; each sound's description, length and level. |
| `audio/audio.json` | What was made: every audio file with its size, hash, length and level. Written by the scripts; read by the book, the credits page and the content check. |
| `audio/*.wav`, `audio/*.mp3` | The ambient bed (a WAV, because it loops), the four guns and the sounds of the interface. |
| `plates/<id>/meta.json` | The plate: see the contract below. |
| `plates/<id>/plate.jpg` | The painting. Hess uses the image returned by Atlas; the other plates retain their stand-ins. |
| `plates/<id>/depth.png` | Its depth map, 16-bit greyscale. Hess uses Atlas linear depth; the other plates retain their stand-ins. |
| `plates/hess/depth-source.json` | Atlas operation, input hash, raw depth statistics, normalization range and framing provenance. |
| `plates/<id>/notes.json` | Its notes, if `meta.json` names the file. |
| `plates.json` | The ids of the plates that may hold marks. A plate folder that is not listed fails the content check. |
| `plates/lejeune/` | The second painting, reached from Hess by its ribbon: Louis-François Lejeune's view of the same day. **Placeholder picture and depth.** Squarer than Hess, so it wraps to 78° instead of 110°. |
| `plates/test/` | A test plate: bold shapes standing at three distances, with a matching depth map and three notes. Its ribbon leads to `test2`. |
| `plates/test2/` | A second test plate, squarer, with its own shapes, two notes, its own coverage and a silent clip. Its ribbon leads back. |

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
  "notes": "notes.json",
  "links": [{ "to": "lejeune", "label": "The same day, by a French officer who was there." }],
  "coverageDeg": 110,
  "narration": "voice.wav"
}
```

- `image` and `depth` must share the same framing and proportions. `widthCm` and `heightCm` describe the picture as supplied, after any crop; the flat canvas hangs at that size.
- The picture should be no larger than 4096 px on its long side. A larger one is drawn at 4096 with a console warning.
- Depth must be 16-bit. An 8-bit depth map shows as steps, which is worse than no depth: the plate then opens flat, and the content check fails.
- `depth.encoding` is `depth` for normalized linear distance (including Atlas EXRs), or `disparity` for inverse distance. Omission keeps the legacy disparity mapping. Linear samples map evenly between the plate's `near` and `far` distances; they are converted internally to the representation shared by the shader, picking and depth-edge cuts.
- `credit` says where the picture came from and why it may be used. It is printed on the credits page. A plate that is no longer a placeholder must have one.
- `scene` is `relief`, `flat` or `world`. A world plate names its splat in `world.file`; the world scene is not built yet, so such a plate opens as its relief.
- `links` is where the ribbon inside this plate leads, and the one line it carries (12 words at most). One link is shown; the content check fails a second.
- `coverageDeg`, `near`, `far` and `d0` are optional. They give this plate its own shape where it should differ from the shared tunables: the angle it wraps to, the distances its depth maps to, and how far away it hangs when flat. A squarer canvas wants a smaller coverage, or it towers over the reader. A value out of range is ignored at load and fails the content check.
- `narration` is optional: a clip in the plate's folder, spoken once after the plate has opened. It waits for the page's narration to finish, and stops for a note or an absence.
- `walkin` is optional: a short clip that carries the painting on from the picture, with the words shown with it. `npm run walkin:prep` prints it; see "The walk-in" below.

### Adding a plate

A plate is content only. No code changes.

1. Make `public/content/plates/<id>/` with a `meta.json` as above, the picture and its depth map. With no picture yet, put `"placeholder": true` in `meta.json` and run `npm run placeholders`: it draws a stand-in picture and depth map at the plate's proportions.
2. Add the id to `public/content/plates.json`, so the plate may hold marks.
3. Link to it from another plate's `links`, and back if the reader should be able to return that way.
4. Run `npm run check:content`.

### Notes

`notes.json` is a list of at most four notes:

```json
[{ "id": "tree", "u": 0.2, "v": 0.4, "text": "At most twenty-five words.", "source": "Where the claim comes from." }]
```

`u` and `v` say where on the picture the note is pinned, from 0 to 1. They are image coordinates, as an image editor shows them: `u` from the left edge, **`v` from the top edge**. `source` is required. It is never shown in the headset; it is for the credits.

Choose **Menu → Learn** to reveal the detail rings and their forward list. Pinch either a ring or its labelled entry to read the note. Narration waits while you read. Use **Close** to return to the painting or **All details** to choose another note.

### Checking content

`npm run check:content` reads everything under `public/content` and fails, with one line per problem, when:

- a note has no source, runs past 25 words, sits outside the picture, or shares an id; or a plate has more than four notes;
- a file that another file names is missing;
- a picture is larger than 4096 px on its long side, or its proportions do not match `widthCm` and `heightCm`;
- a depth map is not a 16-bit greyscale PNG, or not in the picture's proportions;
- the timing file does not match the page text;
- a plate folder is missing from `plates.json`, or `plates.json` lists a plate with no folder;
- a picture that is not a placeholder has no `credit`, or a world plate names no world file.

### Sound

One mixer, three buses under a master: narration, ambient and interface. Their gains are in `src/tunables.ts` (1.0, 0.45 and 0.5). The ambient bed follows how far the plate is open and ducks by half while the voice is speaking. Nothing makes a sound before the reader's first gesture, and everything falls silent when the headset comes off or the tab is hidden.

The bed, the four distant guns and the sounds of the interface (page turn, lift, open, close, pinch, note, mark) are recorded files in `content/audio`, listed in `audio/audio.json`. They are fetched in the background after the reader's first gesture, the short ones first, and never waited on (`src/sound/samples.ts`). Each has a synthesised stand-in (`src/sound/synth.ts`) which plays until its file has arrived and stays if the file never does: the wind crossfades to the recorded bed over a second and a half. The bed is read sample for sample and played at its own rate, so that the browser's decoder cannot smear the two ends it loops at.

### Generating the audio

The narration and the sounds are generated with the ElevenLabs CLI (`@elevenlabs/cli`), which must be installed and signed in (`elevenlabs auth login`). The scripts call it as a program and never see a key. They refuse to run on a free account, and stop before passing a credit limit (400,000 unless `ELEVEN_CREDIT_LIMIT` says otherwise). Every generation is kept in `auditions/`, which is not committed, and is never asked for twice: a rerun costs nothing unless the text, voice, model, settings, or a sound's description or length changed. A take counts for a sound only if it was made for what `sfx.json` asks now, so after such a change the next run makes new ones; the old takes stay to be listened to. Nothing that was paid for is written over: `--again` keeps the fresh reading beside the earlier one.

```sh
npm run narration                     # every clip in audio/narration.json, with its timing file
npm run narration -- --voice Bill     # the same in another listed voice, which becomes the default
npm run narration -- --auditions      # the first sentence in every listed voice
npm run narration -- --estimate       # what it would cost; spends nothing
npm run sfx                           # generate what is missing, then make the shipped files
npm run sfx -- --only pinch --more 2  # two more takes of one sound
npm run sfx -- --no-generate          # only remake the shipped files from what is in auditions/
```

**The narration.** The text is read from `book.json` and is never rewritten. `audio/narration.json` names the voice (stock voices only), the model and the settings. The model is `eleven_multilingual_v2`: it returns the time of every character, follows the speed setting, and takes the text before and after a clip as context, so a second clip continues from the first. The newer `eleven_v4` also returns times but ignores the speed setting, so it cannot be made to read slowly. The times come back for the text as sent, not as the service normalised it; the script fails loudly if they are for any other text, and writes one `[seconds, wordIndex]` anchor for each displayed word. A `"pronunciation"` map, such as `{ "Pierre": "Pee-air" }`, respells a word for the voice only: the displayed text is untouched and the times follow it by word order. The clip is brought to about −18 LUFS with its peaks held under −1.5 dB by a limiter that only changes gain, so nothing is trimmed or moved and the times stay true. The script ends by listing the proper nouns to check by ear.

**The sounds.** `audio/sfx.json` gives each sound a description, a length (a number, or the name of the tunable it must match, such as `liftSeconds`) and a group. Each take has its leading silence trimmed, is cut to its length, faded at both ends and brought to its group's level: loudness for the longer sounds, and the level of the sounding part for the short ones, which are too short for a loudness reading. The loop is asked for as plain samples, checked at its join, mended by a crossfade if it does not meet itself, and shipped as a WAV; everything else ships as MP3. Until a keeper is named under `"keep"`, the script picks a take by measurement (the steadiest bed, the gun with one shot and the least brightness, the click soonest over) and says that nobody has heard it.

**Auditions.** With `npm run dev` running, `https://localhost:8081/audition.html` lists every take with a play button and its file name, and a button to mark the keeper for each sound; the shipped file is remade from it at once. It can also switch the narration to any voice whose whole reading, made with the settings as they are now, is already kept. Nothing on that page can spend a credit. It is served by the dev server only and is in no build.

**Levels.** With the files at known levels, what reaches the ear is arithmetic: the voice at −18.5 LUFS; the bed at −24 LUFS through a gain of 0.45, so about −31 LUFS, and 6 dB lower while the voice speaks; a gun at −20 LUFS through `gainGuns` (0.8), the bed's gain and about 4 dB of distance, so about −33 LUFS; a swell at −22 LUFS through `gainSwells` (0.7) and the interface gain of 0.5, so about −31 LUFS; a pinch about 6 dB under its file. These were set by measurement, not by ear: `docs/headset-check.md` has the steps for judging them in the headset.

The content check holds all of this: every wanted file is there and is the file that was measured, lasts what its tunable says, sits at its group's level, the loop meets itself, and the timing file is the reading's own. `docs/licences/elevenlabs.md` is the record of what was generated, and is rewritten by the scripts.

### Depth from an EXR

```bash
npm run depth -- path/to/depth.exr                # writes path/to/depth.depth.png and prints the "depth" entry
npm run depth -- path/to/depth.exr --plate hess   # writes the plate's depth.png and updates its meta.json
```

The command prints the size, channels, compression, minimum and maximum, mean, median, the 2nd and 98th percentiles, how many values are zero or not finite, and the medians of the top and bottom rows with a guess at which way depth runs. It normalises between the two percentiles, clamps the rest, and always writes white as far. If larger numbers in your file mean nearer, add `--flip`. `--channel <name>` picks a channel when the file has several; `--low` and `--high` set the range by hand. It reads scanline files in the compressions three.js's EXR reader supports (uncompressed, ZIP, RLE, PIZ, DWA); uncompressed and ZIP are covered by tests here.

For an Atlas EXR, run the converter without `--flip`, then set `depth.encoding` to `"depth"` in the updated `meta.json`. The converter replaces the depth entry, so set the encoding again after reconverting. Pair the depth with Atlas's returned normalized image: requesting a fixed aspect ratio can crop the input. The raw values and normalization range are recorded in `public/content/plates/hess/depth-source.json`; these are estimated scene units, not calibrated distances in the painting.

### The walk-in

A walk-in is a short clip, made by a world model from a plate's own picture, that carries the painting on from it. One command makes a clip ready:

```bash
npm run walkin:prep -- path/to/clip.mp4 --seconds 10          # for the book's own plate
npm run walkin:prep -- path/to/clip.mp4 --plate hess --crf 23
```

It crops any black bars, drops the sound and the tags, keeps the first `--seconds`, encodes H.264 into the plate's folder as `walkin.mp4`, and finds where the clip's first frame sits in the plate's picture (`scripts/lib/walkin/place.mjs`). It stops, and writes nothing, if that first frame does not match the picture: make the clip from the plate's own `plate.jpg`. Then:

1. Paste the `"walkin"` entry it prints into the plate's `meta.json`, and add three lines to it by hand: `label` (what the plaque says, 6 words at most), `caption` (shown while the clip plays, 14 at most; it must say the clip is a model's work) and `credit` (what made it, for the credits page).
2. Run `npm run check:content`. It holds the entry to its rules and the file to the one the entry was made from, and refuses a clip over 8 MB.
3. Open `?state=walkin&loop=1` to review the result over several loops. If the figures drift, trim the clip. To rehearse the reader’s route, open the book from the home page and choose **▶ Play world video** inside the painting.

The command does not judge the clip. The model, the service and their terms go in `THIRD_PARTY.md`.

### Timing a real recording

`page.timing.json` lists when words begin. Words are counted across the whole page text from 0; line breaks are not in the file, so the type can change without retiming.

```json
{ "duration": 44.3, "anchors": [[0.6, 0], [7.1, 16], [31.9, 81]] }
```

Each anchor is `[seconds, wordIndex]`. Words between two anchors are spread evenly. One anchor at the first word of each sentence follows a natural reading closely; one per word is exact. The file is checked on load. A mistake stops the experience at startup, with a console message that names the anchor.

### Page size

The legibility rule is 24 mm of em per metre of viewing distance. About 105 words at that size need a text block roughly 25 cm wide and 22 cm tall, so the book is a large folio: each page is about 30 × 32 cm. `src/book/geometry.test.ts` fails if any corner of a page is too far from the eye for its type size. Sizes and placement are in `src/config.ts`.

## From one plate to another

**The ribbon.** A plate with a link shows one strip of cloth low in the view, carrying the link's line. It appears `ribbonSeconds` (30) after the plate has opened, or at once when the reader leaves a mark (or has marked this plate before), and only once the plate it leads to has been fetched and decoded, so following it never waits on the network. It is one point-and-pinch target. It rests just above the book, below the painting's figures: its lower edge 2° over the top of the stand, wherever the book has been tuned to wait (`src/links/rest.ts`). With the numbers as they are that is about 28° below straight ahead, which is lower than the 20° everything else keeps to, on purpose: it is out of the painting's way, and a glance at the book finds it. `ribbonDropDeg` is the lowest it may hang; a smaller number lifts it (14 puts it back over the painting). Its type is at the legibility floor and the cloth is cut close round it. If the next plate cannot be fetched there is no ribbon, and one line in the console says why.

**The transition.** Only one plate is ever on the GPU, and the upload of the next happens where it cannot be seen:

1. The open plate folds flat over `foldSeconds` (1.5 s).
2. It goes dark over `fadeSeconds` (0.7 s). Its texture and geometry are disposed. This is the `between` state.
3. The next plate's scene is built and its texture uploaded at once, still in the dark.
4. The new canvas comes up from dark, flat and at its own true size, over `fadeSeconds`; holds for `linkHoldSeconds` (2 s); then opens over `openSeconds` (4 s) to its own coverage.

Notes, marks, the ribbon, the sealed count and the positions the guns sound from all belong to the plate that is loaded and change with it. A plate's marks are requested only when that plate opens.

**Closing** is the same from any plate: a pinch on the book folds the plate flat (`closeSeconds`), takes its light away, and the book returns (`returnSeconds`) with its own plate printed on the page again, coming up as the lamp brightens. This replaces M2's close, where the flat canvas flew back to the page: with more than one plate there is no page for the second to fly back to, and the brief asks for one close for both.

**Kept ready.** Plates are fetched and decoded ahead of need and kept on the CPU side (`src/content/plateCache.ts`): the plate that is open, the one its ribbon leads to, and the book's own, which a close returns to. Coming back to a plate therefore does not touch the network. Each swap writes a `console.debug` line with the renderer's texture count and how many plate pictures are on the GPU.

**The page margin** gives one row to each plate the reader has opened, named by the painter's surname when there is more than one, and has room for two. In the demo each row counts that plate's demo marks and says how many are the reader's own; a plate with none says so in words. The page is drawn and sent to the GPU again only when its foot has changed.

## Inside a plate: what can be pinched, and what is in the way

**What can be pinched says so.** The plate on its page and the flat canvas before it opens both swell slowly with warm light at the rim (`setPulse` in `src/relief/relief.ts`); the rings send out a second ring; the book glows while a plate is open. All of it is slow (`src/platform/pulse.ts`): quick blinking is tiring in a headset.

The **×** hides the painting controls and keeps the current task, draft, selected detail and media hold. A fresh pinch on empty paint or the small **•••** restores them. The restored panel accepts its next action after release. Menu, notes, mark drafts and conversations share the controls in `src/ui/readerControls.ts`.

**The panel is redrawn without a long frame.** Each tile's picture is drawn and sent to the GPU once, and kept (`src/ui/sheet.ts`): a panel the reader has seen before goes up again with nothing drawn or sent. A tile that was already there does not blink when the panel changes; a new one comes up from nothing in a seventh of a second, and one whose words change where it stands (Like to Liked) only dips.

**Either hand, whatever the other is doing.** A choice belongs to the hand that pinched: while that hand holds its pinch no other pinch counts, and one begun meanwhile is spent. A hand that only rests with thumb on finger has chosen nothing, so it never holds the other hand back (`src/platform/handInput.ts`). While a mark is being placed each tracked hand has its own cursor on the painted point. At the book, **Resume** sits beside the menu's heading, above the open pages. A reader who comes back with neither hand in view sees "Bring either hand into view" while the story waits.

The painting tools and the reader’s Friends rail show **▶ Play world video** whenever the painting has a film. Both show its loading state and offer a retry if loading fails. A caption credits the world model as the first frame dissolves over the relief. **Menu** pauses playback. Returning restores the painting at its original scale and the conversation that was open.

**No hard edge.** The open canvas fades into the dark over `edgeFeatherDeg` (5°) at its sides and top. At its foot it dissolves instead into a dim ground that carries the colours of the picture's foot on towards the seat and falls away to nothing (`src/relief/ground.ts`), so the wrapped canvas no longer ends in a black arc. The ground is one small unlit mesh with a colour at each vertex: no texture, no blending, nothing a pointer can hit. Its colours are read once from the foot of the picture and smoothed; the relief's shader blends its foot into the same colours, so the two are one colour where they meet. `groundGlow` (0.4) is how bright the ground is against the paint; 0 takes it away, and the foot then fades into the dark like the other edges. If the picture's colours cannot be read there is no ground.

## Marks

Choose **Leave a mark**, point at a painted detail, then pinch and release. The cursor marks that spot while you choose **Look here** or **This stayed with me** and review the result. **Choose another spot** changes its location. **Share with demo friends** saves it. A confirmation protects the draft if you leave before sharing.

A mark is `{ id, plate, u, v, kind, emblem, colour, createdAt, likes }`. `u` and `v` are picture coordinates, as for notes (`v` from the top), so a mark stays on its detail whatever the opening or the tunables do. It is drawn as its glyph in the reader's colour with the reader's emblem beside it. A reader may leave three marks in a plate; after that a pinch shows one quiet line. The scene draws at most 40: the reader's own, then the rest by likes and recency. A mark that would land within 2° of another is moved out to 2°. Pointing at a mark shows its label, and for the reader's own it adds "yours": the small emblem beside every mark is the sign of the reader who left it, not a count. No number is shown beside a mark; likes, when they are on, appear only in that label.

**The bookplate.** On first launch a device is given one of twelve emblems in one of six colours, at random. It is printed in the foot margin of the chapter page, and pressed in as a stamp once the reader has been inside the plate. It is ink on paper and nothing to pinch, so it is drawn as a postmark is, two rings struck a little askew, and not as a solid disc, which read as a button. The twelve emblems are plain shapes (a crescent, a leaf, a crown, a shield, a shell and so on); none is a plus, a cross, an arrow, chevrons or bars, which read as controls or as figures. `src/marks/glyphs.test.ts` holds that. The grid for changing it is cut: the brief allowed it, and it would be one more panel to tune in the headset.

**What the device keeps.** One `localStorage` entry, `borodino-plate`: a random id, the bookplate, the reader's own marks, marks still waiting to be sent, and when each plate was last opened. No name, no account. If storage is refused nothing breaks; the visit is simply not remembered (`src/marks/storage.ts`).

**Sealed until opened.** Before a plate is opened the build asks the service for counts only, and the page says how many readers left marks in the plate ahead (and, on a later visit, how many arrived since, not counting the reader's own). The marks themselves are requested when the plate opens. After it is closed the page shows the reader's stamp and the bookplates of the readers who marked it most lately. The seal is part of the experience, not a security measure.

### Picking

During placement, the painting target uses `PlateScene.pick(origin, direction)` to project the pointer ray onto the relief. The calculation intersects a cylinder, then refines the intersection using the surface depth. The preview and committed mark use the resulting image coordinates.

One thing to know about the pointer library: on a pointer event, `ray` is right for a hand or controller but not for the mouse, where its direction always points down -Z. `PinchTarget` takes the ray's origin and the point that was hit and works the direction out from those, which is right for every pointer.

### The service

Three functions on Vercel (`api/`), all thin: the rules are in `src/marks/service.ts` and run the same in the dev server and in the tests.

| Request | Answer |
| --- | --- |
| `GET /api/plates/:plate/count?since=<ISO>` | `{ marks, readers, newSince }` |
| `GET /api/plates/:plate/marks` | up to 200 marks, newest first |
| `POST /api/plates/:plate/marks` with `{ u, v, kind, emblem, colour, device }` | `201 { mark }` |
| `POST /api/marks/:id/like` with `{ device }` | `{ likes }`, once per device; `404` unless likes are switched on |

What the server enforces: the plate must be listed in `public/content/plates.json`; `u` and `v` are numbers from 0 to 1; the enums are whole numbers in range; `device` is a UUID; unknown fields and bodies over 1 KB are refused; the server sets `id` and `createdAt`; three marks per device per plate; ten writes a minute per address (`429`); 5,000 marks per plate; writes only from this site's own pages, and no cross-origin headers on anything. The device id and the address are stored only as salted hashes and are never in a response. A post that repeats a mark the same device already left (same point, same glyph) is answered with that mark and stores nothing: a browser that gave up waiting and tried again cannot leave two.

**Circles.** Marks live in a circle, a namespace: production uses `competition`, everything else uses `dev`. `MARKS_CIRCLE` can name another, but nothing except a production deployment can ever name `competition` (`resolveCircle` in `src/marks/service.ts`). The dev server always runs as a development deployment. Each response carries an `x-marks-circle` header saying which circle answered.

**Storage.** Vercel Blob, checked against the account on 2026-11-14: it is the first-party store on every plan and needs no outside provider. One private JSON document per circle and plate, `marks/<circle>/<plate>.json`. Every write reads the document, changes it, and writes it back only if its ETag is unchanged; on a conflict it reads again. The rate-limit window and a daily write budget are kept inside the same document. There are two stores: `better-books-marks` is connected to production only, `better-books-marks-dev` to preview and development, so a token pulled for development cannot reach the competition marks at all. The store sits behind the two-method `MarksStore` interface (`server/blobStore.ts`), so it can be swapped.

Two things learned from the deployed store. A read of a document over about 1 KB comes back compressed with a weak ETag (`W/"…"`), and a conditional write with that value is refused every time; `server/etag.ts` strips the prefix. And the Hobby plan includes 2,000 uploads a month across the account, which is why each plate takes at most `MARKS_DAILY_BUDGET` writes a day (default 25); past that the service answers `429` and the mark stays on the reader's device.

**Environment** (set in the Vercel project; nothing secret is in the repository):

| Variable | Where | Meaning |
| --- | --- | --- |
| `BLOB_READ_WRITE_TOKEN` | set by connecting a Blob store | the store's key |
| `MARKS_SALT` | all three environments, a different random value in each | mixed into every hash; without it the service answers `503` |
| `MARKS_CIRCLE` | `competition` in production, `dev` elsewhere | the circle |
| `MARKS_DAILY_BUDGET` | optional | writes per plate per day, default 25 |
| `FEATURE_LIKES` | optional, `1` to switch on | likes, in the build and the service together |

**Locally** `npm run dev` answers `/api/...` itself with the same code and keeps marks in `.marks-dev/` on this machine. No account is needed.

### When the service fails

Every request has two seconds. If it fails or runs out of time, the page and the scene use `public/marks-snapshot.json` plus the reader's own marks from the device; if there is no snapshot for the plate, the page says nothing about counts rather than claim there are none. A mark that cannot be posted stays on the device, is shown to its owner, and is tried once more at the next launch. A mark the service refuses outright (a `4xx` other than `429`) is dropped and one line says so. A count is never less than what this device itself holds, so the page cannot say nobody has marked a plate this reader has; the device's own marks are a floor, not added on, because a post can be stored and its answer lost.

`npm run snapshot -- https://<deployment>` writes the snapshot from a live deployment and records which circle it came from. A production build ships a snapshot only if it came from `competition`; one from any other circle is emptied at build time with a warning, so marks left while testing can never appear on the judged site. The file in the repository is empty until a snapshot of real marks is taken. For a deployment behind Vercel's protection, set `VERCEL_AUTOMATION_BYPASS_SECRET` first.

### Clearing marks

```bash
npm run marks:purge -- dev                 # the deployed dev circle (needs .env.local from `vercel env pull`)
npm run marks:purge -- dev --local         # this machine's dev-server store
npm run marks:purge -- competition         # refused
npm run marks:purge -- competition --yes-delete-competition   # needs the production store's token
```

### Likes

Built, tested and switched off. `FEATURE_LIKES=1` in the environment switches them on in the build and the service together: a pinch on a mark likes it, once per device, and its label shows the count. Off, there is no trace of them in the scene and the endpoint answers `404`. Each like is a write, so likes share the plate's daily budget; they stop at half of it, which leaves the other half for marks.

### Marks tunables

`markDeg`, `markApartDeg` and `markHitDeg` control public glyph size, separation and label targeting. The mark chooser uses the same forward controls and explicit paging as the other reader panels.

## Rules this build keeps

- **Aim and pinch.** Every XR selection uses a visible target and a fresh pinch or trigger press. Tracked eyes aim when the browser supplies an independent eye ray. The hand ray takes over when eye tracking is unavailable. Use `PinchTarget` in `src/platform/pinch.ts` for the same target across XR, mouse and touch.
- **One state machine** (`src/experience/machine.ts`) owns the states, the timed transitions between them, and which targets can be pinched. Nothing can be pinched during a transition.
- **Seated and fixed.** No locomotion, no grabbing. `SeatSystem` recentres the viewer on the seat when a session starts.
- **Local content and social activity.** Hand models, fonts and content are served from this build. The fictional friends, likes, preset replies and reading progress use browser storage. The anonymous marks service described above belongs to the earlier reader.
- **From the seat, depth changes nothing.** Every vertex of the relief moves only along the line from the seated eye through its place on the flat canvas, so depth shows through head movement and stereo alone (`src/relief/math.ts`). The relief is one mesh and one draw call, driven by two uniforms.
- **Never wait on sound.** If the browser blocks audio, or the clip is missing, the page still reads along in silence.
- **Plate assets load in the page state, never before,** so the opening is not held up by them.
- **No brand names or logos** in the UI or in shipped assets.
- **Every load has a deadline and a step down.** A failed or slow load never leaves a blank scene or an unhandled promise; it is noted with `problems.note` and the build carries on with less.
- **A warning in the console means something of ours.** Expected step downs are written as information, and the one deprecation notice the framework raised is silenced in the build.
- **Every third-party dependency, asset, model and tool is listed** in [`THIRD_PARTY.md`](THIRD_PARTY.md) with its licence or terms. Non-commercial licences are acceptable for this project (the owner's decision, 2026-11-16). Any attribution a licence requires goes on the credits page.

## Layout

```
src/
  index.ts                 boot: world options, systems, the experience
  config.ts                layout fixed when the scene is built: seat, book, page
  tunables.ts              numbers to tune by eye, with hot reload: the relief and the sequence
  features.ts              parts that are built but not yet let out: the walk-in
  experience/
    machine.ts             the state machine
    progress.ts            where the reader had got to, kept on the device so a visit can be continued
    visitLine.ts           the first page's one line about the visit to pick up: the place kept, the marks left
    overlays.ts            one overlay at a time: what steps back while a note or the list is open
    experience.ts          the states (book, page, plate, inside, between) and what they drive
  relief/
    scene.ts               what the experience needs from the inside of a plate: anchor(u, v) and pick(ray)
    relief.ts              the plate as one mesh: lifts off the page, hangs flat, opens into depth
    math.ts                the same geometry on the CPU, tested: the same-ray rule, depth edges, anchoring
    pick.ts                which point of the picture a pointer's ray lands on
    ground.ts              the dim ground below the open canvas
  notes/
    notes.ts               the rings on the painting and the selected detail
    placement.ts           angles and sizes; where a note panel may go
  links/
    ribbon.ts              the strip that leads from the open plate to another
    rest.ts                how low the ribbon hangs: just above the book
  walkin/
    meta.ts                a plate's walk-in entry, and the rules it keeps
    motion.ts              how the walk-in moves, as arithmetic: the growth, stepping in and back, when a clip is over
    clip.ts                the clip itself: fetched within a deadline, held, played once
    plaque.ts              the label that offers it, and the caption shown while it plays
  marks/
    model.ts               what a mark is; validation, the choice of 40, the return count
    service.ts             the service's rules as one function with no platform in it
    client.ts              the browser's side: two-second deadline, snapshot fallback, held marks
    storage.ts             what the device remembers, wrapped so storage can never throw
    layer.ts               the public marks and their labels
    pickerList.ts          where the list of six may open
    glyphs.ts              the six glyphs, twelve emblems and six colours, drawn in code
    flags.ts               the likes switch
  ui/                      one-handed reader controls, placement, lessons and overlay state
  social/                  local demo profiles, marks, likes and replies
  sound/
    mixer.ts               three buses under one master; starts on the first gesture
    gains.ts               the mixing rules as plain arithmetic
    samples.ts             the recorded sounds: fetched in the background, never waited on
    synth.ts               the synthesised stand-in for each recorded sound
    voice.ts               a plate's own clip: speaks once, never over the page's narration
  book/
    book.ts                the book: three sheets, the page turn, the lit line, the plate print
    geometry.ts            where the book and its pages are; the curl of the turning leaf
    stand.ts               reading stand and lamp
    pageCanvas.ts          draws the printed pages
    pageMaterial.ts        paper shader with the band of light
    layout.ts              line breaking and justification
    timing.ts              narration timing file
    narration.ts           plays the clip, keeps time without it if it must
    margin.ts              what the foot of the page says: one row per plate opened
    fonts.ts               the book typeface
  content/
    content.ts             loads the files under public/content, with a deadline and a step down for each
    timeout.ts             the deadlines
    plateCache.ts          plates fetched and decoded ahead of need, kept ready
    rules.ts               the rules content must follow: note length, picture size, links, a plate's own shape
    check.ts               checks a whole content folder against them
    png16.ts               reads 16-bit depth PNGs at full precision
  platform/
    stage.ts               the two scene roots: pinchable content, and heavy backdrop
    pinch.ts               PinchTarget: the one interaction
    handInput.ts           two-hand pinch arbitration, gamepad-less WebXR hand selection, eye-to-hand handoff
    eyeAim.ts              independent eye-ray verification, smoothing and reticle
    launch.ts              immersive-vr session negotiation with optional Quest and OpenXR/PICO eye features
    seat.ts                recentre on session start
    presence.ts            is the viewer there? (headset on, tab visible)
    drift.ts               has the reader moved off the seat, and may the world be put back under them now?
    landing.ts             the first page, Quest/PICO headset detection, Continue and Start again, unsupported message
    problems.ts            what has gone wrong: step downs, and anything nobody caught
    pulse.ts               the slow swell and the spreading ring that say "this can be pinched"
    xrQuality.ts           the headset's framebuffer scale and foveation, from the tunables
    frameRate.ts           tries a lower frame rate when frames keep arriving late, and keeps it only if it helps
    desktopLook.ts         mouse and touch look when there is no headset
    inputVisuals.ts        local hand models, stand-in controllers
  dev/
    simulatorCompat.ts     lets the desktop simulator start a session
    debugOptions.ts        the ?plate, ?state, ?open, ?debug, ?stats, ?mode and ?fail switches
    debugPanel.ts          the desktop tunables and statistics panel, loaded only with ?debug=1
    headsetPanel.ts        the panel seen in the headset: frame rate, draws, textures, the last errors
    faults.ts              the ?fail= switches
    panelCheck.ts          warns in development when a panel is centred beyond 20 degrees
  world/
    world.ts               the seam for the "world" scene type; the only way to the splat renderer
  pages/
    credits.ts             the credits page, made from the content files
    pages.css              the first page, the credits and the privacy note
  gaussianSplatLoader.ts   from the starter kit, unchanged; not loaded until a splat scene needs it
  gaussianSplatAnimator.ts from the starter kit, unchanged
  uiPanel.ts               from the starter kit: keeps UI drawn over splats
index.html                 the first page and the 3D view
credits.html, privacy.html the two plain pages linked from it
docs/
  headset-check.md         the ten-minute script for the headset session
  pico-headset.md          running and capturing on PICO headsets and PICO Emulator with @picoxr/pico-cli
  release.md               tagging the submission and locking production to it
api/                       the three Vercel functions; each is one line that calls server/vercel.ts
server/
  serve.ts                 Request in, Response out: environment, same-site check, never an error or a device id out
  blobStore.ts             marks in Vercel Blob, one document per circle and plate, conditional writes
  etag.ts                  the weak-ETag fix
  fileStore.ts, dev.ts     the same service inside npm run dev, with files for a store
  plates.ts                reads the list of plates
  vercel.ts                what the functions export
public/content/            text, narration, plates, and plates.json: the plates that may hold marks
public/marks-snapshot.json the fallback marks and counts (empty until a real snapshot is taken)
public/input-profiles/     hand models (MIT)
public/manifest.webmanifest, public/icon.svg  standalone WebApp manifest and icon for PICO OS WebApp mode
scripts/
  check-content.mjs        npm run check:content
  depth.mjs                npm run depth: float EXR to 16-bit depth PNG
  make-placeholders.mjs    stand-in narration, plate images and depth maps
  marks-purge.mjs          npm run marks:purge
  pico.mjs                 npm run pico: status, doctor, reverse, open, screenshot and logs via @picoxr/pico-cli
  release.mjs              npm run release: status, lock, unlock
  snapshot.mjs             npm run snapshot
  third-party.mjs          generates the tables in THIRD_PARTY.md
  walkin-prep.mjs          npm run walkin:prep: a world-model clip made ready for a plate's walk-in
  lib/                     EXR reading, PNG writing, depth statistics, the bundle report, PICO CLI command planning, the release lock and the marks commands' rules, where a clip's first frame sits in a picture, with tests
```

Content goes under the `stage` root if it can be pinched and under `backdrop` if it is heavy and only looked at. Only the stage is raycast.

## How it was built

One author, working with an AI coding assistant. The author wrote the briefs: what each milestone must do, the rules it must keep, and how it is to be accepted. The assistant wrote the code, the tests and these documents to those briefs, ran them, and reported; the author reviewed and merged each milestone as its own pull request. Automated reviewers commented on those pull requests and their findings were checked and fixed. The commit history records which was which.

Nothing was copied from an earlier project. The starting point was a public starter kit, imported at one commit and listed in [`THIRD_PARTY.md`](THIRD_PARTY.md) with what remains of it.

### What is AI-generated

- **The code and documents**, as above.
- **Hess depth:** `public/content/plates/hess/depth.png` was estimated by World Labs Atlas `images2PosedRGBD` from the user-supplied screenshot on 2026-11-15. The full map is model-generated, then normalized to 16-bit linear depth between its 2nd and 98th percentiles. `depth-source.json` records the operation and statistics.
- **Hess image:** `public/content/plates/hess/plate.jpg` is Atlas's normalized image: a resize and center crop of the supplied screenshot to 1280 × 720, with the same framing as its depth. The screenshot's earlier edit history is undocumented.
- **Other assets:** The other plate pictures and depth maps are stand-ins drawn by arithmetic in `scripts/make-placeholders.mjs`; the six glyphs and twelve emblems are line drawings made in code. The page text is Tolstoy in a public-domain translation, abridged.
- **The walk-in clip.** `public/content/plates/hess/walkin.mp4` contains the first ten seconds of the continuation generated from Hess’s painting with LingBot-World 2.0 on Reactor on 2026-11-16. The first frame is Hess’s picture. The model generated the subsequent motion and figures. A caption credits the model during playback. Open the painting tools and pinch **▶ Play world video** to watch.
- **Narration:** `public/content/page.mp3` is a synthetic voice, not a person: a stock voice of ElevenLabs reading the page's text, generated on 2026-11-16. `public/content/page.timing.json` is made from the character times the service returned with it. The voice and model are named in `docs/licences/elevenlabs.md` and on the credits page.
- **Sound effects:** every file in `public/content/audio/` (the ambient bed, four guns, and the page, plate and interface sounds) was generated with ElevenLabs from the written descriptions in `audio/sfx.json` on 2026-11-16. None is a recording. The synthesised stand-ins in `src/sound/synth.ts`, used only when a file is missing, are oscillators and filtered noise.
- **This list must be brought up to date when the real assets arrive.** If a depth map is made by a model from a scan, or any region of a painting is filled in or extended by one, say so here: which file, which regions, and which tool. The credits page prints each plate's `credit` line, which should say the same.

No AI or third-party content service is called while the book is read. Everything a reader sees or hears is a file in the build.

### The pages around the book

`credits.html` is made from the content files when it is opened: the text and its translation, each painting a reader can reach with its `credit`, and every note with its `source`. `privacy.html` says what is kept on the device and on the server. Both are linked from the first page, and all three carry `noindex`.

### Releasing

Hashed assets under `/assets/` are served with a year-long, immutable cache header; everything is served with `X-Robots-Tag: noindex` (`vercel.json`). Tagging the submission and locking production to it is in [`docs/release.md`](docs/release.md).

## Credits

Started from the [SensAI WebXR world-models starter kit](https://github.com/V4C38/sensai-webxr-worldmodels) (MIT), which brings IWSDK, SparkJS and Three.js together with Vite. Its licence notice is in [`LICENSE`](LICENSE). Full list of third-party code and assets: [`THIRD_PARTY.md`](THIRD_PARTY.md).
