# Social Gallery — second design pass

The owner selected Social Gallery and requested hideable, minimalist overlays with more familiar social controls. The conversation study is `../borodino-social-gallery-v2.html`.

- **Like & hide:** portrait pins, one compact thought card and a familiar blue thumbs-up action. Selected by the owner on 17 November 2026; see the [hands-first spec](../../docs/like-and-hide-spec.md) and [build plan](../../docs/hands-interaction-plan.md).
- **Vote trail:** a horizontal post with a green up/down vote capsule and replies.
- **Reaction orbit:** four named reaction targets around a visible Cancel. Ordinary point-and-pinch selection; no circular gesture or dragging.

All variants support hiding/restoring overlays, selecting a friend, explicit local replies, local reactions/votes and sample own-mark creation. The data is fictional and remains within the mockup. There is no Facebook login, logo, real friend data or network posting.

## Image provenance

`demo-profiles.webp` contains four invented adult portraits generated with OpenAI's built-in image-generation tool on 17 November 2026. The tool response did not identify a model version. The four supplied reference images guided the interface; their people were not used as profile assets.

Source output: `/Users/wenjiefu/.codex/generated_images/01a1e8a7-570b-72c2-a153-0672d06370fb/exec-65657cfe-f866-4e1b-b3f0-b3ee595b1937.png`.

Optimization: `cwebp -quiet -resize 640 640 -q 82 <source> -o demo-profiles.webp`. Result: 640 × 640 pixels, 48,476 bytes. CSS uses the four quadrants as circular avatar crops, assigned to fictional Maya Chen, Leo Martin, Nia Brooks and You. The fragment embeds this sprite once. The selected Like & hide runtime uses a byte-identical copy at `public/content/demo/profiles.webp`. Runtime attribution is recorded in `THIRD_PARTY.md` and the book’s credits.

Generation prompt:

> Create one square 1024 by 1024 photographic avatar sprite sheet for a labelled fictional social reading demo. Four equal square quadrants, exactly a 2 by 2 grid, no gutters, no outlines, no text or names or logos. Each quadrant contains one different fictional adult's friendly natural head-and-shoulders profile photo, face centred within that quadrant with head visible and comfortable space around it; four consistent medium-close crops. Top-left: East Asian woman in her early 30s, straight dark shoulder-length hair, warm slight smile, outdoors soft background. Top-right: white man in his early 30s, short dark hair and light stubble, relaxed smile, soft blue shirt. Bottom-left: Black woman in her early 30s with natural curly hair, relaxed smile, rust-coloured blouse. Bottom-right: South Asian man in his late 20s with short dark hair, relaxed smile, muted green shirt. Realistic candid photography with soft daylight, gently defocused natural backgrounds. Designed to stay legible when each quadrant is displayed as a tiny circular avatar. These must be invented people, not celebrity likenesses.

The painting is the repository's existing `public/content/plates/hess/plate.jpg`, embedded once without modifying that asset. This pass does not resolve its previously recorded attribution gap.

## Verification and limits

All three default desktop compositions were visually inspected through native Chrome/Safari. The Like layout and its reply composer were also inspected at 320 CSS pixels of content width in Safari Responsive Design Mode. Both remain readable, with the composer clear of the bottom navigation. Other variants' narrow layouts were source-inspected only.

DOM execution covered hide/restore, friend selection, closing/reopening the card, like/unlike, exclusive up/down votes, reactions, explicit reply selection/posting, own-mark creation with zero initial replies, local experience sheets and persisted-state restoration. Browser inspection caught a host state-save echo that closed transient panels; the study now ignores its own echoed snapshot. Narrow reply selection/posting and the More menu were verified again in Safari after the fix.

The Impeccable detector returned no findings after the text-size correction. No suppression was added for this study. The earlier painting-frame padding exception remains scoped to the first study only.

This is a flat interaction/design study. Mark placement uses a fixed sample anchor. Learn/read/return controls are illustrative local sheets; World preview does not play the clip. The fuller persona round trip remains in `../borodino-friends.html`. No WebXR input, headset comfort, angular target sizes, runtime regression or live social service was validated in this pass. Application code, dependencies, feature flags and Git history are unchanged.
