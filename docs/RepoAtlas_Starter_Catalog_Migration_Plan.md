# RepoAtlas starter catalog migration

Plan for `DEV-3`. Replace the starter catalog with six regions based on the favorite repositories already reviewed. The [catalog decision log](./RepoAtlas_Catalog_Decisions.md) is the membership record. This plan specifies the cutover, the checks for accepting it, and the decisions that can wait.

## Target catalog

Use one primary region per repository. Keep source-list order in the migration inventory for review. In the actual catalog, preserve deterministic ordering and let the existing layout pack the regions. The order below is the proposed category display order.

| Order | Region | Proposed ID | Repositories | Membership |
| --- | --- | --- | ---: | --- |
| 10 | Programms | `programms` | 9 | External entries recorded from Tools (Programms), including Tracy. |
| 20 | Web UI | `web-ui` | 9 | External web interface, rendering, graphics, and runtime projects from Web User Interface. |
| 30 | Vibe Coding | `vibe-coding` | 12 | External agents, skills, plugins, and automation projects, including the Unreal Engine skills in this list. |
| 40 | Random cool stuff | `random-cool-stuff` | 9 | External entries from Liked Repo, with purpose tags. |
| 50 | Featured Plugins (Thirdparty) | `featured-plugins-thirdparty` | 41 | External Unreal plugins and the companion libraries, tools, and examples in the reviewed list. |
| 60 | Own Unreal Engine Plugins | `own-unreal-engine-plugins` | 40 | The 40 projects in the dedicated `ArtemIyX` Unreal list, including CefHost. |
| | **Total** | | **120** | **120 distinct GitHub owner/name pairs.** |

These counts come from the six tables in the decision log. The 120 are the proposed initial inventory. Keep the mixed favorites together and use tags within the two large Unreal regions for this release. Include the documentation and companion entries recorded by the user, with tags that make their roles clear. Any explicit exclusion should be added to the decision log and reflected in the expected count before implementation.

Keep the five owned repositories mentioned in the original Web UI source under **Own Unreal Engine Plugins** only. The underlying Web UI connection can be a topic. Aven, the remaining personal projects from the other lists, and RepoAtlas itself stay deferred. Keep the two distinct Box3D integrations and the distinct Protocol Buffers integrations. Similar names alone do not establish that repositories are duplicates or forks.

## Replace the starter data

The current catalog has 27 entries. `wolfpld/tracy` is the only overlap with the 120 favorites. Its existing ID stays `tracy`, with primary region **Programms**. It keeps its share link, approved custom preview, and pinned BSD-licensed README. This is a retained favorite from the source list.

Remove the other **26 starter repositories** from the published catalog. These are the current catalog IDs, grouped by the region they leave:

| Retired region | Starter IDs to remove |
| --- | --- |
| Frontend frameworks | `vue`, `vue-router`, `react`, `svelte`, `solid`, `preact` |
| Development tooling | `vite`, `rollup`, `esbuild`, `webpack`, `parcel`, `typescript` |
| Testing and code quality | `vitest`, `playwright`, `eslint`, `prettier`, `oxc`, `dom-testing-library` |
| Rendering and visualization | `pixijs`, `d3`, `vis-network`, `three-js` |
| Data validation | `zod`, `ajv`, `yup`, `valibot` |

Remove all five old category records and the existing 14 repository relationships. None of those relationships involve Tracy. Remove the 22 content-policy entries tied to removed repositories and retain Tracy’s existing policy. Remove old catalog references from the public README examples where appropriate. Tests can still use removed projects as synthetic fixtures.

The retirements apply to catalog records and their generated content. Package dependencies and historical design documents can continue referencing those projects.

## Implementation sequence

### 1. Prepare and review the authoring data

1. Replace [categories.json](../data/categories.json) with exactly the six target categories. Choose six distinct, readable colors once the regions are visible together and set the proposed display order. Update the title and subtitle in [atlas.config.json](../data/atlas.config.json) to describe the curated catalog. Keep the layout algorithm version unless the algorithm itself changes.
2. Replace [repositories.json](../data/repositories.json) from the reviewed inventory. Compare canonical `owner/name` case-insensitively and use the case from GitHub in display fields and canonical URLs. Use stable IDs from lowercase slugs. If two repo names collide, include the owner in those IDs. Preserve `tracy`.
3. Give each entry a concise factual description and purpose, a primary category, and useful tags drawn from the decision log. Mark source-list entries as favorites. The separate own-plugin region is a source grouping. When setting ownership or fork metadata, verify actual fork status and retain the correct distinction between an original project and a fork in the owner’s namespace.
4. Start with **no carried-over relationships** in [relationships.json](../data/relationships.json). Add first-release relationships only when upstream documentation supports the connection. For example, an Unreal Protocol Buffers integration may reference `protocolbuffers/protobuf`. Keep that relationship separate from navigation routes. The existing map draws repository links within a region, so metadata alone does not create a line between regions.

