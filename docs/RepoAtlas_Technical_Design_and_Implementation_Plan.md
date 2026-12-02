# RepoAtlas

## Technical design and implementation plan

**Document version:** 1.0\
**Date:** 2026-12-01\
**Status:** Proposed implementation specification — not an implemented or benchmarked application\
**Target:** Vue 3, TypeScript, Vite, PixiJS 8, pixi-viewport, D3-force, GitHub Pages\
**License:** MIT recommended for the application; third-party assets and dependencies retain their own licenses.\
**Working product name:** RepoAtlas

> A static, visually navigable knowledge base of GitHub repositories. Explore projects as a living map of connected categories, rather than a table of bookmarks.

---

## Table of contents

1. [Product definition](#1-product-definition)
2. [Requirements and scope](#2-requirements-and-scope)
3. [Experience and visual design](#3-experience-and-visual-design)
4. [Technology and architecture decisions](#4-technology-and-architecture-decisions)
5. [System architecture](#5-system-architecture)
6. [Repository structure](#6-repository-structure)
7. [Data model and validation](#7-data-model-and-validation)
8. [Deterministic spatial layout](#8-deterministic-spatial-layout)
9. [Rendering architecture](#9-rendering-architecture)
10. [Camera and coordinate systems](#10-camera-and-coordinate-systems)
11. [Semantic zoom and visual LOD](#11-semantic-zoom-and-visual-lod)
12. [Input and interaction](#12-input-and-interaction)
13. [Animation system](#13-animation-system)
14. [Vue interface and accessibility](#14-vue-interface-and-accessibility)
15. [Search, filtering and navigation](#15-search-filtering-and-navigation)
16. [Data maintenance and optional GitHub import](#16-data-maintenance-and-optional-github-import)
17. [Static build, deployment and offline operation](#17-static-build-deployment-and-offline-operation)
18. [Performance and observability](#18-performance-and-observability)
19. [Testing strategy](#19-testing-strategy)
20. [Implementation roadmap](#20-implementation-roadmap)
21. [Work packages and acceptance criteria](#21-work-packages-and-acceptance-criteria)
22. [Risks and engineering trade-offs](#22-risks-and-engineering-trade-offs)
23. [Release checklist and future extensions](#23-release-checklist-and-future-extensions)
24. [References](#24-references)

---

## 1. Product definition

### 1.1 Problem statement

Developers frequently maintain a mixture of personal projects, forks, starred repositories, useful libraries, experiments, reference implementations and articles implemented as source repositories. GitHub's built-in views are useful for managing these items, but they do not form a curated knowledge map organized around what the repositories actually do.

A developer might remember that a repository provides an efficient physics engine, native web rendering in Unreal Engine, an animation system or an ECS implementation, without remembering its exact owner or repository name. A traditional list still expects the developer to remember the right search terms. RepoAtlas should make both spatial exploration and intent-based search effective ways of rediscovering a repository.

### 1.2 Product goals

- Provide one central, shareable map of curated GitHub repositories.
- Represent owned projects, forks and starred repositories with distinct visual identities.
- Group repositories by domain, technology and purpose, and connect related projects explicitly.
- Support intuitive camera panning, smooth cursor-anchored zoom, focus transitions and reset-to-overview.
- Provide progressively richer information as the visitor zooms in or approaches a repository.
- Enable a quick preview on hover, a detailed dialog on left click, and immediate repository navigation on right click.
- Make it easy to find projects by what they do, not only their exact repository names.
- Run as a static read-only application, with all catalog data and visual assets shipped in the deployment.
- Be reusable by other developers by replacing data files and configuration, without rewriting the renderer.

### 1.3 Product philosophy

The primary interface is a **spatial map**, not an administrative dashboard. Think of a game skill tree, an interactive atlas and a personal knowledge graph combined. The world should feel alive without becoming a distracting simulation. Repository positions should remain familiar between visits; the application should not force visitors to relearn the map on every launch.

The graph exists to reveal useful associations, not to maximize the number of visible connections. A repository with few relationships remains useful and must be searchable.

**Example use case:** a colleague asks, "Do you have a lightweight JavaScript runtime that could work in Unreal?" The user searches for `javascript runtime unreal`, selects the matching repository, sees its purpose and related libraries, and copies or opens its GitHub URL. The exact repo name was not required.

### 1.4 Delivery assumptions

| Assumption | Consequence |
| --- | --- |
| One curated public catalog, maintained by its owner | No authentication or editing in the browser |
| Roughly 100–1,000 repos initially, with growth beyond that possible | Retained-mode GPU renderer, precomputed layout and visibility budgets |
| Mostly desktop development audience | Mouse-first experience with keyboard and touch parity |
| A single GitHub Pages project site | Relative/base-aware asset URLs and hash navigation |
| No external runtime data dependencies | All icons, fonts, metadata, layout and search data are local |
| Public repository descriptions, notes and URLs only | No secrets or private metadata in static artifacts |
| Aesthetic preference not fully specified | Proposed dark technical atlas theme, configurable rather than hardcoded |

These are engineering defaults, not user-provided capacity estimates or measured limits. They should be revisited after the first real dataset and profiling session.

---

## 2. Requirements and scope

### 2.1 Functional requirements

| ID | Priority | Requirement |
| --- | --- | --- |
| F01 | P0 | Load a validated, versioned local catalog and spatial layout. |
| F02 | P0 | Display categories, repository nodes and meaningful edges. |
| F03 | P0 | Pan, zoom around the cursor, fit the graph and reset camera. |
| F04 | P0 | Search by name, owner, aliases, description, tags, category and curated purpose. |
| F05 | P0 | Show a hover preview and a detailed repository dialog. |
| F06 | P0 | Open a repository using a node right-click or explicit accessible link. |
| F07 | P0 | Filter by category, ownership/type, tags and archived status. |
| F08 | P0 | Distinguish a click, drag, pinch, right-click and keyboard selection. |
| F09 | P0 | Work on GitHub Pages project paths without a backend. |
| F10 | P0 | Present a usable alternative if GPU rendering fails or is disabled. |
| F11 | P0 | Support keyboard search, selection, dialog dismissal and direct external links. |
| F12 | P0 | Provide stable repository deep links and clear invalid-link behavior. |
| F13 | P1 | Animated semantic zoom, focus isolation and node-to-dialog transitions. |
| F14 | P1 | Minimap and smooth reset/focus navigation. |
| F15 | P1 | Local fuzzy search with multi-term intent matching and useful snippets. |
| F16 | P1 | Reduced-motion settings, touch gestures and responsive layouts. |
| F17 | P1 | Generate stable layout at build time with incremental position preservation. |
| F18 | P2 | Optional GitHub import script for public owned, forked and starred repositories. |
| F19 | P2 | Offline reload after successful initial installation via service worker. |
| F20 | P2 | Optional alternate themes, layout modes and shareable filters. |

P0 is required for a useful functional MVP; P1 defines the intended polished public release; P2 is optional. Basic reduced-motion behavior and touch-safe explicit links are required from P0 even if enhanced gestures arrive later.

### 2.2 Non-functional requirements

- **Read-only runtime:** browsing cannot mutate the canonical catalog or layout. Local preferences may be stored in `localStorage`; that does not make the catalog editable.
- **No external runtime requests:** after loading the deployed static assets, browsing/searching/focusing works without GitHub API calls, analytics, external fonts, CDNs, remote icons or repository images. External links are deliberate user navigation.
- **Determinism:** for identical inputs, layout configuration, algorithm version, dependency lockfile and execution environment, the build should generate equivalent coordinates; round coordinates before hashing/writing output. Cross-engine floating-point bit identity is not assumed.
- **Responsiveness:** scale the rendering workload with the number of visible nodes and edges, not merely the total catalog size.
- **Accessibility:** essential functionality is available through actual DOM controls, not only pointer interaction on a canvas.
- **Security:** validate the dataset; render untrusted metadata as text; use safe URL schemes and no arbitrary HTML or executable repository content.
- **Maintainability:** separate domain data, layout, rendering, application state and UI. Avoid introducing a framework for every system.

### 2.3 What is deliberately out of scope

User accounts, database, authentication, browser-based editing, collaborative graph authoring, real-time repository metrics, live GitHub synchronization, AI embeddings or LLM search, server-side rendering, live force simulation during ordinary browsing, actual Git operations, and a 3D world are not required. Repository READMEs should not be fetched/rendered remotely in the initial release. No external service is necessary.

### 2.4 Definition of success

A visitor can locate an unfamiliar repository by entering a functional phrase, inspect why it belongs in the atlas, discover related projects, copy its URL or navigate to GitHub in seconds. The atlas is attractive enough to share publicly, and adding a curated repository requires only a data edit and a rebuild.

---

## 3. Experience and visual design

### 3.1 Screen composition

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ RepoAtlas   420 repositories / 12 categories      Search... [Ctrl+K]  [?] │
├─────────────────┬────────────────────────────────────────────────────────┤
│ Categories      │                    WORLD CANVAS                       │
│ All             │                                                       │
│ Unreal Engine   │       ●────○                                          │
│ AI & ML         │       │    │            ◇────○                         │
│ Graphics        │  UNREAL ENGINE          GRAPHICS                       │
│ Physics         │       │    ╲                  ╲                        │
│ Web & UI        │       ●─────●───────────────●                          │
│ Networking      │                                                       │
│ ...             │                           ┌───────────────────────┐   │
│                 │                           │ Repository preview    │   │
│ Type filters    │                           │ Purpose / language    │   │
│ Owned / Fork    │                           │ Related: 3            │   │
│ Starred         │                           └───────────────────────┘   │
│                 │                                                       │
│                 │   [+] [-] [Fit] [Reset]                   [Minimap]   │
└─────────────────┴────────────────────────────────────────────────────────┘
```

All panels are Vue DOM overlays; the world is a single canvas. The desktop sidebar can collapse. On phones, filters become a drawer and repository details a full-height sheet or dialog. Do not rely on the hover card for essential information.

### 3.2 Visual language

- Base background: deep graphite/navy; use subdued grid or sparse procedural dots.
- Categories: softly colored regions or halos, category titles, counts and optional hub icons. Distinguish them through text and shape as well as color.
- Nodes: circles for owned repositories, diamonds for forks, outlined circles for starred-only entries. A repository can be both owned/forked and starred; the primary shape follows ownership provenance, with a separate star indicator.
- Featured items: accent ring or badge, not an arbitrarily enormous node. Archived items: muted treatment plus a readable label.
- Edges: thin curved or straight connections in the resting state. Highlight only selected neighborhoods or a limited number of high-value links.
- Hover: immediate highlight, slight expansion, anchored floating preview. A small visual connector may tie the card to its node.
- Search: matching nodes are emphasized, other nodes dimmed; do not rearrange layout by default.
- Typography: system font initially. If a custom font or bitmap atlas is used, package it locally, verify its license and include fallback glyph behavior.

### 3.3 Interaction storyboard

1. **Enter:** overview camera fits all nonempty categories; titles appear; optional short staggered reveal. A search box is immediately usable, even if decorative transitions are still running.
2. **Explore:** zoom near a category; cluster aggregate representation gives way to individual repository glyphs and names.
3. **Approach:** pointer nears a repository; subtle halo and magnetic emphasis signal interactivity. Actual hit testing remains based on stable geometry.
4. **Inspect:** after a short hover delay, a floating preview appears near the node. Moving between the node and its card keeps the card alive.
5. **Select:** left click opens a repository dialog. It may animate from the preview's rectangle or node's projected bounds. Background exploration is disabled while modal is open.
6. **Open:** right click on a node opens its GitHub URL directly in a new tab; left click on an explicit link does the same. Right-click on empty canvas retains normal browser behavior unless there is a good reason to override it.
7. **Discover:** from the dialog, select a related repository or category; close/transition the dialog and focus the target.
8. **Reset:** one control restores the canonical initial camera; separate controls clear search and filters. A full reset may explicitly combine both.

### 3.4 Suggested motion defaults

| Behavior | Initial tuning |
| --- | --- |
| Hover activation | 100 ms delay; immediate highlight |
| Hover dismissal | 150 ms grace period |
| Hover node scale | 1.00 to 1.12–1.18 |
| Preview entry | 160–220 ms, opacity and short translation |
| Modal entry | 220–300 ms, bounded transform and opacity |
| Camera focus | 450–750 ms depending on travel |
| LOD crossfade | 120–200 ms |
| Parallax | max ±8 CSS px per axis; disabled on touch/reduced motion |
| Motion timing | Frame-rate independent; no unbounded springs or per-node timers |

These values are starting points for interaction testing, not mandatory constants. Keep all tuning centralized and accessible via a debug panel in development.

---

## 4. Technology and architecture decisions

### 4.1 Chosen stack

| Layer | Technology | Rationale |
| --- | --- | --- |
| Application shell | Vue 3 + Composition API | Components, reactivity, dialogs, command palette, accessibility |
| Language | TypeScript, strict mode | Shared contracts across scripts, engine and UI |
| Build tool | Vite | Static asset bundling and GitHub Pages-friendly builds |
| World rendering | PixiJS 8, WebGL-first | Retained scene graph, GPU drawing, sprites and custom effects |
| Camera | pixi-viewport, Pixi 8-compatible release | Pan, wheel, pinch, inertia and camera operations |
| Layout | d3-force, build-time only | Deterministic force-directed placement; collision adjustment |
| Spatial index | d3-quadtree or simple uniform grid | Bounds queries and optional proximity lookup |
| Validation | Zod or equivalent schema validator | Validate authoring and generated data at trust boundaries |
| Search | Fuse.js plus normalized token index | Local fuzzy ranking and multi-term intent matching |
| State | Vue refs/composables; Pinia optional | Small, predictable state boundary; avoid reactive renderer objects |
| UI animation | CSS transitions + Web Animations API; optional GSAP | Lightweight transitions initially; unified motion timing |
| Test | Vitest + Vue Test Utils + Playwright | Pure logic, components and browser behavior |
| Deployment | GitHub Actions + GitHub Pages | Reproducible, static output |

Pin actual dependency versions and commit the lockfile. Do not assume compatibility from a package's name alone. Confirm PixiJS/pixi-viewport peer requirements before starting; use a maintained Node LTS supported by the selected Vite version and pin it in `.nvmrc` or equivalent. Keep WebGPU optional; it is unnecessary to deliver this project.

### 4.2 Alternatives considered

| Approach | Advantages | Why not primary |
| --- | --- | --- |
| Vue Flow (DOM/SVG) | Excellent Vue-native custom nodes, straightforward graph UI | Less direct control over GPU effects and game-like world; better if rich cards dominate every zoom level |
| Sigma.js | WebGL graph renderer optimized for large networks | Opinionated graph rendering; custom node-to-card morphing and world effects require more integration |
| D3 + SVG | Excellent data-driven rendering and flexibility | DOM overhead with large node/edge counts; D3 is still chosen for layout |
| Canvas 2D custom engine | Small dependency footprint, total control | Manual scene graph, text/culling/event handling, less GPU-oriented extensibility |
| Three.js | 3D camera and shader flexibility | 3D adds occlusion, complexity and navigation cost with little search benefit |

For this particular game-like 2D design, PixiJS is the preferred initial implementation. Vue Flow is the fallback architectural choice if the catalog turns out to be small and the UI prioritizes full HTML cards at all zoom levels. Avoid mixing multiple independent graph renderers in the same application.

### 4.3 Critical decisions

**ADR-001 — Split world rendering and UI.** PixiJS owns node and edge visuals; Vue owns accessible search, overlays and dialogs. No Vue component per graph node. A single reusable Vue hover card and a single dialog serve the entire atlas.

**ADR-002 — Static stable layout.** D3 runs before deployment. Browsers consume coordinates and never run an always-active force simulation. Introduce build-time incremental layout to preserve users' spatial memory.

**ADR-003 — Single camera authority.** Use pixi-viewport as the camera transform owner. Programmatic focus, wheel, pinch and drag must not independently write competing camera transforms. If built-in easing proves inadequate, replace a plugin or wrap it with a controlled camera tween rather than stacking a second camera engine.

**ADR-004 — Explicit semantic relationships.** Keep category membership separate from dependencies, alternatives, integrations and fork lineage. Never fabricate dependency edges from shared tags. Similarity suggestions are labeled as such if introduced.

**ADR-005 — Search is core functionality.** Fuzzy name matching alone does not meet the use case. Curated purpose, aliases, keywords and multi-term search are needed.

**ADR-006 — Static public data.** The deployed bundle contains no GitHub credentials, private URLs intended to remain secret, or private repository metadata. Any optional synchronization is a separate maintenance operation.

**ADR-007 — Progressive enhancement.** DOM controls remain usable if WebGL is unavailable. GPU rendering is an enhanced discovery mode, not the only way to access the catalog.

---

## 5. System architecture

### 5.1 High-level design

```mermaid
flowchart TD
    A[Curated source JSON] --> V[Validate and normalize]
    O[Optional public GitHub import] --> A
    V --> L[Deterministic layout generator]
    V --> S[Search document builder]
    L --> B[Generated catalog and layout]
    S --> B
    B --> F[Vite production build]
    F --> P[GitHub Pages static files]
    P --> R[Runtime catalog loader]
    R --> D[Immutable catalog and indices]
    D --> E[Atlas engine]
    D --> U[Vue UI and search]
    U -->|Commands| E
    E -->|Discrete events and projected anchors| U
    E --> C[PixiJS canvas]
    U --> H[DOM overlay and accessible list]
```

### 5.2 Runtime components and responsibilities

| Module | Responsibility | Must not do |
| --- | --- | --- |
| `CatalogRepository` | Parse validated static data, ID lookup, adjacency, category index | Render, fetch GitHub, mutate source data |
| `SearchService` | Normalize queries, rank candidates, provide result IDs | Control camera directly |
| `FilterService` | Evaluate deterministic visibility predicates | Change graph coordinates |
| `AtlasEngine` | Own lifecycle and connect rendering subsystems | Render Vue components or mutate application filters |
| `CameraController` | Viewport transform, fit, focus, cancellation | Own selection or dialogs |
| `InputController` | Pointer classification, hit selection, hover intention | Trigger duplicate navigation paths |
| `LayoutIndex` | Immutable world positions, bounds, spatial queries | Recompute force layout every frame |
| `NodeRenderer` | Glyphs, labels, compact cards, local states | Store canonical repository metadata redundantly |
| `EdgeRenderer` | Edge geometry, visibility, highlight overlay | Rebuild entire graph on every pointer event |
| `ClusterRenderer` | Category halos and aggregate glyphs | Duplicate semantic membership in data |
| `LODController` | Representation tier and budgets | Run independent competing animation loops |
| `AnimationSystem` | Shared time, interpolators, dirty-state tracking | Create uncontrolled timers per element |
| `OverlayAnchorService` | Project world anchor into DOM CSS pixels | Own modal interaction state |
| Vue app/store | Search/filter/selection state, dialog, routing, preferences | Proxy Pixi objects or update world transforms per frame |

### 5.3 Domain and render state ownership

```ts
export type RepoId = string;
export type CategoryId = string;

export interface AtlasUIState {
  query: string;
  activeCategories: CategoryId[];
  activeTypes: Array<'owned' | 'fork' | 'starred'>;
  activeTags: string[];
  showArchived: boolean;
  hoveredRepoId: RepoId | null;
  selectedRepoId: RepoId | null;
  reducedMotion: boolean;
  viewMode: 'atlas' | 'list';
}
```

The Vue state contains identifiers and durable UI state, not hundreds of reactive X/Y coordinates. High-frequency fields (camera transform, velocities, tween progress, sprite alpha, hit caches, dirty flags) are ordinary TypeScript objects in the engine. Store the engine in a `shallowRef` or `markRaw`, dispose it explicitly on component unmount, and treat generated catalog objects as immutable.

### 5.4 Public engine interface

The following contracts are proposed application interfaces, not third-party API signatures:

```ts
interface Vec2 { x: number; y: number }
interface Bounds { minX: number; minY: number; maxX: number; maxY: number }

interface CameraSnapshot {
  center: Vec2; zoom: number; viewportWidth: number; viewportHeight: number;
}

interface VisibilityState {
  matchedRepoIds: ReadonlySet<RepoId>;
  mode: 'dim' | 'hide';
}

type AtlasEvent =
  | { type: 'hover'; repoId: RepoId | null }
  | { type: 'select'; repoId: RepoId }
  | { type: 'category-select'; categoryId: CategoryId }
  | { type: 'camera-settled'; camera: CameraSnapshot }
  | { type: 'renderer-error'; message: string };

interface AtlasEngine {
  mount(host: HTMLElement): Promise<void>;
  setVisibility(state: VisibilityState): void;
  setSelected(id: RepoId | null): void;
  setReducedMotion(enabled: boolean): void;
  setInputEnabled(enabled: boolean): void;
  focusRepo(id: RepoId): Promise<void>; // define cancellation as rejection or result consistently
  focusCategory(id: CategoryId): Promise<void>;
  fitAll(options?: { animate?: boolean }): Promise<void>;
  cancelNavigation(): void;
  zoomBy(factor: number): void;
  getCamera(): CameraSnapshot;
  getRepoScreenAnchor(id: RepoId): Vec2 | null;
  subscribe(listener: (event: AtlasEvent) => void): () => void;
  destroy(): void;
}
```

Right-click navigation must execute synchronously within its originating browser gesture (a delayed application event can be blocked as a popup). Inject an `openRepository(id)` callback from the shell into the input adapter, validate the URL there, and keep it outside ordinary asynchronous event dispatch. The rest of the interaction events can be dispatched synchronously or batched as appropriate.

### 5.5 Lifecycle and failure handling

1. Vue shell mounts, loads static data, builds lookup maps and enables search/list mode.
2. GPU engine initializes asynchronously inside its canvas host; reserve space beforehand so layout does not jump.
3. Initialize viewport, layers, layout index, input listeners, ticker and first camera fit.
4. Handle pending deep link after initial fit; do not race a user-started navigation.
5. On resize, update renderer/viewport dimensions, visible region and overlay anchors. Preserve the active camera center unless still in initial-fit mode.
6. On hidden document, suspend nonessential animation. On return, cap delta time and re-render.
7. On initialization failure or context/device loss that cannot be recovered, switch to accessible list mode, preserving filters and selection. Provide an explicit retry. A renderer reinitialization may reconstruct all visual objects from immutable catalog data.
8. On unmount, cancel pending tasks/tweens; disconnect observers, remove DOM/Pixi listeners, stop ticker, dispose owned graphics/textures and remove the canvas. Do not destroy shared textures accidentally. Guard async init with a generation token and dispose late-created resources.

---

## 6. Repository structure

```text
RepoAtlas/
├── .github/workflows/
│   ├── ci.yml
│   ├── deploy.yml
│   └── sync-catalog.yml               # optional, PR-based import
├── data/
│   ├── atlas.config.json
│   ├── categories.json
│   ├── repositories.json
│   ├── relationships.json
│   └── layout-overrides.json          # explicit pins; optional
├── layout/
│   └── baseline.json                  # versioned stable placement baseline
├── scripts/
│   ├── validate-catalog.ts
│   ├── generate-atlas.ts
│   ├── import-github.ts               # optional
│   ├── generate-fixture.ts
│   └── verify-dist.ts
├── src/
│   ├── app/
│   │   ├── App.vue
│   │   ├── atlas-state.ts
│   │   └── navigation.ts
│   ├── domain/
│   │   ├── types.ts
│   │   ├── schema.ts
│   │   ├── catalog.ts
│   │   ├── relationships.ts
│   │   ├── filters.ts
│   │   └── search.ts
│   ├── layout/                        # pure build-time algorithms
│   │   ├── layout-types.ts
│   │   ├── cluster-placement.ts
│   │   ├── force-layout.ts
│   │   └── validate-layout.ts
│   ├── engine/
│   │   ├── AtlasEngine.ts
│   │   ├── CameraController.ts
│   │   ├── InputController.ts
│   │   ├── LayoutIndex.ts
│   │   ├── LODController.ts
│   │   ├── AnimationSystem.ts
│   │   ├── OverlayAnchorService.ts
│   │   ├── render/
│   │   │   ├── BackgroundLayer.ts
│   │   │   ├── ClusterLayer.ts
│   │   │   ├── EdgeLayer.ts
│   │   │   ├── NodeLayer.ts
│   │   │   ├── HighlightLayer.ts
│   │   │   └── NodeVisual.ts
│   │   └── math/
│   │       ├── coordinates.ts
│   │       └── easing.ts
│   ├── components/
│   │   ├── AtlasCanvas.vue
│   │   ├── AtlasToolbar.vue
│   │   ├── CategorySidebar.vue
│   │   ├── SearchPalette.vue
│   │   ├── SearchResults.vue
│   │   ├── RepositoryHoverCard.vue
│   │   ├── RepositoryDialog.vue
│   │   ├── RepositoryList.vue
│   │   ├── Minimap.vue
│   │   └── CameraControls.vue
│   ├── composables/
│   │   ├── useAtlas.ts
│   │   ├── useSearch.ts
│   │   └── useReducedMotion.ts
│   ├── generated/                     # build output; never edit manually
│   │   └── atlas.json
│   ├── assets/                        # bundled local textures/icons/fonts
│   ├── styles/
│   │   ├── tokens.css
│   │   └── app.css
│   └── main.ts
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── e2e/
│   └── fixtures/
├── docs/
│   ├── architecture.md
│   ├── catalog-authoring.md
│   └── adr/
├── public/
│   └── favicon.svg
├── index.html
├── vite.config.ts
├── tsconfig.json
├── package.json
├── package-lock.json
├── README.md
└── LICENSE
```

Keep `src/generated/` ignored by Git if the build generates it reproducibly. Commit authoring inputs and a canonical layout baseline; never have CI silently update the baseline during ordinary deployments. `npm run layout:refresh` explicitly updates the baseline for review. In small MVPs collapse layers into fewer files until they justify independent classes. The tree is a target architecture, not a requirement for empty abstractions.

## 7. Data model and validation

### 7.1 Authoring schema

Use stable opaque catalog IDs, not repository display names or owner/name paths as primary keys. GitHub repositories can be renamed, transferred or deleted; a curated ID should survive such changes. A numeric GitHub ID may be stored for synchronization, but is optional for manually authored entries. Normalize owner/name case for deduplication, preserving original casing for display.

```ts
export type RepositoryOrigin = 'owned' | 'fork' | 'external';
export type RelationType =
  | 'depends-on' | 'fork-of' | 'integrates-with'
  | 'alternative-to' | 'related-to' | 'example-of';

export interface Category {
  id: string;
  name: string;
  description?: string;
  color: string;                  // #RRGGBB, validated
  icon?: string;                  // local icon registry key
  order: number;
}

export interface Repository {
  id: string;
  githubId?: number;              // optional stable upstream identity
  owner: string;
  name: string;
  url: string;                    // HTTPS GitHub repository root
  description: string;
  purpose?: string;               // what problem does it solve?
  notes?: string;                 // curated plain text
  aliases: string[];
  tags: string[];
  primaryCategoryId: string;
  secondaryCategoryIds: string[];
  origin: RepositoryOrigin;
  starred: boolean;
  featured: boolean;
  archived: boolean;
  language?: string;
  license?: string;
  upstreamUrl?: string;
  stars?: number;                 // snapshot, not live
  metadataUpdatedAt?: string;     // ISO UTC timestamp, optional
}

export interface Relationship {
  id: string;
  source: string;
  target: string;
  type: RelationType;
  description?: string;
  weight?: number;                // 0..1 layout/highlight priority, default 0.5
}

export interface AtlasConfig {
  schemaVersion: 1;
  title: string;
  subtitle: string;
  owner?: string;
  theme: 'dark' | 'light';
  layout: {
    algorithmVersion: number;
    seed: number;
    nodeSpacing: number;
    clusterSpacing: number;
    ticks: number;
  };
}
```

Ownership and starring are independent: an owned repository may also be starred, and a fork may also be starred. Filters are derived as `owned = origin === 'owned'`, `fork = origin === 'fork'`, `starred = starred === true`. `external` means neither owned nor a personal fork; it may be a curated unstarred entry. Label it clearly in the UI and allow a separate `external` filter if necessary. Do not lose that information by treating starring as an exclusive repository type.

Directional relationships: `depends-on`, `fork-of`, `example-of` (source points to target). Symmetric relationships: `alternative-to`, `integrates-with`, `related-to`. Normalize symmetric endpoint order for deduplication. Maintain a direction-aware adjacency index for details and a direction-neutral neighborhood index for graph highlighting. Distinct relationship types may connect the same pair; collapse their visual base edge into one line with a relation count and show actual types in the dialog.

### 7.2 Complete example inputs

The examples below are illustrative and curated manually; they are not an audited export of the owner's GitHub account.

`data/categories.json`

```json
[
  { "id": "unreal", "name": "Unreal Engine", "color": "#60A5FA", "order": 10 },
  { "id": "web", "name": "Web & UI", "color": "#34D399", "order": 20 },
  { "id": "languages", "name": "Languages & Runtimes", "color": "#C084FC", "order": 30 }
]
```

`data/repositories.json`

```json
[
  {
    "id": "native-web-unreal",
    "owner": "ArtemIyX",
    "name": "NativeWebUnreal",
    "url": "https://github.com/ArtemIyX/NativeWebUnreal",
    "description": "Example of native web rendering in Unreal Engine.",
    "purpose": "Render HTML, CSS and JavaScript-based game UI without using a full Chromium browser.",
    "aliases": ["native web", "UE web UI"],
    "tags": ["unreal-engine", "c++", "html", "css", "ui"],
    "primaryCategoryId": "unreal",
    "secondaryCategoryIds": ["web"],
    "origin": "owned",
    "starred": false,
    "featured": true,
    "archived": false,
    "language": "C++"
  },
  {
    "id": "quickjs-unreal",
    "owner": "ArtemIyX",
    "name": "QuickJSUnreal",
    "url": "https://github.com/ArtemIyX/QuickJSUnreal",
    "description": "QuickJS integration for Unreal Engine.",
    "purpose": "Embed a lightweight JavaScript runtime in an Unreal application.",
    "aliases": ["embedded JS", "JavaScript VM"],
    "tags": ["javascript", "runtime", "unreal-engine", "c++"],
    "primaryCategoryId": "languages",
    "secondaryCategoryIds": ["unreal"],
    "origin": "owned",
    "starred": false,
    "featured": false,
    "archived": false
  }
]
```

`data/relationships.json`

```json
[
  {
    "id": "native-web-quickjs-dependency",
    "source": "native-web-unreal",
    "target": "quickjs-unreal",
    "type": "depends-on",
    "description": "Provides the embedded JavaScript runtime integration.",
    "weight": 0.9
  }
]
```

### 7.3 Validation rules and error handling

Run strict schema and cross-record checks in `npm run validate:data`. Return a nonzero exit code with file, record ID and field path on error. Do not silently drop bad repositories.

- IDs must be unique within their entity collections and match a documented URL-safe pattern, e.g. `[a-z0-9][a-z0-9-]*`.
- URLs must parse successfully with the browser/Node `URL` class, use HTTPS, host exactly `github.com`, contain no username/password, nonstandard port, query or fragment, and have exactly two nonempty owner/repo path segments (optionally strip a terminal slash). Reject encoded slashes, ambiguous segments and a repository path that does not match the record's owner/name after normalization. Reject `javascript:`, `data:`, protocol-relative URLs and lookalike domains. If non-GitHub links are needed later, add an explicit provider policy rather than relaxing this silently.
- Normalize and deduplicate tags/aliases (trim, Unicode normalize, case-insensitive comparison). Preserve their useful display strings and punctuation such as `C++` and `C#`.
- Exactly one existing primary category is required. Secondary categories must exist, be unique and exclude the primary.
- Relation source/target must exist; reject self-loops and duplicate normalized relation triples.
- Bound description/note/tag lengths and record counts to prevent accidentally enormous bundles. Suggested initial limits: description 500 chars, purpose 1,000, notes 4,000, tags 32 per repo; adapt deliberately.
- All optional numeric fields must be finite and in their documented ranges. All optional timestamps must be valid.
- Check that pins and baseline entries refer to valid IDs; report obsolete baseline entries as removable warnings, not fatal unless the entry is an explicit current pin.
- Warn about missing purpose, uncategorized imported repos, overly broad tags, no matching local icon, and absent metadata snapshot timestamps when metrics are present.
- Public-data audit: manually review notes, private repository metadata, token-like strings and URLs before deployment. An automated heuristic cannot guarantee that content is safe to publish.

### 7.4 Generated runtime bundle

Produce `src/generated/atlas.json` atomically, after all checks pass. Use a single versioned payload to prevent mismatches between independently cached catalog and layout files. The layout baseline comparison uses a separate layout-input fingerprint that excludes metadata-only edits; the overall catalog hash still changes for any meaningful published data edit. The initial implementation imports it statically into the bundle; split it into a hashed local asset if size warrants, while preserving a common version identifier.

```ts
interface LayoutNode { id: string; x: number; y: number; radius: number }
interface LayoutCluster {
  categoryId: string;
  center: { x: number; y: number };
  radius: number;
  bounds: Bounds;
}
interface GeneratedAtlas {
  schemaVersion: 1;
  catalogHash: string;
  layoutAlgorithmVersion: number;
  config: AtlasConfig;
  categories: Category[];
  repositories: Repository[];
  relationships: Relationship[];
  layout: {
    bounds: Bounds;
    nodes: LayoutNode[];
    clusters: LayoutCluster[];
  };
}
```

Hash canonicalized source records and layout-affecting settings; omit generation timestamps from reproducible hashes. Sort inputs by IDs with a locale-independent comparator; use integer or fixed-precision coordinates. A separate diagnostic report records build date, source counts, warnings, overlap count and baseline changes, without introducing nondeterminism into the runtime payload.

Construct `Map<RepoId, Repository>`, `Map<CategoryId, RepoId[]>` (primary and all-memberships variants), `Map<RepoId, Relationship[]>`, `Map<RepoId, LayoutNode>` and a spatial index once at startup. The canonical catalog remains immutable. No cyclic object graph in JSON. Validation ensures all positions and references are valid before the renderer reads them.

---

## 8. Deterministic spatial layout

### 8.1 Layout objectives

The best layout for retrieval is not a physically realistic graph; it is a consistent semantic map. The algorithm must preserve cluster membership, avoid overlapping resting glyphs, constrain cross-category edges, allow new repositories to be introduced without rearranging everything, and work for disconnected nodes or highly uneven category sizes.

A single global force simulation often leads to a tangled graph dominated by the largest category and high-degree nodes. Prefer a hierarchical, two-level layout.

### 8.2 Algorithm stages

**Stage A — Normalize inputs.** Sort categories by `order` then ID, repositories and edges by stable ID. Create temporary mutable simulation objects, never pass canonical data directly to D3 because simulation/link forces mutate their inputs. Assign each repository a primary cluster; secondary categories affect search and badges, not duplicate node positions.

**Stage B — Compute category size.** Estimate cluster radius from the number of primary members, reserved node spacing and packing factor. Start with `radius = max(minRadius, sqrt(count) * nodeSpacing * 0.8 + padding)`. Determine whether a large category needs subclusters or additional space. Omit empty clusters from the map, but preserve their definitions for the editor/configuration.

**Stage C — Place category centers.** Use explicit pins if provided, then existing baseline centers. For new categories, initialize at deterministic spiral/ring positions. Run a small category-level simulation with collision radius (cluster radius + inter-cluster gap), weak center attraction, and capped attraction between categories with explicit cross-category relations. Cross-category relation counts should be normalized or capped so that a large cluster does not dominate. Keep enough gap for category titles and potential focused cards.

**Stage D — Place nodes within each cluster.** Generate initial positions using prior local offsets or deterministic phyllotaxis. Run a local force simulation for each category, with pairwise repulsion, collision avoidance, local center attraction and internal relationship springs. Reserve a consistent base spacing. Cross-category edges affect category placement, not strong direct per-node pulls across the world.

**Stage E — Validate and resolve overlaps.** D3 collision force is soft, not a proof of non-overlap. Check actual node footprint intersections with a spatial index after the simulation. Apply deterministic local nudges, increase cluster size and retry with a bounded retry count, or fail with actionable diagnostics. Check category bounds/label overlap and separation. Pin conflicts must be reported, not silently moved.

**Stage F — Compose and serialize.** Add each category center to its local node offsets, compute actual bounds including margins and labels, shift final world origin to nonnegative coordinates for viewport convenience (and store normalization consistently), round coordinates, and generate the bundle. Include empty-dataset/single-node handling with a sensible minimum bounds size.

### 8.3 Illustrative local force solver

```ts
import {
  forceSimulation, forceManyBody, forceCollide,
  forceLink, forceX, forceY,
  type SimulationNodeDatum, type SimulationLinkDatum
} from 'd3-force';

interface SimNode extends SimulationNodeDatum {
  id: string;
  radius: number;
}
interface SimLink extends SimulationLinkDatum<SimNode> {
  strength: number;
}

function solveCluster(
  nodes: SimNode[], links: SimLink[],
  ticks: number, random: () => number
): SimNode[] {
  const sim = forceSimulation<SimNode>(nodes)
    .stop()
    .randomSource(random)
    .force('charge', forceManyBody<SimNode>().strength(-180))
    .force('collision', forceCollide<SimNode>(n => n.radius + 12)
      .strength(1).iterations(3))
    .force('centerX', forceX<SimNode>(0).strength(0.06))
    .force('centerY', forceY<SimNode>(0).strength(0.06))
    .force('link', forceLink<SimNode, SimLink>(links)
      .id(n => n.id)
      .distance(120)
      .strength(e => e.strength));
  sim.tick(ticks);
  return nodes;
}
```

`nodes` and `links` must be fresh working copies. Supply a deterministic seeded RNG and explicit initial coordinates. For reproducibility, fix simulation settings, dependency versions and the number of ticks; do not terminate on wall-clock time. This is a solver fragment: bounding constraints, baseline anchors, overlap verification and category packing must be implemented around it. Starting distances/strengths are tuning assumptions in world units, not tested optimal parameters.

### 8.4 Preserve spatial memory on updates

A fixed seed does not guarantee that adding one repository leaves the other positions unchanged. Store `layout/baseline.json` with algorithm version, stable category centers and per-node local offsets. Ordinary metadata-only changes reuse coordinates exactly; detect layout-affecting changes separately. For new nodes, search free slots in deterministic spiral order and solve a small local neighborhood. Existing nodes receive stronger positional anchor forces; explicit pins are fixed. If a category outgrows its footprint, expand it and adjust neighbors minimally. Keep the previous normalization translation whenever possible: reserve origin padding in the baseline so an insertion does not shift every world coordinate. If expansion requires a new origin, record that global translation separately from actual relative movement and adjust stored pins consistently. For structural changes that require a full reflow, provide an explicit `layout:refresh` command and a visual diff/report (median and maximum movement, number of moved categories/nodes).

Do not optimize solely for low displacement: prevent collisions and preserve readability first. Store the baseline after an accepted manual update; a normal build must not rewrite committed authoring files.

### 8.5 Card collision problem

A circle with a 10 px radius can expand into a 240 px card, creating overlapping cards if the graph's layout spacing only reserves the circle. Do **not** solve this by moving canonical node coordinates when hovering. That causes unstable edges and difficult hit testing.

For detailed LOD, reserve card-sized world bounds where the chosen zoom makes it feasible, use a measured label/card overlap budget, and show full detail only for the selected/hovered node and a limited number of prominent nodes when space is tight. The reusable DOM preview is screen-space, can be offset to avoid neighbors and does not change the layout. Use a compact renderer card for other nodes at high zoom. If a cluster is dense, prioritize fewer detailed cards and keep the remaining glyphs interactive.

### 8.6 Layout acceptance checks

- All finite coordinates; bounds contain every base node and cluster extent.
- One layout entry per repository, no duplicates or missing nodes.
- Same source/lockfile/environment yields identical rounded layout data.
- Identical layout inputs plus changed descriptions/notes do not move any nodes.
- No unintended overlap of configured base glyph footprints beyond a small numerical tolerance.
- Pinned nodes remain at their specified coordinates in the documented coordinate space.
- Edge endpoints resolve to existing nodes; disconnected nodes are valid.
- Works for 0, 1, 10, 100, 1,000 and stress-test repositories, including one extremely large category.

---

## 9. Rendering architecture

### 9.1 Scene graph

```text
Pixi Application.stage
├── ScreenBackground                  # fixed screen-space effects; no hit testing
└── Viewport                          # authoritative navigation transform
    └── WorldRoot                     # world positions; optional tiny cosmetic offset
        ├── ClusterLayer              # regions / titles / aggregate glyphs
        ├── BaseEdgeLayer             # persistent static geometry
        ├── NodeGlyphLayer            # batched sprites / simple vector glyphs
        ├── NodeLabelLayer            # visible labels; budgeted
        ├── CompactCardLayer          # high-LOD graphics; budgeted
        └── HighlightLayer            # hovered/selected edges, halo, particles
```

The DOM UI is a sibling of the canvas in the host element and is not part of Pixi's scene graph. Use CSS stacking contexts and explicitly define where events pass through. Noninteractive decorations have `pointer-events: none` or disabled Pixi hit testing; interactive DOM controls use normal events.

Prefer layer-based batching over hundreds of nested per-node graphics/text/filter subtrees. Each visual layer owns object pools if profiling shows churn. Do not add a render group for every node; consider one stable world group or layer groups only after measurement. Avoid filter-per-node glow; use a pre-rendered radial glow sprite tinted to category color.

### 9.2 Initial engine bootstrap

```ts
import { Application, Container } from 'pixi.js';
import { Viewport } from 'pixi-viewport';

export async function createWorld(host: HTMLElement, world: Bounds) {
  const app = new Application();
  const width = Math.max(1, host.clientWidth);
  const height = Math.max(1, host.clientHeight);
  await app.init({
    width, height,
    preference: 'webgl',
    backgroundColor: '#090e17',
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoStart: true,
    sharedTicker: false
  });
  host.appendChild(app.canvas);

  const viewport = new Viewport({
    screenWidth: app.screen.width,
    screenHeight: app.screen.height,
    worldWidth: Math.max(1, world.maxX - world.minX),
    worldHeight: Math.max(1, world.maxY - world.minY),
    events: app.renderer.events,
    ticker: app.ticker,
    threshold: 5,
    passiveWheel: false
  });

  app.stage.addChild(viewport);
  viewport.drag({ mouseButtons: 'left', wheel: false })
    .pinch()
    .wheel({ smooth: 6, trackpadPinch: true })
    .decelerate();

  const worldRoot = new Container();
  viewport.addChild(worldRoot);
  return { app, viewport, worldRoot };
}
```

This is illustrative initialization for PixiJS 8 and the current Pixi 8-compatible pixi-viewport API. Verify with the pinned versions and actual TypeScript compiler. Production must add failure cleanup, resize, event isolation, zoom constraints, lifecycle cancellation and host visibility checks. World bounds in this example are assumed normalized to start at zero. Avoid adding both Vite/Vue resize callbacks and Pixi's resize plugin as competing size owners; use one `ResizeObserver` for host measurement, call renderer resize and viewport resize together, and ignore transient zero-size measurements.

### 9.3 Node rendering and lifecycle

For each visible base glyph create/reuse sprites using a few shared generated or bundled textures: solid circle, outlined circle, diamond, halo, star marker. Tint per category and set position once at mount. Scale/alpha changes update properties without regenerating geometry. Draw labels in a separate layer so they batch efficiently. Use a local bitmap font atlas if profiling justifies it; ordinary Pixi Text objects are fine for a limited number of stable labels. Make Unicode fallback explicit if using a restricted atlas.

Proposed visual state per repository:

```ts
interface NodeVisualState {
  id: RepoId;
  visible: boolean;
  lod: 1 | 2 | 3;
  alpha: number;
  targetAlpha: number;
  scale: number;
  targetScale: number;
  highlighted: boolean;
}
```

Avoid creating one Vue component or watcher for each entry. Create a visual on demand when entering the expanded visible bounds; keep a modest pool or retain all simple sprites until real profiling suggests allocation overhead. For very large catalogs, a world-space spatial query determines the active set, while a lightweight label allocator selects candidates sorted by importance and screen position.

### 9.4 Edges

Generate base edges once from relation pairs. Compute endpoint anchors at glyph boundaries, not at arbitrary card centers. For curves use a deterministic control point based on the endpoint midpoint and a bounded perpendicular offset; handle coincident points. Render static base geometry in batches or chunked Graphics objects, only rebuilding affected batches after filter/topology changes. For filtered views, either rebuild visible base edge batches on filter change or use per-edge styling in a bounded renderer; never redraw the entire graph per animation frame.

Edge policy:

- At cluster LOD, aggregate cross-category relation counts into one edge per category pair, or hide them if visually noisy.
- At node LOD, show meaningful explicit links; category membership is implied by clustering, not one line from every node to its category.
- At rest, show a muted limited subset when the graph is dense. Preserve every relationship in repository details/search.
- On hover/select, use adjacency lookup to highlight incident edges; draw incoming/outgoing semantics where meaningful. Cap animated particles and high-degree neighborhood visuals; show exact counts in UI.
- If both endpoints lie outside screen bounds but an edge crosses the viewport, it can still be visible. Use edge bounds/segment intersection or coarse tile bins, not only endpoint visibility.
- Do not use a quadratic all-pairs connection algorithm based on common tags. Explicit relationships grow approximately with actual edge count, not the square of repository count.

### 9.5 Visibility and culling

Use viewport bounds projected through the actual world transform. Expand by a margin sufficient for glyph/label/card footprints and fade transitions. Query the layout index when camera/LOD/filters change materially; cache results while the camera is stationary. A quadtree can query point centers with a conservatively inflated rectangle; use a uniform spatial grid or R-tree for nonuniform bounds if necessary. Use exact screen-space tests for labels and interactive geometry after broad-phase queries.

Culling itself costs CPU; implement visibility budgets before complex spatial optimization. Pixi's optional culling features may help but are not a substitute for application-level text/card budgets. Profile both enabled and disabled on the real dataset.

---

## 10. Camera and coordinate systems

### 10.1 Coordinate spaces

1. **World coordinates:** persistent layout positions, independent of resolution and zoom.
2. **Pixi logical screen coordinates:** renderer screen coordinates (CSS-size logical pixels with the chosen density configuration).
3. **DOM client coordinates:** event `clientX/clientY` relative to the browser viewport.
4. **Overlay-local CSS coordinates:** positions relative to the shared canvas/overlay host.
5. **Device framebuffer pixels:** backing resolution multiplied by DPR; never use directly for CSS overlay placement or pointer thresholds.

Avoid manually multiplying DOM pointer coordinates by device pixel ratio. Transform using the canvas CSS bounding rectangle and renderer logical screen dimensions, then use Pixi global/local transform APIs (the actual world root, not merely the viewport if it has a cosmetic offset).

```ts
import { Point, type Container } from 'pixi.js';

function clientToWorld(
  clientX: number, clientY: number,
  canvas: HTMLCanvasElement,
  screen: { width: number; height: number },
  worldRoot: Container
) {
  const rect = canvas.getBoundingClientRect();
  const sx = (clientX - rect.left) * screen.width / rect.width;
  const sy = (clientY - rect.top) * screen.height / rect.height;
  return worldRoot.toLocal(new Point(sx, sy));
}

function worldToOverlay(
  x: number, y: number,
  worldRoot: Container,
  canvas: HTMLCanvasElement,
  host: HTMLElement,
  screen: { width: number; height: number }
) {
  const p = worldRoot.toGlobal(new Point(x, y));
  const c = canvas.getBoundingClientRect();
  const h = host.getBoundingClientRect();
  return {
    x: c.left - h.left + p.x * c.width / screen.width,
    y: c.top - h.top + p.y * c.height / screen.height
  };
}
```

These helpers assume an axis-aligned host/canvas without CSS rotation/skew, an overlay positioned in the same borderless host, and valid nonzero dimensions. If the overlay is teleported to the document body, project to client coordinates and account for its positioning mode instead. Cache bounding rectangles outside hot loops and invalidate on resize, scroll or layout changes. Read DOM geometry before writing styles to avoid forced layout.

### 10.2 Camera fit and zoom limits

Compute graph bounds `B` including relevant visual margins. Given usable canvas width `W`, height `H`, and padding `p`, the fit scale is:

```text
fitZoom = min((W - 2p) / max(B.width, 1),
              (H - 2p) / max(B.height, 1))
center = ((B.minX + B.maxX) / 2, (B.minY + B.maxY) / 2)
```

Use responsive padding and guard tiny viewports. If UI overlays obscure part of the world, either resize the host to the available region or compute an explicit visible safe rectangle and its offset. Apply the fit scale and center via viewport methods. Derive minimum zoom from fit (e.g. `0.65 * fitZoom`) and maximum zoom from a desired readable glyph/card scale (e.g. at least `4 * fitZoom`, subject to sensible bounds), not a hardcoded 0.2× minimum that could prevent viewing large datasets. Ensure limits always include the initial fit and allow useful closeups. Recalculate when the host changes size or a new catalog loads.

Zoom can be shown as percentage of the initial overview scale, but semantic LOD should be based on projected glyph size and density, not that percentage alone. A massive map and a small map have different fit scales.

### 10.3 Cursor-anchored zoom

For a simple uniform camera with world center `C`, screen center `S`, zoom `z` and pointer position `P`, the world point under the cursor is:

```text
A = C + (P - S) / z
C_new = A - (P - S) / z_new
```

This keeps `A` under the pointer after zoom. Let pixi-viewport's wheel/pinch plugin handle this by default; the equation is a test oracle for custom logic. Clamping at world bounds can intentionally break exact anchoring. Zoom buttons operate around the safe view center. Set `wheel` smoothing carefully on trackpads; avoid excessive lag or accumulating a large animation backlog.

### 10.4 Programmatic focus and reset

Navigation states: `idle`, `manual`, `inertia`, `focusing`, `modal-paused`. Focus requests supersede earlier requests and settle exactly once (resolved/cancelled/failed). Stop current inertia/snap/animate and wheel smoothing when a new focus starts; use the documented plugin lifecycle in the selected version. Manual drag, wheel or pinch interrupts active programmatic focus. Closing a modal should not automatically restore an obsolete camera snapshot.

For repository focus, choose a scale at which its label/card is readable, and center it in the safe view area. For category focus, fit that category's bounds. For reset, fit all canonical bounds, not only the current filtered subset; offer a separate `Fit results` command.

Use viewport animation for the first implementation. If custom easing is needed, interpolate center linearly in world space with eased `t` and interpolate zoom in log space:

```text
z(t) = exp(lerp(log(z0), log(z1), ease(t)))
center(t) = lerp(center0, center1, ease(t))
```

Write transforms through the camera controller only. During custom tweens, temporarily disable competing transform-writing plugins, restore them on completion or cancellation, and use current transform as the start of the next transition. Ensure a focus requested for a repository excluded by filters either explicitly reveals it or reports the reason, never lands on an invisible target.

### 10.5 Cursor parallax

Implement subtle camera feel as a cosmetic translation of the world root or a separate background layer, not a second authority mutating the viewport camera center. Convert the desired CSS pixel offset to world units (`offsetPx / zoom`) if applying it below the viewport. Ensure world-to-screen projection, hit tests and culling use that same transformed root. A decorative-background-only parallax is safer and should ship first; enable world parallax only after overlay/hit tests pass.

```ts
function damp(current: number, target: number, dt: number, rate = 9) {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}
```

Pointer position normalized to [-1, 1] on each axis gives a target screen offset of up to 8 px. Return toward zero on pointer exit. Freeze or ease to zero while dragging, pinching, focusing, using a hover card or opening a modal. Disable for reduced motion and coarse pointers. Recompute hover if the world moves under a stationary cursor, or freeze the world offset during hover to avoid oscillation.

### 10.6 Resize and navigation tests

Preserve world center and valid zoom during resize; recompute fit/min zoom, re-anchor hover and update minimap. Keep CSS pixel click thresholds independent of zoom/DPR. Tests must verify world→screen→world round-trip, DPR 1/2, canvas offset from origin, window resize, scroll, cursor anchor under wheel, and focus cancellation under rapid manual input. Target error: at most 1 CSS px for ordinary projection after rounding; exact anchoring test excludes deliberate camera clamping.

---

## 11. Semantic zoom and visual LOD

### 11.1 Representation tiers

| Tier | Visible representation | Initial screen-space criteria |
| --- | --- | --- |
| LOD0 — Overview | Category names, counts, aggregate bubbles, sparse cross-category links | Base glyph projected diameter below ~10 px or overwhelming density |
| LOD1 — Explore | Repository glyphs, important labels, sparse relations | Diameter ~10–26 px |
| LOD2 — Inspect | All reasonably spaced visible glyphs/labels, compact cards for selected/high-priority repos | Diameter ~26–48 px and sufficient available space |
| LOD3 — Detail | Larger compact cards with metadata, strongest relations, selected-node detail | Diameter above ~48 px where card footprint fits; DOM dialog remains explicit |

Use zoom-derived projected sizes as a baseline, but account for screen area, label collisions, filter state and density. At overview a category click focuses the category; search focus can promote the target glyph even when other nodes remain aggregated. At high zoom, cards are not guaranteed for every repository, especially in dense regions. Never automatically open a modal just because the user zoomed in.

### 11.2 Hysteresis and budgets

Use separate enter/exit thresholds. Example: enter LOD2 at 28 px, leave below 24 px; enter LOD3 at 52 px, leave below 44 px. Crossfade old and new representations over approximately 160 ms; select hit target from the dominant/active representation consistently during transition. Avoid recreating renderer objects at every threshold crossing.

Starter visibility caps (tune with profiling): 250 labels desktop / 80 mobile, 30 compact cards desktop / 10 mobile, 50 animated edge particles total. Rank selected first, hovered second, exact search matches, featured, then deterministic distance or screen priority. Do not hide the selected item merely because a budget is exhausted. A simple screen-grid occupancy test suppresses overlapping labels and cards; use stable priority and small hysteresis to avoid jitter when panning.

```ts
function updateTier(previous: 0 | 1 | 2 | 3, diameter: number): 0 | 1 | 2 | 3 {
  const enter = [10, 28, 52];
  const exit = [8, 24, 44];
  let tier: number = previous;
  while (tier < 3 && diameter >= enter[tier]) tier++;
  while (tier > 0 && diameter < exit[tier - 1]) tier--;
  return tier as 0 | 1 | 2 | 3;
}
```

Add density gating outside this function. Do not use animated hover scale to compute LOD thresholds. Use canonical diameter and camera zoom so hover does not cause LOD oscillation.

---

## 12. Input and interaction

### 12.1 Single input arbitration path

Do not attach independent click handlers to sprites, the viewport and the canvas that can all select the same repository. Choose one `InputController` as the owner of repository hit testing and activation. For the first implementation, use DOM pointer events on the canvas plus world-space broad-phase hit testing. pixi-viewport still owns camera gestures through Pixi's event system. The input controller observes gestures but never implements a second drag/zoom transform. The renderer's decorative nodes need not be individual interactive objects. Alternatively, implement the same arbitration through Pixi federated events if integration tests show that is more reliable; do not combine both activation paths.

```text
pointerdown (primary) -> record pointer ID, position, target, time
  pointermove past threshold -> dragging; cancel pending click and hover
  second active touch -> pinching; cancel both pending taps
  pointerup within threshold, same valid target -> select once
  pointerup after drag/pinch -> no selection
  pointercancel / lost capture / window blur -> clear gesture state
contextmenu on valid repo -> prevent default, open validated URL immediately
contextmenu on empty background -> native menu
```

Thresholds are CSS-pixel distances, not world units. Start with 5 px for mouse and 10 px for touch, subject to coordination with viewport's own threshold. Track cumulative or maximum displacement from pointer-down, not only the final position. A drag that returns to the start is still a drag. Suppress click after a pinch until all participating pointers release. Do not infer a click purely from a `pointerup`. A modal, side panel, search palette or overlay should never accidentally start a world gesture.

### 12.2 Hit testing and target ordering

1. Convert pointer to world coordinates using the actual world transform.
2. Query the spatial index with a conservative radius based on zoom, visual footprint and a minimum target size (aim for ~24–44 CSS px where space permits).
3. Test the current active glyph/card shape exactly in screen space; ignore hidden, filtered-out and aggregated nodes that are not interactive.
4. Resolve overlaps by rendered stacking order, selected/hovered priority and distance to target center; use stable ID to break ties.
5. At aggregate LOD, category region/label hit testing takes precedence only where no promoted repository hit exists.

Avoid activating a nearby repository from a click that missed its actual target. Proximity emphasis can extend beyond activation bounds, but clicking should be predictable. In dense scenes, make keyboard/list navigation available rather than expanding every hit region until it overlaps all neighbors.

### 12.3 Hover card

Use one Vue `RepositoryHoverCard` with pointer-interactive HTML only when visible. Update its content on hovered ID change, and position through CSS transform using a projected node anchor. Recompute the position while the camera moves, but avoid triggering a full Vue application update each frame. Keep the card clamped to a safe host rectangle, flip left/right and above/below as needed, and avoid covering its own source node when possible. Use `ResizeObserver` or a known max width for card measurement.

Hover states: `none -> pending -> visible -> grace -> none`. Track whether the pointer is over the node or card; a grace interval allows movement between them. Hide immediately on drag, wheel/pinch navigation, modal opening or filtered node removal. On touch, do not emulate persistent hover; a tap opens the detail dialog. Use separate proximity/highlight and hover-card thresholds to avoid a swarm of flickering cards.

### 12.4 Right-click and external navigation

Use the native `contextmenu` event on the canvas and the currently hit repository ID. Cancel the default only for a valid target and only when this shortcut is enabled. Ensure right mouse button is not configured for viewport panning. A keyboard-triggered context menu without a genuine hit should preserve native behavior; offer an explicit open command instead.

```ts
function openRepository(url: string) {
  // Use only canonical URLs that have passed strict catalog validation.
  window.open(url, '_blank', 'noopener,noreferrer');
}
```

The call must happen inside the trusted gesture, not after a promise or animation. Browsers and settings can still block new tabs, and `window.open` with `noopener` may return `null` even when successful, so do not claim navigation success from its return value. The detail dialog must always provide a normal anchor (`target="_blank" rel="noopener noreferrer"`) and a copy-link command as fallback. Right-click is an optional shortcut, not the sole means of opening a repo. Consider a setting to disable the override for users who prefer normal context menus. Touch long-press should retain platform semantics in the MVP.

### 12.5 Detail selection and modal behavior

Left click sets selected ID and opens one accessible modal dialog; an optional short animation starts from the node's screen rectangle. Use native `<dialog>` with `showModal()` where supported, or a tested accessible modal implementation. Keep the world input disabled and cancel inertia/hover while modal is open. Trap focus, give the dialog a descriptive accessible name, provide Close/Escape, restore focus to the initiating DOM control or a meaningful search/canvas control, and block background scroll/input. Backdrop click may close it if implemented without accidentally closing on drag from inside the dialog.

A repository dialog contains name, owner, provenance, description, purpose, curated notes, tags, category membership, archived/featured status, optional metadata snapshot and explicit related-project list. Actions: Open GitHub, Copy URL, Copy atlas link, Focus in map, related repo navigation. Missing optional fields are omitted, not filled with fake values.

### 12.6 Keyboard and touch mapping

| Input | Action |
| --- | --- |
| Ctrl/Cmd+K | Open search palette, focus search |
| Arrow keys within search results | Move active result |
| Enter on result | Focus result and open details once navigation settles (or immediately in list mode) |
| Ctrl/Cmd+Enter on result | Open validated GitHub URL |
| Tab / Shift+Tab | Traverse real UI controls |
| Escape | Close topmost modal/palette or cancel camera focus |
| + / - | Zoom around safe viewport center when graph has focus |
| Home | Fit all graph when graph has focus |
| Arrow keys in focused graph | Pan camera (optional, announce controls) |
| Tap repository | Open details |
| Touch drag / pinch | Pan / zoom |

Do not steal keystrokes while the user is editing text. Respect platform shortcuts and screen-reader behavior; provide buttons for all essential shortcuts. Do not bind global Space to reset because Space must still activate controls or scroll where appropriate.

---

## 13. Animation system

### 13.1 Principles and ownership

Use one simulation clock for world animation: the Pixi application ticker. Vue/CSS/Web Animations API control DOM transitions only. Do not use one interval, spring engine or requestAnimationFrame loop per node. Camera plugin updates must occur before world visibility/hit testing and overlay projection; set ticker priorities or a documented update order and test for one-frame lag.

Typical frame: read cached input -> update camera/plugins -> update cosmetic parallax -> resolve dirty visibility/LOD -> update visible visual properties -> project active hover anchor -> render. Read DOM sizes in a batched phase and perform style writes afterwards. Use monotonic time and cap dt to e.g. 50 ms for damped animation after tab restore. Snap near target values to zero residual movement.

### 13.2 Easing and motion

Use exponential damping for hover scale/alpha and parallax, finite-duration ease-in-out for camera navigation and modal transitions, and optional critically damped springs for selected effects. Avoid frame-dependent `value += (target - value) * 0.1` with no dt correction. Use the damping helper in section 10.5 or a well-tested spring integrator.

Suggested effects:

| Effect | Implementation | Guardrail |
| --- | --- | --- |
| Hover halo and scale | Shared glow sprite, transform/alpha tween | Do not move canonical center or increase hit radius unpredictably |
| Related edge highlight | Small adjacency overlay layer | Only current selection/hover, cap high-degree nodes |
| Edge pulse | Reused sprites traveling by curve parameter | Cap count; disable in low-power/reduced motion |
| Cluster atmosphere | Static soft gradients, occasional subtle breathing | No fullscreen filter per cluster |
| Semantic zoom | Crossfade representations and interpolate card scale | Stable hit target and hysteresis |
| Card-to-modal | FLIP-like rectangle transform or Web Animations | Modal focus activates immediately, not after animation |
| Camera flight | Viewport animate or one controlled tween | Manual input cancels cleanly |
| Search focus | Dim nonmatches and highlight matches | Keep original positions |

For shared-element transitions, capture the preview/node bounding rectangle before changing UI state; open dialog normally and capture its final rectangle after DOM update; animate from translated/scaled rectangle to identity. If the origin is offscreen, invalid or reduced motion is enabled, use a short opacity transition or no animation. Never delay accessible focus or link actions for decoration. Avoid animating layout properties such as width/top of many DOM nodes every frame.

### 13.3 Idle and reduced motion

Start with a capped 60 FPS ticker while the graph is visible; measure CPU/GPU usage. Pause when document is hidden. Introduce true idle/on-demand rendering only once the MVP is stable: it must wake on pointer/wheel/pinch, resize, filter change, focus, active tweens, image/font completion and context recovery. Because viewport smoothing/inertia also uses a ticker, stopping it blindly can prevent subsequent gestures from waking. Make one explicit frame scheduler responsible for wake/sleep and test it.

Honor `prefers-reduced-motion` by default, with a local override. Reduced mode disables parallax, edge particles, ambient breathing and long camera flights; essential feedback remains visible without motion. Low-power quality mode additionally caps DPR, visible labels/cards and optional effects. Persist only validated preferences in local storage, with graceful fallback if storage is blocked.

---

## 14. Vue interface and accessibility

### 14.1 Component contracts

| Component | Inputs / emitted actions |
| --- | --- |
| `AtlasCanvas` | Catalog, visibility, selection, reduced motion; emits ready/error/hover/select/category-select |
| `AtlasToolbar` | Catalog count, query, view state; emits search/filters/help/view switch |
| `CategorySidebar` | Categories with counts, selected filters; emits change and category focus |
| `SearchPalette` | Query, result list, active result; emits select/open/focus/close |
| `RepositoryHoverCard` | Repo, anchor, visible; emits enter/leave/open details |
| `RepositoryDialog` | Selected repo + related IDs; emits close/open/copy/focus/related-select |
| `RepositoryList` | Filtered ranked records; emits selection/open; accessible non-canvas mode |
| `CameraControls` | Zoom snapshot, navigation availability; emits zoom/fit/reset |
| `Minimap` | Static cluster geometry and camera bounds; emits focus/pan command |

Use a normal scrollable list of compact repository cards in fallback mode, not a mandatory default table. This alternative supports screen readers, keyboard users, reduced-motion users and devices with unavailable GPU rendering. It also provides a useful result list when a narrow query matches several projects. Use pagination or measured virtualization if the list grows large; preserve accessibility during virtualization.

### 14.2 UI implementation guidance

- Use CSS custom properties for colors, spacing, fonts and motion; derive Pixi colors from the same config or a shared token module. Do not duplicate magic color strings in every renderer.
- Canvas host uses `position: relative`, overlay layers use absolute positioning; decorative overlays set `pointer-events: none`, interactive children override to `auto`. Place controls above hover previews in stacking order, modal above all.
- `touch-action: none` is scoped to the graph interaction surface only. Do not disable browser zoom/scroll across the entire page.
- Use safe-area padding on mobile and responsive filter drawers. Test 360×640 and 390×844 CSS px as well as desktop.
- Show a loading state, actionable invalid-data error, empty results message, empty catalog message and WebGL fallback. Avoid infinite loading after a failed engine init.
- Use accessible names for icon-only controls, visible keyboard focus and status announcements for search result count, copy success/failure and renderer errors. Avoid announcing every hover or camera frame.
- Respect browser text scaling, color contrast and non-color encodings for ownership/category. Provide a legend and a brief keyboard/gesture help screen.
- Clipboard API may be unavailable or denied; allow selecting/copying the displayed URL manually and report failures accurately.

### 14.3 Accessibility test target

Use WCAG 2.2 AA as the design target for essential DOM controls, not as a compliance claim. Run automated accessibility checks on search, list, filters and dialog, and manually verify tab order, focus return, keyboard-only lookup/open, reduced motion, zoomed browser text and mobile touch. A visually rich canvas alone does not provide equivalent semantic access; the list and search are mandatory alternatives.

---

## 15. Search, filtering and navigation

### 15.1 Search architecture

A name-only fuzzy search would fail the core use case. Build a normalized `SearchDocument` per repo with owner/name, aliases, tags, category names (primary and secondary), language, purpose, description and notes. Preserve punctuation-sensitive tokens (`C++`, `C#`, `UE5`, `WebGPU`) and also add deliberate aliases (`cpp`, `csharp`, `unreal engine`). Normalize Unicode and case; don't aggressively strip characters that are meaningful in programming languages.

Use Fuse.js for typo-tolerant candidate retrieval with field weights, plus deterministic exact/prefix/token boosts. An entire multi-word phrase compared fuzzily to one field can miss terms spread across several fields. For example `lightweight javascript unreal` should match purpose + tags + category. Tokenize the query, perform bounded per-token matching or build an inverted token index, combine candidates, and reward full multi-term coverage. Exact repository ID, full owner/name and exact alias/name should outrank partial fuzzy matches.

Starter weights for Fuse keys: name 0.30, aliases 0.20, tags 0.18, purpose 0.15, category names 0.07, description 0.06, owner 0.04. Tune threshold (start around 0.35), field normalization and location bias using an actual curated query corpus. Fuse scores are lower-is-better; do not add them directly to higher-is-better boosts. Define a documented normalized ranking, sort ties by stable ID, and avoid unstable popularity-only ranking. Keep raw match snippets as plain text with safe highlighted spans.

```text
query -> normalize -> exact ID/URL/name lookup
      -> token candidates + fuzzy fallback
      -> apply selected filters
      -> rank (exactness, token coverage, field importance, fuzzy score)
      -> stable top K results + complete matching ID set
      -> Vue result list + renderer visibility snapshot
```

When a search result is activated in atlas mode, close the search palette, issue a cancellable focus command, then open the dialog once that command settles successfully. If the user interrupts the flight, do not open a stale dialog. Provide separate immediate Details and Focus-only actions; opening details directly cancels ongoing camera navigation. In reduced-motion or fallback list mode, selection is immediate. Direct deep links use the same orchestration, with a fallback dialog if the renderer is unavailable.

If a direct GitHub URL is pasted, parse it using the same validation rules and look up its normalized owner/name. Do not fetch it. For 100–1,000 repos, a local in-memory search is a reasonable starting point. Debounce input lightly (50–100 ms if needed), cancel stale worker results using request IDs if search moves to a Web Worker later. Build the index once; avoid reindexing per keystroke or filter toggle.

### 15.2 Filter semantics

- Categories: OR across selected categories, match primary or secondary membership.
- Provenance/type: OR across selected types; starring is independent from owned/forked. Add external/unstarred selection if needed.
- Tags: initially AND across selected tags, explicitly label this behavior; optionally support an ANY toggle later.
- Across dimensions: AND (category predicate AND type predicate AND tags predicate AND archived predicate AND query match).
- Empty selection in a dimension means no constraint. Default show archived according to config; indicate when excluded.
- Category counts are derived from currently matched records and defined consistently (e.g. display matched/total). Avoid double-counting secondary memberships in global repository counts.
- Default dim mode: nonmatching nodes remain visible context but are not selectable; hide mode is optional. Aggregate counts and highlight edges reflect matches. Do not move remaining nodes or recompute the layout during filtering.

If all results are filtered out, provide Clear filters and Clear search, not an unexplained empty graph. A deep link to an excluded repository should offer to reveal it (e.g. clear incompatible filters explicitly), and preserve a route to it in the dialog/list. Filters do not silently erase the current URL.

### 15.3 Deep links and history

Use a hash route such as `https://owner.github.io/RepoAtlas/#repo/native-web-unreal` and `#category/unreal`. GitHub Pages does not need SPA path rewrites for hash routes. No router dependency is necessary for two route types; Vue Router in hash mode is also acceptable if more screens emerge.

Decode and validate the route once, handle malformed encoding safely, reject unknown IDs with a meaningful message, and focus the target only after data and renderer are ready. If renderer fails, open the target in fallback mode. Use `pushState` for meaningful navigation, `replaceState` where appropriate for normalization; if using History API with hash URLs, account for `popstate` and `hashchange` without duplicate updates. Do not update history on every camera frame. Define back/forward and modal-close behavior explicitly: selecting a repo records the repo route, closing returns to a safe atlas route without relying on navigating away from the site, and browser back/forward restores the corresponding selected state. Test initial direct links, invalid IDs, and route changes while a camera transition is active.

Minimap is an optional small local canvas or SVG showing category extents and the visible world rectangle; clicking converts minimap coordinates to world coordinates and issues a camera command. It does not own another camera transform. Support a labeled fit-all button outside the minimap.

---

## 16. Data maintenance and optional GitHub import

### 16.1 Manual authoring (first release)

Add a repository record, choose one primary category, optional secondary categories, purpose/aliases/tags and explicit relations. Run `npm run validate:data` then `npm run generate:atlas`, preview locally and commit. If a node requires layout reflow, review `layout:refresh` output and commit the updated baseline. Rename display names/URLs while preserving stable catalog IDs. Remove obsolete relationships if deleting an entry. Prefer purposeful tags over dozens of raw GitHub topics.

### 16.2 Optional importer

The importer is a Node script, not a browser feature. It can obtain public owned repositories and personal forks through the public user repository endpoint, and public starred repositories through the starred endpoint; use authenticated access only if necessary for authorized public metadata retrieval. Handle pagination, rate limits, conditional requests, failures and duplicate upstream IDs. Explicitly exclude private/internal data regardless of authentication. Never deploy a token or a raw API response.

Proposed pipeline:

1. Fetch all pages into temporary input, respecting GitHub response pagination and rate-limit headers.
2. Normalize to an allowlisted set of public fields: ID, owner, repo name, URL, description, primary language, public fork/archived status, topics, license and optional star count/timestamp.
3. Merge by stable GitHub ID or normalized canonical owner/name. Preserve manually authored purpose, tags/aliases, categories, notes, featured status, ID and explicit relations. Merge provenance and starred flags independently.
4. Mark missing or renamed repos for review; do not delete curated notes or entries because a partial request failed. A successful complete import may produce a removal suggestion, not an automatic deletion.
5. Stage uncategorized or low-confidence new items for manual curation. Never auto-assign factual dependency edges based on tags.
6. Validate proposed catalog and generate a human-readable diff. Write only after successful full processing; use temporary file plus atomic replace.
7. Optional scheduled GitHub Actions workflow creates a reviewable PR, with minimal permissions and secret stored in Actions only. Ordinary build/deploy never depends on successful importer execution. Skip automated writes on failed fetch/validation.

GitHub API synchronization is optional and intentionally outside the offline runtime contract. The first release is usable with manually authored JSON. Verify current GitHub REST API versions and permissions before implementing the importer, and keep it opt-in for forks of RepoAtlas.

---

## 17. Static build, deployment and offline operation

### 17.1 Project bootstrap

```bash
npm create vite@latest repo-atlas -- --template vue-ts
cd repo-atlas
npm install
npm install pixi.js pixi-viewport fuse.js zod
npm install -D d3-force @types/d3-force tsx vitest @vue/test-utils @playwright/test
# Optional when needed: d3-quadtree + @types/d3-quadtree
```

Use the Vite template's TypeScript checks (`vue-tsc`) and verify peer dependencies with `npm ls pixi.js pixi-viewport`. Choose compatible versions and commit the lockfile. Install browser/test-environment packages for Vitest and Playwright as required by the actual test configuration. The command block uses unpinned package names to illustrate setup, not to promise a tested dependency combination; pin versions during Phase 0.

Suggested package scripts:

```json
{
  "scripts": {
    "validate:data": "tsx scripts/validate-catalog.ts",
    "generate:atlas": "tsx scripts/generate-atlas.ts",
    "layout:refresh": "tsx scripts/generate-atlas.ts --refresh-baseline",
    "predev": "npm run generate:atlas",
    "dev": "vite",
    "typecheck": "vue-tsc --noEmit",
    "test": "vitest run",
    "test:e2e": "playwright test",
    "build": "npm run generate:atlas && npm run typecheck && vite build",
    "preview": "vite preview",
    "verify:dist": "tsx scripts/verify-dist.ts"
  }
}
```

`generate:atlas` must call validation itself, including generated-layout validation, so no developer bypasses checks by running build directly. CI should generate the bundle before tests/typecheck that import it. Document a `generate:atlas` rerun after manual source changes during development (optional watch mode later). Use `resolveJsonModule` and compatible TS project references if needed. Keep all authoring tools as devDependencies unless a runtime feature needs them.

### 17.2 GitHub Pages base path

For a project hosted at `https://USERNAME.github.io/RepoAtlas/`, set Vite base to `/RepoAtlas/`; user-site/custom-domain builds use `/`. For a reusable template, supply `ATLAS_BASE` at build time rather than requiring users to edit source. Avoid root-relative asset strings like `/assets/icon.svg` on project Pages; import assets via Vite or use `import.meta.env.BASE_URL` for public assets.

```ts
// vite.config.ts — example
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  base: process.env.ATLAS_BASE ?? '/'
});
```

Configure Node types for the Vite config if the template needs them. Use hash navigation for deep links. Verify a build hosted under a non-root path in CI; a successful root-local `vite preview` is not sufficient proof of project-site deployment correctness.

### 17.3 Example deployment workflow

This template follows the documented build/artifact/deploy separation. Action major versions shown were checked against relevant official Pages documentation where applicable; confirm all versions and pin trusted SHAs according to project policy at implementation time. Choose the supported Node version in `.nvmrc`.

```yaml
name: Deploy RepoAtlas
on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - run: npm run generate:atlas
      - run: npm run test
      - run: npm run build
        env:
          ATLAS_BASE: /RepoAtlas/
      - run: npm run verify:dist
      - uses: actions/upload-pages-artifact@v4
        with:
          path: dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pages: write
      id-token: write
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - name: Deploy Pages
        id: deployment
        uses: actions/deploy-pages@v4
```

Enable GitHub Actions as the Pages publishing source in repository settings. A separate pull-request CI workflow runs validation, generation, typecheck, unit tests, production build and E2E smoke tests without deployment permissions. Optionally add `actions/configure-pages` if the chosen setup needs Pages metadata; it is not needed to hardcode a known project base. Replace `/RepoAtlas/` when using a fork with a different name or a root/custom-domain deployment. Do not grant write permissions to arbitrary PR code or sync scripts.

### 17.4 No external runtime data versus offline reload

These are two different requirements:

- **Self-contained deployment (required):** the initial GitHub Pages visit downloads static files from that origin. After loading, all graph/search functionality needs no API or external assets. Opening a GitHub repository deliberately requires internet.
- **Offline reload (optional P2):** a service worker precaches the built app shell, hashed JS/CSS chunks, local fonts/textures and catalog. Once successfully installed and cached, it can serve the atlas on subsequent offline visits. It cannot provide a first-ever offline visit to an uninstalled web app or make GitHub itself accessible offline. Browser storage eviction may remove the cache.

If offline reload is required, use a build-integrated service worker (e.g. Workbox/Vite PWA after compatibility review). Scope it to the project base path, version the cache, precache a coherent asset set, and prefer a clear update/reload prompt rather than mixing old JS with new catalog. Delete outdated versioned caches only after safe activation. Do not intercept external GitHub navigation or cache unrelated same-origin project sites. Test initial installation, offline reload, old-to-new version upgrade, storage denied and cache eviction. Delay adding service worker complexity until normal static hosting passes acceptance.

### 17.5 Build output audit

Inspect `dist` for external resource references, accidentally bundled secrets/private data, and unexpected asset size. Static link URLs are allowed; runtime network calls to external hosts are not. Disable or locally bundle remote font/icon URLs and source maps if they expose unintended source. Run Playwright with request interception that fails external resource requests and exercise search/hover/focus after blocking network. Do not count explicitly initiated repository navigation as a runtime dependency. A content security policy, if added via meta tags on Pages, should be tested against Pixi shaders/assets and Vue build; do not claim headers GitHub Pages cannot configure for the project.

---

## 18. Performance and observability

### 18.1 Initial budgets (targets, not results)

| Metric | Initial target / reference scenario |
| --- | --- |
| Dataset | 1,000 repositories, 2,500 explicit relation records, 20 categories |
| Desktop steady interaction | Aim for 60 FPS; p95 frame interval ≤ 20 ms after warm-up at 1920×1080 CSS px, DPR ≤ 2 |
| Mobile steady interaction | Aim for 30 FPS or better; p95 frame interval ≤ 40 ms on selected mid-tier reference device |
| Input response | Visible hover highlight ≤ 50 ms after input when not dragging |
| Search | p95 query-to-results ≤ 100 ms locally on 1,000 records, including configured debounce |
| Startup | Target usable search/list within 2 seconds on defined test hardware/network; graph may initialize separately |
| Bundle | Aim for ≤ 750 KiB compressed initial JS/CSS (excluding catalog/assets); measure and revise based on selected dependencies |
| Catalog | Aim for ≤ 1 MiB compressed for initial reference dataset; measure long notes and edges |
| Idle | No unbounded allocations; hidden-tab animations suspended; idle loop optimized only if measurable |
| Stress | 5,000 nodes / 15,000 relations: usable search and navigation with degraded visual quality; benchmark rather than promise |

Record the actual device, browser, viewport, DPR, renderer backend, dataset seed, warm-up interval and benchmark scenario. Measure search with realistic query lengths and hard cases. FPS alone can hide jank, so record frame interval distribution and long tasks. Use Chrome Performance/Memory tools and GPU timing where available; JS CPU timings around render submission do not represent total GPU execution time.

### 18.2 Optimization order

1. Precompute layout; remove unnecessary runtime work.
2. Avoid reactive graph state and repeated text rasterization; reuse textures and visual objects.
3. Budget labels, compact cards, particles and visible edge subsets; prioritize selected targets.
4. Cache base edge geometry, update only dirty overlays, batch similar drawables.
5. Profile spatial culling and query costs; use expanded bounds/index if beneficial.
6. Cap DPR, reduce expensive filters and optional effects on mobile/low-quality mode.
7. Optimize allocations and garbage collection in hot loops, reuse temporary points/arrays where measured.
8. Introduce chunked/worker search or custom GPU instancing only when evidence warrants it. OffscreenCanvas/worker Pixi is not the first solution because it complicates input and DOM overlays.

Debug overlay (development-only): FPS/frame interval, visible/total nodes and edges, label/card count, active animations, zoom, current LOD distribution, search timings, renderer backend and memory indicators when available. Instrument lifecycle counters to catch leaked observers, ticker callbacks or objects on repeated mount/unmount. Do not ship tracking analytics; diagnostics are local and optional.

---

## 19. Testing strategy

### 19.1 Test layers

| Layer | Framework | Coverage |
| --- | --- | --- |
| Pure unit | Vitest | Schema validation, URL policy, graph adjacency, filtering, search ranking, geometry, LOD hysteresis, easing, route parsing |
| Layout unit/integration | Vitest + fixed fixtures | Reproducibility, overlap checks, pins, disconnected/empty graphs, incremental baseline updates |
| Vue component | Vue Test Utils + Vitest | Search state, filters, list, modal actions, fallback state, keyboard handling |
| Browser | Playwright | Canvas initialization, click vs drag, wheel/pinch, right-click, modal focus, resize, navigation, external network blocking |
| Visual | Playwright screenshots | Canonical camera/seed, hover/card/LOD/filter/empty/mobile states |
| Performance | Synthetic fixtures + browser trace | Frame intervals, input latency, search, heap growth, fallback |
| Manual | Real desktop and mobile browsers | Trackpad/pinch, accessibility, rendering quality, actual WebGL behavior, motion comfort |

GPU screenshots can vary by hardware/antialiasing. Freeze animations, use fixed viewport/DPR/seed and tolerances or snapshot stable DOM portions; do not rely solely on pixel equality across different GPU environments. Expose a development/test-only deterministic state hook (camera, selected ID, hover anchor, LOD counts), not arbitrary code execution in production.

### 19.2 Minimum test matrix

| ID | Scenario | Expected result |
| --- | --- | --- |
| T01 | Duplicate IDs, dangling relations, invalid category | Build fails with actionable diagnostics |
| T02 | Malicious URL or description markup | URL rejected; markup displayed as text, never executed |
| T03 | Two identical layout builds | Same rounded coordinates and deterministic payload |
| T04 | Metadata-only edit | Existing coordinates unchanged |
| T05 | Add node or category with baseline | Collision-free, bounded/local movement; report significant reflow |
| T06 | Empty/single-node graph | Valid fit and usable empty/single state |
| T07 | Cursor wheel zoom with no clamp | Anchor drift within agreed 1 CSS px tolerance after settling |
| T08 | DPR 1/2, canvas offset, resize | Hit testing and hover card alignment remain correct |
| T09 | Drag crosses node, releases on node | No dialog; camera pans |
| T10 | Click stationary node | Exactly one dialog opens |
| T11 | Right-click valid node | Exactly one external navigation attempt; native menu suppressed only on target |
| T12 | Right-click empty area | Native context menu not suppressed |
| T13 | Touch pinch ends on a node | No accidental dialog |
| T14 | Rapid wheel/drag during camera flight | Manual gesture wins; promise settled and plugins restored |
| T15 | Hover card pointer crossing | No flicker or accidental dismissal; anchor follows camera |
| T16 | Hover/filter hides active repo | Hover clears; no ghost hit target |
| T17 | Zoom oscillates around threshold | No LOD flicker due to hysteresis |
| T18 | Search by purpose/alias/typo/multi-term | Relevant curated item appears in expected top results |
| T19 | Combined filters including starred fork | Correct membership and matched count, unchanged layout |
| T20 | Valid, unknown and malformed hash link | Correct focus/dialog or explanatory fallback, no crash |
| T21 | Back/forward through repo/category routes | UI and camera converge on intended target |
| T22 | Keyboard-only search and open | Functional without mouse or canvas interaction |
| T23 | Modal open/close | Focus managed, graph input disabled, Escape works |
| T24 | GPU init throws / context recovery fails | List remains usable with preserved selection/filter |
| T25 | Mount/unmount repeatedly | No leaked canvases, observers, input handlers or tickers |
| T26 | External resources blocked | Runtime graph/search works with same-origin static files |
| T27 | GitHub Pages non-root base | JS/CSS/fonts/data load correctly; hash deep links work |
| T28 | Reduced motion, mobile viewport | No decorative motion; usable controls and details |
| T29 | 1k benchmark, 5k stress dataset | Record budgets and degradations, no crashes |
| T30 | Offline reload/update (P2) | Coherent cached app after successful install; safe update |

For T11 use Playwright popup detection or a test stub at the navigation adapter; do not require actually visiting GitHub. Simulate touch with supported browser automation and supplement with a real device. Use Playwright request interception to reject external asset/API calls, and an independent offline test after all static files are available. Do not test online behavior through a network request that makes CI flaky.

---

## 20. Implementation roadmap

### 20.1 Recommended sequencing

Deliver a vertical slice early: real JSON -> validated bundle -> visible nodes -> pan/zoom -> click detail -> open link. The project is useful at that point. Avoid spending the first several weeks on abstractions, shader effects, service workers or automated importing before proving the core interaction.

```mermaid
flowchart LR
    P0[0. Compatibility spike] --> P1[1. Catalog foundation]
    P1 --> P2[2. Static layout]
    P2 --> P3[3. Renderer and camera]
    P3 --> P4[4. Interaction and dialogs]
    P1 --> P5[5. Search and filters]
    P4 --> P6[6. MVP integration and Pages]
    P5 --> P6
    P6 --> P7[7. Semantic zoom and polish]
    P7 --> P8[8. Accessibility and performance hardening]
    P8 --> P9[9. Public release]
    P9 --> P10[10. Optional importer and offline]
```

### 20.2 Effort and checkpoints

Use completion criteria, not fixed dates. For planning only, a solo developer experienced with Vue/graphics may budget roughly 12–25 focused developer days for a polished v1, excluding the time required to curate a large real catalog. That range is a rough unmeasured estimate, not a deadline or commitment. A minimal vertical slice may be much smaller. Library integration, touch behavior and layout stability are the main uncertainty. Re-estimate after the compatibility spike and actual dataset profiling.

| Phase | Deliverable / exit gate |
| --- | --- |
| 0 | Pinned toolchain and interactive spike; prove current APIs work together |
| 1 | Validated catalog, lookup maps, real and synthetic fixtures |
| 2 | Deterministic generated layout, collision diagnostics and stable baseline |
| 3 | GPU canvas, layered nodes/edges, pan/zoom/fit/focus with math tests |
| 4 | Click/hover/right-click, accessible modal, clean input arbitration |
| 5 | Fast functional search, filters, keyboard result navigation and list fallback |
| 6 | Usable deployed static MVP, deep links, no external runtime dependencies |
| 7 | Semantic zoom, high-quality transitions, parallax, minimap and highlight effects |
| 8 | Real-data performance, responsive/mobile, reduced motion, failure recovery and tests |
| 9 | Reusable template, documented authoring, CI/release gates |
| 10 | Optional public GitHub import and verified offline reload |

---

## 21. Work packages and acceptance criteria

Tasks can be converted directly into GitHub issues. IDs are stable references; each task specifies output and a completion check. Parallelize pure data/search work with renderer work only after shared contracts are agreed. Keep implementation changes small and reviewable.

### Phase 0 — Compatibility and prototype

| Task | Implementation steps | Done when |
| --- | --- | --- |
| 0.1 | Scaffold Vue TS project, pin Node/deps, configure lint/format and strict type checking. Commit lockfile. | Clean `npm ci`, typecheck and production build succeed. |
| 0.2 | Initialize Pixi inside Vue host with viewport; create 50 sample sprites, lines and a resize observer. | Pan/pinch/wheel work, DPR is correct, no duplicate canvases after remount. |
| 0.3 | Spike DOM pointer arbitration, native contextmenu handling, popup adapter and hover overlay projection. | Click vs drag, right-click, DPR/resize work in Chromium; manually test another browser. |
| 0.4 | Record decisions in ADRs and choose exact dependency versions/quality defaults. | Compatibility matrix and unresolved issues documented; decide whether to proceed with Pixi or reconsider. |

### Phase 1 — Data foundation

| Task | Implementation steps | Done when |
| --- | --- | --- |
| 1.1 | Define TS domain types and schema; create config/categories/repos/relations examples. | Sample catalog passes schema; compile-time types usable by scripts/UI. |
| 1.2 | Implement strict URL validation, ID uniqueness, normalization, cross-reference checks and diagnostic CLI. | T01/T02 pass; invalid input exits nonzero. |
| 1.3 | Implement catalog lookup/adjacency/category indices and derived provenance flags. | Unit tests cover directed/symmetric relations and starred forks. |
| 1.4 | Create seeded fixture generator (small, 1k, 5k, empty, skewed/dense). Curate 20–50 actual repos as starter dataset. | Fixtures reproduce; no private data; manual catalog is discoverable by purpose. |

### Phase 2 — Build-time layout

| Task | Implementation steps | Done when |
| --- | --- | --- |
| 2.1 | Implement category sizing/packing with deterministic centers, empty and pinned cases. | Category bounds valid; overlap diagnostics actionable. |
| 2.2 | Implement per-category D3 solver on copies, collision verification and deterministic retry/expansion. | All base glyphs positioned; T03/T06 pass. |
| 2.3 | Implement layout baseline load, local insertion/anchors, metadata-only reuse and refresh command. | T04/T05 pass; displacement report generated. |
| 2.4 | Normalize bounds, round coordinates, hash input, serialize generated bundle atomically. | Bundle validates; repeated build diff is empty. |
| 2.5 | Add diagnostic preview (simple map or SVG in dev) and inspect real dataset. | Layout not a tangled hairball; cluster spacing and labels readable. |

### Phase 3 — Rendering and camera

| Task | Implementation steps | Done when |
| --- | --- | --- |
| 3.1 | Build `AtlasEngine` lifecycle and Vue host; initialize immutable catalog, viewport, layer containers and cleanup. | Ready/error states work; T25 passes on repeated mount. |
| 3.2 | Create shared node glyph textures and simple labels; render category regions and explicit base edges. | Actual dataset renders with distinguishable provenance and correct relation endpoints. |
| 3.3 | Implement coordinate helper tests, resize handling, canonical fit and derived zoom limits. | T07/T08 pass for test configurations. |
| 3.4 | Implement camera controller focus/category fit/reset and cancellation; expose snapshot. | T14 passes; no plugin conflict; controls work. |
| 3.5 | Add visibility query and label budget with deterministic priority. | Offscreen labels/cards bounded, selected repo always visible when promoted. |

### Phase 4 — Input, hover and modal

| Task | Implementation steps | Done when |
| --- | --- | --- |
| 4.1 | Implement one gesture state machine, broad-phase and exact hit tests. | T09/T10/T13 pass; no duplicate event path. |
| 4.2 | Implement right-click shortcut and external link adapter with URL policy. | T11/T12 pass; explicit links always available. |
| 4.3 | Implement reusable Vue hover card, anchor projection, flip/clamp and grace timer. | T15/T16 pass; no lingering overlay while navigating. |
| 4.4 | Implement accessible dialog with details, relationships, copy/open actions and focus management. | T23 passes; related repo selection has predictable behavior. |
| 4.5 | Wire modal/input pause, event cancellation and fallback on renderer failure. | T24 passes; no accidental interaction through modal. |

### Phase 5 — Search and filters

| Task | Implementation steps | Done when |
| --- | --- | --- |
| 5.1 | Create normalized search documents, exact match, fuzzy/token candidate ranking and query fixtures. | T18 passes for at least 20 real functional queries; expected result top 3 for curated cases. |
| 5.2 | Implement filter service and matched category counts. | T19 passes; no layout movement or incorrect provenance dedupe. |
| 5.3 | Build toolbar, filter sidebar/drawer and command palette; debounce and manage result focus. | Keyboard navigation and visible empty results work. |
| 5.4 | Connect result selection to engine focus and dialog; highlight matched nodes, dim unrelated context. | Search can reveal a hidden/aggregated result through explicit action. |
| 5.5 | Build accessible compact repository list with filters, search, open/details. | T22/T24 pass without WebGL. |

### Phase 6 — MVP integration and static deployment

| Task | Implementation steps | Done when |
| --- | --- | --- |
| 6.1 | Implement hash route parser, pending navigation after init, history and copy atlas link. | T20/T21 pass in atlas and fallback list mode. |
| 6.2 | Add production build scripts, non-root base tests, no-external-resource verification. | T26/T27 pass with production assets. |
| 6.3 | Configure PR CI and Pages deployment workflow; publish a test site. | Production site opens under configured base; no runtime backend/token. |
| 6.4 | Perform end-to-end user journey on real data: lookup by purpose, inspect, open/copy, explore related, reset. | All P0 features and core manual smoke tests pass. Tag MVP release. |

### Phase 7 — Signature visual experience

| Task | Implementation steps | Done when |
| --- | --- | --- |
| 7.1 | Implement LOD0 cluster aggregates and LOD1 glyphs with counts and hysteresis. | Overview readable; category focus promotes real nodes; T17 passes. |
| 7.2 | Add compact cards at close zoom, measured label/card collision policy, crossfade and hit consistency. | Detailed nodes do not make dense clusters unusable; selected detail always reachable. |
| 7.3 | Implement reusable damping/tweens and neighborhood highlights; add bounded edge pulses. | Animations dt-independent, no excessive rebuilds or per-node timers. |
| 7.4 | Implement background parallax first, then optional world-root parallax with projection/hit verification. | T08 still passes with motion; frozen/disabled in relevant states. |
| 7.5 | Add hover-to-modal transition, minimap and fit results controls. | Modal remains accessible; minimap maps correctly, reset is predictable. |
| 7.6 | Tune aesthetics on real catalog; add legend, empty states and motion/quality settings. | Visual review at multiple zoom levels, desktop/mobile; no unnecessary constant movement. |

### Phase 8 — Hardening and performance

| Task | Implementation steps | Done when |
| --- | --- | --- |
| 8.1 | Run benchmark fixtures, record CPU/frame/search/heap distributions and bottlenecks. | Reproducible benchmark report with device and dataset information. |
| 8.2 | Optimize measured hot paths: text, edge batching, culling, allocation, DPR/quality. | Meet targets or record explicit revised limits with evidence; no regressions. |
| 8.3 | Complete reduced-motion behavior, touch, keyboard, contrast/focus and mobile layouts. | T28 passes; manual accessibility checklist completed. |
| 8.4 | Harden context loss/retry, invalid data, hidden tabs, stale async init and teardown. | Failure/cleanup tests pass; user can still search/open. |
| 8.5 | Run browser matrix and screenshot tests with fixed animation/camera state. | Chromium, Firefox and WebKit coverage where available; document real-device issues. |

### Phase 9 — Release and reuse

| Task | Implementation steps | Done when |
| --- | --- | --- |
| 9.1 | Document install, configure data, categories/relations, layout refresh, deployment and troubleshooting. | A developer can fork, change dataset and deploy without changing renderer code. |
| 9.2 | Add MIT application license, third-party notices, sample dataset and accurate README/screenshots. | Licenses and public metadata reviewed; no secrets. |
| 9.3 | Final CI gates, verify generated asset sizes, run smoke/accessibility/performance checks. | Release checklist satisfied; known limitations explicitly listed. |
| 9.4 | Publish version and optional GitHub template repository. | Clean clone reproduces build; stable IDs and migration policy documented. |

### Phase 10 — Optional maintenance and offline

| Task | Implementation steps | Done when |
| --- | --- | --- |
| 10.1 | Build public GitHub importer with pagination, normalization, safe merge and dry run. | Mocked API tests; curated metadata survives; failures don't delete data. |
| 10.2 | Optional PR-based scheduled synchronization using minimum permissions. | No secrets in artifact; human review required before catalog publication. |
| 10.3 | Add scoped service worker with versioned precache and explicit update UX. | T30 passes under non-root base; no cross-project cache interference. |
| 10.4 | Evaluate larger datasets and optional alternate layout/theme with real demand. | Extensions preserve current core architecture and performance. |

### 21.1 Definition of done for any task

- Implementation compiles in strict TypeScript and passes relevant tests.
- No duplicated source-of-truth state, uncancelled async work or new unbounded per-frame operations.
- User-facing failures are handled without an infinite spinner or silent data loss.
- Changes to JSON/schema/layout behavior include updated fixtures/docs and migration notes if applicable.
- No new runtime external requests or secrets. UI changes include keyboard/touch/reduced-motion review where relevant.
- Reviewer can reproduce the behavior from a clean checkout and documented commands.

---

## 22. Risks and engineering trade-offs

| Risk | Severity | Mitigation / fallback |
| --- | --- | --- |
| Pixi and viewport version incompatibility | High | Phase 0 spike; pin versions and lockfile; isolate camera adapter |
| Unreadable graph from excessive edges | High | Explicit curated relations, aggregate links, edge budgets, highlight neighborhoods |
| Node positions shift every catalog edit | High | Committed baseline, local insertion/anchors, deterministic reflow report |
| Detailed cards overlap or hover moves target | High | Semantic budgets, stable layout/hit geometry, screen-space reusable overlay |
| Gesture conflicts, accidental repo opening | High | Single activation path, threshold/cancel state machine, real browser tests |
| Parallax breaks coordinate projection | High | Start with background only; same root transform for hit/anchor/cull; disable during hover |
| Canvas-only accessibility | High | Mandatory DOM search/list and accessible modal, keyboard alternatives |
| No GPU / context loss | Medium–high | Preserve state, list fallback, retry from immutable catalog |
| Too much text/filter work | Medium–high | Shared textures, stable text, LOD budgets, measured batching and quality settings |
| Search fails vague purpose queries | High | Curated purpose/aliases/tags, multi-token ranking, real query test set |
| GitHub Pages base path errors | Medium | Non-root production tests and hash routing |
| Private data accidentally published | High | Allowlist public fields, validation and manual review; no runtime credentials |
| Auto importer overwrites curated data | High | Safe merge and dry run, PR review, no delete on partial failure |
| Service worker stale assets | Medium | Versioned precache, coherent bundle, upgrade tests; optional feature |
| Overengineered architecture for small catalog | Medium | Vertical slice first; split modules when useful; avoid premature ECS/worker/custom shaders |
| Mobile motion discomfort or battery drain | Medium | Reduced-motion defaults, quality mode, bounded effects and visible-tab scheduling |

The key technical compromise is using two rendering surfaces: GPU canvas for the world and DOM for rich accessible UI. This adds coordinate conversion and overlay synchronization, but avoids thousands of HTML nodes while retaining readable, native text and accessible controls. Treat the transform/interaction contract as a first-class tested boundary. The primary product compromise is choosing stable, curated graph structure over a continuously moving force simulation; this improves retrieval, even if a live simulation might initially look more impressive.

---

## 23. Release checklist and future extensions

### 23.1 Release gate

- [ ] Clean clone, pinned Node and `npm ci` work.
- [ ] Data validation and deterministic layout build pass, real dataset reviewed.
- [ ] All repositories represented once, category/type filters and explicit relations correct.
- [ ] Hover preview, left-click modal and right-click shortcut behave as specified.
- [ ] Drag/pinch/zoom/focus/reset tested, no accidental click after drag.
- [ ] Search succeeds on actual purpose queries, not just repository names.
- [ ] Keyboard and touch paths can open every repository through explicit accessible links.
- [ ] Non-root Pages deployment and direct hash navigation work.
- [ ] No runtime GitHub API calls, CDN assets, remote fonts/icons, analytics or exposed secrets.
- [ ] GPU failure falls back to usable list; no leaked resources after unmount.
- [ ] Reduced motion and responsive layouts tested.
- [ ] Benchmark recorded with actual device/dataset; quality limits documented.
- [ ] All required tests pass and known limitations listed.
- [ ] README explains setup, data schema, import/offline distinctions and licensing.
- [ ] Optional importer/service worker disabled unless their separate gates pass.

### 23.2 Potential future work (after v1)

- Build-time repository snapshot importer with reviewable PRs.
- Curated collections such as `Best lightweight runtimes` or `Unreal Engine performance research` as optional navigable overlays.
- A graph path between related projects (explicit edges only), dependency direction toggles, neighborhood exploration.
- Alternate layout algorithms (radial skill tree, nested subcategories), stored per-layout baselines.
- Local saved views, shareable filter URLs and optional browser-side favorites that do not alter the canonical catalog.
- Fully offline PWA installation and cached local data export.
- Export curated repository subsets as Markdown/JSON, using local data only.
- Optional locally built semantic index if measured query failures warrant it; keep model-generated relations clearly labeled, not factual dependencies.

### 23.3 Final architectural recommendation

**Vue 3 + TypeScript + Vite + PixiJS 8 + pixi-viewport + build-time D3-force + local Fuse.js/token search.**

Use PixiJS as a lightweight 2D world renderer, not as the entire application framework. Use Vue for UI and accessibility, a stable generated JSON bundle for data/layout, and GitHub Pages for deployment. Start with a useful vertical slice, then deliver semantic zoom, animation and visual polish as measured enhancements. The catalog must remain a practical tool for finding repositories; visual novelty should reinforce that purpose rather than compete with it.

---

## 24. References

Official documentation checked while preparing the design (2026-12-01). Links are references for implementation; they are not runtime dependencies of RepoAtlas. Recheck exact APIs against the project's pinned versions. All architecture, data structures, snippets beyond the documented API usage, thresholds, tasks and performance budgets are proposed design work, not validated production measurements.

- [PixiJS 8 — Application and initialization](https://pixijs.com/8.x/guides/components/application)
- [PixiJS 8 — Ticker](https://pixijs.com/8.x/guides/components/ticker)
- [PixiJS 8 — Render loop](https://pixijs.com/8.x/guides/concepts/render-loop)
- [PixiJS 8 — Performance tips](https://pixijs.com/8.x/guides/concepts/performance-tips)
- [PixiJS 8 — Render groups](https://pixijs.com/8.x/guides/concepts/render-groups)
- [PixiJS 8 — Bitmap text](https://pixijs.com/8.x/guides/components/scene-objects/text/bitmap)
- [pixi-viewport — API and setup](https://viewport.pixijs.io/api/)
- [pixi-viewport — Viewport class](https://viewport.pixijs.io/api/classes/Viewport.html)
- [pixi-viewport — IViewportOptions](https://viewport.pixijs.io/api/interfaces/IViewportOptions.html)
- [pixi-viewport — IDragOptions](https://viewport.pixijs.io/api/interfaces/IDragOptions.html)
- [pixi-viewport — IWheelOptions](https://viewport.pixijs.io/api/interfaces/IWheelOptions.html)
- [D3 — Force simulation and static layouts](https://d3js.org/d3-force/simulation)
- [Vue — Reactivity and external state integration](https://vuejs.org/guide/extras/reactivity-in-depth.html)
- [Vite — Static deployment guide](https://vite.dev/guide/static-deploy.html)
- [GitHub — Custom GitHub Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

Additional implementation documentation to consult when locking dependencies:

- [Fuse.js](https://www.fusejs.io/)
- [Zod](https://zod.dev/)
- [Vitest](https://vitest.dev/)
- [Playwright](https://playwright.dev/)
- [GitHub REST API](https://docs.github.com/en/rest)
- [MDN — Service Worker API](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API)
- [W3C — WCAG 2.2](https://www.w3.org/TR/WCAG22/)

---

**Implementation status:** This document is a technical specification and proposed work breakdown. The application has not been built, the illustrative code fragments have not been compiled together, and the benchmark targets have not been measured. Complete Phase 0 first to verify library versions and APIs before committing to the full implementation. The actual catalog, final visual style and device performance requirements remain owner decisions.
