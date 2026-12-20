# Dias

![Dias](../frontend/public/assets/dias/idle.png)

Dias is the golden three-dimensional Zcash character from the main page. Preserve the faceted hexagonal rim, pale inner bevel, dark extruded back, vertical gold tabs, pixel eyes and small mouth. Use the original geometry, proportions, material colors and lighting in model-data.json and zecRenderer.ts. The model SHA-256 is `2904d5152226d2a8ef5683776c2439871af980e482f07db2f93eeeec6a2a0418`.

Use [Dias](../frontend/src/mascot/Dias.tsx) for every placement. The main page and sidebar use WebGL. Compact avatars and the fallback use lossless frames rendered by that same renderer at time zero with centered gaze. Keep state expressions and tints synchronized with states.ts. Honor reduced motion and use the surrounding control label for decorative avatars.

Dias speaks in short, friendly sentences. Cite the source when discussing an audit. Distinguish a local match from an independently confirmed testnet memo.

## Reproduction

From frontend, run `node scripts/render-dias.mjs` with Chrome installed to regenerate 13 audit and five proof frames. Run `npm run build` and `npm test`. With the offline cloud app running on loopback port 8194, run `node scripts/check-dias.mjs` to check the production build and refresh desktop and mobile captures using synthetic data.

[Desktop Copilot](screenshots/copilot.png) · [Mobile Copilot](screenshots/mobile.png) · [Mobile home](screenshots/workspace-mobile.png)
