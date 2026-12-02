# RepoAtlas repository reading and map labels

Design proposal for DEV-2 · 2026-12-01

The map is where visitors discover repositories. Opening a star shows a **repository profile** with the GitHub owner and repository name, the canonical GitHub URL actions, the short GitHub description, and topic badges. A custom social banner gives the profile its visual identity. A README preview and full reader follow that metadata when available. The profile also works on its own when a README is absent.

[Open the interactive mockup](./repoatlas-reading-mockup.html). Click the Testing and code quality region, move near a star, then open Playwright. Vite shows the coverless layout. ESLint demonstrates a profile with no README in this fixture. The sample README is long enough to scroll. The Playwright banner is the repository's actual custom social image, loaded from its GitHub CDN URL in the mockup. The Playwright and Vite description and topic samples come from public repository metadata. [Playwright metadata](https://api.github.com/repos/microsoft/playwright) · [Vite metadata](https://api.github.com/repos/vitejs/vite)

## What “anti vibe-code” means here

| Reference | What RepoAtlas takes from it |
|---|---|
| An explicit design brief counters the tendency to repeat common visual defaults. [Anthropic's frontend design article](https://claude.com/resources/articles/improving-frontend-design-through-skills) | Review at rest, on mobile, and with sparse content. One reading surface, one type family, one rule weight. Judge the design on a coverless repository too. |
| NASA's Eyes uses a spatial view as the central experience. [NASA JPL's Eyes reference](https://www.jpl.nasa.gov/apps/) | Keep the sky visible around the document. The map contributes movement and color. The document contributes readable text and actual project imagery. |
| MapLibre tries alternative placements in priority order to keep labels legible. [MapLibre symbol placement](https://maplibre.org/maplibre-style-spec/layers/#text-variable-anchor) | A repository name belongs to its star. Keep the same anchor whenever it fits, resolve collisions predictably, and let density rise as the viewer zooms. |
| GitHub publishes a short repository description and has a README for fuller documentation. [Repository metadata](https://docs.github.com/en/rest/repos/repos#get-a-repository) · [GitHub README guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes) | Put the short GitHub description in the profile. Give the README its own area and reading controls below it. |

### Visual direction

Keep the left-aligned editorial layout in dark colors. Use #171A1F for the card, #101318 for the README, #ECEDF0 for primary ink, #ACB3BC for secondary text, #3A404A for rules and #ADCBF7 for links and focus. Set the card's color scheme to dark so native form controls and scrollbars fit. Use #1C222B behind code and inline literals, thin rules for table headers and rows, and legible syntax colors if highlighting is enabled. Keep the panel square and flat. Set the repo name at 32–34 px desktop and 26–28 px mobile, owner around 13 px, topic badges around 12 px and prose at 15–16 px with a 1.55 line height. Keep README styling scoped so upstream markup cannot change the background or restyle the rest of the site.

The recognizable gesture is a repository name becoming readable next to its star, then carrying through as the title of the document. Replace the flying halo with a 130 ms opacity transition and 4 px of travel. On mobile a 150 ms, 8 px dock entry is enough. Close returns to the same map position and star without a camera move. Reduced motion uses immediate visibility changes.

## Mockups

### Desktop · repository with a social preview

![Desktop repository mockup with a Playwright cover and compact header actions](./mockups/repository-reading/desktop.png)

The close strip stays at the top. Below it, the card starts with the social banner followed by the owner, title and adjacent GitHub mark, short description, and topic badges. The README preview starts at the next rule. Preserve the whole banner with object-fit: contain, a known aspect ratio, and a height cap. Use a dark matte when a source has unusual proportions and preserve the original artwork colors. When there is no verified custom preview or loading fails, collapse the banner slot. Use meaningful alt text when the banner adds information beyond the visible title.

### Mobile · coverless repository

![Mobile coverless repository mockup with README preview](./mockups/repository-reading/mobile.png)

Use a bottom-aligned native dialog with a single vertical content scroller and safe-area padding. Width fills the viewport. The sheet fits within the available dynamic viewport. Keep the same metadata order with and without a cover, wrap the topic badges, and cap the banner height independently of width. The plain × has a 44 px hit area and name “Close repository details”. It stays in reach when reading.

### Map · names emerge near the cursor and within a region

![Map label mockup showing repository names anchored to stars](./mockups/repository-reading/map.png)

**Overview → pointer near star → one name. Region zoom → several names. Activate star → repository → full README → back.**

### Dark README in the same card

![Dark desktop README with the owner, repository title, copy action, and GitHub link still visible](./mockups/repository-reading/reader.png)

![Mobile README after scrolling, with the repository header still visible](./mockups/repository-reading/mobile-reader.png)

**Read full README** expands the article below the existing profile and moves focus to the README heading. The banner, description and topic badges stay in the document and scroll naturally. The repository owner, name, copy action and GitHub link stick at the top of the scroll area. The separate close strip stays visible. **Back to summary** collapses the reader, restores the prior scroll offset and focuses **Read full README**. Escape does the same first, then closes the dialog on a second press.

Use one vertical scroller for banner, profile and README. Use min-block-size: 0 on the flex child and overflow-y: auto, with overscroll containment where supported. Reserve focus space under the sticky identity using its measured height. Wrap normal prose and let code blocks and tables scroll horizontally within their own bounds. Load the complete compiled README. Use the source-link fallback for source files beyond the cook limit, so an excerpt is never presented as the full document. [CSS overflow behavior](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/overflow)

## Repository interaction contract

| Element | Behavior |
|---|---|
| Close × | Unboxed icon with visible hover and focus states. Escape and a deliberate outside click also dismiss the details. Preserve the existing native dialog trap and route/history behavior. Restore focus to the actual launcher, including search or the accessible map target. |
| Repository title with a quiet copy glyph | A button inside the heading copies the canonical GitHub URL. The heading container remains the initial focus target. Tooltip and accessible description say “Copy GitHub link”. On success, show “Saved to clipboard” beside the heading for roughly 1.8 s and announce it in a polite live region. Reserve no permanent slot for the message. Keep focus on the title button. |
| GitHub mark beside title | Separate real link with an accessible name such as “Open microsoft/playwright on GitHub”. Open a new tab to preserve the map session. The title button and mark have separate hit areas and never nest. |
| Clipboard unavailable | Reuse the current fallback pattern. Reveal one preselected, read-only URL beneath the header with “Select and copy the link”. Tie pending clipboard results and the status timer to the current repository and dialog session. |
| Owner and short description | Show GitHub's owner login, which may belong to a person or organization, with the repository name. This is the owner, not a contributor list. Render the trimmed GitHub description as plain text above the topics. Fall back to the curated catalog description when GitHub has no description or the snapshot is missing. |
| Topics | Deduplicate GitHub topics case-insensitively and show up to five as quiet, non-interactive badges that wrap. Index all normalized topics alongside curated tags. Keep the curated tags and category model as distinct inputs. |
| README excerpt | Preserve the short GitHub description in its own slot. Preview one or two meaningful README blocks, roughly 450 characters. Skip banners, repeated project headings, badge-only/link-only paragraphs, and boilerplate navigation. If the excerpt repeats the description or there is no useful excerpt, omit the preview paragraph and keep the full README action. |
| Read full README | One text button after the profile or excerpt. Expands the reader within the same dark card and loads the compiled document lazily. Keep the URL actions usable while reading. For load failure or unsupported source, offer the verified README source link when available. A repository without a README keeps the complete profile. |
| Removed UI | Delete the large GitHub button, Focus in map, Share menu, Related repositories section and generic More details disclosure. Keep graph relationships as map data. Preserve existing inbound RepoAtlas links and copy the GitHub URL from the new title control. |

## GitHub enrichment at cook time

Today **npm run generate:atlas** reads the local catalog and writes **src/generated/atlas.json**. It runs before dev, build, and the unit tests. Leave that generator deterministic. Add an explicit, network-enabled **npm run refresh:repositories** to update a separate snapshot keyed by existing catalog ID and canonical repository slug. The production Pages workflow can call refresh before the normal build, with a last-good fallback. Local dev, regular builds and unit tests compile the existing snapshot offline. The browser requests only emitted static files, so the **/RepoAtlas/** base works on GitHub Pages with no API credential in its bundle. No Pages workflow currently exists in this checkout. Connect this step when publish automation is added. [How GitHub Pages serves static output](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)

| Field | Proposed source and handling |
|---|---|
| Profile metadata | Verify the public repo and capture its canonical owner login, name, HTML URL, nullable description, topics, default branch and GitHub repository ID from the REST repository response. Use that canonical HTTPS URL for both copy and GitHub visit. Keep the catalog ID stable for atlas links and validate redirects/identity changes before applying a refresh. Resolve the default ref to a commit for reproducible README contents and relative links. [Get a repository](https://docs.github.com/en/rest/repos/repos#get-a-repository) |
| README | Request GitHub's selected README at the resolved commit. Preserve path, source URL, commit, media type and content digest. Use conditional requests where supported. Treat a README 404 on an independently verified public repository as no content. [REST README endpoint](https://docs.github.com/en/rest/repos/contents#get-a-repository-readme) |
| Social preview | Probe GraphQL's **usesCustomOpenGraphImage** and **openGraphImageUrl** with CI credentials verified against the curated public repos. Materialize only a verified custom image where reuse is permitted. If unavailable, offline or inaccessible, retain a last-good asset or omit the cover. Skip GitHub’s generated avatar card. Use an allowlisted GitHub image origin, bounded downloads, a static PNG/JPEG/WebP derivative and recorded source provenance. [Repository GraphQL fields](https://docs.github.com/en/graphql/reference/repos#repository) · [GitHub social previews](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview) |

Use conservative concurrency, request timeouts, conditional caching, and bounded backoff honoring Retry-After or rate-limit resets. Distinguish authoritative absence from timeouts, denied access, and rate limiting. Refresh atomically, retaining individual last-good values on transient failures. A catalog-only build works when the snapshot is absent. Treat a repo rename or catalog URL change as a new snapshot identity and discard its old media association. Publish public content only. Confirm document and artwork reuse terms, record provenance and notices, and provide source links where inline display is unavailable. Feed the deploy step a validated snapshot and scope eligibility approval to the repository and asset policy. [GitHub rate-limit guidance](https://docs.github.com/en/rest/using-the-rest-api/troubleshooting-the-rest-api)

### README rendering

1. Use a build-time GFM pipeline with remark-parse, remark-gfm and remark-rehype. Keep parsed blocks for excerpt selection. Support headings, fenced code, tables, task lists, strikethrough, links, lists and images with usable theme defaults. Match GitHub's heading anchors with fixture coverage for duplicate headings, punctuation and non-ASCII text. Namespace ids within the reader and update same-document links without overwriting the atlas route's URL hash. [GFM specification](https://github.github.com/gfm/) · [remark pipeline](https://github.com/remarkjs/remark-rehype)
2. Resolve relative links against the source README's parent directory at its pinned commit, including nested READMEs such as .github/README.md. Handle repository-root paths, current-document fragments and encoded segments. Use GitHub blob links for source files and validated source assets for images. Sanitize after all transforms. Permit semantic markup and safe links. Remove scripts, frames, forms, inline styles, event handlers, and unsafe URL schemes. Prefer validated local raster assets, then use an alt-text/source-link fallback for unsupported media. [GitHub relative link behavior](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes#relative-links-and-image-paths-in-readme-files) · [rehype-sanitize](https://github.com/rehypejs/rehype-sanitize)
3. Add a conservative allowlist if essential GitHub README HTML is needed, such as a safe subset of details, summary and image markup. Test real repositories with embedded HTML. For unsupported formats such as AsciiDoc, unknown extensions, oversized documents, or content whose important sections cannot survive sanitization, surface **Read README on GitHub**. Start with proposed limits of 256 KiB source and 1 MiB per optional image. Report rejected files from the refresh job for review.
4. Put only small metadata and excerpt data in the initial atlas or a separate lightweight manifest. Emit full README and media as versioned, per-repo static assets. Resolve assets under the Vite base path, load at most one reader document on demand, and ignore stale results after close or navigation. The cold overview should fetch zero README bodies and zero cover images.

## Repository names on the map

Build on the camera and pointer layer in **src/atlas/mountAtlasScene.ts** and the one-node label/preview in **src/App.vue**. Categories already render in **src/atlas/cosmicRegions.ts**. Add one shared placement policy driven by the projected stars in CSS pixels. Use current visual star positions, including drift, if available. A small screen-space overlay pool with pointer-events disabled is suitable for the initial bounded label count. Keep the existing accessible node controls as the interaction surface.

| State | Candidates and starting values for tuning |
|---|---|
| Overview with fine pointer | Nearest visible star within 72 px can reveal its name after 80 ms. Keep it until 92 px, or switch once another star is at least 12 px closer. Keep this active at all zoom levels. Pointer leave clears it. |
| Entering a region | Use the camera viewport center entering a category boundary, or the user's explicit category focus, combined with zoom. Begin testing at 1.65× fitted overview scale, hide below 1.45×, and add an enter/exit margin near the region rim. Category focus should land above the reveal threshold when the region can be framed. In overlaps, prefer the existing focused region, then nearest region center, with a stable id tie-breaker. |
| Inside zoomed region | Allocate up to 10 desktop or 5 compact labels, including pointer/focus labels. Include only on-screen, filter-visible members. Nearby pointer/focused node first, then search target if on-screen, then members nearest viewport center. Try the prior anchor, right, left, below and above. Reject collisions with other labels, star hit areas, region title and corner UI. Hide extra labels when no safe slot remains. Keep owner names off routine labels except to resolve collisions in naming. |
| During map movement | Update positions with the camera. Re-run layout when the camera or candidate set changes, using cached text widths. Prefer existing anchors during pan and pinch. Animate enter at ~130 ms and exit at ~110 ms using opacity and at most 3 px of offset. Allocation includes one label per repo, so zoom reveal and pointer proximity can never duplicate a name. |
| Keyboard, touch and overlays | Focus reveals the equivalent single label. Touch gets zoomed region labels and keeps direct tap to open. Suppress the pointer label while dragging, while a modal/search overlay owns focus, and when the pointer leaves the map. Route/filter changes remove stale labels. For mobile maintain the shader-off default. Avoid duplicate visual labels when the existing exact-hover preview opens. |

Keep the text baseline tethered to the star and the type size fixed in screen pixels while zooming. Start at 13 px for ordinary names and 14 px for the active name with a small dark outline to hold contrast over bright sky. Stable keys and anchor hysteresis matter more than a staggered sequence. With reduced motion all label entrances and exits are immediate.

## Implementation sequence

| Commit | Scope | Review gate |
|---|---|---|
| 1 · Simplify dialog | Restyle RepositoryDetailsDialog.vue. Remove the action tray, relationship/disclosure UI and decorative halo. Reuse clipboard fallback, native focus, deep links and dialog sequencing. Start with the curated description. Remove origin plumbing only where the repository animation was its final consumer. | Match desktop and mobile layouts with catalog-only data. Test title copy, GitHub destination, denial, Escape, history, focus restoration and narrow reflow. |
| 2 · Compile repository documents | Add the refresh command, snapshot schema, content eligibility, safe GFM compiler, provenance and static asset output. Validate a coverless repository, a repository with cover and README, and an absent or unsupported README. | Offline build from fixtures, no API access in app startup, and deterministic output. Verify cached failures, canonical URLs, malformed source, duplicate headings, sanitization and Pages base paths. |
| 3 · Render the repository profile and reader | Add GitHub description, canonical identity and URL, topic badges, optional social banner, README excerpt and dark inline reader. Search additionally indexes upstream topics. | Verify both URL actions with the reader open, scroll to the end of a long README, return to the same summary position, and check no-cover and no-README states. Compare actual content to GitHub and test narrow code/table overflow. |
| 4 · Reveal map labels | Add candidate selection and collision placement, then reuse it for proximity, focus and region zoom reveals. | Test pan/zoom stability, filter invalidation, tie breaks, clipping, max labels and reduced motion. Check empty sky, tight clusters, region-edge jitter and touch pinch. |

### Acceptance checklist

- [ ] A verified custom social banner appears above the owner, repository name, copy action, GitHub link, short GitHub description and topic badges. Closing or scrolling the reader keeps the profile in the same dialog. Empty content slots collapse.
- [ ] Repository URLs, focus, map position, and browser Back/Forward behave correctly when opened from a star, search, or an inbound link. Clipboard denial has a visible fallback. Keyboard and 200% zoom checks pass.
- [ ] The full README is dark in both system light and dark modes. A long document scrolls inside the card with keyboard, wheel and touch. The pinned identity stays usable, the last content is reachable and wide code or tables stay within the card. Verify focus and scroll restoration after collapsing. Unsupported source formats use the README source link. The offline build and Pages preview load static data under the expected base.
- [ ] Names remain attached to stars, never overlap each other, and stay stable at zoom and pointer thresholds. Hover, touchscreen and keyboard inputs show the intended states.
- [ ] Compare at 1440 × 900 and 390 × 844. Check 320 px reflow, no-cover, no-README, high contrast, and reduced motion. Check a physical Android device after GitHub Pages deployment.

### Decisions for review

- Keep the repository card and full README dark. Preserve the banner's original colors and the profile's visual hierarchy.
- Title activation copies the GitHub URL. The adjacent GitHub icon is the sole visit action. RepoAtlas deep links continue to resolve, and copying the browser address still shares the atlas.
- Add custom covers only when verified and publishable. The catalog-only and README-only states can ship first if artwork eligibility takes longer.
- Review the mockup's label density and pointer radius with your own mouse. The numbers above are tuning defaults to confirm with the real map.
