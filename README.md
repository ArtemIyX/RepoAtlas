<h1 align="center">RepoAtlas</h1>

<p align="center">Explore a curated collection of GitHub repositories as a map of stars.</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A522.18%20or%20%E2%89%A524.12-339933?logo=nodedotjs&amp;logoColor=white" alt="Node.js 22.18+ on the 22 line or 24.12+">
  <img src="https://img.shields.io/badge/Vue-3-42b883?logo=vuedotjs&amp;logoColor=white" alt="Vue 3">
  <img src="https://img.shields.io/badge/TypeScript-typed-3178c6?logo=typescript&amp;logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Vite-build-646cff?logo=vite&amp;logoColor=white" alt="Vite build">
  <img src="https://img.shields.io/badge/PixiJS-8-e72264" alt="PixiJS 8">
</p>

<p align="center">
  <a href="#continuous-integration-and-github-pages"><img src="https://img.shields.io/badge/GitHub%20Actions-CI%20%2B%20Pages-2088ff?logo=githubactions&amp;logoColor=white" alt="GitHub Actions CI and Pages"></a>
  <a href="#fetch-github-content"><img src="https://img.shields.io/badge/GitHub%20READMEs-built%20offline%20from%20cache-181717?logo=github&amp;logoColor=white" alt="GitHub README snapshots"></a>
  <a href="#license"><img src="https://img.shields.io/badge/License-MIT-2ea44f" alt="MIT license"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#explore-the-map">Explore</a> ·
  <a href="#customize-a-fork">Customize a fork</a> ·
  <a href="#continuous-integration-and-github-pages">Deploy</a> ·
  <a href="#command-reference">Commands</a>
</p>

<p align="center">
  <img src="docs/images/Header.webp" alt="RepoAtlas star map with the Nav3D repository profile open and Web and Unreal Engine routers visible" width="1000">
</p>

## Quick start

Install Node.js `^22.18.0 || >=24.12.0` and npm. GitHub Actions uses the latest stable Node.js release. Clone the repository or your fork, then run these commands from its root.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. On Windows, use `npm.cmd` in place of `npm` if PowerShell blocks the npm script shim. The dev server prepares the catalog and uses any repository snapshot already in the workspace. A GitHub token is optional for local development.

## Explore the map

Each star is a repository and each region is a collection. The catalog groups repositories into Programms, Web UI, Vibe Coding, Random cool stuff, Featured Plugins (Thirdparty), and Own Unreal Engine plugins.

| Action               | How to use it                                                                                                                                                                                |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Move around          | Drag to pan. Scroll or pinch to zoom.                                                                                                                                                        |
| Inspect a repository | Hover a star for a preview. Click or tap to pin and expand the card. Select another star to switch. Click empty space or press Esc to close.                                                 |
| Search               | Start typing on the map, press `/` or Ctrl/Cmd+K, or use the Search control. Try a repository name, `owner/name`, a GitHub URL, or a purpose such as `frame profiler`.                       |
| Open a match         | Use the arrow keys to cycle through matches and Enter to open the selected profile. **Results and filters** exposes the result list and filters.                                             |
| Focus the camera     | Click an open area of a region to fit it. Click a router to center it and highlight its routes. Use Space to center the active map target or fit the overview, and Home to fit the overview. |
| Switch the sky       | On supported desktops, press Alt+Shift+G or choose **Use static sky** in Search. Android, touch-only devices, reduced-motion preferences, and shader failures use the static sky.            |

Category filters include both primary and secondary memberships. A repository can match any selected category and any selected provenance flag, and must match all selected tags. Every active filter group must match. Enable **Include archived** to include archived entries.

Profiles can show GitHub topics, an approved cover, and an inline README. The GitHub icon opens the upstream repository and the copy control copies its GitHub URL. Share the current **atlas view** using its URL, for example `/RepoAtlas/#repo/tracy`. Back and Forward revisit profiles from the browser history.

<p align="center">
  <img src="docs/images/Search.webp" alt="Map search for Tracy with its repository preview, topics, and the Read full README action" width="1000">
</p>

## Fetch GitHub content

The curated catalog supplies the map, search, and canonical GitHub links. An optional refresh adds public GitHub metadata, topics, README links, eligible inline READMEs, and approved covers.

```sh
npm run refresh:repositories
npm run dev
```

