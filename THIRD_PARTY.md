# Third-party code and assets

Everything in this repository that was not written for it, with its licence and where it came from. Update this file in the same change that adds or removes a dependency or an asset.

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

No fonts, images, audio or text from third parties are in the repository yet. Add a row here for each one as it arrives (paintings, translation, typeface, ambient sound).

## npm dependencies

The tables below are generated. Run `npm run third-party` to refresh them.

<!-- deps:start -->

### Runtime dependencies

Installed for the app itself, including everything they pull in. Code from these can end up in the shipped bundle.

| Package | Version | Licence | Source |
| --- | --- | --- | --- |
| @babylonjs/havok | 1.3.11 | MIT | https://www.npmjs.com/package/@babylonjs/havok |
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
| @zappar/msdf-generator | 1.2.4 | MIT | https://www.npmjs.com/package/@zappar/msdf-generator |
| assertion-error | 2.0.1 | MIT | https://github.com/chaijs/assertion-error |
| chai | 5.3.3 | MIT | https://github.com/chaijs/chai |
| check-error | 2.1.3 | MIT | https://github.com/chaijs/check-error |
| comlink | 4.4.2 | Apache-2.0 | https://github.com/GoogleChromeLabs/comlink |
| deep-eql | 5.0.2 | MIT | https://github.com/chaijs/deep-eql |
| elics | 3.3.0 | MIT | https://github.com/elixr-games/elics |
| entities | 6.0.1 | BSD-2-Clause | https://github.com/fb55/entities |
| fflate | 0.8.2 | MIT | https://github.com/101arrowz/fflate |
| inline-style-parser | 0.2.7 | MIT | https://github.com/remarkablemark/inline-style-parser |
| loupe | 3.2.1 | MIT | https://github.com/chaijs/loupe |
| parse5 | 7.3.0 | MIT | https://github.com/inikulin/parse5 |
| pathval | 2.0.1 | MIT | https://github.com/chaijs/pathval |
| react | 19.2.4 | MIT | https://github.com/facebook/react |
| super-three | 0.177.0 | MIT | https://github.com/supermedium/three.js |
| super-three | 0.181.0 | MIT | https://github.com/supermedium/three.js |
| three-mesh-bvh | 0.9.8 | MIT | https://github.com/gkjohnson/three-mesh-bvh |
| undici-types | 7.16.0 | MIT | https://github.com/nodejs/undici |
| use-sync-external-store | 1.6.0 | MIT | https://github.com/facebook/react |
| yoga-layout | 3.2.1 | MIT | https://github.com/facebook/yoga |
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
| @rollup/rollup-darwin-arm64 | 4.57.1 | MIT | https://github.com/rollup/rollup |
| @tweenjs/tween.js | 23.1.3 | MIT | https://github.com/tweenjs/tween.js |
| @types/estree | 1.0.8 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @types/stats.js | 0.17.4 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @types/stylis | 4.2.7 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @types/three | 0.181.0 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @types/webxr | 0.5.24 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @webgpu/types | 0.1.69 | BSD-3-Clause | https://github.com/gpuweb/types |
| asynckit | 0.4.0 | MIT | https://github.com/alexindigo/asynckit |
| axios | 1.13.5 | MIT | https://github.com/axios/axios |
| call-bind-apply-helpers | 1.0.2 | MIT | https://github.com/ljharb/call-bind-apply-helpers |
| camelize | 1.0.1 | MIT | https://github.com/ljharb/camelize |
| case-anything | 2.1.13 | MIT | https://github.com/mesqueeb/case-anything |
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
| es-object-atoms | 1.1.1 | MIT | https://github.com/ljharb/es-object-atoms |
| es-set-tostringtag | 2.1.0 | MIT | https://github.com/es-shims/es-set-tostringtag |
| esbuild | 0.27.3 | MIT | https://github.com/evanw/esbuild |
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
| math-intrinsics | 1.1.0 | MIT | https://github.com/es-shims/math-intrinsics |
| meshoptimizer | 0.22.0 | MIT | https://github.com/zeux/meshoptimizer |
| mime-db | 1.52.0 | MIT | https://github.com/jshttp/mime-db |
| mime-types | 2.1.35 | MIT | https://github.com/jshttp/mime-types |
| ms | 2.1.3 | MIT | https://github.com/vercel/ms |
| nanoid | 3.3.11 | MIT | https://github.com/ai/nanoid |
| object-assign | 4.1.1 | MIT | https://github.com/sindresorhus/object-assign |
| picocolors | 1.1.1 | ISC | https://github.com/alexeyraspopov/picocolors |
| picomatch | 4.0.3 | MIT | https://github.com/micromatch/picomatch |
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
| styled-components | 6.3.9 | MIT | https://github.com/styled-components/styled-components |
| stylis | 4.3.6 | MIT | https://github.com/thysultan/stylis.js |
| three | 0.165.0 | MIT | https://github.com/mrdoob/three.js |
| tinyglobby | 0.2.15 | MIT | https://github.com/SuperchupuDev/tinyglobby |
| ts-poet | 6.12.0 | Apache-2.0 | https://github.com/stephenh/ts-poet |
| ts-proto | 2.11.2 | ISC | https://github.com/stephenh/ts-proto |
| ts-proto-descriptors | 2.1.0 | ISC | https://github.com/stephenh/ts-proto |
| tslib | 2.8.1 | 0BSD | https://github.com/Microsoft/tslib |
| typescript | 5.9.3 | Apache-2.0 | https://github.com/microsoft/TypeScript |
| vite | 7.3.1 | MIT | https://github.com/vitejs/vite |
| vite-plugin-mkcert | 1.17.9 | MIT | https://github.com/liuweiGL/vite-plugin-mkcert |
| webxr-layers-polyfill | 1.1.0 | Apache-2.0 | https://github.com/immersive-web/webxr-layers-polyfill |

<!-- deps:end -->
