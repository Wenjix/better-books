# The reader’s hand

Open the tipped-in illustration and take in the painting from your seat. Point at unmarked paint and pinch, or select the small **•••**. The two-person **Friends** icon reveals a portrait exactly where someone left a comment. Pinching a painted face opens an angled card beside it. The heart, reply arrow and cross belong to that comment. Pinching a face on the forward rail filters the painting to that person’s places.

Follow the visit in order or use the tabs to jump between moments. Each moment includes two reference frames, a side view of the proposed depths and a question to test. **Overview** shows the sequence together. Click, tap or use Tab and Enter. Returning to the book keeps your comments, replies and likes. **Restart visit** clears them. [Interactive board](index.html) · [Walkthrough image](comparison.png)

| Moment | What to try | What to observe |
| --- | --- | --- |
| **Tipped-in plate** | Pinch the illustrated leaf of the open book. The plate opens at gallery scale without moving the viewpoint. A labelled forward control offers the same action. Return to the passage. | If readers repeatedly try to pull the fold, try a flat print caption as the cue. Count first attempts on the page and on the forward control separately. |
| **Friends on the painting** | Open Friends. Choose Maya on the rail to read her only comment immediately. Choose Leo to see his two portraits and two location buttons. On Maya’s card, try Like or Reply. Pick a response, review the words and select Post reply. While the card is open, one pinch on Leo in the rail switches to his two places. | Ask readers to find someone by name and then to identify who commented on a given detail. Watch which surface they use first and whether they recognize an active filter. |
| **Your comment** | Choose **Back to tools → Leave a mark**, pinch a detail, pick a phrase and share. Select **Preview as Maya** on your comment. Like it, post a reply and choose **Return to You**. | Can the reader tell who wrote the reply and point to the same detail? Choose **Back to book** on the reply. In the APK, **Finish study** ends the visit. |

The friends and portraits are fictional. Leo has comments at the centre and upper right so the multiple-comment filter can be tried in both the study and the reader. **You** starts at zero and gains a count each time you save. The visit supports three of your comments on this plate. Each friend’s comment accepts one editable reply from you. The three suggested replies come from the edition. A draft stays with that specific comment until you post or cancel it. [Reader implementation and design plan](../../docs/portrait-comments.md)

## On Quest

The existing reader uses WebXR and IWSDK. The [native Android study](native/src/main/java/books/better/studies/StudyActivity.kt) uses Meta Spatial SDK 0.15.0. The APK and desktop board share their surface markup and interaction state. The board renders a fixed reading-room image. Quest supplies live passthrough and the native spatial panels.

Build from this directory with JDK 17 or later, Android SDK platform 35 and Android build tools 35.0.0 available to Gradle. The wrapper downloads its dependencies on the first build.

```sh
cd native
./gradlew assembleDebug
```

The debug APK installs as `books.better.studies`. On a developer-enabled Quest, install it from the native project directory with `adb install -r build/outputs/apk/debug/BetterBooksHandStudies-debug.apk`. Launch **Better Books · Hand studies**, open the illustrated page and pinch empty paint to bring up the tools. **Friends** opens the four portraits. Point at a face to read its name and count. Pinch **×** to put the controls away or the three dots to bring them back. The open-book icon returns to the page, where **Finish study** ends the visit after confirmation. Sample comments, likes and replies live in memory for this visit. [Download the debug APK](native/build/outputs/apk/debug/BetterBooksHandStudies-debug.apk)

### Panel geometry

Distances below are along the seated forward axis. The host captures the viewer’s position and horizontal facing at entry and realigns on a system recenter. The surfaces stay in the room as the reader looks around.

| Surface | Physical size | Forward distance | Centre relative to seated eye |
| --- | --- | --- | --- |
| Book spread | 0.48 × 0.27 m | 0.60 m | 0.12 m below, pitched 28° |
| Framed painting | 1.50 × 0.844 m | 2.00 m | 0.255 m above |
| Tool and portrait rail | 0.78 × 0.137 m | 1.40 m | 0.26 m below in the gallery, 0.19 m above beside the book |
| Places and portrait rail | 0.78 × 0.279 m | 1.40 m | 0.189 m below, with location labels above the same four portraits |
| Angled comment and reply card | 0.54 × 0.392 m | 1.88 m | Beside the chosen portrait, turned 12° with its outer edge toward the seat |
| Open sheet | 0.72 × 0.405 m | 1.40 m | 0.145 m below |

The controls aim for the project’s 4° targets with about 1° clear separation. A 4° target at 1.40 m spans approximately 98 mm. The rail and sheet give each button at least 106 mm in both dimensions and put about 24 mm between adjacent actions in a row. At their most distant corner the gallery sheet subtends roughly 19.7° from forward. The broad book and artwork have forward alternatives for required actions. The study uses a smaller gallery plate than the production relief so its near and far surfaces can be compared from one seat. [Project interaction and layout criteria](../../docs/like-and-hide-spec.md)

The comment card sits 12 cm in front of the painting at its centre. It opens toward the interior of the frame and can move below a high, central detail. Its pose keeps the portrait visible, the rail clear and its corners within the project’s 20° viewing cone. A small browser preview crops closer to the same spot so the card stays readable. The headset’s viewpoint stays seated. [Card placement geometry](surfaces/annotation-layout.js)

