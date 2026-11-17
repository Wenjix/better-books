# Headset check

A ten-minute script for the one session on a borrowed headset. Nothing here needs developer access to the headset: every change is a change to the address.

## Before you put it on

1. Open the build's address in the headset's browser with `?debug=1` on the end, and bookmark it. The panel up and to the left is your console: frame rate, draw calls, triangles, textures, where the experience is, and the last three things that went wrong.
2. To change a number, edit the part of the address after the `?` and reload. Join several with `&`: `?debug=1&near=2.1&openSeconds=3`. A value the build cannot take is ignored and named on the panel.
3. Sit in the chair you will be judged in. Hands free, nothing to hold.
4. Keep a second device beside you with this page open, to write down the numbers that worked.

To skip straight to a state while tuning it, add `&state=page`, `&state=plate` or `&state=inside`. To use the test plate, whose shapes make depth and marks easy to judge, add `&plate=test`.

## The script

| Min | Do | Look at | If it is wrong |
| --- | --- | --- | --- |
| 0 | Press **Enter**. Look at the closed-up book on its stand. | **Frame rate** on the panel: it should sit at the headset's refresh rate, and "slowest" should stay close to it. | Soft but smooth is better than sharp but stuttering: `&framebufferScale=0.8`. Edges of view too blurry: `&foveation=0.5`, or `&foveation=0` for none. |
| 1 | Without leaning, read the title page. Then rest a hand where the book is. | **Reach.** The book should be a comfortable forearm away and tilted to face you. | Too close or too far: `&bookDistanceM=0.55`. Too low or too high: `&bookPitchDeg=28`. |
| 2 | Point at the right-hand page and **pinch**. Try it three times with each hand, slowly and quickly. (Reload to turn it again.) | **Pinch reliability.** The page should lift under the ray before the pinch, and turn on every pinch. | It turns, so the pinch is being read. If the ray is hard to hold on a target later, see minutes 5 and 6. |
| 3 | Read the page while it is read to you. | **Legibility.** Every word sharp at a glance, no squinting. The lit line should stay with the voice. | Type too small: `&pageEmMm=14` (the page grows with it; move it back with `&bookDistanceM=0.55` if it then crowds you). The rule is 24 mm of type for each metre of reach. |
| 2 | Listen as the page turns. | **The page turn.** One dry turn of paper as the leaf goes over, no louder than the voice that follows. | Too loud or too soft: `&gainInterface=0.35` (it is 0.5). |
| 3 | Listen to the voice. | **The narration.** Clear and unhurried, with no hiss, clipping or pumping. Each line lights as it is spoken, not before or after. The name *Pierre* is said rightly, both times. | Voice too loud or too soft against everything else: `&gainNarration=0.8`. Everything at once: `&gainMaster=0.8`. A name said wrongly is not fixed from the address: add it to `"pronunciation"` in `audio/narration.json` and run `npm run narration`. |
| 4 | Listen as the plate lifts and as it opens. | **The swells.** A soft swell with the lift and a deeper one with the opening, each ending as its movement ends, neither covering the voice. | Too loud: `&gainSwells=0.45` (it is 0.7). If you change `&openSeconds` or `&liftSeconds`, the swells are no longer the right length: run `npm run sfx` afterwards. |
| 4 | Pinch the plate on the facing page: its rim swells slowly with warm light, to say it can be pinched. Watch it lift, hang, and open. Do nothing else. | **Comfort of the opening.** The flat picture should feel like a canvas on a wall about three metres off, its rim swelling the same way while it hangs. As it opens nothing should lurch, swim or pull at the eyes. | Opens too fast: `&openSeconds=6`. Hangs too long before opening: `&holdSeconds=3`. Canvas too near or far when flat: `&D0=3.5`. Nearest paint uncomfortably close: `&near=3`. Too little depth: `&far=25`. Wraps too far round, or towers: `&coverageDeg=96`. |
| 4 | Look at the edges of the open painting, and down at its foot. | **Edges.** No hard edge anywhere: the sides and top fade into the dark, and the foot runs on into a dim ground that carries its colours towards you. | Edge too soft or too hard: `&edgeFeatherDeg=3` (0 is a hard edge). Ground too bright: `&groundGlow=0.25`. No ground at all: `&groundGlow=0`. |
| 5 | Move your head a hand's width side to side. | Depth edges. Dark gaps should open only where near things stand in front of far ones, and only a little. | Gaps too wide: `&cutFullM=0.05`. Prefer smeared paint to gaps: `&edgeMode=stretch`. |
| 5 | Wait for the rings: each sends a second ring spreading out from it until its note has been read. Point at one and pinch. Read the note. Pinch anywhere to close it. | The rings should be easy to find against pale paint and dark, and easy to hit. The note should be sharp and near the middle of view; while it is open the other rings and the ribbon step back. The wind and guns should sit well under the voice. | Ring hard to hit: `&hotspotHitDeg=6`. Ring too small to see: `&hotspotRingDeg=2`. Note too close: `&noteDistanceM=2.4`. Bed too loud: `&gainAmbient=0.3` (it is 0.45). Clicks too loud: `&gainInterface=0.35`. |
| 5 | Do nothing for a full minute. Listen. | **The bed and the guns.** Wind in grass, steady, under the voice when it speaks. It comes round every 30 seconds: there must be no click, gap or jump when it does. The guns are far off, from inside the painting, a few every minute, and never make you start. | Guns too loud or too near: `&gainGuns=0.5` (it is 0.8). Too many: `&gunMinSeconds=9&gunMaxSeconds=22`. A click or gap in the bed is a fault: note roughly when in the half minute it falls. |
| 6 | Pinch a bare patch of the painting. Pick one of the six from the list. | **Posting a mark.** A small ring follows each hand on the paint. A list of six opens beside the spot, each row a glyph with its words, all readable at once and none farther than 20° from straight ahead. Each row should be easy to hit, and the **mark** should land where you pointed. A soft press sounds as it lands. Nothing else lies across the list: the rings and the ribbon step back while it is open. | Rows hard to hit: `&pickerPitchDeg=3.6&pickerRowDeg=3.3`. Mark too small to read: `&markDeg=2`. List closes too soon: `&pickerSeconds=9`. |
| 7 | Leave two more marks, then try a fourth. Point at a mark. | The fourth gives one quiet line and nothing else. Pointing at a mark shows its label; yours says "yours". The small sign beside each mark is its reader's own, the one stamped at the foot of your page. | Labels hard to raise: `&markHitDeg=3`. |
| 7 | Wait for the ribbon, just above the book and below the painting's figures, and pinch it. | **The ribbon's height.** It hangs about 30° below straight ahead: check it can be read with a glance down and no strain. Then the fold, the dark, and the second painting coming up flat and then opening. Nothing should flash or hitch in the light. | Ribbon too low to read: `&ribbonDropDeg=22` (a smaller number lifts it; 14 puts it back over the painting). Arrives too late: `&ribbonSeconds=20`. Too abrupt: `&foldSeconds=2&fadeSeconds=1&linkHoldSeconds=3`. |
| 8 | Take the **headset off**. Count to ten. Put it back on. | Everything should have stopped, sound included, and carry on from the start of the line it stopped in. | If it did not stop, note what kept going. There is no parameter for this; it is a fault. |
| 9 | Look down, pinch the book. | The plate folds with a soft settling swell, goes dark, and the page returns with the plate on it and your stamp in the margin. | Too slow: `&closeSeconds=2&returnSeconds=1.5`. Book too low to find: `&bookDropM=0.3`. Lamp too dim to find it by: `&lampDim=0.45`. |
| 9 | Leave the session with the headset's own button. | The first page returns and offers **Continue** and **Start again**. Continue should land where you were. | A fault if it does not. |
| 10 | Glance at the panel one last time. | "uncaught 0", and no line in amber that you did not cause. | Write down any line you see, word for word. |

