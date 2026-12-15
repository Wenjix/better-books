# Headset check

## Hands-only acceptance

Use a test headset already set up for system hand tracking with controllers unpaired. Record headset model, OS and browser versions, build branch and revision or working-tree snapshot, first-use or returning state, lighting, seat height and elbow support. Bookmark the build and optional clip override before testing. Keep both controllers out of the session and leave the owner's pairing settings alone.

Start at the headset browser (Meta Quest Browser or PICO Browser; on PICO you can also launch directly with `npm run pico -- open`, see [PICO headset and CLI workflow](pico-headset.md)). Run the following with the left hand alone, then with the right hand alone. Rest the elbow and keep physical movement within 0.61 m. Each choice takes one pinch and release. Count first-attempt hits on 20 selections per hand, including the three dots, bare paint, Friends, both kinds of portrait, a reply phrase, Return and Finish. Record each miss, accidental action or uncomfortable posture. The physical acceptance target is at least 19/20 first attempts per hand and zero accidental actions.

1. Select **Enter VR** and handle browser prompts. Follow the cue on the right leaf. “Look here” indicates tracked eye aim and “Point here” indicates hand aim. Hold your aim until the corner lifts, pinch to turn, then release. Pinch **Open painting** on one run and the illustration on the other. Hold one pinch through a transition.
2. Try pinching empty paint with one hand and the small **•••** in the sky with the other. Point at the icons to reveal their names. Choose **Hide controls** and let the first hint disappear. Check that the painting is clear and pinch empty paint to restore the tools. Choose **Friends**. Hold the pinch over the next target to check that a fresh release and pinch are needed.
3. Pinch Maya on the rail. Read her comment, like it, then switch to Leo. Open **Centre** and **Upper right** using the painted faces and their location labels. Begin a reply, hide and restore it. Switch to Maya and back. Check that Leo’s draft stays with his spot. Tap Leo again to show everyone.
4. Choose **Back to tools → Leave a mark**. Pinch a detail and choose a phrase. Hide the review with **×**, then pinch empty paint to restore it. Try **Back to book** and choose **Keep editing**. Share once.
5. Choose **Preview as Maya** on your new mark. Like it, choose a reply and post. Edit once. Choose **Return to You**. Check that the card immediately shows Maya and her edited sentence at the same detail.
6. Choose **Back to book** on Maya’s reply. On a repeat run, use the open-book icon in the painting tools. At the page, try **Menu → Centre view**, then **Menu → Finish**. Choose **Keep reading** once before finishing. Re-enter with **Continue reading** and verify that the mark survived reload. **Start again** restarts the book. On a disposable test visit, try **Reset demo activity → Restore demo examples** on the landing page.
7. Repeat as an interruption run. Lose tracking while pinched and while composing. Restore while still pinched, release and switch hands. Try two simultaneous pinches. Cover or remove the headset, open system UI and return with the draft covered. Verify that the cursor clears, sound stops immediately, pending work survives and dismissing one pause leaves the others in effect.
8. Rest one hand in the lap with thumb and finger together, in view of the headset. Make five choices in a row with the other hand. Every one should be accepted. Swap hands and repeat.
9. Choose **Leave a mark** with both hands in view. Point each hand at a different part of the painting. Each hand should have its own cursor where it points. Drop one hand. The other cursor should stay. Pinch with the remaining hand and check that the mark lands under its cursor.
10. On the reading page, take the headset off and put it back on with both hands out of view. After a moment “Bring either hand into view” should show above the lamp, and the voice should wait. Raise a hand. The line should go and the voice carry on from the start of its line.
11. At the book, open Menu. **Resume** should sit beside the heading, clear of the pages. Judge whether the panel above the book is comfortable to look at with the lamp in front of it: the panel hangs 1.4 m away and the lamp half a metre. Note any doubling or strain.
12. Record frame behaviour, text legibility, occlusion by the book, ray access from both low hand positions and any discomfort. Repeat failures with the same target and posture. Keep headset findings separate from emulator results.

## Eye aiming on a compatible headset

