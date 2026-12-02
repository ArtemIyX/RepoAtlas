# RepoAtlas cosmic graph design plan

RepoAtlas fills the viewport with a navigable map of repository stars and category regions. Visitors can explore it by moving through space, typing a purpose or repository name, and inspecting a star without leaving the map.

This is the visual and interaction plan for the next milestone on `DEV-2`. The current catalog, accepted layout positions, local search ranking, repository dialog, and shareable URLs are the starting point.

## Visual direction

Use a retro-futuristic observatory palette. Start with deep navy-black `#050611`, cool text `#EAF3FF`, bright cyan `#00FFFF` for the active search target and keyboard focus, and magenta `#FF006E` for the selected star. Keep category hues recognizable across stars and regions. Use Space Mono or a local monospace fallback for the corner text and large search query. Reserve strong glow for the visitor’s next target. Background stars are smaller, dimmer, and visually distinct from repositories.

The signature interaction is a star turning into a readable preview. Its rim brightens, the preview grows from the star’s position, and neighboring paths briefly light up. Selection settles into a persistent ring. The stars feel suspended in a moving field because the backdrop, halos, and region textures drift at different speeds. Repository centers stay fixed in world coordinates, so a moving highlight never changes where to click.

Take the attached card as a content and hierarchy reference. Keep its repository name, provenance, short purpose, and up to three useful tags. Use a dark translucent card with a thin category-colored rim and a short tether to the star. On a constrained viewport the card can flip above or below the anchor.