Set `GITHUB_TOKEN` in the shell for authenticated refreshes. If you already have a token, PowerShell can read it without echoing it or putting it in your command history.

```powershell
$env:GITHUB_TOKEN = [System.Net.NetworkCredential]::new('', (Read-Host 'GitHub token' -AsSecureString)).Password
try {
    npm.cmd run refresh:repositories
} finally {
    Remove-Item Env:GITHUB_TOKEN -ErrorAction SilentlyContinue
}
npm.cmd run dev
```

For a running dev server, run `npm run cook:repositories` to apply the new snapshot and reload the page if needed. The refresh writes `.cache/repository-content.json`. The cook writes the manifest in `src/generated/` and content-addressed assets in `public/repository-content/`. Keep those generated files and credentials out of Git.

### How inline READMEs are selected

- The refresh checks the README selected by GitHub at a specific commit. Supported license IDs are MIT, ISC, Apache-2.0, BSD-2-Clause, and BSD-3-Clause. Automatic publishing checks for applicable license and notice files at that commit.
- [Repository content policy](data/repository-content-policy.json) entries take precedence. Tracy uses a pinned README and a verified license notice. Cover approvals are separate and use an explicit source and digest.
- The build sanitizes eligible Markdown and publishes it as a static asset. **Read full README** loads it on demand. Supported public GitHub attachment images are downloaded during refresh and served with the site. Other images appear as individual links. **Read README on GitHub** appears when the document itself cannot be included inline.
- A standard build can use the last valid snapshot offline. An enriched build refreshes before compiling. Review the build’s README coverage totals when coverage changes.

## Customize a fork

1. Fork the repository, clone your fork, and run `npm ci`.
2. Update the title, subtitle, and owner in [atlas.config.json](data/atlas.config.json). Update [index.html](index.html), the favicon, and this README if you are changing the project’s name or appearance.
3. Edit the catalog and navigation files below. Keep repository IDs stable to preserve shared URLs.
4. Regenerate the layout if membership or geometry changed. Review the map and accept the new baseline with your source data.
5. Update [the workflow](.github/workflows/repoatlas.yml) if your fork uses a default branch other than `master`. Update both trigger branch filters and the deploy job's branch condition.

| File                                                                         | What to customize                                                                                                           |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| [`data/atlas.config.json`](data/atlas.config.json)                           | Map title, description, owner, and layout settings such as seed and spacing.                                                |
| [`data/categories.json`](data/categories.json)                               | Region IDs, names, descriptions, colors, and display order.                                                                 |
| [`data/repositories.json`](data/repositories.json)                           | Canonical GitHub URLs, descriptions, search terms, provenance, archive status, and category membership.                     |
| [`data/relationships.json`](data/relationships.json)                         | Meaningful relationships between existing repositories, such as a verified fork.                                            |
| [`data/map-navigation.json`](data/map-navigation.json)                       | Router labels, coordinates, radii, and destinations. Routes originate at a router and can lead to regions or other routers. |
| [`data/repository-content-policy.json`](data/repository-content-policy.json) | Explicit README overrides and approved social-preview images. Most eligible READMEs use the shared policy.                  |
| [`layout/baseline.json`](layout/baseline.json)                               | Checked-in output that keeps map positions stable between builds.                                                           |

### Add or move repositories

Use an existing entry in [`data/repositories.json`](data/repositories.json) as a template. Set a unique ID, the GitHub owner and repository name, and a canonical `https://github.com/OWNER/REPOSITORY` URL. Choose one `primaryCategoryId` for placement and optional `secondaryCategoryIds` for filtering. Add a description, purpose, and useful tags or aliases. Choose provenance from the [catalog schema](src/domain/schema.ts). Starred status is independent of provenance.

If you remove a region or repository, update relationships, router destinations, and policy entries that reference it. Then validate and refresh the layout.

```sh
npm run validate:data
npm run layout:refresh
git diff -- layout/baseline.json
npm run generate:atlas
```

For a description or search-text edit, validate and regenerate the atlas without refreshing the baseline. For a structural edit, review the baseline diff and commit it alongside the catalog changes. Check that routers still clear region bounds and point to the intended destinations.

### Use a custom catalog, interface, or host

