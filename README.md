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

Search by repository name, owner/name, GitHub URL, or what you need to do. Choose a result or tap a matching map node to open the repository dialog. Follow a related project, open it on GitHub, or copy its GitHub URL or atlas link. Search, filters, details, and sharing work when WebGL is unavailable.

Category filters include primary and secondary memberships. Repositories match any selected category, any selected provenance flag, and all selected tags. Every active filter group must match. Starred status is independent of origin. Enable **Include archived** to search archived entries. The counts show matching repositories out of the full catalog or category.

Excluded nodes and their connections dim in place. A related project or shared link can open an excluded repository. **Show in results** clears the constraints that exclude it. **Focus in map** closes the dialog and moves the camera to a visible repository. Drag to pan, scroll or pinch to zoom, and use **Reset map view** to return to the overview. Focus moves immediately when your system requests reduced motion.

An atlas link opens the repository directly, for example `/RepoAtlas/#repo/vue-router`. Back and Forward revisit repository details from the current browser history. Close or Escape returns to the overview. If clipboard access fails, the dialog displays a selectable URL.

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

In the Pages preview, open `/RepoAtlas/#repo/vue-router`. Follow its **Depends on** link to Vue. Use Back and Forward, copy an atlas link, and open the copy in a new tab. Check that Escape returns focus to the result or search field. Search for `dev server` and check that Vite ranks in the first three results. Try **Focus in map**, interrupt the camera by dragging, and reset the view. Repeat the shared link journey on a narrow viewport with WebGL disabled. To check the copy fallback, deny clipboard access and verify that the dialog shows a selectable URL.

The discovery performance check uses the seeded `benchmark` fixture below (1,000 repositories, seed 42) in a disposable copy. In the production preview, time the browser from the search input event to the next frame after the ranked results and count update. After 12 warmups, measure 60 samples across broad, multi-token, exact, pasted GitHub URL, and zero-result queries. The measured p95 was 92.9 ms against a 100 ms target on Windows x64, Ryzen 9 9950X3D, Node 24.18.0, and Chromium 159 with SwiftShader.

### Layout test fixtures

Run `node scripts/catalog-fixtures.ts small 42` to print a seeded synthetic fixture. The `benchmark` and `stress` profiles contain 1,000 and 5,000 nodes, respectively. On Windows x64 with Node 24.18.0, a Ryzen 9 9950X3D, and seed 42, layout generation took about 0.41 seconds for 1,000 nodes and 3.07 seconds for 5,000 nodes. These observations measure generation on that machine.

### Lint with [ESLint](https://eslint.org/)

```sh
npm run lint
```