With permission granted, keep your hand aimed at empty paint and look at **Friends**, then **Film**. Check that the ring and highlight follow your eyes across both controls. Looking alone should leave the toolbar open. Look at Friends and pinch. Choose Maya, then look at **Like** and pinch with the other hand. Hold your fingers together while looking at **Reply**. Only the original like should register. Release, play the film and confirm that it returns to Maya’s comment.

Blink while focused on an icon. Its ring should clear until the eyes can aim again. During a longer loss the hand ray returns. Hold a pinch across the change, then release and make one new selection. Repeat in a session without eye permission and on a hand-only headset. Check the leaf cue, the seated reach, and whether the visible highlight predicts each selection. Record the browser and device for each result.

## Applying the 20 principles to the demo

| Meta theme | What to observe in this visit |
| --- | --- |
| Simplicity and intuition · 01–04 | A first-time reader turns the lifted leaf and later uses the same gesture on Maya’s portrait without prompting. |
| Core experience · 05–07 | The note opens beside the detail. The film returns the reader to the same note and like. |
| Physical comfort · 08–10 | A resting elbow reaches the forward choices. Compare either hand at a comfortable pace and pause to read a note. |
| Hand representation · 11–12 | Compare tracked fingers to the visible hand as the fingers meet. This demo uses the SDK hand model. |
| Accessibility · 13–14 | Repeat with different readers and either hand. Check the mouse, touch and controller alternatives as available. |
| Feedback · 15–17 | Compare the ring, page lift, icon highlight and like count with the intended target. Repeat with audio muted. |
| Forgiveness · 18–19 | Aim near an icon edge or between choices. Hold through tracking loss, undo a like and recover a reply draft. |
| Iteration · 20 | Record the first hesitation, unintended action and conditions for reproducing each. Compare with the emulator rehearsal. |

The local reference includes Meta’s full wording and examples. [Hands design principles](references/meta-hands-principles.md)

## Artwork and sound

For a separate tuning visit, a prepared bookmark with `?debug=1` shows frame rate, draw calls, textures and problems. Use the defaults for the hands-only acceptance runs.