- **Catalog only.** Replace the entries in `data/`, preserve the [schema](src/domain/schema.ts), and generate a new baseline. Run `npm run validate:data -- ./path/to/data` to validate a separate data directory.
- **Custom interface.** Start with [`src/App.vue`](src/App.vue) for page composition, [`src/components/`](src/components/) for search and profiles, and [`src/atlas/`](src/atlas/) for map rendering and input. Keep search and repository URLs usable with the static sky and reduced motion.
- **Custom hosting.** Deploy `dist/` to any static host. Use `--base /` at the site root or `--base /your-path/` for a subdirectory. Repository links use a URL hash, so copying a profile link does not require a separate server route.
- **Custom enrichment.** Run the refresh in your build environment, pass the token through its environment, and compile the snapshot with the normal build. The deployed site uses static files and can load upstream images directly when a profile opens.

## Continuous integration and GitHub Pages

Enable **Settings → Pages → Build and deployment → Source → GitHub Actions** in the repository. The [workflow](.github/workflows/repoatlas.yml) has three jobs.

| Job    | Pull request to `master`                                           | Push to `master`                                                                                   |
| ------ | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Verify | Validate the catalog and run unit tests                            | Same checks                                                                                        |
| Build  | Type-check, produce the static site, and check its HTML and assets | Restore the previous snapshot, refresh public GitHub content, build, and upload the Pages artifact |
| Deploy | —                                                                  | Publish to GitHub Pages after the build passes                                                     |

The publish build uses the base path reported by GitHub Pages. GitHub supplies a short-lived token for the refresh step. For a separate credential, configure an Actions repository secret named `REPOATLAS_README_TOKEN` and map it to `GITHUB_TOKEN` only in the refresh step.

To preview the Pages layout locally, use a base path that matches your repository name.

```sh
npm run build -- --base /RepoAtlas/
npm run preview -- --base /RepoAtlas/
```

Use `npm run build:enriched -- --base /RepoAtlas/` if you want to refresh GitHub content as part of the same command.

## Command reference

| Command                        | Purpose                                                         |
| ------------------------------ | --------------------------------------------------------------- |
| `npm ci`                       | Install the locked dependencies.                                |
| `npm run dev`                  | Prepare the data and start the hot-reloading Vite server.       |
| `npm run validate:data`        | Check catalog records, references, and navigation data.         |
| `npm run generate:atlas`       | Generate `src/generated/atlas.json` using the tracked baseline. |
| `npm run layout:refresh`       | Recompute and write the tracked layout baseline.                |
| `npm run refresh:repositories` | Fetch public GitHub content into the local snapshot.            |
| `npm run cook:repositories`    | Compile the snapshot into a manifest and static assets.         |
| `npm run type-check`           | Prepare generated data and type-check the project.              |
| `npm run test:unit -- --run`   | Run the Vitest suite once.                                      |
| `npm run build`                | Type-check and create the static site in `dist/`.               |
| `npm run build:enriched`       | Refresh GitHub content and run the production build.            |
| `npm run preview`              | Serve `dist/` locally.                                          |
| `npm run lint`                 | Run Oxlint and ESLint with automatic fixes.                     |
| `npm run format`               | Format source files in `src/`.                                  |

For reproducible catalog experiments, `node scripts/catalog-fixtures.ts small 42` prints a seeded synthetic catalog. Use the `benchmark` profile for 1,000 repositories or `stress` for 5,000. Run layout or performance experiments in a separate working copy to keep synthetic data out of your catalog.

## Verify and troubleshoot

- **Pages shows a blank screen.** Check that the build base matches the URL prefix. Run the matching local preview and look for missing asset requests.
- **A new repository shows no inline README.** Check the refresh output and the build’s coverage totals. A repository may have no README, unverifiable terms, or markup the reader cannot include. Rate-limited refreshes can be retried with a token while reusing the existing snapshot.
- **A region or router moved unexpectedly.** Inspect the layout baseline diff, check router coordinates and target IDs, and review the overview before committing.
- **Before publishing a fork.** Open a direct profile link, search and filter the catalog, select a region and a router, and open an inline README. Check keyboard navigation, touch input, the static sky, and reduced motion.

## License

RepoAtlas is released under the [MIT License](LICENSE), copyright © 2026 Artem Podorozhko. Keep the copyright and license notice with copies or substantial portions of the software.

Linked repositories, upstream README text, license notices, and third-party preview images retain their own terms. Check the original source before reusing them outside RepoAtlas.
