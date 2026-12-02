# RepoAtlas repository dialog restyle plan

Make clicking a repository star feel like opening a close-up of that star. The modal should immediately answer what the repository does, where to open it, and which related project to look at next. The galaxy remains visible around it.

This plan covers repository details opened from a star, search, a related-project link, or a shared URL. It builds on the current native dialog, catalog, map controls, and repository routes. Category circles still focus their region.

## 1. Visual direction

Use a retro-futuristic observatory treatment. The dialog borrows the clicked star’s color for its glyph and one thin accent at the rim. It sits on dense ink-blue glass so the nebula outside can remain visible and the text stays readable. Use a subtle glow on the silhouette and active controls. Keep the main reading surface quiet and untextured.

| Element | Proposed treatment |
| --- | --- |
| Surface | Near-opaque navy `#101529`, with a soft cool edge and a restrained category tint in the upper corner. Desktop backdrop around 65–75% ink opacity. |
| Identity | A 48–56 px gradient star with the same category hue and provenance mark as the map. Show owner in a smaller line and repository name as a clear heading. The accessible heading gives the full owner/name. |
| Type | Display title at 28–36 px on desktop and 24–28 px on narrow screens. Space Mono or the existing local mono stack for owner, metadata labels, and button hints. Body text starts at 15–16 px with generous line height. |
| Accent | Cyan `#00FFFF` for the primary action and keyboard focus. A repository’s category color identifies its star and relationship accents. Keep text near-white `#EAF3FF` and support status with words. |
| Shape | One panel with a 16–20 px radius, thin dividers, and clear spacing around groups. Desktop width starts at 46–50 rem with gutters and capped height. Mobile uses the same modal docked to the bottom with safe-area padding. |
| Content | Show real purpose, categories, language, license, curated notes, and relations where available. Keep Archived visible when true. Let longer or optional metadata follow the main actions. |

## 2. Layout and reading order

```text
┌──────────────────────────────────────────────────────────┐
│  star   vuejs/                                      Close │
│         router                                            │
│         External · Featured                              │
│                                                           │
│  Connect Vue views to URL paths and browser navigation.  │
│  Frontend frameworks · Routing                           │
│                                                           │
│  [ Open on GitHub ↗ ]  [ Focus in map ]  [ Share ▾ ]       │
│                                                           │
│  Related repositories                                     │
│  Depends on       vuejs/core                         →    │
│  [ More details ▾ ]                                       │
└──────────────────────────────────────────────────────────┘
```

- **Header.** Keep Close in the upper right with a visible label and generous target. Give long repository names room to wrap. A real category-colored star links the header to the map.
- **Summary.** Lead with purpose, with description as the fallback. Put distinct supporting description or curated notes in **More details**. Show only a few useful metadata values near the top.
- **Action row.** Give the GitHub link visual priority. Place **Focus in map** and **Share** beside it on desktop. On mobile, give GitHub the first row and the two secondary actions the second row. Keep the same reading and keyboard order.
- **Related repositories.** Use full-row links with readable relation labels such as **Depends on** or **Used by**. Include a short relationship description when curated. Group long lists behind **Show more related repositories**, with up to four visible initially. The current dialog updates in place when a related repo opens.
- **More details.** Put optional notes, secondary tags, license, snapshot timestamps, and supporting descriptions in a single disclosure. Omit empty fields. On mobile, keep the heading and close control visible while the body scrolls. Leave room for the bottom safe area and browser chrome.

## 3. Button behavior

| Action | Presentation | Result |
| --- | --- | --- |
| Open on GitHub | Filled cyan with dark text and a small external-link cue. Keep a visible text label. | Opens the validated repository URL in a new tab. Returning to RepoAtlas finds the same repository dialog open. |
| Focus in map | Quiet outline with an obvious focus indicator. Appear when the renderer is ready and the repository is visible. | Close the modal, release map input, then center the repository. Manual gestures keep their current ability to interrupt the move. |
| Share | Quiet button with a disclosure caret and expanded state. | Reveal **Copy atlas link** first, then **Copy GitHub URL** in a compact inline strip. Keep the modal open. |
| Close | Persistent text button in the header, with an optional small close icon. | Close the dialog once and return to the opener or the map. Escape follows the same path. |
| Show in results | Contextual button in a small notice shown for a filtered-out repository. | Remove only the constraints excluding this repository. Leave the dialog open, update the notice, then make **Focus in map** available if the renderer is ready. |

Use consistent 44 px minimum targets, clear text labels, and visible `focus-visible` styles. Hover can brighten the rim, and press can shift the surface by 1 px for about 80 ms. Keep labels and geometry steady during feedback. Place **Link copied** beside the copy controls and announce it politely. If clipboard access fails, show the selected URL in a labeled read-only field and focus it. Clear stale copy feedback when navigating to another repository.