The Kotlin host registers Android Views with `ViewPanelRegistration` and places them using `Entity.createPanelEntity`. Selecting a portrait adds a third registered surface to the painting and rail. The card’s visible surface and its hand-ray hit plane share the same pose. The larger sheet holds the draft review and finish confirmation. `VRFeature` enables the SDK’s hand ray, pinch and direct panel touch. The proposed gestures use ordinary selection. The near book also offers direct touch. [Panel registration](https://developers.meta.com/vr/documentation/spatial-sdk/spatial-sdk-2dpanel-registration/) · [Positioning spatial panels](https://developers.meta.com/vr/documentation/spatial-sdk/spatial-sdk-2dpanel-spawn/) · [Interaction SDK](https://developers.meta.com/vr/documentation/spatial-sdk/spatial-sdk-isdk-overview/) · [Passthrough](https://developers.meta.com/vr/documentation/spatial-sdk/spatial-sdk-passthrough/) · [Meta’s starter project](https://github.com/meta-quest/Meta-Spatial-SDK-Samples/tree/main/StarterSample)

The activity owns the state. Each panel proposes changes against the version it displayed. The host accepts input from a current panel while the immersive session has focus. The surface drops a press that drags away, receives a cancel or spans a state change. Each saved comment records its author, phrase and position on the painting, measured from the upper left. [Shared interaction code](surfaces/reader.js) · [Edition’s sample friends](../../src/social/fixtures.ts) · [Edition’s mark phrases](../../src/marks/model.ts)

## Headset trial

1. Give the reader an initial task without naming the gesture. Observe which target they choose first, whether they reach or use a ray, and whether either elbow leaves its support.
2. Ask what caught Maya’s eye, then ask who commented on the detail at the upper right. Alternate the order between readers. Ask the reader to point to the detail with the card open, like it, reply and switch friends. Record whether the portrait stays visible, whether the actions are easy to hit at an angle, and whether they can find their posted reply again.
3. During a draft, lower the hand until tracking drops and bring it back already pinched. Also interrupt the session and resume. Observe whether the draft survives, whether the ring stays on its spot and whether a held hand selects anything.
4. Repeat with the other hand. Use the project’s acceptance target of at least 19 first-attempt hits in 20 representative selections **for each hand**, zero accidental actions and a relaxed reach within 0.61 m. A reader should be able to do the entire trial with either hand alone. [Project acceptance spec](../../docs/like-and-hide-spec.md) · [Meta hands UI guidance](https://developers.meta.com/vr/design/hands-ui-best-practices/)

Desktop checks cover both ways to open a comment, filters with zero, one and multiple comments, per-comment likes, choosing and editing a reply, switching people, saving your portrait and returning to the book. A browser harness exchanges state between the artwork, rail and comment surfaces extracted from the debug APK and measures their control targets. Physical hand tracking, passthrough, direct touch and comfort await a Quest trial.

## References and artwork

| Supplied frames | Observation used in the studies |
| --- | --- |
| 1–7 · Pocket Lands | The tool palette, tabletop world, scale changes, load menu and pinch silhouettes make an action or its target visible in the room. Figures 3, 4 and 7 appear on the board. |
| 8–11 · Passthrough and environments | The adjustment cluster and narrow rail below the floating video leave the surrounding view visible. [Adjustment cluster](media/ref-controls.webp) · [Video rail](media/ref-gallery.webp) |
| 12–15 · Tabletop music | The fingertip ring and round tools above the score show placement and tool choice at different moments. Figures 13 and 14 appear on the board. |

The Borodino image is the project’s 1280 × 720 reproduction of Peter von Hess’s 1843 painting. The short excerpt comes from the Louise and Aylmer Maude translation of *War and Peace*, Book Ten, Chapter XXX. The project’s demo portraits depict fictional readers. The comparison views capture the working prototypes. [Plate provenance](../../public/content/plates/hess/meta.json) · [Book text](../../public/content/book.json) · [Project credits](../../THIRD_PARTY.md)

<details>
<summary>Generated reading-room backdrop</summary>

The desktop scene uses [reading-room.webp](media/reading-room.webp), made with ImageGen for this review. The book, painting, reticle and buttons are rendered separately and remain interactive. The supplied reference frames are downsampled screenshots.

**Generation prompt**

Wide 16:9 environmental photograph for a mixed reality reading study, from the seated reader’s first-person point of view. A quiet contemporary European reading room at dusk, olive limewashed walls, a dark walnut reading desk across the bottom quarter, a curtain and tall divided-light window on the far left with soft golden daylight, bookshelves and a warm small brass floor lamp at the far right. Leave the entire central 70 percent of the scene empty, with a shadowed plain olive back wall and bare tabletop for digital objects to be composited later. A single anatomically natural relaxed right hand enters from the lower right edge, fingers in a loose precise thumb and index pinch with a clearly visible gap, hand at rest near the lap; confine the hand to the bottom-right 20 percent, softly rim-lit and seen from the wearer’s perspective. Focus on the near hand and tabletop, moderate shallow depth of field on the back wall. Luminous restrained editorial interiors photography with warm film grain and soft long window shadows. No open book, no picture frames, no paintings, no screen, no digital objects, no text, no graphics, no watermarks.

</details>