### 2. Regenerate the layout and place navigation routers

The current Web router refers to `frameworks` and `tooling`. Both IDs disappear, so the migration must update [map-navigation.json](../data/map-navigation.json) in the same cutover. Its old coordinates were tuned for the starter layout.

1. Produce a provisional layout using a temporary data copy and empty navigation. The generator supports alternate data, baseline, and output paths, so the provisional run can stay outside the working files. Use the resulting cluster centers and radii to select router positions.
2. Keep the existing Web router style. Proposed routes for review are **Web → Web UI** and **Unreal Engine → Featured Plugins (Thirdparty) / Own Unreal Engine Plugins**. The second router is useful because the two Unreal collections belong together. Avoid adding filler destinations just to give a router a second line. Keep all navigation edges router-originated.
3. Check that the router’s visible envelope fits wholly between regions, destinations resolve, and route segments reach the region rim. Test mouse, touch, and keyboard focus. Where geometry makes a branch unreadable at overview, adjust router placement or leave that branch out of the first release.
4. Generate the final [layout baseline](../layout/baseline.json) with `npm run layout:refresh` once categories, repositories, relationships, and navigation are settled. Review the report for the expected 119 additions and 26 removals. Check that the large 41- and 40-repository regions remain separate and that white-hot center stars have an open area around them. Review label legibility at desktop and mobile overview and after focus.

### 3. Prepare the content snapshot

1. Prune [repository-content-policy.json](../data/repository-content-policy.json) to entries present in the new catalog, preserving Tracy’s approved cover and pinned content. Review new cover and inline README approvals separately using the [repository content workflow](./Repository_Content_Build.md).
2. Verify a clean build without a local repository snapshot. Catalog names, descriptions, regions, search, and canonical GitHub links should work on their own.
3. Run `npm run refresh:repositories` with `GITHUB_TOKEN` available when refreshing the full set. Reuse matching cached data on transient failures and check the coverage report before publishing enriched content. Leave API credentials and local cache files out of the commit.
4. Run `npm run cook:repositories` or the regular production build to generate the latest manifest and assets. Confirm that removed entries do not appear in the generated manifest, and that Tracy still opens its inline README and loads its social preview. New entries can show a verified GitHub README link until their inline content is reviewed.

### 4. Verify the cutover

| Area | Acceptance |
| --- | --- |
| Membership | Six intended regions, 120 distinct canonical repos by default, 119 additions, 26 removals, and Tracy moved to Programms without an ID change. |
| References | Every primary and secondary category ID exists. Every relationship references retained repos. Router destinations resolve to live regions or routers, with no overlapping visible envelopes. |
| Search and filters | Each new region can be filtered and focused. Find one repository from each region by repo name and owner/name. Removed starter repos do not appear in search or counts. |
| Repository links | A direct link such as `#repo/tracy` still opens. Test links to new entries. Removed IDs should follow the existing unknown-repository behavior and leave the map usable. |
| Desktop and mobile | At overview, six region labels are usable and the two large Unreal groups remain distinguishable. Zoom in, focus, hover, open a card, and return to overview. Test the vector router fallback and reduced motion. |
| Reproducibility | A second generation with the same authoring data matches the tracked baseline. The normal build stays offline-capable. The enriched build includes reviewed assets and no stale placeholders. |

Run these checks when implementing:

```sh
npm run validate:data
npm run layout:refresh
npm run generate:atlas
npm run test:unit -- --run
npm run build -- --base=/RepoAtlas/
git diff --check
```

Update tests tied to the published starter catalog or the old Web router coordinates. Keep fixed fixtures where they test layout, selection, or Markdown behavior independently of live catalog data. Smoke-test the production build locally under `/RepoAtlas/` before any Pages release. Capture screenshots of desktop overview, a focused Unreal region, and a narrow viewport.

## Commit boundaries

- **Catalog cutover.** Keep categories, repositories, relationships, navigation, pruned content policy, regenerated baseline, and affected published-catalog assertions together so each commit builds. Include the public-facing catalog title and examples in this change.
- **New content approvals.** Commit new cover and inline README approvals separately once reviewed. Generated enrichment assets and local snapshots stay out of Git.
- **Follow-up layout tuning.** If the 120-repository catalog exposes a renderer or layout limitation, capture it in a separate change with its own acceptance check. Add or split regions later only after the catalog placement decision is recorded.
