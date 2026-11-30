# Like & hide: build plan

**Chosen design:** Like & hide, selected by the owner on 17 November 2026. The [experience specification](like-and-hide-spec.md) is authoritative for behaviour, hand controls and acceptance. The [visual study’s first variant](../output/borodino-social-gallery-v2.html) supplies the art direction. Voting and the reaction wheel are outside this build.

PR #11 merged the implementation described below. The current home page unifies the reading room, portrait comments and world video in one visit. The original plan records the rollout stages. The physical Quest trial remains open. [Three-minute route](three-minute-demo.md) · [Headset check](headset-check.md)

## Verified starting point

Inspected local `master` at `a25cacd` on 17 November 2026. PRs #9 and #10 were previously verified merged with no outstanding review findings. No new PR review was needed for this specification. The walk-in flag remains off, pending the owner’s headset decision.

| Existing area | Evidence and implication |
| --- | --- |
| WebXR setup | [src/index.ts](../src/index.ts) requests hand tracking and disables locomotion, grabbing and physics. [package.json](../package.json) pins IWSDK 0.2.2. Keep this stack. |
| Shared input | [PinchTarget](../src/platform/pinch.ts) activates XR on pointer-down; screen input uses release with movement slop. It already checks target visibility. Preserve those semantics while adding eligibility/arbitration. |
| SDK input | Installed `@iwsdk/xr-input` 0.2.2 routes selection edges to ray pointers. Its connection check uses source/gamepad availability, and its pose helper retains the previous transform on a missing pose. Add current-pose gating; do not assume “connected” means trackable this frame. |
| Overlays | [overlays.ts](../src/experience/overlays.ts) covers note/picker conflicts only. [experience.ts](../src/experience/experience.ts) separately controls target availability and updates. The new social/menu/hidden states need a single coherent policy. |
| Media | Existing hold reasons are absence, note and landing; clip holds currently follow presence/landing. Extend reason-based holds to menu/onboarding/social tasks without stopping interactive UI updates. |
| Notes and marks | Notes have a background-dismiss target; mark placement begins on bare painting. Defaults include eight-second notes and six-second pickers. Add visible controls, explicit placement arming and no task timeouts for this UX. |
| Layout | [placement.ts](../src/notes/placement.ts) clamps a panel’s centre to 20°. The new requirement checks full panel bounds and low-hand ray access; centre clamping alone is insufficient. |
| Persistence/service | [progress.ts](../src/experience/progress.ts) stores stable reading states. The anonymous [mark model](../src/marks/model.ts) has no named friend/comment schema, and its new-mark validator rejects unknown fields. Social demo data must be separate. |
| Walk-in | Existing `stepBack()` restores relief/growth with the reviewed ordering. Expose a safe return command; do not duplicate the transition. |
| Visual assets | [Portrait provenance](../output/borodino-social-gallery-assets/README.md) records the generated fictional sprite. No runtime portrait or brand asset has been installed yet. |

