# Repository content builds

The regular build reads the local catalog and any local repository snapshot and writes `dist/`. It works offline and produces a catalog-only map when no snapshot exists. The browser reads local assets and GitHub source links. Opening a profile with an approved source-hosted social preview also loads that image directly from the publisher's GitHub CDN URL.

## Refresh public repository content

Run an enriched build to fetch GitHub data and then build the static site. Set `GITHUB_TOKEN` in the shell for authenticated requests. Without a token, a cold build may need more than one GitHub quota window to refresh the full catalog. Rerun after the limit resets to fill missing entries while using the last-good cache.

```sh
npm run build:enriched -- --base /RepoAtlas/
```

To update the snapshot separately, run `npm run refresh:repositories`. Later dev and build commands cook it offline. During an existing dev session, run `npm run cook:repositories` to update the generated files. Transient request failures preserve the matching last-good values. A removed or renamed catalog URL loses its old assets. GitHub credentials stay in the refresh process.

## Approve upstream content

The refresh discovers a verified README source link for every public repository with a README. `data/repository-content-policy.json` lists upstream content approved for local rendering or linking by lower-case GitHub slug. To approve a README, record its supported SPDX license, exact Markdown paths, and required notice paths. The refresh checks GitHub's detected license, resolves the default branch to an immutable commit, checks which README GitHub selects there, and reads that README and its reviewed notices from GitHub's raw host only if the selected path is approved. The approved policy covers 22 repository READMEs with MIT, ISC, or Apache-2.0 terms. TypeScript and Playwright include their upstream license and notice files. Repositories with unapproved terms, README symlink pointers, missing files, or unsupported embeds keep verified GitHub source links. The reader keeps semantic HTML such as disclosures and tables. It loads PNG, JPEG, and WebP files from the same repository at the README commit, lazily and without sending the referring page. Decorative badges and branding can stay as links. The reader removes executable markup and uses the full GitHub source link when an essential image or embed cannot be shown.

When GitHub cannot identify a license, a reviewed README may use the optional `pinned` policy. Record the exact commit, README path, license notice path, and SHA-256 of that notice. The build rechecks the digest and publishes the pinned README with the notice. This policy stays on the reviewed commit until updated.

To approve a custom cover, record the exact `repository-images.githubusercontent.com` URL with the repository's numeric ID in the path, the raster file's SHA-256, the reuse permission or provenance, and optional descriptive alt text. Use `mode: "reference"` when the publisher supplies the image for link previews and the image should stay on its original host. The refresh checks the canonical public GitHub page for that exact social preview and verifies the image format and digest. The build publishes only the URL, as it does for the Playwright cover. The card requests the image without sending the referring page. For a licensed local copy, omit the mode. Authenticated refresh verifies the URL against GitHub's current custom social preview when mirroring. Both forms accept PNG, JPEG, or WebP up to 1 MiB. Keep snapshot and generated files out of Git.

The refreshed snapshot is `.cache/repository-content.json`. Offline compilation creates `src/generated/repository-content.json` and hashed files in `public/repository-content/`. Only the compact manifest is intended for the initial site bundle.
