# Portrait comments on the painting

A portrait answers two questions at once. It shows who spoke and which detail they meant. A pinch on the painting opens that exact comment. The same person on the lower rail filters the painting to their places. This gives a seated reader a way to find a friend even when their mark is far off to one side.

![Maya’s comment beside her portrait in the running reader, with all four people still available below.](../output/portrait-comment.jpg)

## A visit with one hand

| Moment | What the reader does | What appears |
| --- | --- | --- |
| Open the plate | Pinch the mounted print on the right page, or choose **Open painting**. | The illustration lifts from the spread. **Friends** opens the social layer when the reader wants it. |
| Find someone | Point at Maya on the rail and pinch once. Release and pinch Leo. | Maya’s single comment opens immediately. Leo’s two portraits and the named choices **Centre** and **Upper right** replace it. The rail also shows who has zero comments. |
| Read a detail | Pinch either Leo portrait or its location name. | One angled card opens with the author, words, likes and actions. A line connects its edge to the selected face. **Close** restores the current filter. **All friends** restores everyone. |
| Respond | Pinch **Like**, or choose **Reply**, a sentence and **Post reply**. | Like toggles for that comment. The reader sees the reply addressed to its author before posting. A posted reply can be reopened and edited. |
| Switch mid-reply | Pinch another friend, then return to the original comment. | The unfinished sentence returns on its own card. Hiding and showing overlays also restores it. |
| Leave a comment | Choose **Leave a mark**, pinch a detail, choose a phrase, review and share. | The draft ring gives way to the author’s portrait. **Preview as Maya** lets the reader respond to their own saved spot from another local profile. |

The headset gesture throughout is an ordinary hand-ray selection. A fresh press selects the highlighted target, and release rearms the next selection. Desktop uses a click or tap on the same target.

## Spatial design

The native Meta Spatial SDK study places the painting, rail and open comment on separate spatial panels. The reading app uses its existing IWSDK WebXR renderer. Its Borodino painting wraps around the seat and varies in depth, so the runtime takes the comment position from the displayed relief at its saved image coordinates. [Study and SDK implementation](../studies/hands-first/README.md) · [Reader placement](../src/ui/commentLayout.ts)

The rail sits 1.40 m ahead of the seat. The card turns 12° about the vertical axis. Its centre sits at up to 1.88 m, moving closer for nearer paint. Its size scales with that distance to preserve the reading angle. The placement considers the sides, top and bottom of the selected portrait, keeps the card’s corners within 20° of forward, and leaves space above the rail. The surface and its pinch targets share one transform. Looking around leaves the painting, card and rail fixed in the scene.

Portraits sit on the actual relief wherever space permits. Overlapping faces separate with a line back to the original detail. A portrait directly behind the rail rises just above it, where a low hand can point to it. Each person’s named locations also work from the forward area.

## Implementation plan

1. **Start at PR #11.** Reuse its seated rig, pinch handling, reading transitions, data store and persona preview. Add the tipped-in mount around the existing print.
2. **Connect person, place and comment.** Keep the person filter separate from the selected mark ID. Use that ID for placement, likes, replies and draft recovery. Add Leo’s second example to previous visits while retaining their saved activity.
3. **Build the rail and card.** Use the same portrait artwork on both surfaces. Give the card one world-space parent for its paper, text and controls. Keep the four people available while reading and composing.
4. **Test through the real entry.** Exercise both simulated hands from the book through Finish, directly select both of Leo’s painted portraits, switch people with a draft, and read Maya’s edited reply as You after reload. Check physical readability, parallax and first-pinch accuracy on Quest. [Headset trial](headset-check.md)

With the dev server running, the full hand route can be repeated using a locally installed Playwright and Chrome. Set `READER_ORIGIN` when serving from a port other than 8081.

```sh
node scripts/browser/like-and-hide.mjs /path/to/playwright/index.mjs
```