Meta’s [WebXR Hands](https://developers.meta.com/vr/documentation/web/webxr-hands/) and [hands design guidance](https://developers.meta.com/vr/design/hands-best-practices/) were rechecked through the official Meta documentation tools on 17 November 2026. Ordinary pinch uses the platform input path; palm-pinch remains reserved for the system. Numeric layout values in the spec are project starting values to validate, not copied platform guarantees.

## Build sequence

Each unit delivers a usable slice and records its relevant automated/emulator evidence. Test with real hands early: do not finish all social presentation before discovering that entry, selection or restore is unreliable.

### 1. Reliable hands and an end-to-end exit

**Deliver:** enter using browser hands, learn one pinch, turn the page, open the painting, use a minimal forward menu, and Finish back to the browser.

- Add a small hand-readiness/input adapter beside `src/platform/pinch.ts`. Read current source, current-frame ray pose and selection state. Verify the association between each IWSDK ray pointer ID and its source from installed 0.2.2 types/source before using it.
- Gate accepted selections centrally before callbacks and audio feedback. New/recovered sources require a valid released state. The first eligible simultaneous press wins; rejected/held presses cannot activate a replacement target.
- Keep desktop click/look-drag and controller-trigger compatibility through the same action commands. The acceptance path still uses only hands.
- Wire first-use teaching and returning-user Continue into `src/index.ts`, `src/platform/landing.ts` and the experience. Add a visible failure/retry route for session launch failure.
- Add a scene menu and an experience command boundary for resume, safe return, recentre and finish. Use `World.exitXR()` from the installed API; save a stable progress point first.
- Extend presence/hold handling so media is stopped from lifecycle events, including when no frame follows. Separate story time from UI/render updates.

**Primary files:** existing platform/input/landing/presence files, index, experience, progress and seat; proposed `src/platform/handInput.ts` and `src/ui/sessionMenu.ts`.

**Prove:** source loss and recovery cannot click a stale target; a held entry pinch cannot turn the page; two hands cannot advance two steps; menu controls still respond while the story is held; Finish and Continue work with one hand. Run this small slice on a headset before integrating social UI.

### 2. Like & hide shell and recoverable tasks

**Deliver:** Explore/Friends/Leave a mark/Menu dock, visible Hide/Show, persistent notes, and forward navigation alternatives.

- Expand the overlay policy to own exactly one task panel plus its suspended state. Compute both visibility and allowed targets from scene state, active input scope, hidden state, presence and transition state.
- **Hide controls** clears the painting controls and keeps unmarked paint selectable to restore them. Preserve the task and draft. A fresh painting opens with **•••** in the sky.
- Add visible Close/Cancel; remove note/picker task expiry. Disable bare-painting mark creation until Leave a mark explicitly arms it.
- Put Learn, Read & explore, Back to book, Next painting when available, and Session under Menu. Learn uses real note titles; reading uses the existing passage. Paginate instead of requiring hand scrolling.
- Make menu pause/resume suspend the existing task. Draft abandonment is explicit. The return/finish path must remain available during transitions. While present, let an already-started bounded transition settle under a menu/media hold before fulfilling a queued navigation request; do not freeze the transition that the request is waiting on. Presence loss still holds it. Finish saves the last stable checkpoint without waiting for that transition.
- Lay out all required bounds within the spec’s forward cone using angular dimensions. Test visible target separation, long labels, and both low hand origins. Reuse stage anchoring and existing text/texture primitives.

**Primary files:** `src/experience/overlays.ts`, experience, `src/notes/notes.ts`, `src/notes/placement.ts`, `src/marks/layer.ts`, `src/marks/pickerList.ts`; proposed `src/ui/paintingDock.ts` and `src/ui/overlayState.ts`.

**Prove:** Hide → tracking loss → Show restores the task; hidden objects do not receive rays; Close does not place a mark; the full reader’s six mark phrases and the demo’s two choices fit at readable type; low-hand rays reach Menu/Show/Close without hitting the book.

### 3. Local social data and the complete response loop

**Deliver:** real local state behind the chosen visuals: friend discovery, Like/unlike, preset reply, actual mark placement, and You → Maya → You.

- Add a small versioned `DemoSocialStore` and checked-in fixture manifest. Model profiles, marks with image anchors, actor/mark likes, and one editable preset reply per actor/mark. Validate stored IDs and coordinates; compute counts from relationships.
- Select demo mode before constructing any anonymous client or issuing margin-count, list or retry requests. Proposed entry: `?social=demo`. Use a separate demo progress/storage namespace; preserve public-mode behaviour and real device identity.
- Add the thought card, forward friend/mark chooser, single-level thread and sentence composer. Keep only one panel active; any long list gets explicit Next/Previous.
- Place new marks using the existing painting projection/anchor math. Phrase selection previews; final Share commits once. Preserve the three-own-marks limit and make every posted mark findable.
- Place Preview as Maya on a shared personal mark and Return to You beside the active preview. Responses only result from explicit actions. Returning/reloading defaults persona to You and restores committed local activity.
- Provide storage-failure messaging and a separately confirmed Reset demo activity action. Start again resets reading progress only.
- Copy the selected generated portrait asset into runtime assets with its provenance/credit record. Fall back to readable initials if it fails. No Facebook logo or login dependency.

**Primary files:** proposed `src/social/model.ts`, `fixtures.ts`, `store.ts`, `layer.ts`; experience/index boot selection; existing marks projection and storage helpers; `THIRD_PARTY.md` and credits data as appropriate.

Keep the data-provider boundary narrow: normal anonymous service behaviour and the local social store remain distinct implementations. Do not make the existing strict API payload accept fictional identities. In demo mode even book-margin counts and pending-write retries must resolve locally.

**Prove:** after You places a real anchored mark, Maya can find it, like it and post a reply; You sees the correct author/count/thread at the same anchor. Repeat after reload. Double pinches do not duplicate posts. Network interception fails the test if any demo action or demo boot request reaches Facebook or the anonymous marks API.

### 4. Optional world preview controls

**Deliver:** optional Reactor entry with hand-usable early return and pause, independent of the social journey.

- Replace the action label that implies physical walking with **World preview · 10 seconds** and a seated explanation. Preserve the world-model disclosure.
- Keep **Return to painting** in the sky during playback and route it through the existing `stepBack()` transition. The film pauses when the viewer is away and resumes on their return.
- Make normal completion, early return, loss of presence, playback failure and a return requested during entry converge on one safe transition path.
- Keep the existing ground/growth ordering and stable parent-plate progress restore.

**Primary files:** `src/walkin/plaque.ts`, `src/walkin/clip.ts`, experience and overlay/menu availability.

**Prove:** clip and audio stop without a frame after absence; return cannot race normal completion; the painting, ground, overlays and input recover correctly. Keep `FEATURE_WALKIN = false` until the owner’s explicit post-headset decision.

### 5. Integration and hands-only acceptance

**Deliver:** a reproducible hands-only demo route and recorded results, not just an emulator pass.

- Update [headset-check.md](headset-check.md) when runtime behaviour lands: replace old timed-dismiss/bare-pinch/controller-button directions with the chosen flow. Keep its audio/painting checks.
- Add a clearly labelled demo entry on the browser landing page so a tester can enter social mode with hands without editing a URL. It navigates to the same isolated mode selected by `?social=demo`; it is not a hidden developer-only dependency.
- Use a test headset with controllers unpaired for the decisive run. Do not change the owner’s pairing/settings without instruction. Begin from browser/system UI, not an already-entered XR scene.
- Run the complete route left-hand-only, right-hand-only and with the interruption cases in the spec. Record first-attempt selections, occlusion, legibility and discomfort. Fix layout and targeting until the criteria pass.
- Preserve the original artwork, sound and presence regression coverage. Keep demo tests out of production reader data.

## Verification map

| Risk | Required evidence |
| --- | --- |
| Input freshness and double actions | Unit tests for missing pose, source replacement, held recovery, simultaneous hands, modal-generation change and one accepted action per release cycle. Preserve screen movement-slop tests. |
| Modal/hidden state | State tests for hide/restore with a draft, close without background placement, menu over a note/composer, draft abandonment and disabled hidden hit targets. |
| Lifecycle/media | Tests with no subsequent frame after absence; multiple hold reasons; resume while another hold remains; queued return while the menu holds the story; finish from a transition; clip return/completion race. |
| Social integrity | Store tests for idempotent commit, actor-specific likes/unlike, reply editing, count derivation, persona return, persistence/version validation, storage refusal and the own-mark cap. |
| Data isolation | Integration assertions on demo boot, margin counts, retries and every mutation: zero anonymous-service/Facebook requests; real device ID and public progress untouched. |
| Spatial layout | Geometry checks for full panel/control bounds, target separation and low left/right rays at supported tunables; visual inspection for contrast, long text and portrait fallback. |
| Browser/emulator | Entry denial/retry, teaching, all task flows, explicit commit/cancel, hide/restore, local reload and secondary input compatibility. This verifies state flow, not physical tracking. |
| Headset | Full controller-free browser-to-browser runs and the spec’s 19/20 first-attempt selection target for each hand, zero accidental action and two-foot seated envelope. |

After implementing each unit, run the relevant tests. At integration run the repository’s existing commands:

```sh
npm run typecheck
npm test
npm run check:content
npm run build
```

Then run the browser regression workflow available in the implementation session and the new flows above; the repository currently has no `npm run browser-regression` command to assume. Use test content or isolated demo mode. Do not post acceptance-test marks to the owner’s real Hess collection.

## Constraints and delivery boundary

Hands input/recovery and the social loop are required work. The generated clip remains an optional branch; passing the social flow cannot substitute for a failed hand-only entry/exit route. Do not trade away target sizes or explicit recovery to make the UI look more minimal.

No SDK migration, hand-pose recognizer, new locomotion, shader rewrite, live Facebook integration, free-text keyboard or nested comment system is needed. Proposed new file names above are implementation boundaries, not APIs that already exist.

The prior handoff’s unrelated release items (including Hess source attribution, the Lejeune placeholder, final audio judgments and submission lock) remain separate. This plan does not mark them resolved.

The browser/emulator route is reproducible with the dev server running on its default HTTPS port and a local Playwright installation with Chrome available.

```sh
node scripts/browser/like-and-hide.mjs /path/to/playwright/index.mjs
```

The route runs both simulated hands separately, then the hand cases one hand cannot reach (`scripts/browser/hands.mjs`: neither hand in view on return, one hand resting pinched, both hands placing), and exercises recovery in a disposable browser context. Record physical results in the headset checklist.
