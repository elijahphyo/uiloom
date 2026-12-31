# Device appearance simulation

## Choose an authored or test viewport

Canvas and Flows show the device profiles enabled for the current canvas in Canvas Settings. Add only intentionally supported design sizes; another viewport need not become an authored screen or workflow. Prototype starts with the selected authored viewport and can switch its live frame to another named Phone, Foldable, Tablet, or Desktop test preset without modifying the manifest, nodes, or authored device. See [review controls](review.md).

The catalog in `src/device-presets.mjs` contains curated logical dimensions. A hardware profile supplies intended cutout, logical safe-area values, pixel ratio and pointer information where known. These are simulation references, not verified hardware emulation. Generic insets and cosmetic frame options are approximations. A mismatched cutout is a stress test, not an assertion about that device. Foldable profiles include open/closed configurations and, where applicable, a physical obstruction (for example the spanned Surface Duo hinge). Viewport segmentation and native fold posture APIs are not emulated.

Example matching portrait profiles:

| Profile | Logical size | Top / bottom safe area |
| --- | --- | --- |
| iPhone 14 / 16e notch | 390 × 844 | 47 / 34 px |
| iPhone 14 Pro / 15 / 16 island | 393 × 852 | 59 / 34 px |
| iPhone 16 Pro / 17 / 17 Pro island | 402 × 874 | 62 / 34 px |