## The walk-in

It is off for readers until this has been done: `FEATURE_WALKIN` in `src/features.ts` is `false`. These two addresses show it without a rebuild. Do them seated, after the script above.

| Address | Do | Look at | If it is wrong |
| --- | --- | --- | --- |
| `?state=walkin&loop=1&debug=1` | Press **Enter** and watch the clip go round four or five times. | **Does it still look like Hess?** The first second is the painting. After that the model adds figures of its own. Decide whether that is something you want a reader to see under the caption. **Frame rate** on the panel should hold while the clip plays. | If it is not: leave the flag off, or keep fewer seconds (`npm run walkin:prep -- <clip> --seconds 4`). If the frame rate drops, say so: the clip can be made smaller. |
| the same | Watch the picture's size as the clip plays. | **The growth.** The canvas grows by 15% over the clip, about its middle. It should read as stepping forward, not as the room swimming. | Set it from the address: `&walkinGrow=0` for none, up to `&walkinGrow=0.3`. Tell me the number that feels right. |
| the same | Read the line under the picture. | **The caption.** "A world model continues the painting from here." Sharp, and there the whole time the clip plays. | Too low, too small, or in the way of the picture: say which. |
| `?walkin=1&debug=1` | Open the plate as usual. A few seconds after it opens, find the small dark plaque under the painting: "Step past the frame". Point at it with a hand resting low, and pinch. | **The plaque's place and reach.** It hangs one row above where the ribbon comes, at the book's distance. The ray from a low hand should reach it without touching the book. It swells slowly, to say it can be pinched. | If the pinch closes the plate instead, or the plaque sits on the figures' feet in a way that bothers you, say so: it can move. |
| the same | Watch the moment after the pinch, and lean a little as it happens. | **Stepping in.** The relief smooths away and the clip's first frame comes over the picture. From the seat nothing should jump. The clip is softer than the plate; the change should read as a dissolve, not a cut. | A jump in the picture's place: note which way. A hard cut: the dissolve can be made longer. |
| the same | Let the clip end. | **Stepping back.** The painting returns as it was, the ground and the rings come back, and the plaque and the ribbon after them. Nothing can be pinched while the clip plays; that is meant. | Anything left on screen from the clip, or a ribbon that does not come back: note it. |
| the same | Take the **headset off** half way through the clip. Count to five. Put it back on. | The clip should have waited, and carry on from where it was. | If it ran on without you, note it. |

Then decide. To let it out, set `FEATURE_WALKIN` to `true` and rebuild; the credits page then names what made the clip.

## If something fails to load

The build steps down instead of stopping. To see each step down on purpose:

| Address | What should happen |
| --- | --- |
| `?debug=1&fail=image` | The page says the plate did not arrive. A pinch there brings it. |
| `?debug=1&fail=depth` | The plate opens flat, with no depth. |
| `?debug=1&fail=audio` | Silence, and the lit line still reads down the page. |
| `?debug=1&fail=sounds` | The voice as usual, with the synthesised wind, guns and clicks in place of the recorded ones. |
| `?debug=1&fail=marks` | Marks you leave stay on the headset; the page shows no count. |
| `?debug=1&walkin=1&fail=walkin` | No plaque under the painting. The plate is as it always was. |

## Afterwards

Put the numbers that worked into `src/tunables.ts` as the new defaults, one commit, and deploy. For the frame rate alone, with nothing else on screen, use `?stats=1`.
