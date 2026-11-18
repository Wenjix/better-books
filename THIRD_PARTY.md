# Third-party code and assets

Everything in this repository that was not written for it, with its licence and where it came from. Update this file in the same change that adds or removes a dependency, an asset, or a model or tool that makes one.

**Licence policy.** Non-commercial licences are acceptable for this project (the owner's decision, 2026-11-16). No licence is ruled out for being non-commercial. Instead, every model and tool that made something in the build is listed below with its licence or terms, and any attribution a licence requires is on the credits page (`credits.html`).

## Starter kit

| Item | Licence | Source |
| --- | --- | --- |
| sensai-webxr-worldmodels, commit `ea66bdf046a92afb64cc83250f0175c8833b429c` | MIT, notice kept in [`LICENSE`](LICENSE) | https://github.com/V4C38/sensai-webxr-worldmodels |

This repository started from that kit. What remains of it:

- `src/gaussianSplatLoader.ts` and `src/gaussianSplatAnimator.ts`, unchanged.
- `src/uiPanel.ts`: the render-order helper, unchanged; the kit's demo panel system was removed.
- `vite.config.ts`: the `deduplicateThree` plugin and build settings, unchanged; the UI-compiler plugin was removed.
- `package.json`, `package-lock.json`, `tsconfig.json`, `.gitignore`: edited.

The kit's demo splats, logo image, demo panel, example sphere and README media were deleted and do not ship.

## Assets

| Asset | Files | Licence | Source |
| --- | --- | --- | --- |
| Generic hand models, from `@webxr-input-profiles/assets` 1.0.20 | `public/input-profiles/generic-hand/left.glb`, `right.glb` | MIT, copy at `public/input-profiles/LICENSE.md` | https://github.com/immersive-web/webxr-input-profiles (files fetched from https://cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0.20/dist/profiles/generic-hand/) |

| Page text: Leo Tolstoy, *War and Peace*, Book Ten, chapter XXX, translated by Louise and Aylmer Maude (1922–23), abridged | `public/content/book.json` | Public domain | Project Gutenberg ebook 2600, https://www.gutenberg.org/ebooks/2600 |
| Opening leaf from Book Six, chapter XIV, same Maude translation | `public/content/book.json` | Public domain | [Chapter XIV transcription](https://en.wikisource.org/wiki/War_and_Peace_(Tolstoy)/Book_6/Chapter_14) |
| English Quay ballroom panorama and two reading room studies | `public/content/rooms/english-quay.webp`, `studies.webp` | Generated for this project using OpenAI image generation under its [terms](https://openai.com/policies/terms-of-use/). | English Quay, winter 1809, imagined as an empty, candlelit ballroom with Neva-facing windows and a parquet floor. The library and tent are unbuilt concept illustrations. Source images made on 18 November 2026 and encoded as WebP. |
| EB Garamond Medium, roman and italic, Latin subset | bundled from the `@fontsource/eb-garamond` package (see the runtime table below) | SIL Open Font Licence 1.1 | https://github.com/georgd/EB-Garamond, packaged by https://fontsource.org/fonts/eb-garamond |
| Peter von Hess, *The Battle of Borodino* (1843): a 16:9 picture of it, 1280 × 720 | `public/content/plates/hess/plate.jpg` | The painting is long out of copyright: it is of 1843 and its painter died in 1871. **The licence of this reproduction is not recorded.** | **Not recorded.** The owner supplied it as a screenshot; what the screenshot was taken from, and any edits made to it before that, are not documented. World Labs Atlas resized and centre-cropped it to 1280 × 720. The screenshot's file name, size and hash are in `public/content/plates/hess/depth-source.json`. |
| The narration: a synthetic voice reading the page's text | `public/content/page.mp3`, and its timing in `public/content/page.timing.json` | Generated with ElevenLabs on a paid plan (`creator`). Its terms (https://elevenlabs.io/terms-of-use, last updated 9 October 2026) let a paid subscriber use the service commercially, and leave the rights in the output with the user. | ElevenLabs text-to-speech, a stock voice, on 2026-11-16. Voice, model, settings and levels: `docs/licences/elevenlabs.md`. |
| Sound effects: the ambient bed, four distant guns, and the sounds of the page, the plate and the interface | `public/content/audio/*.wav`, `*.mp3` | As the narration: generated with ElevenLabs on the same paid plan, under the same terms. | ElevenLabs sound effects, from the written descriptions in `public/content/audio/sfx.json`, on 2026-11-16. Every file, with the take it came from: `docs/licences/elevenlabs.md`. |
| The depth map for that picture | `public/content/plates/hess/depth.png`, and its provenance in `public/content/plates/hess/depth-source.json` | Model output, made for this build from the picture above through World Labs' developer API. Its terms (https://www.worldlabs.ai/terms-of-service, last updated 21 January 2026, as read on 2026-11-16): output from API access may be used for commercial purposes (section 3.3(d)); API users must "maintain appropriate attribution to World Labs as specified in the API documentation" (section 2.10(a)), and that documentation names no particular form; the origin of an output must not be misrepresented (section 3.7(b)(i)). The credits page names World Labs and the task beside the painting. | Estimated by World Labs Atlas (`images2PosedRGBD`) on 2026-11-15, then converted to 16-bit with `npm run depth`. The operation, the raw statistics and the range kept are in `depth-source.json`. The service was used once, while the build was made; nothing calls it while the book is read. |
| The walk-in clip for that picture: ten seconds made by a world model, carrying the painting on from it | `public/content/plates/hess/walkin.mp4`, and its entry, `walkin`, in `public/content/plates/hess/meta.json` | Model output, made for this build from the picture above on Reactor. Reactor's terms (https://www.reactor.inc/legal/terms, effective 27 July 2026, as read on 2026-11-16): "you (or your licensors) will own any and all information, data, Input and Output" (section 3.1); they have no attribution clause. The model that made it has a licence of its own, which is non-commercial and asks for attribution: see the models table below. | LingBot-World 2.0 as hosted by Reactor (the recording's own title tag named `reactor-lingbot-world-2`), recorded by the owner on 2026-11-16 from `plate.jpg` cropped to the model's 1248 × 720. The first 10 of its 12.5 seconds, prepared with `npm run walkin:prep`. The prompt and the camera moves were not recorded. Its first frame is the picture; everything after is the model's invention, and the build says so while it plays. The Friends demo offers the film in the painting tools. The full reader offers it when enabled for the visit or build. |

## Services

| Service | Used for | Terms |
| --- | --- | --- |
| Vercel (hosting, functions) and Vercel Blob (storage) | Serving the build, and keeping readers' marks. Reached only through this site's own `/api` paths; the browser never calls a third party. | https://vercel.com/legal/terms |
| Reactor (hosted world models) | Making the walk-in clip, while the build was made. It is never called while the book is read. | https://www.reactor.inc/legal/terms |
| ElevenLabs (speech and sound-effect generation), through its CLI `@elevenlabs/cli` | Making the narration and the sound effects, while the build was made. It is never called while the book is read, and the CLI is not a dependency of the build: it is installed on the machine that runs `npm run narration` and `npm run sfx`. | https://elevenlabs.io/terms-of-use |

`@vercel/blob` in the table below runs in the service only. It is not part of what a reader's browser downloads.

## Models and tools that made the content

A model or tool is listed here if it produced a file in the build, or changed one on the way in. None of them runs while the book is read. A hosted model comes with no licence of its own: the terms of the service that runs it govern what it makes. The software the build itself is made of is in the npm tables further down.

| Model or tool | Made by | Used for | Licence or terms | Attribution it requires | Source |
| --- | --- | --- | --- | --- | --- |
| `eleven_multilingual_v2`, a hosted speech model | ElevenLabs | The narration | Proprietary. Used under the ElevenLabs Terms of Service (last updated 9 October 2026) on a paid plan, which allows commercial use and leaves the rights in the output with the user; see `docs/licences/elevenlabs.md`. | None: the terms have no attribution clause. The credits page says the voice is synthetic and names it. | https://elevenlabs.io/terms-of-use |
| `eleven_text_to_sound_v2` and `eleven_text_to_sound_v3`, hosted sound-effect models | ElevenLabs | The twelve sound effects. Which model made each file is in `public/content/audio/audio.json`. | As the row above. | None. The credits page says the sounds were generated, and with what. | https://elevenlabs.io/terms-of-use |
| `@elevenlabs/cli` 1.8.0 | ElevenLabs | Calling those models from `npm run narration` and `npm run sfx` | MIT | None: it is not distributed with the build. | https://github.com/elevenlabs/cli |
| `images2PosedRGBD`, task version v1: a hosted model reached through World Labs' developer API, called World Labs Atlas elsewhere in this repository | World Labs Technologies, Inc. | Resizing and centre-cropping the Hess picture to 1280 × 720, and estimating its depth | Proprietary. Used under the World Labs Terms of Service (last updated 21 January 2026); the clauses that bear on the output are quoted in the depth map's row above. | Yes: "appropriate attribution to World Labs". It is on the credits page, in the line under the painting, which comes from `credit` in `public/content/plates/hess/meta.json`. | https://www.worldlabs.ai/terms-of-service |
| LingBot-World 2.0 (also called LingBot-World-Infinity), a world model, used as hosted by Reactor | Robbyant, of Ant Group | The walk-in clip for the Hess plate | CC BY-NC-SA 4.0, as the project's README states it (https://github.com/Robbyant/lingbot-world-v2, read on 2026-11-16): non-commercial use only, attribution, and derivative works under the same licence. Non-commercial is acceptable here: see the policy at the head of this file. | Yes. It is on the credits page, in a line under the painting, from `walkin.credit` in the plate's `meta.json`: "Generated with LingBot World 2 on Reactor, from Hess's painting." The demo credits include the book plate’s film. The full reader credits its films when `FEATURE_WALKIN` is on. | https://github.com/Robbyant/lingbot-world-v2; its paper is "Infinite Worlds with Versatile Interactions", arXiv:2607.07534 |
| FFmpeg 9.0.2, as installed on the machine that made the audio and the clip (a build with `--enable-gpl --enable-version3`), with its LAME MP3 encoder and its x264 video encoder | The FFmpeg developers | Decoding, resampling, encoding and measuring the audio in `npm run narration` and `npm run sfx`; cropping and encoding the walk-in clip in `npm run walkin:prep` | GPL version 3 or later for that build. The licence covers the program, not the files it writes. | None: it is not distributed with the build. | https://ffmpeg.org/legal.html |

The `npm run depth` converter, the two audio scripts and `npm run walkin:prep` are this repository's own code.

### Placeholders

These stand in for assets that have not been supplied yet. They are original, generated by `scripts/make-placeholders.mjs`, and must be replaced before submission.

| File | What it is now | What replaces it |
| --- | --- | --- |
| `public/content/plates/lejeune/plate.jpg` | A plain landscape at 264:210 | A public-domain scan of Louis-François Lejeune's painting of the battle (1822); add its source row to the table above |
| `public/content/plates/lejeune/depth.png` | Sky over a ground ramp | The depth map made from that scan, converted with `npm run depth`; name the tool that produced it |
| `public/content/plates/test/` | A test plate: picture, depth map, meta and three notes, all generated | Nothing. It stays as a test fixture, reachable only with `?plate=test` |
| `public/content/plates/test2/` | A second test plate: picture, depth map, meta, two notes and two seconds of silence, all generated | Nothing. It stays as a test fixture, reached from `test` by its ribbon |
| The picture and depth map of any other plate whose `meta.json` says `"placeholder": true` | A plain landscape and a matching depth map at the plate's proportions, drawn from the plate's id | A public-domain scan of the painting and the depth map made from it; add the scan's source row to the table above |

`public/content/plates/lejeune/meta.json` gives the canvas as 264 × 210 cm, from the build brief, and a working English title; check both against the scan's source when it arrives.

`public/content/plates/hess/meta.json` holds facts about the painting. Its `widthCm` and `heightCm` are 355 × 199.6875: the canvas's reported width of 355 cm, and the height that gives the picture's own 16:9 proportions. The canvas is reported as 355 × 224 cm, so the picture shows less of its height than the painting has. These two numbers set the true scale; change them if the picture is replaced by one with other proportions.

**Before submission the Hess picture needs its source.** The two rows for it in the table above say what is known. Where the screenshot was taken from, and under what terms that reproduction may be used, has to be added by whoever supplied it; the rule this file keeps is that every asset is listed with its licence and where it came from.

## npm dependencies

The tables below are generated. Run `npm run third-party` to refresh them.

<!-- deps:start -->

### Runtime dependencies

Installed for the app itself, including everything they pull in. Code from these can end up in the shipped bundle.

| Package | Version | Licence | Source |
| --- | --- | --- | --- |
| @babylonjs/havok | 1.3.11 | MIT | https://www.npmjs.com/package/@babylonjs/havok |
| @fontsource/eb-garamond | 5.3.0 | OFL-1.1 | https://github.com/fontsource/font-files |
| @iwsdk/core | 0.2.2 | MIT | https://github.com/facebook/immersive-web-sdk |
| @iwsdk/glxf | 0.2.2 | MIT | https://github.com/facebook/immersive-web-sdk |
| @iwsdk/locomotor | 0.2.2 | MIT | https://github.com/facebook/immersive-web-sdk |
| @iwsdk/xr-input | 0.2.2 | MIT | https://github.com/facebook/immersive-web-sdk |
| @pmndrs/handle | 6.6.29 | MIT | https://github.com/pmndrs/xr |
| @pmndrs/msdfonts | 1.0.62 | MIT | https://github.com/pmndrs/uikit |
| @pmndrs/pointer-events | 6.6.29 | MIT | https://github.com/pmndrs/xr |
| @pmndrs/uikit | 1.0.62 | MIT | https://github.com/pmndrs/uikit |
| @pmndrs/uikit-pub-sub | 1.0.62 | MIT | https://github.com/pmndrs/uikit |
| @pmndrs/uikitml | 0.1.12 | MIT | https://github.com/pmndrs/uikit |
| @preact/signals-core | 1.13.0 | MIT | https://github.com/preactjs/signals |
| @sparkjsdev/spark | 0.1.9 | MIT | https://github.com/sparkjsdev/spark/tree/v2.0.0-preview |
| @types/emscripten | 1.41.5 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @vercel/blob | 2.9.0 | Apache-2.0 | https://github.com/vercel/storage |
| @vercel/cli-config | 0.3.1 | Apache-2.0 | https://github.com/vercel/vercel |
| @vercel/cli-exec | 1.0.1 | Apache-2.0 | https://github.com/vercel/vercel |
| @vercel/oidc | 3.8.10 | Apache-2.0 | https://github.com/vercel/vercel |
| @zappar/msdf-generator | 1.2.4 | MIT | https://www.npmjs.com/package/@zappar/msdf-generator |
| assertion-error | 2.0.1 | MIT | https://github.com/chaijs/assertion-error |
| async-retry | 1.3.3 | MIT | https://github.com/vercel/async-retry |
| chai | 5.3.3 | MIT | https://github.com/chaijs/chai |
| check-error | 2.1.3 | MIT | https://github.com/chaijs/check-error |
| comlink | 4.4.2 | Apache-2.0 | https://github.com/GoogleChromeLabs/comlink |
| cross-spawn | 7.0.6 | MIT | https://github.com/moxystudio/node-cross-spawn |
| deep-eql | 5.0.2 | MIT | https://github.com/chaijs/deep-eql |
| elics | 3.3.0 | MIT | https://github.com/elixr-games/elics |
| entities | 6.0.1 | BSD-2-Clause | https://github.com/fb55/entities |
| execa | 5.1.1 | MIT | https://github.com/sindresorhus/execa |
| fflate | 0.8.2 | MIT | https://github.com/101arrowz/fflate |
| get-stream | 6.0.1 | MIT | https://github.com/sindresorhus/get-stream |
| human-signals | 2.1.0 | Apache-2.0 | https://github.com/ehmicky/human-signals |
| inline-style-parser | 0.2.7 | MIT | https://github.com/remarkablemark/inline-style-parser |
| is-buffer | 2.0.5 | MIT | https://github.com/feross/is-buffer |
| is-node-process | 1.2.0 | MIT | https://github.com/mswjs/is-node-process |
| is-stream | 2.0.1 | MIT | https://github.com/sindresorhus/is-stream |
| isexe | 2.0.0 | ISC | https://github.com/isaacs/isexe |
| jose | 5.10.0 | MIT | https://github.com/panva/jose |
| loupe | 3.2.1 | MIT | https://github.com/chaijs/loupe |
| merge-stream | 2.0.0 | MIT | https://github.com/grncdr/merge-stream |
| mimic-fn | 2.1.0 | MIT | https://github.com/sindresorhus/mimic-fn |
| npm-run-path | 4.0.1 | MIT | https://github.com/sindresorhus/npm-run-path |
| onetime | 5.1.2 | MIT | https://github.com/sindresorhus/onetime |
| os-paths | 4.4.0 | MIT | https://github.com/rivy/js.os-paths |
| parse5 | 7.3.0 | MIT | https://github.com/inikulin/parse5 |
| path-key | 3.1.1 | MIT | https://github.com/sindresorhus/path-key |
| pathval | 2.0.1 | MIT | https://github.com/chaijs/pathval |
| react | 19.2.4 | MIT | https://github.com/facebook/react |
| retry | 0.13.1 | MIT | https://github.com/tim-kos/node-retry |
| shebang-command | 2.0.0 | MIT | https://github.com/kevva/shebang-command |
| shebang-regex | 3.0.0 | MIT | https://github.com/sindresorhus/shebang-regex |
| signal-exit | 3.0.7 | ISC | https://github.com/tapjs/signal-exit |
| strip-final-newline | 2.0.0 | MIT | https://github.com/sindresorhus/strip-final-newline |
| super-three | 0.177.0 | MIT | https://github.com/supermedium/three.js |
| super-three | 0.181.0 | MIT | https://github.com/supermedium/three.js |
| three-mesh-bvh | 0.9.8 | MIT | https://github.com/gkjohnson/three-mesh-bvh |
| throttleit | 2.1.0 | MIT | https://github.com/sindresorhus/throttleit |
| undici | 6.29.1 | MIT | https://github.com/nodejs/undici |
| use-sync-external-store | 1.6.0 | MIT | https://github.com/facebook/react |
| which | 2.0.2 | ISC | https://github.com/isaacs/node-which |
| xdg-app-paths | 5.5.1 | MIT | https://github.com/rivy/js.xdg-app-paths |
| xdg-portable | 7.3.0 | MIT | https://github.com/rivy/js.xdg-portable |
| yoga-layout | 3.2.1 | MIT | https://github.com/facebook/yoga |
| zod | 4.1.11 | MIT | https://github.com/colinhacks/zod |
| zustand | 4.5.7 | MIT | https://github.com/pmndrs/zustand |

### Development-only dependencies

Build tools, type definitions and the desktop headset simulator. None of this ships in the production build.

| Package | Version | Licence | Source |
| --- | --- | --- | --- |
| @bufbuild/protobuf | 2.11.0 | (Apache-2.0 AND BSD-3-Clause) | https://github.com/bufbuild/protobuf-es |
| @dimforge/rapier3d-compat | 0.12.0 | Apache-2.0 | https://github.com/dimforge/rapier.js |
| @emotion/is-prop-valid | 1.4.0 | MIT | https://github.com/emotion-js/emotion/tree/main/packages/is-prop-valid |
| @emotion/memoize | 0.9.0 | MIT | https://github.com/emotion-js/emotion/tree/main/packages/memoize |
| @emotion/unitless | 0.10.0 | MIT | https://github.com/emotion-js/emotion/tree/main/packages/unitless |
| @esbuild/darwin-arm64 | 0.27.3 | MIT | https://github.com/evanw/esbuild |
| @fortawesome/fontawesome-common-types | 6.6.0 | MIT | https://github.com/FortAwesome/Font-Awesome |
| @fortawesome/fontawesome-svg-core | 6.6.0 | MIT | https://github.com/FortAwesome/Font-Awesome |
| @fortawesome/free-solid-svg-icons | 6.6.0 | (CC-BY-4.0 AND MIT) | https://github.com/FortAwesome/Font-Awesome |
| @fortawesome/react-fontawesome | 0.2.2 | MIT | https://github.com/FortAwesome/react-fontawesome |
| @iwer/devui | 1.1.2 | MIT | https://github.com/meta-quest/immersive-web-emulation-runtime |
| @iwer/sem | 0.2.5 | MIT | https://github.com/meta-quest/immersive-web-emulation-runtime |
| @iwsdk/vite-plugin-iwer | 0.2.2 | MIT | https://www.npmjs.com/package/@iwsdk/vite-plugin-iwer |
| @jridgewell/resolve-uri | 3.1.3 | MIT | https://github.com/jridgewell/resolve-uri |
| @jridgewell/sourcemap-codec | 1.6.0 | MIT | https://github.com/jridgewell/sourcemaps |
| @jridgewell/trace-mapping | 0.3.31 | MIT | https://github.com/jridgewell/sourcemaps |
| @rollup/rollup-darwin-arm64 | 4.57.1 | MIT | https://github.com/rollup/rollup |
| @tweenjs/tween.js | 23.1.3 | MIT | https://github.com/tweenjs/tween.js |
| @types/chai | 5.2.3 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @types/deep-eql | 4.0.2 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @types/estree | 1.0.8 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @types/node | 22.20.5 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @types/stats.js | 0.17.4 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @types/stylis | 4.2.7 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @types/three | 0.181.0 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @types/webxr | 0.5.24 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @vitest/mocker | 5.1.0 | MIT | https://github.com/vitest-dev/vitest |
| @vitest/spy | 5.1.0 | MIT | https://github.com/vitest-dev/vitest |
| @webgpu/types | 0.1.69 | BSD-3-Clause | https://github.com/gpuweb/types |
| asynckit | 0.4.0 | MIT | https://github.com/alexindigo/asynckit |
| axios | 1.13.5 | MIT | https://github.com/axios/axios |
| call-bind-apply-helpers | 1.0.2 | MIT | https://github.com/ljharb/call-bind-apply-helpers |
| camelize | 1.0.1 | MIT | https://github.com/ljharb/camelize |
| case-anything | 2.1.13 | MIT | https://github.com/mesqueeb/case-anything |
| chai | 6.3.0 | MIT | https://github.com/chaijs/chai |
| combined-stream | 1.0.8 | MIT | https://github.com/felixge/node-combined-stream |
| css-color-keywords | 1.0.0 | ISC | https://github.com/sonicdoe/css-color-keywords |
| css-to-react-native | 3.2.0 | MIT | https://github.com/styled-components/css-to-react-native |
| csstype | 3.2.3 | MIT | https://github.com/frenic/csstype |
| debug | 4.4.3 | MIT | https://github.com/debug-js/debug |
| delayed-stream | 1.0.0 | MIT | https://github.com/felixge/node-delayed-stream |
| detect-libc | 1.0.3 | Apache-2.0 | https://github.com/lovell/detect-libc |
| dprint-node | 1.0.8 | MIT | https://github.com/devongovett/dprint-node |
| dunder-proto | 1.0.1 | MIT | https://github.com/es-shims/dunder-proto |
| es-define-property | 1.0.1 | MIT | https://github.com/ljharb/es-define-property |
| es-errors | 1.3.0 | MIT | https://github.com/ljharb/es-errors |
| es-module-lexer | 2.3.2 | MIT | https://github.com/guybedford/es-module-lexer |
| es-object-atoms | 1.1.1 | MIT | https://github.com/ljharb/es-object-atoms |
| es-set-tostringtag | 2.1.0 | MIT | https://github.com/es-shims/es-set-tostringtag |
| esbuild | 0.27.3 | MIT | https://github.com/evanw/esbuild |
| estree-walker | 3.0.3 | MIT | https://github.com/Rich-Harris/estree-walker |
| expect-type | 1.4.0 | Apache-2.0 | https://github.com/mmkal/expect-type |
| fdir | 6.5.0 | MIT | https://github.com/thecodrr/fdir |
| follow-redirects | 1.15.11 | MIT | https://github.com/follow-redirects/follow-redirects |
| form-data | 4.0.5 | MIT | https://github.com/form-data/form-data |
| fsevents | 2.3.3 | MIT | https://github.com/fsevents/fsevents |
| function-bind | 1.1.2 | MIT | https://github.com/Raynos/function-bind |
| get-intrinsic | 1.3.0 | MIT | https://github.com/ljharb/get-intrinsic |
| get-proto | 1.0.1 | MIT | https://github.com/ljharb/get-proto |
| gl-matrix | 3.4.4 | MIT | https://github.com/toji/gl-matrix |
| gopd | 1.2.0 | MIT | https://github.com/ljharb/gopd |
| has-symbols | 1.1.0 | MIT | https://github.com/inspect-js/has-symbols |
| has-tostringtag | 1.0.2 | MIT | https://github.com/inspect-js/has-tostringtag |
| hasown | 2.0.2 | MIT | https://github.com/inspect-js/hasOwn |
| iwer | 2.1.1 | MIT | https://github.com/meta-quest/immersive-web-emulation-runtime |
| js-tokens | 4.0.0 | MIT | https://github.com/lydell/js-tokens |
| loose-envify | 1.4.0 | MIT | https://github.com/zertosh/loose-envify |
| magic-string | 1.4.5 | MIT | https://github.com/Rich-Harris/magic-string |
| math-intrinsics | 1.1.0 | MIT | https://github.com/es-shims/math-intrinsics |
| meshoptimizer | 0.22.0 | MIT | https://github.com/zeux/meshoptimizer |
| mime-db | 1.52.0 | MIT | https://github.com/jshttp/mime-db |
| mime-types | 2.1.35 | MIT | https://github.com/jshttp/mime-types |
| ms | 2.1.3 | MIT | https://github.com/vercel/ms |
| nanoid | 3.3.11 | MIT | https://github.com/ai/nanoid |
| object-assign | 4.1.1 | MIT | https://github.com/sindresorhus/object-assign |
| obug | 3.0.0 | MIT | https://github.com/sxzz/obug |
| picocolors | 1.1.1 | ISC | https://github.com/alexeyraspopov/picocolors |
| picomatch | 4.0.7 | MIT | https://github.com/micromatch/picomatch |
| postcss | 8.4.49 | MIT | https://github.com/postcss/postcss |
| postcss | 8.5.6 | MIT | https://github.com/postcss/postcss |
| postcss-value-parser | 4.2.0 | MIT | https://github.com/TrySound/postcss-value-parser |
| prop-types | 15.8.1 | MIT | https://github.com/facebook/prop-types |
| proxy-from-env | 1.1.0 | MIT | https://github.com/Rob--W/proxy-from-env |
| react-dom | 19.2.4 | MIT | https://github.com/facebook/react |
| react-is | 16.13.1 | MIT | https://github.com/facebook/react |
| rollup | 4.57.1 | MIT | https://github.com/rollup/rollup |
| scheduler | 0.27.0 | MIT | https://github.com/facebook/react |
| shallowequal | 1.1.0 | MIT | https://github.com/dashed/shallowequal |
| source-map-js | 1.2.1 | BSD-3-Clause | https://github.com/7rulnik/source-map-js |
| std-env | 4.3.0 | MIT | https://github.com/unjs/std-env |
| styled-components | 6.3.9 | MIT | https://github.com/styled-components/styled-components |
| stylis | 4.3.6 | MIT | https://github.com/thysultan/stylis.js |
| three | 0.165.0 | MIT | https://github.com/mrdoob/three.js |
| tinybench | 6.2.3 | MIT | https://github.com/tinylibs/tinybench |
| tinyexec | 1.3.1 | MIT | https://github.com/tinylibs/tinyexec |
| tinyglobby | 0.2.17 | MIT | https://github.com/SuperchupuDev/tinyglobby |
| ts-poet | 6.12.0 | Apache-2.0 | https://github.com/stephenh/ts-poet |
| ts-proto | 2.11.2 | ISC | https://github.com/stephenh/ts-proto |
| ts-proto-descriptors | 2.1.0 | ISC | https://github.com/stephenh/ts-proto |
| tslib | 2.8.1 | 0BSD | https://github.com/Microsoft/tslib |
| typescript | 5.9.3 | Apache-2.0 | https://github.com/microsoft/TypeScript |
| undici-types | 6.21.0 | MIT | https://github.com/nodejs/undici |
| vite | 7.3.1 | MIT | https://github.com/vitejs/vite |
| vite-plugin-mkcert | 1.17.9 | MIT | https://github.com/liuweiGL/vite-plugin-mkcert |
| vitest | 5.1.0 | MIT | https://github.com/vitest-dev/vitest |
| webxr-layers-polyfill | 1.1.0 | Apache-2.0 | https://github.com/immersive-web/webxr-layers-polyfill |
| why-is-node-running | 3.2.1 | MIT | https://github.com/mafintosh/why-is-node-running |

<!-- deps:end -->

### Fictional demo portraits

The four portraits in `public/content/demo/profiles.webp` were generated with OpenAI image generation on 17 November 2026 and optimized into a 640 × 640 WebP sprite. They depict invented adults. The generation tool did not identify a model version. The generation prompt and processing record are in [the asset notes](output/borodino-social-gallery-assets/README.md).

### Reading room artwork

Both illustrations were created with the built-in OpenAI image generation tool. The [ballroom panorama](public/content/rooms/english-quay.webp) is 1774 × 887 pixels. The [library and tent study sheet](public/content/rooms/studies.webp) is 768 × 384 pixels.

<details>
<summary>Generation prompts</summary>

**English Quay ballroom**

Historical scene. Generate one high-resolution 2:1 latitude-longitude equirectangular environment texture for a seated VR reading room, a full continuous 360 degrees horizontal by 180 degrees vertical, facing straight ahead with a level horizon at image midline, textured zenith and nadir, wraparound left and right edges. Eye height 1.2 m at the quiet edge of a Saint Petersburg grandee’s ballroom on the English Quay, winter evening, New Year’s Eve 1809. An intimate pause before Natasha’s first ball from War and Peace. Centre forward: receding Russian neoclassical ballroom with honeyed parquet marquetry and a pair of candlelit enfilade doors several metres away. Across to the left three tall shuttered windows reveal the snowy blue Neva, soft blue drapes and pale winter light. Right: a gilt mirror, a modest classical mantel and amber beeswax sconces, enough asymmetry to orient yourself when you turn. Interplay of midnight Prussian blue, aged celadon, amber brass, and warm plaster. Beautifully art-directed photorealistic period-film still, tangible wood grain, restrained gold leaf, refined old Russian architecture, luminous yet calm, warm enough to read. Large quiet midtones in the lower forward view, where a real three-dimensional book will be placed later. Avoid people, desks in the foreground, books, lettering, captions, vignette, a hard frame or borders, logos, modern fixtures, fish-eye circles, multiple panels or a contact sheet. Deliver the single seamless panoramic texture, maximum available resolution.

**Library and campaign tent**

One panoramic 2:1 diptych plate of TWO equal square, edge-to-edge, separate historical interior illustrations, a single thumbnail sheet for an illustrated-book reading room catalogue. Straight vertical division exactly halfway, no border and no lettering. Left half only: a quiet Russian country estate library circa 1800, individual worn burgundy and olive books, curved ladder, pale daylight on a desk by a tall window, walnut shelves. Right half only: an empty early nineteenth century travelling commander's canvas pavilion, striped midnight green fabric, a brass lantern lighting a writing desk and rolled maps, no weapons. Render both as sumptuous but restrained historical film stills with depth, rich tactile period materials and large readable silhouettes. Camera is eye level, medium-wide view for each distinct room. Clean artwork only with full bleed, two clearly distinct rooms of equal size. No people, typography, modern fixtures, montage inside each half, or watermarks.

</details>
