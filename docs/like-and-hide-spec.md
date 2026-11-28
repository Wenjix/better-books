# Like & hide: hands-first experience specification

**Decision:** the owner selected **Like & hide** on 17 November 2026. This is the product specification for that direction. The [build plan](hands-interaction-plan.md) defines implementation order and verification. The first variant of the [visual study](../output/borodino-social-gallery-v2.html) is the visual reference; Vote trail and Reaction orbit remain unused explorations.

The runtime is implemented on `implement/like-and-hide`. Automated and browser/emulator checks cover the interaction flow. Seated comfort and physical hand tracking await headset acceptance.

## 1. Experience and completion

A seated reader opens the book, pinches the Borodino illustration and enters the painting. They can learn about a detail, return to the passage, see what friends noticed, leave a mark, and optionally watch the Reactor world preview. Friends’ marks make the painting feel visited without turning it into a permanent social feed.

The hackathon requirement applies from the headset’s browser through finishing and returning to the browser. A person must complete the experience without pairing or using a controller, a desktop helper, a physical keyboard or speech. Either hand alone must work. Every required physical action fits within a two-foot / 0.61 m radius from the seated reader; the virtual painting can be farther away.

The default entry into a painting is quiet **Explore**. The visible **Friends** control introduces the social layer. The demo walkthrough deliberately visits Friends; the user is never forced to like, reply, mark, or watch the optional clip before leaving.

## 2. One hand interaction

**Point at a visible target → see it highlighted → pinch thumb and index finger → release before the next action.**

Use the platform’s forward hand ray and ordinary selection pinch. Do not require the reader to aim an index fingertip like a laser. Teach the ray/cursor through a local animated hand example and a real first page-turn target. Onboarding copy: “Point at the glowing page. Pinch thumb and finger. Release to choose again. Either hand.”

| Requirement | Contract |
| --- | --- |
| HF-1: one hand | Left or right alone completes every route. No dominant-hand setup or two-hand confirmation. Hands can change between actions. |
| HF-2: one activation | An eligible pinch starts one action. Holding it never repeats, activates a newly opened control, or also places a background mark. Release only rearms; it does not activate again. |
| HF-3: feedback | An available target has a visible affordance. Hover shows the target and action label; acceptance gives a brief visual response and the existing quiet selection sound. Text/state changes confirm the result. Sound and colour are supplementary. |
| HF-4: relaxed operation | Rays work with elbows supported and hands forward near the lap or armrests. No leaning, raised arms, physical contact with panels or walking through the painting. |
| HF-5: no hidden gesture | Navigation, Close, Cancel, Hide, Show and Finish are labelled targets. No required swipe, drag, hold timer, wrist menu, fist, thumbs-up pose or gaze dwell. The thumbs-up is a Like button icon, selected with a pinch. |
| HF-6: platform boundary | Browser/system controls use the headset’s own hand interface. App controls use the same familiar point-and-pinch model. Do not intercept or repurpose system palm-pinches. |

