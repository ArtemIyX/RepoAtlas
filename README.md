# RepoAtlas

RepoAtlas is a visual catalog of GitHub repositories. The current prototype draws a fixed sample map to verify how PixiJS and pixi-viewport work together inside Vue.

## Recommended IDE Setup

[VS Code](https://code.visualstudio.com/) + [Vue (Official)](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (and disable Vetur).

## Recommended Browser Setup

- Chromium-based browsers (Chrome, Edge, Brave, etc.):
  - [Vue.js devtools](https://chromewebstore.google.com/detail/vuejs-devtools/nhdogjmejiglipccpnnnanhbledajbpd)
  - [Turn on Custom Object Formatter in Chrome DevTools](http://bit.ly/object-formatters)
- Firefox:
  - [Vue.js devtools](https://addons.mozilla.org/en-US/firefox/addon/vue-js-devtools/)
  - [Turn on Custom Object Formatter in Firefox DevTools](https://fxdx.dev/firefox-devtools-custom-object-formatters/)

## Type Support for `.vue` Imports in TS

TypeScript cannot handle type information for `.vue` imports by default, so we replace the `tsc` CLI with `vue-tsc` for type checking. In editors, we need [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) to make the TypeScript language service aware of `.vue` types.

## Customize configuration

See [Vite Configuration Reference](https://vite.dev/config/).

## Project Setup

```sh
npm ci
```

### Compile and Hot-Reload for Development

```sh
npm run dev
```

### Check the map prototype

The sample map uses `pixi.js@8.23.0` and `pixi-viewport@7.0.3`.

1. Open the local app in a browser with WebGL enabled. The canvas should show 50 sample nodes and their connecting lines.
2. Drag the map to pan, scroll over it to zoom, and use two fingers to pinch on a touch device or in browser touch emulation.
3. Resize the window and check that the map fills its panel. On a high-DPI screen, the canvas backing resolution scales with device pixel ratio up to 2.
4. Click or tap a node. Its label should track the node as you pan, zoom, and resize. Dragging, pinching, and clicking empty space should keep the same selection.
5. Right-click a node to see the sample action message. Right-click empty space to see the browser menu.
6. Disable WebGL and reload. The app should show a readable map error.

From the same checkout, run `npm run build` and `npm run test:unit -- --run`.

The map passed smoke checks in Chromium 159 and Microsoft Edge 158 on Windows using SwiftShader. Both browsers checked mouse selection, right-click behavior, label alignment across pan, zoom and resize at DPR 2, and cleanup after remount. Chromium also checked DPR 1, emulated tap and pinch, touch cancellation, and recovery after a second contact outside the map. The original WebGL failure and DPR cap checks still pass.

### Authoring catalog examples

The files in `data/` demonstrate version 1 of the authoring format. They are illustrative examples. The map prototype still uses its fixed sample graph.

- `atlas.config.json` sets the version, title, theme, and layout parameters.
- `categories.json` defines category IDs, names, colors, and display order.
- `repositories.json` describes repositories and their category memberships. Each repository has a stable catalog ID, and its origin and starred status are separate fields.
- `relationships.json` connects repositories by catalog ID and names the kind of relationship.

Run catalog validation after editing the JSON files.

```sh
npm run validate:data
```

The command checks file structure, repository URLs, duplicates, and cross-file references. It prints counts and exits with status `0` for valid data. Errors identify the file, record when available, and field, and return a nonzero exit status. Validation reads the source files and normalizes tags and aliases in memory. To check a different catalog, run `npm run validate:data -- <data-directory>`. Run validation separately from the production build.

### Type-Check, Compile and Minify for Production

```sh
npm run build
```

### Run Unit Tests with [Vitest](https://vitest.dev/)

```sh
npm run test:unit
```

### Lint with [ESLint](https://eslint.org/)

```sh
npm run lint
```
