# RepoAtlas

RepoAtlas is a visual catalog of GitHub repositories. Search the curated local catalog, filter the results, and locate repositories on the map.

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

### Use the map

RepoAtlas opens on a full-screen graph. Hover a star for a quick preview, or click or tap it to open repository details. Type anywhere on the idle map, press `/` or Ctrl/Cmd+K, or use the Search corner control. Search by name, owner/name, GitHub URL, or purpose. Up and Down cycle highlighted candidates, Enter opens details, and Escape closes search. Choose **Results and filters** for text results and facets.

Category filters include primary and secondary memberships. Repositories match any selected category, any selected provenance flag, and all selected tags. Every active filter group must match. Starred status is independent of origin. Enable **Include archived** to search archived entries. The counts show matching repositories out of the full catalog or category.

Excluded nodes and their connections dim in place. A related project or shared link can open an excluded repository. **Show in results** clears the constraints that exclude it. **Focus in map** closes the dialog and moves the camera to a visible repository. With the map focused, Space centers the active star or fits the overview. Home fits the overview. Drag to pan and scroll or pinch to zoom. Reduced motion keeps the graph readable with still highlights. Search, filters, details, and sharing remain available when WebGL fails.

An atlas link opens the repository directly, for example `/RepoAtlas/#repo/vue-router`. Back and Forward revisit repository details from the current browser history. Close or Escape returns to the overview. If clipboard access fails, the dialog displays a selectable URL.

In the overview, click or tap an open area of a category to fit the region. A star in the region still opens its repository details. From the keyboard, open **Search → Results and filters → Filters** and use the category’s **Focus** action. Map labels show category names. Filter counts remain available in **Filters**, and regions with no matching primary members are unavailable for focus.

Press **Alt+Shift+G** on desktop to switch between the animated nebula and the static star field. The same preference is available under **Search → Use static sky**. Android, touch-only devices, reduced-motion settings, and shader failures use the static sky automatically.

### Author the catalog

The version 1 JSON files in `data/` contain the curated public catalog. Add a repository with a stable ID, category, purpose, and canonical GitHub URL. Add a relation when you can identify its purpose and endpoints.

- `atlas.config.json` sets the version, title, theme, and layout parameters.
- `categories.json` defines category IDs, names, colors, and display order.
- `repositories.json` describes repositories and their category memberships. Each repository has a stable catalog ID, and its origin and starred status are separate fields.
- `relationships.json` connects repositories by catalog ID and names the kind of relationship.

After editing the catalog, validate and regenerate it.

```sh
npm run validate:data
npm run generate:atlas
```

Validation reports the file, record when available, and field. The generator validates the local inputs again and writes `src/generated/atlas.json`. Development, unit tests, type checking, and production build generate the bundle before loading it. During a running dev session, rerun generation after editing the catalog.

The tracked `layout/baseline.json` records accepted positions. Edits to names, descriptions, and purpose text reuse those coordinates. If you add or remove a repository, change primary categories or relationships, or adjust layout settings, refresh deliberately.

```sh
npm run layout:refresh
git diff -- layout/baseline.json
```

Review the displacement report and commit the updated baseline with the source data. If validation or layout fails, generation preserves the last good bundle.

### Build and verify

```sh
npm run type-check
npm run test:unit -- --run
npm run build
```

For a GitHub Pages project served at `/RepoAtlas/`, pass that base path to Vite. Replace it with the path for your project when needed.

```sh
npm run build -- --base /RepoAtlas/
npm run preview -- --base /RepoAtlas/
```

The build produces `dist/` with the map and its local catalog. GitHub API calls are outside the build and runtime. **Open on GitHub** is a regular navigation link.

In the Pages preview, check that the graph fills the window. Hover Vite, move into its preview, then leave the preview or drag the map to dismiss it. Type `dev server` on the map, cycle candidates with the arrow keys, and press Enter. Verify that search leaves the camera in place, Escape restores keyboard focus, and Home fits the map. On touch, tap a star and open Search from the corner control. Repeat with reduced motion and with WebGL disabled.

Hover Vue Router and check that its direct connections are emphasized. Its dependency on Vue can pulse from Vue Router toward Vue. Vue and Vite share a symmetric relationship, shown with a glow centered on the connection. Hover an open part of a category to see its local glow, then click it to fit its published bounds. Try the equivalent keyboard action, test that a star takes priority over category focus, and verify that drag and pinch never activate a category. With reduced motion, links and regions still show emphasis and category focus snaps into place.

Open `/RepoAtlas/#repo/vue-router` directly. Follow its **Depends on** link to Vue and use Back and Forward. Copy an atlas link and open it in a new tab. To check the copy fallback, deny clipboard access and verify that the dialog shows a selectable URL.

The discovery performance check uses the seeded `benchmark` fixture below (1,000 repositories, seed 42) in a disposable copy. In the production preview, time the browser from the search input event to the next frame after the ranked results and count update. After 12 warmups, measure 60 samples across broad, multi-token, exact, pasted GitHub URL, and zero-result queries. The measured p95 was 92.9 ms against a 100 ms target on Windows x64, Ryzen 9 9950X3D, Node 24.18.0, and Chromium 159 with SwiftShader.

The first cosmic graph benchmark used 1,000 repositories, 2,500 relationships, and seed 42. On Windows with Edge 158, an RTX 5080, and a 1440 × 900 viewport at DPR 1, the idle frame interval was 8.4 ms p95 over 72 samples. Search to visible results was 8.0 ms p95 over 40 samples. A Chromium run with SwiftShader reached 116.7 ms and 112.9 ms respectively. These runs describe the two renderers in this setup.

With category and connection effects enabled, the same seeded fixture on Edge 158 and the RTX 5080 measured 8.4 ms p95 frame interval at idle and while highlighting one-hop connections. Search to visible results measured 8.6 ms p95. Each frame measurement used 72 samples, and the search measurement used 40.

### Layout test fixtures

Run `node scripts/catalog-fixtures.ts small 42` to print a seeded synthetic fixture. The `benchmark` and `stress` profiles contain 1,000 and 5,000 nodes, respectively. On Windows x64 with Node 24.18.0, a Ryzen 9 9950X3D, and seed 42, layout generation took about 0.41 seconds for 1,000 nodes and 3.07 seconds for 5,000 nodes. These observations measure generation on that machine.

### Lint with [ESLint](https://eslint.org/)

```sh
npm run lint
```
