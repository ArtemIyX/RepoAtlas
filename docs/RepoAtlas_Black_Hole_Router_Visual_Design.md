# RepoAtlas black-hole routers

Technical design for the next DEV-2 visual slice. Values below are starting points for implementation and review.

## 1. Design decision

Make the Web router read as a black hole at map overview. Give it a large opaque shadow, a tilted disk of warm plasma that bends over the far side of the silhouette, and a weak uneven halo. The shadow should grow as much as the glow. At selection, the disk and its two routes briefly respond together, then settle while the camera centers the router. Region suns stay luminous and roughly spherical so they read as a different kind of object.

Build a local analytic WebGL shader in the existing Pixi scene. Use **Event Horizon** for the shape, occlusion and one-sided brightness. Use **Eclipse Glow** for the soft, uneven falloff. Use a static Pixi Graphics silhouette on Android, coarse-pointer devices and narrow viewports. Keep route motion on those devices where reduced motion permits it.

## 2. What the references contribute

| Reference | What the source does | What RepoAtlas should borrow |
| --- | --- | --- |
| [Radiant Event Horizon](https://radiant-shaders.com/shader/event-horizon) | A standalone WebGL renderer follows curved light paths in a Schwarzschild model, accumulating light from crossings of the disk. Its source permits up to 200 integration steps per ray. The reference models the disk and applies directional brightening. [Source](https://raw.githubusercontent.com/pbakaus/radiant/main/static/event-horizon.html) · [Technical walkthrough](https://radiant-shaders.com/learn/event-horizon) | Build a continuous front band, a visibly bent far-side arc and an opaque shadow. Give the approaching side a broad brightness advantage. Use analytic masks across a small quad. |
| [Radiant Eclipse Glow](https://radiant-shaders.com/shader/eclipse-glow) | Angular and radial noise produce uneven corona rays. The effect includes a localized diamond highlight, an inward-to-outward warm ramp and a cursor response. [Source](https://raw.githubusercontent.com/pbakaus/radiant/main/static/eclipse-glow.html) | Use broad angular asymmetry and a warm-to-cool falloff at low intensity. Keep the localized flare optional and tied to the selection sweep. The solar corona, grain and cursor-tracking spotlight would compete with map content. |
| [NASA accretion disk visualization](https://svs.gsfc.nasa.gov/13326) | Viewing angle changes how the disk appears around the shadow. The approaching and receding sides differ in brightness. | Judge the shape first on a frozen frame. The bright side should read before any motion. Use projected effects as visual cues without claiming a physical simulation. |

The shipping gallery examples own their own canvas and time loop. Event Horizon also renders its own opaque backdrop. RepoAtlas needs a local scene object that follows pan, zoom, map clipping and depth order, with transparent pixels outside the router. Keep external demos as references. If upstream implementation is copied or adapted, pin and record the commit and path, carry the copyright and MIT permission notice with the adapted source and distribution, and verify any additional file-specific notices. An original implementation of the visual model avoids maintaining a second renderer. [Radiant repository](https://github.com/pbakaus/radiant) · [Published license](https://github.com/pbakaus/radiant/blob/main/LICENSE)

## 3. Current implementation and why it reads small

- [routerBlackHole.ts](../src/atlas/routerBlackHole.ts) draws a mesh with half-size `1.45 × radius`. For Web's authored radius of 38, the shadow edge sits near `0.31 × 55.1`, or about **17 world units from the center**. Its visible disk reaches roughly 50 world units at the tips before rotation. The silhouette is much smaller than the colored footprint.
- A high-frequency sinusoid across the flattened disk produces evenly spaced bright stripes. The far-side arc is primarily a concentric rim. In small renders these cues read as a ring around a small black circle. The front band should vary in thickness and visibly cover part of the near side of the shadow.
- [cosmicMapRoutes.ts](../src/atlas/cosmicMapRoutes.ts) clips routes at authored circles. The flat mobile disk, tilted desktop disk and route endpoints therefore follow different outlines even though they start with the same radius. Changing only the mesh size can make the routes enter visibly bright plasma or stop in a gap.
- [mapRouterControls.ts](../src/atlas/mapRouterControls.ts) sizes the native focus control and positions its label from the authored radius. [mountAtlasScene.ts](../src/atlas/mountAtlasScene.ts) uses the radius in canvas hit testing and implements recentering. Sizing, clipping, labels and hit testing need one geometry contract.
- [layout/baseline.json](../layout/baseline.json) keeps independent region geometry and repository positions. The Web router is separately authored in [map-navigation.json](../data/map-navigation.json).

## 4. Larger Web router and map fit

Use **58 world units** for the authored router radius `R`, up from 38, and move Web from **(428, 198)** to **(455, 198)**. Keep the two route destinations, Frontend frameworks and Development tooling. Retain the current region and repository placement for the first pass.

| Quantity | Current placement | Proposed placement |
| --- | ---: | ---: |
| Distance from center to frameworks circumference | 54.78 world units | 81.74 world units |
| Distance from center to tooling circumference | 105.74 world units | 78.76 world units |
| Nearest gap after subtracting the authored router radius | 16.78 world units | 20.76 world units |
| Nearest gap if the brightest disk reaches `1.03R` | — | 19.02 world units |
| Nearest margin beyond a `1.24R` light extent | — | 6.84 world units |

Distances use center-to-center Euclidean distance less the destination region radius. The authored circle at the old coordinate would overlap the frameworks circle by about 3.22 world units at `R = 58`. The proposed coordinate leaves roughly symmetric room for both branches and keeps the black hole between its destinations. The proposed light envelope remains inside the current overall atlas bounds. These are geometry calculations against the present catalog baseline. See [layout baseline](../layout/baseline.json) and [camera framing](../src/atlas/atlasCamera.ts).

### Projection targets

Use projected world size for the main glyph. Camera zoom is already enough to make selection feel larger. Dimensions are estimates in CSS pixels from the current fit formula, before antialiasing and perceptual brightness. Focus values assume the camera starts at overview and zooms to `1.35 × fitScale`.

| Viewport and state | Shadow diameter | Bright disk width | Design check |
| --- | ---: | ---: | --- |
| 1440 × 900 desktop overview | ~58 px | ~113 px | Shadow is about 1.8× the current width. |
| 1440 × 900 desktop focused | ~78 px | ~152 px | Both highlighted route segments stay readable. |
| 1280 × 720 desktop overview | ~46 px | ~89 px | Far arc still reads as a distinct bent lobe. |
| 390 × 844 phone overview | ~16 px | ~31 px | Simplified silhouette stays recognizable. Give the primary target a diameter of at least 44 CSS px when it does not conflict with a nearer target. |
| 390 × 844 phone focused | ~22 px | ~42 px | The core remains dark even against a bright region edge. |

Keep a maximum visual envelope of `1.24R`. A quad half-size of `1.30R` leaves transparent padding. Use an authoring check for overlap between the visible envelope and regions or other routers. Start with a conservative circular test and an actionable placement error that names the colliding objects. Keep the authored circle as the starting point for picking. Expand the nominal touch target in screen space, preserve repository-first hit priority, and resolve router-router overlap to the nearest visible router. Treat decorative glow as non-interactive.

## 5. Desktop shader specification

### Coordinate contract

Pass quad geometry in world space with the existing camera transforms. Convert UV to router-local coordinates, then rotate into disk space by about **−13°** in Pixi screen coordinates. One local unit equals the authored router radius. Define the sign of the foreground explicitly, for example positive local Y in the Y-down scene. Keep tilt, shadow and visible envelope definitions identical for rendering and route clipping. Floor the radial length at a small epsilon in normalized coordinates before division.

| Component | Initial values | Blend and shape |
| --- | --- | --- |
| Shadow | Radius `0.53R`. Base near-black `#07060D` | Fully opaque inside the silhouette. Use a transition around the edge scaled by the projected raster pixel size. Brightness changes should leave the center opaque. |
| Far-side lensed arc | Starts at the outer disk shoulders and rises to about `0.70R` above the center. Visible thickness `0.055–0.10R` | A bent band with shared plasma texture. Draw behind the shadow, then blend into the shoulders. Use a continuous curve and fade its tips through the main disk. |
| Primary rim | Radius `0.56–0.60R`. Nominal half-width near `0.02R` | Thin and uneven. Keep the top shoulder more visible and let the near side fade beneath the foreground band. |
| Front disk | Outer tips about `±1.03R`, inner radial cutoff near `0.44R`. Crosses the lower shadow near `y = +0.15R` | Use a tapered, tilted band. Vary thickness from roughly `0.06R` at the tips to `0.16R` in the brightest middle. Render in front of the shadow where the foreground mask permits it. |
| Corona | Weak near the lensed arc and disk shoulders. Reaches zero by `1.24R` | Broad angular variation, with slightly longer tails on one shoulder. Keep it below the brightness of either destination sun at their cores. |
| Palette | Hot `#FFF1D6`, amber `#FFAA66`, ember `#D46B43`, outer violet `#533555` | Use white only on a small section of the hottest filament. Sweep amber into ember, then violet through the faint edge. Avoid applying the dominant category hue to the whole router. |

### Appearance at map scale

```text
                             lensed far-side band
                                ╭──────────╮
                             ╭──╯          ╰──╮
Frameworks rim ─────────────╼───╲  SHADOW  ╱───╾───────────── Tooling rim
                                  ╲══════╱
                               front plasma band
                                     Web
```

The long strokes in the sketch are map routes. Their inner tips meet the tilted outer disk, while the near band crosses in front of the bottom of the shadow. The far-side band rises behind the top. Prioritize this silhouette in a monochrome review first, then add the asymmetric brightness and color. The mobile glyph should preserve the same three major shapes at reduced detail.

### Mask and compositing order

1. **Coordinates and edge smoothing.** Compute local radius, angle and tilted disk coordinates. Pass the projected raster scale into the shader and derive a stable band width from it. This keeps edge smoothing available when the renderer compiles the shader using a GLSL profile without derivative functions. Widen any rim or filament that would fall below roughly one raster pixel and reduce its intensity as it widens. Fade the silhouette and all emissions to transparent before the quad boundary.
2. **Back disk and far-side band.** Project the disk into two continuous lobes. Approximate the far-side lobe with a curved centerline, a width-varying mask around it and tapered shoulders. Use the same advected flow field on both lobes so animation appears to travel through one disk. A small secondary arc may be added near the silhouette after the primary read is stable.
3. **Shadow and rim.** Composite the opaque disk-shaped shadow over the rear layer. Put a narrow rim outside it. Use a directional brightness ramp across both the rear lobe and near band. Begin with a broad **1.6–2.1×** bright-to-dim ratio before highlight compression. Keep the hotspot fixed in disk space as the material moves through it.
4. **Foreground plasma.** Overlay a warped near-side band across the lower shadow. Use a stable low-frequency density field, two or three irregular filaments and slow radial shear. Drive noise with local rotating coordinates to avoid pixel swim during pans. For polar sampling, make the longitude periodic with a wrapped or circular coordinate basis to remove the seam.
5. **Halo and output.** Accumulate soft emissive masks and apply a gentle highlight rolloff. Composite the shadow so the backdrop cannot shine through it. Return premultiplied RGBA for Pixi normal blending. Outside the artistic envelope the output should be transparent black. Confirm no dark quad edges, additive haze over labels or doubled alpha on faint colored glow. Test over both a near-black sky and a bright nebula patch.

Use a soft analytic curve for the lensed arc and a few low-frequency noise samples in the first version. At overview remove detail that aliases, keeping large forms readable. Keep all geometry anchored to the map. Any future background distortion would require a separately profiled local sample of the sky before map content, to avoid warping labels and routes. The first release implies lensing through the disk shape.

### Suggested Pixi integration

- Keep the effect in the existing WebGL renderer as a centered `Mesh` with a shared `GlProgram` and per-router uniforms. Anchor geometry and artistic dimensions should come from the same world metrics as the fallback. Inspect the render pipeline against the installed Pixi version. [PixiJS Mesh guide](https://pixijs.com/8.x/guides/components/scene-objects/mesh)
- Reuse the scene ticker. Pass `timeSeconds`, a stable per-router seed, projected scale, selection progress and a hover progress value. Derive hover from the existing input hit test. Update uniform values in place. Start with a one-pass shader, a single quad and no background capture, bloom pass, independent animation loop or new WebGL context.
- Keep the fallback visible during shader initialization. Use explicit ownership for shared shader and geometry resources. Per-router disposal releases per-router resources, while the feature releases shared resources after the last user. Handle failures when GPU programs are actually compiled or first rendered, not only exceptions while constructing objects. Confirm failure behavior on a forced compile error.
- Cull routers whose entire visual extents are off-screen. Keep screen-space widths stable across render-resolution changes. Skip pulse redraws and freeze the effect clock in hidden documents. Clamp unusually long deltas on resume. Retain a stable still frame under reduced motion and a static simplified glyph when the detailed renderer is unavailable.

## 6. Motion and interaction

| State | Router | Routes and camera |
| --- | --- | --- |
| Idle | Slow differential plasma motion. Suggested initial pace is one visible revolution every **14–22 s**, with thinner inner filaments flowing a little faster. No movement of the center or periodic full-disk brightness swings. | One faint traveling highlight per route at most. Keep the baseline visible. |
| Hover and keyboard focus | Ease up over **140–180 ms**, fall back over **200–260 ms**. Brighten the nearest rim very slightly on hover. Keep keyboard focus clear with a real, visible outline. | Route weight stays at idle. Suppress hover while dragging or pinching. |
| Activated by click, tap or Enter | Keep the geometric radius steady. Brighten the near disk by roughly **10–20%** and move one low-intensity highlight across the shoulder over **260–360 ms**. Settle into a stable selected rim. | Center with the existing camera focus flow. Highlight directly outgoing routes only. Begin one coordinated pulse on both Web branches, with duration driven by length and a shared initial phase. |
| Selected | Warm highlight stays readable on the rim. Avoid a repeated flare. | Persistent brighter line weight with low-amplitude travel. Category labels and repo targets remain legible. |
| Reduced motion | Use fixed plasma and immediate hover/focus/selected cues. | Use static strokes and immediate camera focus through the current reduced-motion path. |

Disable cursor-driven highlights on touch. Keep mouse, touch and keyboard on the same logical selection path. Keep escape, empty-space clearing and node/region activation consistent with the graph. Use the current real router button and its pressed state. Place the router caption below the visible dark body with a **6–8 CSS px** gap from its projected bottom. Compute the caption from visual geometry, independent of the minimum touch target. Avoid adding panels or additional controls.

## 7. Thin routes and clean joins

- Retain the semantic constraint that every navigation connection originates at a router. Router-to-region and router-to-router links are valid. Keep direct region-to-region navigation links absent and keep repository strokes local to their region.
- Clip the destination to the existing region boundary. For router ends, use the same local rotation and a tuned elliptical luminous envelope. Start with semi-axes `(1.03R, 0.56R)`. For unit route direction `d` rotated into disk coordinates, use `t = 1 / hypot(d.x / a, d.y / b)`. Clamp that result to `[0.60R, 1.03R]` so a near-vertical join does not cross the dark shadow. Blend near-horizontal desktop joins toward the visible front disk shoulder so there is no gap between the stroke and the tilted plasma. Derive the mobile envelope from its flat, simplified shape and apply the same intersection method.
- Draw the paths beneath the router glyph, extending **2–4 CSS px** inside the luminous join and feathering the first **4–8 CSS px** of the visible stroke if a hard seam remains. Clamp both inset and feather to a fraction of the available segment length for tight gaps. Omit degenerate segments with a diagnostic during data validation or scene preparation.
- Use approximately **0.75 CSS px** idle and **1.5 CSS px** selected. The selected pulse may reach **1.8 CSS px** briefly. Convert scene width using projected CSS pixels per world unit. Use opacity and warm color as secondary hierarchy cues. Keep rounded line caps and omit arrowheads.
- Drive the pulse by projected distance, around **28–42 CSS px/s** idle. Favor a soft fading streak and avoid snapping one bright point from destination to origin. For short segments cap the streak to roughly **25% of length**. Keep the existing route graph and hit testing independent from the cosmetic pulse.
- Check low and high zoom. At high zoom a centered router can already fill the view and hide its destinations. Keep zoom on focus when both branch lines are visible. If a click starts with a route endpoint outside the safe viewport, fit the router plus the selected branch join points to the available viewport, clamped by the existing camera limits. Keep that fit centered on the router. Full destination circles need only be framed at overview.

## 8. Mobile and degraded rendering

Use vector Graphics through the existing renderer. Draw a large opaque shadow, a warm near crescent, one raised far arc and a sparse outer glow. Share the authored radius and approximate the desktop silhouette within the available pixels. No animated shader, ray tracing or extra canvas on Android. Cache geometry and rebuild only when geometry or selected style changes. Preserve inexpensive route pulses on supported devices when motion is allowed.

Switch to simplified graphics on Android, coarse pointer, narrow viewport or failure of a desktop shader or compatible renderer. Keep mouse/keyboard routes available on a narrow desktop window. Test rotation and resizing in both directions. If the entire map renderer is unavailable, the existing application fallback serves repository navigation. Distinguish that case from a working map using simpler router graphics.

## 9. Performance and acceptance

For the first pass, budget one draw per visible router, one analytic fragment pass, no full-screen render target, and no dynamic mesh allocation per frame. A square with half-size `1.30 × 58` projects to about **193 × 193 CSS px** at 1440 × 900 router focus, or about **149k covered raster samples per frame at DPR 2** before clipping or early-outs. This is a coverage estimate. Shader ALU, blending and device behavior need measurement. If the map gains many routers, prefer lower-frequency detail on small projected glyphs and cap concurrent detailed draws before considering a different technique.

Benchmark a production build on the same window and device with identical catalogs and sky settings. Record `requestAnimationFrame` timings over 20 s each at overview, on focus, and during pan/zoom. Use available GPU timing to isolate the router layer, with warm-up and disjoint samples discarded. Initial targets on an integrated desktop GPU are **≤1 ms median incremental GPU cost** for the visible Web router at 1080p DPR 1 and **≤2 ms** in the DPR 2 case. Compare against both the existing renderer and the simplified variant. If the target fails, reduce filament/noise detail first. Mobile acceptance requires a physical Android run after the eventual Pages release. Emulation can cover style and input before then.

| Pass | Acceptance |
| --- | --- |
| Geometry | At `R = 58`, both authored routes resolve and have nonzero visible length. The bright disk and halo fit between regions. Conservative clearance checks cover synthetic overlap, tight layouts and router-to-router pairs. |
| Visual | Review 1440 × 900, 1280 × 720 and 390 × 844. Capture idle, hovered, selected, focused and reduced-motion states. Shadow, far-side arc and foreground band are individually visible at desktop overview. Compare against region suns and both quiet/bright sky patches. |
| Stability | Pan and zoom at DPR 1 and 2. No crawling pixel-width rings, discontinuous texture seam, square halo boundary, or label jump. The shadow stays fixed on click. |
| Input | Mouse, touch and keyboard center and select the same router. Empty-space and Escape clearing work. Repository hits retain priority. A partially clipped router or minimum touch radius does not block a nearby repository. |
| Robustness | Background tabs and reduced motion freeze ripple and plasma clocks. A forced shader error leaves a usable vector router. Resize, remount and context-loss recovery do not duplicate resources or break navigation. |
| Build | Run `npm run validate:data`, `npm run generate:atlas`, `npm run test:unit -- --run` and `npm run build -- --base=/RepoAtlas/`. Compare generated routes and extents. A router-only placement change should not require refreshing the category/repository layout baseline. |

## 10. Implementation sequence

1. **Sizing and route geometry.** Author the relocated Web router, add shared router metrics and update clipping, camera framing, hit tests and label placement. Approve static desktop and mobile silhouettes before shader tuning.
2. **Desktop shader and fallback parity.** Build the shadow, far-side image, near disk and premultiplied compositing. Tune with the same camera at overview and focus. Add corona and irregular shear after the fixed-frame shape passes review.
3. **Motion and failure handling.** Connect hover/selection progress, coordinated route pulses, motion preferences and desktop fallback. Verify GPU failure after initial construction and test repeated map mount/unmount.
4. **Review and performance.** Capture the before/after and desktop/mobile state matrix, track GPU timings and run the data/build checks. Postpone scene-color lensing and live geodesic integration until a separately measured design warrants either.

During review, turn off motion and compare the silhouettes side by side. The proposed router should read from its dark shadow and folded disk before its glow, movement or label catches the eye.
