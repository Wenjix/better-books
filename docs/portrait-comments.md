# Portrait comments on the painting

The painting opens with a small three-dot control in the sky just left of centre. Pinch it or an empty patch to reveal the tools. **Friends** opens the portrait rail and **Film** plays Borodino’s ten-second world video. The speech bubble with a plus starts a mark, the open book returns to the page and the cross clears the controls. Pinch empty paint again to restore them. Aiming highlights an icon. A pinch in the space between icons leaves the tools open.

![The painting tools with the world video’s play triangle between the mark and book icons.](../output/painting-tools.jpg)

With Friends open, a portrait on the painting shows who spoke and which detail they meant. Aim at it with tracked eyes when available, or point with either hand. Pinch to open the angled note. **Like**, **Reply** and **Close note** keep their positions as the highlight moves. The same person on the lower rail filters the painting to their places, including marks that lie outside the forward view.

The **Film** triangle stays beside the four portraits. Pinch it while reading or drafting a reply. During playback, **Return to painting** sits in the same sky position as the three dots. The rail returns to the same friend and detail when playback ends, including an early return.

![Maya’s comment beside her portrait in the running reader, with all four people still available below.](../output/portrait-comment.jpg)

## A visit with one hand

| Moment | What the reader does | What appears |
| --- | --- | --- |
| Open the plate | Pinch the mounted print on the right page, or choose **Open painting**. | The illustration lifts from the spread. The small **•••** marks where the tools open. |
| Open Friends | Pinch empty paint or **•••**, then pinch the two people. | Faces appear at the marked details. The lower row shows four friends. Point at a face to see its name and comment count. |
| Find someone | Point at Maya on the rail and pinch once. Release and pinch Leo. | Maya’s single comment opens immediately. Leo’s two portraits and the named choices **Centre** and **Upper right** replace it. Pinch Leo again to see everyone. |
| Read a detail | Pinch either Leo portrait or its location name. | One angled card opens with the author, words, likes and actions. A line connects its edge to the selected face. **Close** restores the current filter. Pinching Leo on the rail again shows everyone. |
| Respond | Pinch **Like**, or choose **Reply**, a sentence and **Post reply**. | Like toggles for that comment. The reader sees the reply addressed to its author before posting. A posted reply can be reopened and edited. |
| Switch mid-reply | Pinch another friend, then return to the original comment. Or pinch empty paint to hide the conversation and pinch again to restore it. | The unfinished sentence returns on its own card. |
| Leave a comment | Choose **Back to tools → Leave a mark**, pinch a detail, choose **Look here** or **This stayed with me**, then share. | The draft ring gives way to your portrait and your comment. |
| See the other side | Choose **Preview as Maya** on your comment, like it, choose a reply and post. | The card stays at the same detail. **Return to You** opens Maya’s posted reply. |
| Finish | Choose **Back to book** on Maya’s reply, then **Menu → Finish** at the book. The open-book icon in the painting tools also returns to the page. | The landing page can continue the visit, start again at the book, or restore the demo examples. |

The headset gesture throughout is an ordinary hand-ray selection. A fresh press selects the highlighted target, and release rearms the next selection. Desktop uses a click or tap on the same target.

The tool discs are about 68 mm across at 1.40 m, each with a 106 mm circular selection area. The resting three-dot control occupies about 47 mm within a 120 mm target. A pinch on blank paint also opens the tools. During placement the same pinch records the chosen spot. [Meta’s hand UI guidance](https://developers.meta.com/vr/design/hands-ui-best-practices/)

## Spatial design

The native Meta Spatial SDK study places the painting, rail and open comment on separate spatial panels. The reading app uses its existing IWSDK WebXR renderer. Its Borodino painting wraps around the seat and varies in depth, so the runtime takes the comment position from the displayed relief at its saved image coordinates. [Study and SDK implementation](../studies/hands-first/README.md) · [Reader placement](../src/ui/commentLayout.ts)

The rail sits 1.40 m ahead of the seat. The card turns 12° about the vertical axis. Its centre sits at up to 1.88 m, moving closer for nearer paint. Its size scales with that distance to preserve the reading angle. The placement considers the sides, top and bottom of the selected portrait, keeps the card’s corners within 20° of forward, and leaves space above the rail. The surface and its pinch targets share one transform. Looking around leaves the painting, card and rail fixed in the scene.

Portraits sit on the actual relief wherever space permits. Overlapping faces separate with a line back to the original detail. A portrait directly behind the rail rises just above it, where a low hand can point to it. Each person’s named locations also work from the forward area.

## Implementation plan

1. **Start at PR #11.** Reuse its seated rig, pinch handling, reading transitions, data store and persona preview. Add the tipped-in mount around the existing print.
2. **Connect person, place and comment.** Keep the person filter separate from the selected mark ID. Use that ID for placement, likes, replies and draft recovery. Add Leo’s second example to previous visits while retaining their saved activity.
3. **Reveal the tools on demand.** Start with the three dots, give bare paint one action for the current mode, and open the rail from Friends. Use the same faces on the rail and on the artwork. Keep the heart, reply arrow and words on one angled surface while the four people stay within reach.
4. **Test through the real entry.** Exercise both simulated hands from the book through Finish, directly select both of Leo’s painted portraits, switch people with a draft, and read Maya’s edited reply as You after reload. Check physical readability, parallax and first-pinch accuracy on Quest. [Headset trial](headset-check.md)

With the dev server running, the full hand route can be repeated using a locally installed Playwright and Chrome. Set `READER_ORIGIN` when serving from a port other than 8081.

```sh
node scripts/browser/like-and-hide.mjs /path/to/playwright/index.mjs
```