| Min | Do | Look at | If it is wrong |
| --- | --- | --- | --- |
| 0 | Press **Enter VR**. Look at the closed-up book on its stand. | **Frame rate** on the panel: it should sit at the rate the headset is aiming for (the number after "of"), and "slowest" should stay close to it. If frames keep arriving late the build tries the lowest rate the headset has at or above 72, keeps it only if it helps, and the panel says what it did in amber. | To judge a higher rate: `&targetFrameRate=90`. Soft but smooth is better than sharp but stuttering: `&framebufferScale=0.8`. Edges of view too blurry: `&foveation=0.5`, or `&foveation=0` for none. |
| 1 | Without leaning, read the title page. Then rest a hand where the book is. | **Reach.** The book should be a comfortable forearm away and tilted to face you. | Too close or too far: `&bookDistanceM=0.55`. Too low or too high: `&bookPitchDeg=28`. |
| 2 | Point at the right-hand page and **pinch**. Try it three times with each hand, slowly and quickly. (Reload to turn it again.) | **Pinch reliability.** The page should lift under the ray before the pinch, and turn on every pinch. | It turns, so the pinch is being read. If the ray is hard to hold on a target later, see minutes 5 and 6. |
| 3 | Read the page while it is read to you. | **Legibility.** Every word sharp at a glance, no squinting. The lit line should stay with the voice. | Type too small: `&pageEmMm=14` (the page grows with it; move it back with `&bookDistanceM=0.55` if it then crowds you). The rule is 24 mm of type for each metre of reach. |
| 2 | Listen as the page turns. | **The page turn.** One dry turn of paper as the leaf goes over, no louder than the voice that follows. | Too loud or too soft: `&gainInterface=0.35` (it is 0.5). |
| 3 | Listen to the voice. | **The narration.** Clear and unhurried, with no hiss, clipping or pumping. Each line lights as it is spoken, not before or after. The name *Pierre* is said rightly, both times. | Voice too loud or too soft against everything else: `&gainNarration=0.8`. Everything at once: `&gainMaster=0.8`. A name said wrongly is not fixed from the address: add it to `"pronunciation"` in `audio/narration.json` and run `npm run narration`. |
| 4 | Listen as the plate lifts and as it opens. | **The swells.** A soft swell with the lift and a deeper one with the opening, each ending as its movement ends, neither covering the voice. | Too loud: `&gainSwells=0.45` (it is 0.7). If you change `&openSeconds` or `&liftSeconds`, the swells are no longer the right length: run `npm run sfx` afterwards. |
| 4 | Pinch the plate on the facing page: its rim swells slowly with warm light, to say it can be pinched. Watch it lift, hang, and open. Do nothing else. | **Comfort of the opening.** The flat picture should feel like a canvas on a wall about three metres off, its rim swelling the same way while it hangs. As it opens nothing should lurch, swim or pull at the eyes. | Opens too fast: `&openSeconds=6`. Hangs too long before opening: `&holdSeconds=3`. Canvas too near or far when flat: `&D0=3.5`. Nearest paint uncomfortably close: `&near=3`. Too little depth: `&far=25`. Wraps too far round, or towers: `&coverageDeg=96`. |
| 4 | Look at the edges of the open painting, and down at its foot. | **Edges.** No hard edge anywhere: the sides and top fade into the dark, and the foot runs on into a dim ground that carries its colours towards you. | Edge too soft or too hard: `&edgeFeatherDeg=3` (0 is a hard edge). Ground too bright: `&groundGlow=0.25`. No ground at all: `&groundGlow=0`. |
| 5 | Move your head a hand's width side to side. | Depth edges. Dark gaps should open only where near things stand in front of far ones, and only a little. | Gaps too wide: `&cutFullM=0.05`. Prefer smeared paint to gaps: `&edgeMode=stretch`. |
| 5 | Do nothing for a full minute. Listen. | **The bed and the guns.** Wind in grass, steady, under the voice when it speaks. It comes round every 30 seconds: there must be no click, gap or jump when it does. The guns are far off, from inside the painting, a few every minute, and never make you start. | Guns too loud or too near: `&gainGuns=0.5` (it is 0.8). Too many: `&gunMinSeconds=9&gunMaxSeconds=22`. A click or gap in the bed is a fault: note roughly when in the half minute it falls. |
| 7 | Pinch empty paint and choose **Friends → Maya**. Like her comment, then pinch the triangle beside the portraits. | Each action is reachable with a resting elbow. The card gives way to the film, then reappears at the same detail with its heart selected. | Record the hand, seat position and any target that felt difficult to select. |
| 8 | Take the **headset off**. Count to ten. Put it back on. | Everything should have stopped, sound included, and carry on from the start of the line it stopped in. | If it did not stop, note what kept going. There is no parameter for this; it is a fault. |
| 9 | Look down, pinch the book. | The plate folds with a soft settling swell, goes dark, and the page returns with the plate on it and your stamp in the margin. | Too slow: `&closeSeconds=2&returnSeconds=1.5`. Book too low to find: `&bookDropM=0.3`. Lamp too dim to find it by: `&lampDim=0.45`. |
| 10 | Glance at the panel one last time. | "uncaught 0", and no line in amber that you did not cause. | Write down any line you see, word for word. |

## Optional world preview

Pinch **▶ Play world video** beside a friend’s portrait or in the main painting tools. Watch the first-frame dissolve, growth around the canvas centre, ground fade and world-model disclosure. Choose **Return to painting** while a reply is in progress and check that the same draft reopens. Let a second playback finish by itself. Check the restored ground, painting scale and input with each hand.

Remove the headset during playback. The clip should hold its position while the headset is off and continue when you put it back on. Repeat with `?fail=walkin` to check **Retry world video**, Friends and the return to the book after a load failure. Use `?state=walkin&loop=1` for an extended frame-rate and comfort check. Record motion, image changes, caption legibility and any discomfort.

## Failure and recovery

Use local fault overrides for image, depth, audio and sounds. Verify the visible painting Retry, flat fallback, silent reading highlight and synthesized sounds. Deny the session prompt once, then use Retry. Test denied local storage in a separate browser profile and confirm “Saved for this visit.” Keep public-service fault testing on isolated test content.