## 4. Click flow and motion

```mermaid
flowchart LR
  Star["Click or tap a repository star"] --> Modal["Open details immediately"]
  Search["Enter on a search result or open a shared URL"] --> Modal
  Modal --> Related["Open a related repository in the same modal"]
  Related --> Modal
  Modal --> Share["Show copy actions inline"]
  Share --> Modal
  Modal --> Focus["Close, unlock map, then center the star"]
  Modal --> Close["Close, then restore opener focus"]
```

| Interaction | Proposed motion |
| --- | --- |
| Star click with a usable on-screen anchor | Start the existing star selection ring immediately. Carry a small colored halo from the star’s screen point to the header glyph over 180–220 ms. Reveal the modal surface with opacity and a 10–14 px translation over about 160 ms. Use one decorative overlay and no full-window zoom. |
| Search, shared link, or missing anchor | Open with the same short panel fade from its resting position. Opening from a URL or failed renderer remains immediate. |
| Mobile | Use a short upward reveal of about 140–170 ms in the docked modal. Tap remains sufficient to open. Use the existing explicit Close control and avoid adding swipe dismissal in this pass. |
| Following a related project | Keep the panel, backdrop, and modal focus scope mounted. Change heading and content immediately. Fade the new content in over about 120 ms and reset the scroll position. |
| Close or Escape | Return map input and focus promptly. If the origin is still visible, let its selection ring fade on the map for about 120 ms. Skip the ring when the repository is filtered, gone, or offscreen. |
| Focus in map | Close first, then reuse the existing camera movement. Keep the destination star highlighted and preserve cancellation on drag, wheel, or pinch. |
| Reduced motion | Show and dismiss immediately. Keep the color, focus outline, and selected ring as static feedback. Apply preference changes during any active transition. |

Open the native dialog and focus its heading as soon as the repository is selected. Motion is decorative. Use only opacity and transforms for the opening cue. A canceled or stale cue clears on dismiss, route change, viewport change, or a newer selection. Keep the modal backdrop from taking an accidental close when a pointer release ends a map gesture. Use the native focus scope and restore a meaningful focus target when the opener is unavailable. [W3C modal dialog guidance](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)

## 5. Implementation slices

| Slice | Work | Verification |
| --- | --- | --- |
| 1. Panel and content hierarchy | Update `RepositoryDetailsDialog.vue`. Add the star identity, summary, related rows, quiet disclosures, and responsive modal geometry. Reuse catalog content and local assets. | Capture desktop and narrow mobile states with short and long names, sparse metadata, archived items, and a long related list. Check 200% zoom and no horizontal scrolling. |
| 2. Action design and sharing | Restyle primary, secondary, and contextual actions. Move copy controls into one inline Share disclosure. Keep clipboard fallback and existing GitHub, filter, and map behavior. | Tab through, open Share, copy both URLs, deny clipboard access, open GitHub, reveal an excluded repository, and confirm the focus button appears only when applicable. |
| 3. Star-to-dialog motion | Pass one optional, fresh projected star anchor through the existing scene click callback and App opening path. Reuse category color. Keep one modal instance and route ownership. Manage transition cancellation and reduced motion. | Compare star click, search Enter, touch, shared URL, renderer fallback, rapid Close, and Back/Forward through related projects. Check selection and camera handoff frames. |
| 4. Production review | Run unit tests, type checking, and the `/RepoAtlas/` preview. Use screenshots and a short interaction recording to tune spacing, contrast, and transition speed. | Verify keyboard, enhanced and static sky, reduced motion, narrow touch, and WebGL-disabled fallback. Record before/after screenshots on the same repo and viewport. |

## 6. Release checklist

- [ ] A repository star click opens the dialog on the first click. Drag and pinch continue to navigate the map. Category-region clicks still fit the category.
- [ ] Name, purpose, and the GitHub action are visible at 390 × 844 and 1440 × 900. Long or missing content does not clip the close control.
- [ ] Share works with keyboard and touch. Clipboard denial exposes a selectable URL. No old copy message appears after following a related project.
- [ ] Related navigation, shared URLs, and browser Back/Forward still resolve the intended repository. Opening a route never waits for the renderer.
- [ ] The focused heading, Tab order, Escape, and opener restoration work during fast transitions. The map does not receive gestures through the modal.
- [ ] Body text meets a 4.5:1 contrast target. Essential control boundaries and focus indicators are checked at 3:1 against their adjacent colors. Check against both sky modes and forced colors. [W3C contrast minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [W3C non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
- [ ] Motion remains brief and optional. The first actionable frame does not wait for the origin animation. The static fallback retains the same controls and readable hierarchy.
