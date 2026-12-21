# Zero-To-Hero visual audit (2026-12-02)

Method: headless Chromium at 1280x720 and 1280x800 against a fresh dev server, with `tools/browser/` scripts
(`verifyZthLayout.mjs`, `shotPhone.mjs`, `shotTown.mjs`, `auditZthScreens.mjs`).

## Fixed this pass
- Hub bottom cards and tabs clipped or scrolled sideways: now wrapped, vertically scrolling.
- Panels and toasts sat under the top bar: positioned from the measured bar height. Covered by `verifyZthLayout.mjs`
  (23 checks at two sizes, with a negative control).
- Status chips scrolled sideways: now wrap, collapsed to 8 with a "+N more" toggle.
- Activity cards showed a bare bullet for 432 of 469 activities: keyword-derived icons (`activityIcon.js`).
- Low-contrast text on the difficulty and story title screens.
- Escape closes hub panels.
- Phone: rounded gradient tiles, redrawn glyphs, bezel and notch, dimmed backdrop, pinned dock, home bar.
- Go out map: street grid with routes, river, buildings, parks, zoom and pan, route preview on hover, Metro tab.
- Em dash in the campaign letter footer.

## Open
- Life path and campaign letter screens overflow a 720 px viewport by about 6 px (page scroll, not clipping).
- Metro tab is the generated regional map; it is not yet linked to travel or to hub places.
- Offshore tab only appears while the offshore career is active.
- Street routes are drawn on the plan grid; travel time still uses `roadKm` (1.25 x straight-line distance).
- Pack panels were not re-audited one by one; `auditZthScreens.mjs` opens them by id and crashes on navigation.
- Phone apps other than Messages, Phone, Settings and the store are mostly "Nothing here yet" placeholders.