Meta documents a forward hand target ray and regular pinch through the hand’s emulated gamepad; palm-pinches remain system gestures. That supports using the installed IWSDK selection path rather than a custom finger-distance classifier. [WebXR Hands](https://developers.meta.com/vr/documentation/web/webxr-hands/) (verified 17 November 2026).

The choice to keep this short seated experience to one interaction is deliberate. Meta recommends simple, consistent hands-first interaction and testing hands during development; its broader guidance also discusses direct manipulation when appropriate. This demo’s panels are selected remotely. [Hands best practices](https://developers.meta.com/vr/design/hands-best-practices/), [ray interaction guidance](https://developers.meta.com/vr/design/hands-interaction-types/) (verified 17 November 2026).

## 3. Screens and hand actions

| Moment | What the reader sees and does | Required result |
| --- | --- | --- |
| Browser entry | Open the shared demo link/bookmark with system hands; select **Enter** or **Continue** and handle browser prompts. | XR starts without a controller prompt being part of the intended path. A denied/unavailable session returns to an actionable browser message and Retry. |
| First use | A short hand example beside the real page-turn target. One usable hand is enough. | Opening narration waits for readiness. A successful page turn completes the lesson; no timer or second practice gesture is required. |
| Returning reader | Seat is aligned; **Continue reading** appears forward. | The saved scene waits until a fresh pinch. Re-entering while pinched cannot advance it. **Help** can repeat the lesson. |
| Open painting | Pinch the illustration or the visible **Open painting** button above it. | Existing lift/open sequence; stationary camera and no walking instruction. A menu/exit path remains available through transitions. |
| Explore | Painting, compact dock, **Hide overlays**; no friend cards. | Bare painting pinches do nothing unless placing a mark. Existing learning hotspots are available through Learn, with a forward list alternative. |
| Learn | **Menu → Learn** shows the real note titles. Select a title or its hotspot. | One note with explicit **Close**. No eight-second timeout. The title list makes distant hotspots optional. |
| Read & explore | **Menu → Read & explore** shows an excerpt from the existing book content and **Return to painting**. | Read at the reader’s pace. Reuse verified passage text; no invented quotation or new historical narration. Longer text uses labelled Previous/Next, never mandatory scrolling. |
| Friends | Pinch **Friends**. Three fictional portraits appear at their painting details, with a small forward chooser. | Selecting a portrait or chooser row opens the same friend’s thought; the chooser closes. Pinching Friends again reopens the chooser. No camera movement. |
| Thought | Author portrait/name, one observation, truthful reaction count, **Like**, **Replies**, **Close**. | Only one thought card is open. Close leaves the portrait pins; selecting a pin reopens its card. |
| Like | Pinch **Like**. | Changes to **Liked**, updates the count once and gives feedback. A later fresh pinch removes that local demo like. Looking at or opening a thought never likes it. |
| Reply | Pinch **Replies → Add a reply**, choose a sentence, then **Post reply**. | Show the selected sentence and author before posting. Cancel creates nothing. Post adds one reply to this mark. No typing, dictation or controller keyboard. |
| Leave a mark | Pinch **Leave a mark**, point at the painting and pinch a spot. Choose a mark phrase, review, then **Share with demo friends**. | Placement is armed explicitly. The pin stays at the chosen detail while choosing. Cancel creates nothing. Final Share creates exactly one mark. |
| Hide / restore | Pinch **Hide overlays**; later pinch **Show overlays**. | Behaviour is specified in section 4. Both controls work with either relaxed hand. |
| Another painting | Choose the available ribbon or **Menu → Next painting** when ready. | Both routes share the existing transition; a low ribbon is never the only route. |
| Optional world preview | **Menu → World preview · 10 seconds** when enabled and ready. | Seated clip, world-model disclosure, persistent **Return to painting** and menu access. Early return and normal end restore the same plate. |
| Return / finish | **Menu → Back to book**, or **Menu → Session → Finish → Finish**. | Return preserves marks. Finish saves a stable progress point, holds media and exits XR. Confirmation also offers **Keep reading**. Browser offers Continue/Start again, credits and privacy, usable with system hands. |

A small stationary hand icon opens **Menu**. At the book it sits above the printed page. In the painting it sits at the left of the dock. The first page teaches the name, and pointing at the icon reveals “Menu” before selection. The hit target measures 120 mm square at 1.4 m. A normal point, pinch and release opens it with either hand. The illustration highlights on hover. Its **Open painting** button is visible as soon as the print is ready. The reading menu also offers a forward **Open painting** action.

**Menu** separates content actions from a short **Session** page with Resume, Help, Centre view and Finish. In the painting, Resume stays in the same footer slot on both main menu pages, where the Menu icon was. At the book that slot lies across the open page, which is nearer than the panel; there Resume sits beside the menu's heading, above the pages. Submenus use a single Back or Cancel. Paging arrows appear only for available directions. Closing the Friends chooser clears the portrait pins and returns to quiet Explore. Closing a thought dismisses the card and keeps the pins available. Menu pages may use two columns or explicit Next/Previous to preserve target sizes. Opening Menu pauses the story; Resume/Close restores the previous task. Centre view asks the reader to face comfortably forward and pinch, then realigns under a short fade.

## 4. What “hideable” means

LH-1: **Hide overlays** removes the title/demo badge, dock, thought/thread/composer, learning rings, friend and own-mark pins, labels, connectors, ribbon and other painting affordances from both rendering and hit testing. The painting and its environment remain. **Show overlays** is the single persistent app target, in the forward comfort area.

LH-2: Hiding changes presentation only. It preserves the camera, selected friend, Explore/Friends mode, active task, draft, selected placement and current media hold state. It neither posts nor discards a draft. Restore returns the same task; the pinch that restores it cannot also activate that task.

LH-3: No auto-hide timer and no gesture-only way back. A hand may rest out of tracking; Show overlays remains visibly discoverable when the hand returns. During an absence the scene is held, even if overlays were hidden. If the story is still waiting for a hand a second and a half after the reader comes back, the line “Bring either hand into view” shows here too. It takes no pinch; Show overlays stays the only target.

LH-4: Hide applies to the painting view. The optional clip keeps its Return/menu controls and disclosure visible. Errors requiring action and the entry/resume lesson also keep their necessary controls. Do not offer Hide there.

LH-5: On a fresh XR entry/reload, show the readiness/Continue control and visible navigation. A saved hidden preference must never make entry look broken. Restore committed data; an unsubmitted draft need only survive in-session hiding, menu pause and tracking interruptions.

## 5. Social layer and authoring

**SO-1: bounded, honest demo.** Use fictional Maya, Leo, Nia and You, with **Demo friends · fictional profiles** identified on entry to Friends and in the demo-persona chooser. The generated portrait asset has [provenance](../output/borodino-social-gallery-assets/README.md). Familiar blue Like controls provide the requested Facebook association; no Facebook login or logo is needed for this selected design.

Store fixture likes as actual actor-to-mark relationships, not unexplained numeric counts. Maya’s sample mark is liked by Leo and Nia; Leo’s by Maya; Nia’s by Maya and Leo. New marks have zero likes and zero replies. Derive displayed names, avatar stacks and counts from those relationships.

**SO-2: uncluttered discovery.** Begin with three friend pins. Keep image coordinates attached to the painted detail, using a short leader when a visible target needs separation. Every mark can also be selected from the forward chooser. If several marks belong to one person, use explicit Previous/Next within their card. Prioritise the selected pin and at most three peer pins; overflow remains reachable through the chooser. Do not move the camera or misplace the underlying anchor to unclutter a pin.

**SO-3: manageable replies.** Use a single-level thread and three sentence choices: “I noticed that too.”, “I read it differently.” and “That changes how I see it.” The chosen text is visibly selected; Post is unavailable until a choice is made. For this demo, each persona has one editable reply per mark; **Change your reply** edits that record. Prevent duplicate submissions. Page through replies with labelled controls when they do not fit; no required scrolling. Keep author and selected mark identity visible while composing.

**SO-4: intentional placement.** Only Leave a mark arms the painting surface. A cursor previews the spot; the next eligible pinch stores the painting’s actual normalised image coordinates. Show **Choose another spot**, **Cancel**, and the six existing phrases:
- Look here
- This stayed with me
- I didn’t expect this
- Beautiful
- Terrible
- I don’t understand this

Use a two-column, three-row chooser or a layout that meets the target/reading constraints. Picking a phrase updates a preview; it does not post. An optional observation can be chosen from a small authored sentence palette, with a visible **Skip**. Review shows the destination, chosen phrase and optional observation before **Share with demo friends**. Preserve the existing three-own-marks-per-plate cap; at the limit explain it and provide **View your marks**. Posted marks remain accessible through the chooser even if their pins are collapsed.

The visible card/thread/composer replaces the previous panel rather than stacking on it. While composing or placing, conflicting dock actions are inactive. Menu and Hide remain usable. A command that would abandon a draft offers **Keep editing** or an explicit **Discard draft and continue**; ordinary closing of a completed thought needs no confirmation.

**SO-5: demonstrate both directions.** After You posts a mark, **Menu → Demo preview → Preview as Maya** changes the local demo persona. A clear **Previewing as Maya · Demo** indicator and **Return to You** remain visible with overlays. Maya finds You’s exact mark, likes it and posts a chosen reply. Return to You to see that response. Hiding also hides this indicator; restoring brings it back. Persona switching with a draft uses the same keep/discard rule. No response appears merely because time passed.

The full loop is deliberate local interaction, not a simulated live notification. It demonstrates a future friend’s visit on the same device; it does not claim cross-device delivery.

## 6. Spatial translation of the selected study

Minimalism means fewer simultaneous controls, not smaller controls. Translate the visual hierarchy and materials into the existing Three.js scene. Do not paste the desktop composition into a distant browser panel.

These are initial project tuning targets, not measured headset results or claimed Meta minimums:

| Property | Starting requirement |
| --- | --- |
| Control area | Required controls and every corner of an active reading/choice panel stay within 20° of the seated forward axis. This is a 40°-diameter cone, not a centre-only check. Outer painting details can be wider because forward alternatives exist. |
| Panel distance | Start new social/menu panels at 1.4 m; test within 1.2–1.5 m. Existing notes at 2 m can remain if their full bounds and text pass. |
| Targets | At least 4° in both dimensions, with about 1° clear separation. At 1.4 m, 4° is about 98 mm. The visible affordance should communicate most of that area; avoid invisible hit regions overlapping neighbours. |
| Text | Preserve at least the existing 24 mm of em size per metre of viewing distance, then tune on headset. Wrap the longest phrase; never shrink essential names, counts or action text to fit. |
| Placement | A card sits in the forward area, offset toward the selected detail only when full bounds remain comfortable. Pins may stay on distant details; the forward chooser supplies access. |
| Hand origins | Check ray paths from low left and right hands, not just the eye. The book/stand must not intercept an apparently selectable UI target. |
| Anchoring | Stable in the seated scene. No head-following overlay, gaze-triggered opening or camera turn toward a friend. Explicit Centre view realigns under a fade. |
| Feedback | Restrained hover/press feedback; no perpetual pulsing after an action has been learned. A Like state has a changed icon/label/count as well as blue colour. |

Keep the warm painting and compact blue social surfaces. Use locally served assets with clear text contrast. Reuse the existing on-page narration highlighting; essential instructions and state feedback must remain understandable with audio muted.

## 7. Input, interruption and modal rules

A usable hand has a current XR hand source, a valid current ray pose and usable selection state. A cached visible hand or remembered transform is insufficient. At initial acquisition, source change, tracking recovery or visibility return, observe a valid released state before accepting a new pinch.

| Condition | Required behaviour |
| --- | --- |
| One hand is valid | Full interaction remains available; no “both hands” requirement. |
| Neither hand is ready at entry | Hold the story and show “Bring either hand into view.” Offer hand-usable browser/system recovery if tracking is unavailable; never require a controller as fallback. |
| Hand pose disappears | Clear its hover/cursor and pending action immediately. Do not fire at the last known ray. Preserve the task. |
| Hands rest while reading | Do not pause ordinary reading solely because hands are out of view. No persistent tracking warning is needed. |
| Hands disappear during a choice | Keep the panel and draft. After a short grace period show a small “Bring either hand into view” hint. No task timeout. |
| Hand returns already pinched | Wait for release, then a new pinch. No automatic click. |
| Two hands pinch together | First eligible action wins. Consume competing presses for that step; both pressed hands must rearm before another action. Do not toggle a Like twice. |
| One hand rests with thumb on finger | It has chosen nothing, so it holds nothing back. The other hand keeps choosing, pinch after pinch. The resting hand must open before it can choose. |
| Both hands point at the painting while placing | Each ray shows its own ring. The mark goes where the pinching hand points. |
| Panel opens/closes | Update the active input scope before the next target can receive input. Consume the triggering pinch; no click-through to the painting. |
| Menu covers a draft | Suspend and preserve the draft. Only menu targets respond. Resume restores it. |
| Headset removed, session hidden or system UI takes focus | Hold media and invalidate input directly from presence/session events, even without another render frame. |
| Visibility returns | Require fresh hand readiness and preserve remaining menu/note/draft holds. Resume the reader’s previous task. If no open hand is seen within a second and a half, show “Bring either hand into view”, whatever the reader was doing. |
| Session ends/reloads | Save committed social data and a stable reading position. Resume through the visible Continue flow. A clip restores its parent plate; no frame-exact reload promise. |
| Asset or storage failure | Text/initials replace failed portraits; depth can fall back flat; narration can fall back silent. Failed local storage keeps the current visit usable and says “Saved for this visit.” Pinchable Retry/Back/Finish remain available. |

One coordinator owns input scope: entry/recovery, menu, current task, unobstructed painting, or hidden-view restore. Decorative/hidden targets are never interactive. An open card prevents bare-surface placement; mark placement requires explicit arming.

Media holds compose by reason (for example landing, onboarding, absence, menu, note, social task). Removing one reason cannot resume media still held by another. Paused story time must not stop the controls’ update loop. Essential return/finish controls stay live during scene transitions; navigation queues at most one request for a safe transition boundary.

Opening Menu during a transition holds narration, media and subsequent story timing, but allows the already-started bounded visual transition to reach its stable boundary while the viewer remains present. A queued return then executes without requiring Resume first. Presence loss holds the visual transition too. Finish can end XR immediately after recording the last stable reading checkpoint. This separates a paused story from the short transition needed to fulfil a navigation request and prevents a pause/return deadlock.

## 8. Data and platform boundary

The build remains WebXR with pinned IWSDK 0.2.2 and the existing Three.js rendering. Spatial SDK ISDK and the Unity hand template are references, not dependencies for this build. Use installed source/types when connecting input; do not copy newer IWSDK APIs or assume a universal pinch-strength threshold.

A proposed `?social=demo` entry selects a dedicated local demo provider before any marks/count/retry requests occur. It contains versioned fictional profiles, anchored marks, likes keyed by actor and mark, and replies keyed by actor and mark with preset text IDs. Per-persona mutations derive the actor from the active demo persona. Its storage and progress namespace are separate from normal reader data.

Demo mode must not instantiate or call the anonymous marks service, including book-margin counts and pending-write retries. Switching persona never changes the real anonymous device ID. Existing public-mode marks keep their existing API schema, limits and persistence. Demo fixtures never enter a real snapshot or public reader count.

Local storage failure falls back to memory; corrupt demo data can be reset through a labelled demo reset action with confirmation. **Start again** resets reading progress only; **Reset demo activity** is separate and explains that it removes local demo responses. Returning from Maya to You or reloading defaults identity to You while preserving committed activity. Full social backend integration is outside this build.

## 9. Definition of done

- HF-1–HF-6: a tester completes browser entry, page turn, painting, learning, reading, social response, mark creation, hide/restore, pause/help/recentre, return, Finish and Continue using one hand at a time.
- LH-1–LH-5: hiding preserves context and removes hidden hit targets; restoring is always reachable and never clicks through.
- SO-1–SO-5: truthful fixtures, findable marks, explicit replies/placement, and You → Maya → You all work locally without reaching the real marks API.
- Controllers are not required at any point. Perform the acceptance run with controllers unpaired on a suitable test headset; do not change the owner’s pairings automatically. Record any browser/OS prerequisite as a setup dependency, not as an app feature already proven.
- Repeat the full route left-hand-only and right-hand-only, seated with elbows supported. No forced standing, torso turn, reach beyond 0.61 m, repeated arm lifting or physical approach to the painting.
- Complete a third interruption run: lose tracking while pinched and while composing, cover/remove the headset, open system UI, restore, and switch hands. No unintended action, lost in-session draft or media continuing during absence.
- For each hand, at least 19 of 20 representative selections succeed first time, with zero accidental actions. Record the targets and misses; fix failure causes rather than hiding them in an average.
- The optional clip passes its own early-return/pause/removal/failure checks before enabling it. `FEATURE_WALKIN` stays false until the owner authorizes changing it after their headset check.
- Record build commit, device, OS/browser versions, first-use versus returning state, lighting/seat position, frame behaviour and discomfort. Emulator and automated checks are supporting evidence; the headset runs are the acceptance gate.

See the [headset checklist](headset-check.md) for the outstanding physical acceptance run.