The two ShaderToy links are visual references for the atmosphere. Their preview pages were unavailable during this review, so this plan describes an original procedural background. Keep the shader, textures, and fonts local to the static build. [Reference 1](https://www.shadertoy.com/view/fdyfDm) · [Reference 2](https://www.shadertoy.com/view/MtcGDf)

## Screen composition

| State | Visible contents |
| --- | --- |
| Exploring | Full-viewport graph. Upper left shows RepoAtlas and the real repository count. Bottom-left text explains the most useful controls. Corner text has generous safe-area insets and no panel background. |
| Hovering | One anchored preview card. Neighboring stars, their connections, and the relevant category rim respond. |
| Searching | Large query text over the upper part of the graph. The matching count and one active result name sit under it. Matching nodes remain bright, the active candidate gets a ring, and other stars and edges dim. |
| Inspecting | Existing repository dialog above the map, with details, relationships, and sharing. It opens immediately and returns focus on close. |
| Rendering unavailable | Transient or fallback search results and details remain accessible. A static cosmic background can frame this state. |

Suggested idle hints are `Type to search · Click a star · Drag to pan` and `Space to focus · Home to fit map`. Touch uses a plain-text Search affordance and `Tap a star · Drag · Pinch`. Use a real focusable control for Search even when it looks like corner text. Skip persistent navigation, visible result lists, filters, and side panels in the working graph. Preserve the existing filtering engine for transient search filters and the renderer fallback.

## Interaction design

```mermaid
flowchart LR
    Map["Explore graph"] -->|"Pause over a star"| Preview["Anchored preview"]
    Preview -->|"Move away or pan"| Map
    Map -->|"Type or open Search"| Search["Highlight ranked stars"]
    Map -->|"Click or tap a star"| Dialog["Repository details"]
    Preview -->|"Click the star"| Dialog
    Search -->|"Enter"| Dialog
    Search -->|"Escape"| Map
    Dialog -->|"Close"| Origin["Restore originating control"]
    Dialog -->|"Focus in map"| Focus["Close and center the star"]
    Focus --> Map
```

| Input or state | Visual response | Behavior and starting timing |
| --- | --- | --- |
| Idle star | Bright inner core, tinted radial gradient, faint outer glow. A small subset of visible halos drift or breathe out of phase. | Slow 5–9 s variation. Avoid flashing or changing a node’s hit radius. Provenance marks remain readable by shape. |
| Cursor passes nearby | A soft local field brightens nearby halos, tilts their sheen toward the cursor, and lightly bends dust motion. | Start with a 90 CSS px radius and at most eight visible stars. Use smooth falloff. Effects cannot change selection or search state. |
| Pointer enters a star | Core and rim brighten, with a small visual scale increase. One-hop connections become readable. | Highlight begins within 50 ms. After about 120 ms of steady hover, reveal the anchored card over 160–220 ms. |
| Pointer leaves | Core and edge emphasis settle. Card collapses toward the source star. | Allow roughly 100 ms if the pointer crosses the gap into the card. Then ease out over 180–240 ms. A fast sweep, drag, scroll, modal open, or target removal clears the preview promptly. |
| Click, tap, or Enter | A short outward ring and color change settle into the selected state. Use the same star tone for the dialog’s opening accent. | The dialog opens and receives focus immediately. The cosmetic pulse takes about 200 ms. On closing, return to the initiating control or map and leave a brief visual trace of the selection. |
| Focus in map | Modal closes, camera moves toward the target, and the ring marks the destination. | Reuse the current cancellable focus. Drag, wheel, pinch, or a newer target cancels it. Reduced motion snaps to the destination. |
| Connection at rest | Thin, low-opacity lines behind the stars. Stronger endpoints and brighter strokes distinguish relationships under inspection. | Keep base lines static. Animate a bounded set of adjacent edges by drawing a short traveling pulse or an outward wave on selection. Preserve direction only where the data defines it. |
| Category region | Transparent colored gas gradient, soft rim, and subtle texture drift. | The glow follows the cursor gently inside a region. A selected member warms its own region rim and sends one short ripple. Unrelated regions recede. Reuse shared gradient textures. |
| Region at overview | Category name, real count, compact cluster glow. | Click or tap the region to fit its members. Star hits win where regions and stars overlap. Advancing zoom reveals repo stars, while label budgets keep the overview legible. |
| Clear or escape | Active search/preview/selection emphasis dissolves. | Escape closes the topmost dialog or search state first. Clicking empty space clears transient graph emphasis. Home fits all visible map bounds. |

### Type to search on the graph

Printable input while the map or page is idle opens a real search input styled as 32–88 px text. `/` and Ctrl/Cmd+K are explicit entry points. Touch opens the same transient input from Search text. Use the existing ranked IDs for glow, count, candidate selection, and hit eligibility. Keep the camera still while typing. The top match becomes active, and Up/Down cycles the result order. Show the active repository name in text so the visitor can distinguish close matches even when stars overlap. For an offscreen active candidate, show its name and a small edge cue until the visitor focuses it.

Enter opens its details immediately. Space focuses the current target from the map, or fits the map when no target is active. Inside the search field Space remains a text character, and the transient hint can expose an explicit focus command. Escape clears search and returns to the graph. A real semantic input and accessible result options support screen readers and keyboard navigation. Provide a transient text results view on request and the existing results view when rendering is unavailable. Handle IME composition, paste, and editable focus before interpreting global shortcuts. Keep existing category/tag/provenance filters available in the transient search experience without adding a permanent facet sidebar.

### Motion priority

Details dialog takes precedence over search. Search takes precedence over hover. A drag, pinch, or wheel operation suppresses the hover card and resets proximity effects until the pointer settles. Selection and search rings take visual priority over a nearby highlight, and filtering clears hover on an excluded star. Never use a pulse or an expanding sprite as the interaction target. Use canonical positions and the existing input arbitration for click, drag, and pinch.

## Desktop, mobile, and motion modes

| Mode | Background | Graph effects |
| --- | --- | --- |
| Desktop full | One original procedural backdrop below the graph. Seeded star layers, a slow nebula gradient, and damped pointer parallax. Start at half resolution, cap update frequency near 30 Hz, and profile before adding finer noise. | Gradient cores, mouse proximity, preview morph, limited region drift, and a capped set of animated edge accents. |
| Mobile and low quality | Local static gradient and seeded star texture. Keep the same full-viewport graph and category colors. | Tap opens details. Keep clear selected and search rings. Remove proximity effects and limit edge and region animation. Start with DPR capped at 1.5. |
| Reduced motion | Static sky and region gradients. | Instant focus and state changes, or a very short opacity fade. Keep all semantic highlights and shortcuts. No parallax, traveling pulses, or breathing. |
| Renderer failure | CSS background and accessible search/results. | Details, relationships, and shared links continue working. |

Treat quality as a capability decision, with a conservative touch default and a persistent user preference in an existing transient surface if needed. Avoid user-agent checks. A shader compile failure falls back to the static background without taking down the graph. Pause decorative animation when the document is hidden. Apply changes to `prefers-reduced-motion` during active transitions.

## Renderer and state boundaries

- Vue owns search input, active candidate, selected repository, dialog, and URL history. Keep one modal and the current repository route contract.
- Pixi owns the graph, camera, textures, and visual effects. Use one ticker in this order: update camera, resolve visible and hit targets, advance cosmetic state, project the active DOM anchor, then render. Keep per-frame state outside Vue except the active overlay’s projected anchor. [PixiJS Ticker](https://pixijs.com/8.x/guides/components/ticker)
- Render the backdrop outside the viewport transform. Keep the region layer, edge batch, star batch, animated accents, and labels inside the world. Start with shared gradient textures and pooled pulses. Reuse base edge geometry, and update it only when effective visibility changes. Track shader and render resource cleanup when unmounting. [PixiJS performance guide](https://pixijs.com/8.x/guides/concepts/performance-tips)
- Keep the preview in one DOM overlay. Clamp it to the viewport and corner text, account for scroll offsets, and update its anchor after the camera on the same frame. Use a 10–14 px gap and flip sides when there is insufficient room. CSS owns the preview and dialog visibility transitions.
- Rank limited render slots by selected, hovered, active search candidate, featured, then stable ID or distance. Start with one card, up to 100 labels on desktop or 35 on mobile, and at most 24 desktop edge pulses. Tune with the authored catalog and 1,000-node fixture. Add a spatial index for proximity only if the visible-set scan misses the frame target.
- Keep far, explore, and inspect representations separated by hysteresis. A starting close-zoom label threshold is 28 screen px to enter and 24 px to leave. Use canonical projected sizes for these thresholds. Suppress overlapping labels with stable priority. Use category bounds for fit and retain existing deep links at every zoom.

## Implementation sequence

Each slice should leave a usable map. Start with the graph shell, star styling, hover, and search so the new design works before the atmospheric effects land.

1. **Full-viewport graph and corner text.** Replace the split layout with a viewport-filling canvas. Keep the existing discovery component reachable as a fallback while adding a transient search entry point. Check resize, safe areas, keyboard entry, and WebGL-disabled operation.
2. **Stars and preview.** Add shared gradient nodes, hover and unhover states, a bounded proximity field, and one anchored preview. Keep hit testing stable while zooming and panning. Verify quick pointer crossings, card placement at viewport edges, and pointer-to-touch switching.
3. **Selection and search presentation.** Wire query text, active candidate, filtered hit set, and keyboard navigation. Add the selected ring and dialog transition. Verify that typing keeps the camera still, Enter opens immediately, and manual gestures cancel explicit camera motion.
4. **Connection and category effects.** Add pooled one-hop pulses, calm base edges, a breathing region rim, pointer response, selection ripple, and category fit. Review category readability at overview and close zoom on the authored catalog.
5. **Desktop sky and adaptive quality.** Implement the original low-resolution shader, background parallax, static mobile alternative, and live reduced-motion handling. Simulate shader failure and verify the graph still works with the static sky.
6. **Production visual review.** Verify the complete journey under `/RepoAtlas/` using a desktop pointer, desktop keyboard, phone touch, reduced motion, and disabled WebGL. Check shared repository links and history. Capture before/after screenshots and a short hover/search/focus recording, then record measured performance.

## Acceptance targets

- At rest the graph fills the viewport. Only small corner text sits over it. Search, previews, and details appear on demand.
- Three states are easy to tell apart by shape, brightness, and motion. The nearby star softly responds, the hovered star opens a card, and the selected star gets a persistent ring.
- Idle graph geometry, hit targets, and deep links remain deterministic. Search updates matches without moving the map. A closed dialog leaves no stuck hover, camera gesture, or input lock.
- At a minimum capture 1440×900 desktop, 390×844 mobile, reduced motion, and static-fallback views. Check legibility in dense areas and for long repository names. Test one actual mid-tier phone for the quality decision.
- For the seeded 1,000-repository, 2,500-relation, 20-category fixture, start with p95 frame interval targets of 20 ms desktop and 40 ms mobile, under 50 ms visible hover response, and under 100 ms search-to-results. Record viewport, DPR, device, renderer, and quality. Reduce decorative work first when a target is missed.
- Production uses local assets and catalog data. Normal operation issues zero external asset or API requests, with explicit GitHub navigation still available.