The iPhone 17 and 17 Pro share the 402 × 874 logical display profile; iPhone 17 Pro Max shares the 440 × 956 profile. These are grouped display simulations, not independently measured hardware. Named sizes and matching insets are curated from [Chrome DevTools device emulation](https://github.com/ChromeDevTools/devtools-frontend/blob/main/front_end/models/emulation/EmulatedDevices.ts) and [Firefox Responsive Design Mode](https://firefox-source-docs.mozilla.org/devtools/responsive/devices.html). [Apple layout](https://developer.apple.com/design/human-interface-guidelines/layout), [status bars](https://developer.apple.com/design/human-interface-guidelines/status-bars) and [iPhone specifications](https://support.apple.com/en-us/111829) inform safe-area and cutout conventions. UILoom renders original illustrative status vectors, not actual OS graphics, live battery/signal state or an Apple UI kit.

## Use the source-supported safe area

App previews in Canvas, Flows and Prototype expose CSS custom properties `--uiloom-safe-area-top`, `--uiloom-safe-area-bottom`, `--uiloom-safe-area-left`, and `--uiloom-safe-area-right` with zero fallbacks outside the simulation. Static served CSS `env(safe-area-inset-*)` expressions are adapted to these variables without writing the source. Dynamic CSS and native browser APIs remain host-controlled. Do not draw a status bar, cutout or home indicator in app HTML/React, or double-pad regions that already consume insets. Their appearance and visibility belong to UILoom.

The validated `window.__UILOOM_DEVICE__` snapshot and `uiloom:device` event expose the current logical geometry, simulated insets, profile, intended pixel ratio, pointer type and fold metadata. Native `devicePixelRatio`, pointer media queries, dynamic viewport units and OS/browser appearance remain host values. Prototype's accessibility review can increase root text scale or reduce CSS animation and transition duration, but does not change OS accessibility preferences, browser media queries or JavaScript-driven animation. Verify actual responsive behavior, keyboard focus, touch targets, contrast, scrolling and meaningful recovery; test real native devices separately when precision matters.

## Web page layout and browser chrome

App screens use the logical viewport. Canvas and Flows apply the same app safe-area simulation and device preferences as Prototype and show noninteractive status, cutout and home indicator overlays. The Canvas/Flows eye toggle hides visual chrome only; Prototype retains its configured device chrome and the same insets. Status icon tone follows sampled solid CSS backgrounds in all three app views. Do not reserve those insets twice. Full-page Web artboards remain browser-chrome-free document previews; the initial viewport is marked on long pages, and Prototype is the accurate browser chrome and scroll simulation. Web nodes use full-document artboards: a separate hidden measurement iframe at the logical viewport reports a bounded natural document height, with a minimum of the logical device height. This automatic measurement is transient and does not move nodes or write metadata. The visible Canvas iframe may reflow viewport-height CSS differently when expanded; use Prototype at the actual test viewport to inspect exact scrolling and viewport-height behavior.

Browser appearance presets (Safari, Firefox, Chromium) reproduce approximate original toolbar arrangements, not browser engines or native UI assets. Safari on phone offers Compact, expanded Bottom and Top; Firefox and Chromium offer top/bottom arrangements; non-phone profiles offer top or hidden. Back, Forward, Reload and local route displays use the prototype's own declared history. No arbitrary external URL bar, browser tabs, shared browsing or native permission features are provided. The logical viewport stays fixed when chrome expands/collapses.

The gold guide represents CSS content insets. The purple guide represents the actual floating overlay separately. At a 393 × 852 portrait test size with a 59px status inset, these illustrative expanded settings are used:

| Profile / position | Reserved top / bottom content inset | Lower obstruction |
| --- | --- | --- |
| Safari Compact | 59 / 0 px | Floating pill, 48px tall with 32px lower gap |
| Safari Bottom | 59 / 0 px | Floating panel, 124px tall with 14px lower gap |
| Safari Top | 119 / 0 px | Floating lower controls, 48px tall with 28px lower gap |
| Chromium Bottom / Top | 59 / 124 px or 107 / 76 px | Fixed bars |
| Firefox Bottom / Top | 59 / 138 px or 119 / 80 px | Fixed bars |

These are simulator choices calibrated against UI references, not official hardware/browser measurements. Other profiles vary with actual simulated geometry.

Visual reference links: [Safari iPhone layout](https://support.apple.com/en-gb/guide/iphone/ipha9ffea1a3/26/ios/26), [Safari Mac toolbar](https://support.apple.com/guide/safari/customize-the-safari-window-ibrw1012/27.0/mac/27), [Chrome Android position](https://blog.google/products-and-platforms/products/chrome/address-bar-position-change/), [Firefox Android toolbar](https://support.mozilla.org/en-US/kb/toolbar-firefox-android), [Firefox iOS toolbar](https://support.mozilla.org/en-US/kb/toolbar-firefox-ios), and [Firefox iOS address placement](https://support.mozilla.org/en-US/kb/how-move-address-bar-firefox-ios). User-provided reference screenshots informed simulation proportions; they are not embedded or distributed.

### Scroll-driven chrome and overlay clearance

The live web frame reports coalesced document/nested scroll direction. Downward scrolling can collapse the toolbar; reverse movement, reaching the top, or tapping the compact control expands it. Chromium Bottom uses a flat reserved 53px compact strip; compact Chromium/Firefox Top uses approximately 29px under status; Safari Top uses a floating compact capsule. Native timing, inertia and precise engine behavior are not emulated.

- `--uiloom-overlay-clearance-top` and `--uiloom-overlay-clearance-bottom` expose initial/terminal scroll clearance so the top and end of a page remain reachable. Top clearance can remain stable while current obstruction changes. For example Safari Compact's bottom clearance changes from 80px expanded to 41px collapsed.
- `--uiloom-overlay-obstruction-top` and `--uiloom-overlay-obstruction-bottom` describe actual current visible obstruction, separately from safe-area/content insets. Use for source-owned fixed/sticky controls when appropriate.
- Ordinary root document scrolling can receive neutral runtime leading/trailing spacers. A source-owned nested scroller or custom layout marked with `data-uiloom-document-root` or `data-uiloom-overlay-managed` handles clearance itself; do not add both runtime and manual padding. An end-pinned document is anchored to its new end when metadata changes, within browser limits.
- Status icon tone uses an approximate validated solid CSS-background contrast hint, not native pixel sampling. A gradient/image background may need explicit source styling. Round/Sharp cosmetic frame corners do not change safe areas.

References: [WebKit dynamic viewport units](https://webkit.org/blog/12445/new-webkit-features-in-safari-15-4/) and [obscured content inset discussion](https://bugs.webkit.org/show_bug.cgi?id=301756).

## Input and dialogs

UILoom leaves native document scrolling and scrollbar styling to the host browser and authored CSS. The frame sandbox suppresses synchronous native `alert()`, `confirm()` (false) and `prompt()` (null), and does not grant arbitrary external navigation/real permission prompts. Use accessible in-page dialogs or an explicitly authored asynchronous adapter, not invented prompt responses or weakened sandbox boundaries. Treat prototype source as executable; only open trusted local code.

Mobile/tablet live preview supports optional touch-like mouse drag. Movement below six logical pixels is treated as a native click/tap; above that, the nearest eligible scroller can scroll, and the post-drag click is suppressed. Real touch, wheel and keyboard, desktop use, editable inputs and native drag controls remain native. This is not touch-event or native inertia emulation; passive Canvas previews are unaffected. Custom drag controls can opt out with `data-uiloom-touch-scroll="off"`.

References: [WHATWG simple dialogs](https://html.spec.whatwg.org/multipage/timers-and-user-prompts.html), [iframe sandbox](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe), [scrollbar-width](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/scrollbar-width), and [scrollbar-color](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/scrollbar-color).
