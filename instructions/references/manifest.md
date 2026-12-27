# UILoom manifest and authoring reference

The canonical project manifest is `uiloom.json`. For a regular project it lives at `.uiloom/uiloom.json`, alongside source and local assets. The runtime reads and validates it through `/__uiloom/project`; `PUT` replaces the complete valid document atomically. You can also edit the JSON directly. Keep original stable IDs when changing labels or layout. Version 1 permits a new project with no screens, nodes, edges, or flows, but at least one device is required.

## Minimal example

```json
{
  "version": 1,
  "name": "My checkout",
  "platform": "mobile",
  "devices": [{"id":"phone", "name":"Phone", "width":393, "height":852}],
  "screens": [
    {
      "id":"cart", "name":"Cart", "source":"cart.jsx", "renderer":"react",
      "devices":["phone"],
      "variants":[{"id":"default", "name":"Default", "kind":"default", "status":"implemented", "fixture":{"items":2}}],
      "actions":[{"id":"checkout", "name":"Checkout"}]
    },
    {
      "id":"checkout", "name":"Checkout", "source":"checkout.jsx", "renderer":"react",
      "devices":["phone"],
      "variants":[{"id":"default", "name":"Default", "kind":"default", "status":"implemented"}],
      "actions":[]
    }
  ],
  "nodes":[
    {"id":"phone-cart", "screen":"cart", "variant":"default", "device":"phone", "x":0, "y":0},
    {"id":"phone-checkout", "screen":"checkout", "variant":"default", "device":"phone", "x":550, "y":0}
  ],
  "edges":[{"id":"go-checkout", "from":"phone-cart", "action":"checkout", "to":"phone-checkout"}],
  "flows":[{"id":"buy", "name":"Checkout", "start":"phone-cart", "edges":["go-checkout"]}]
}
```

`cart.jsx` can use a real callback rather than a hardcoded link to another component:

```jsx
export default function Cart({ fixture, navigate }) {
  return <main><h1>Cart</h1><p>{fixture.items} items</p><button onClick={() => navigate('checkout')}>Checkout</button></main>;
}
```

`checkout.jsx` is a separate screen component, not a separate copy of the application. HTML screens use `renderer: "html"` and a relative `.html` source. Their graph preview provides `window.__UILOOM__` with `fixture`, `screen`, `variant`, and `device`; call `window.uiloomNavigate('action-id')` to emit a navigation action. Prototype source runs in a browser frame. No production network or credentials are required to use fixture data.

## Manifest rules

- `product`: optional `app`, `website`, or `mixed` (App + Website). The `platform` (`mobile`, `website`, `desktop`) is required; if `product` is omitted, `platform: website` derives Website, otherwise App. Device targets are independent of product type. Device IDs are project-defined with logical `width`/`height` in pixels; a screen's `devices` must refer to project devices.
- Screen `surface`: `app` or `web`; explicit for every screen in mixed projects. Single-product screens may omit it and inherit the product; incompatible explicit surfaces are rejected. When converting an older workspace to mixed, assign existing screens their previous effective surface. Keep screen IDs and nodes intact when adding device targets; do not discard in-use devices.
- `screens`: unique IDs; require one canonical variant with ID `default` and kind `default`. Additional named normal states may also use kind `default`, with distinct IDs and case-insensitively unique names. Add variants only as needed. `source` is a relative HTML or JSX/TSX file. Variants can optionally override `source` within the same renderer type. Implemented variants must have a source; a draft screen or variant may be `unhandled` with no source.
- Semantic variant `kind`: `default`, `loading`, `empty`, `error`, `partial`, `blocked`, `success`, `custom`. `fixture` is optional JSON object passed to the entry component. Dialogs, sheets, offline and specific error or recovery cases can be named according to their actual behavior. `default` is normal content. `success` should mean a completed action, not merely a normally populated screen.
- `nodes`: unique IDs; reference a screen, its variant, and one allowed device. `x`/`y` are canvas coordinates. Optional `height` is the initial website artboard fallback. The workspace dynamically measures web document height at the selected fixed logical viewport, never below viewport height; automatic measurements remain transient, not saved graph edits. Prototype stays at the logical viewport with scrolling.
- `edges`: unique IDs; `from` and `to` are node IDs, `action` is a registered action on the source screen. Connections must stay in the same device lane. Connections can converge, branch from distinct actions, or cycle for retry and recovery. An optional `waypoint: {"x": 500, "y": 230}` stores a user-adjusted bend in absolute canvas coordinates; omit it (or use `null`) for automatic routing. An optional `routing` field (`"freeform"` or `"orthogonal"`) records the visual route style; omit it for default freeform curves. Auto-organize may set orthogonal routes and optional `routePoints`, an ordered list of 1 to 8 finite canvas-coordinate points for persisted corners. `routePoints` is valid only for orthogonal routes. An optional `cornerRadius` (finite 0–48 canvas pixels) rounds orthogonal corners for workflow organization; omission or zero retains sharp corners. It is valid only with orthogonal routing. Routing style and waypoints are layout metadata, not part of action semantics. Agents should preserve existing manual routing metadata but never need to generate it. A given source/action must have one destination in a particular named flow.
- `flows`: unique IDs; `start` is an existing node ID and `edges` are existing edge IDs. Different flows can reuse a screen, state, or edge. Keep flow membership distinct from semantic conditions; no dedicated palette per flow name.

Use `status: "unhandled"` to explicitly record work still to do. An unhandled source does not return a runnable preview. A variant may be registered without any canvas node until it is needed; this avoids making dozens of unnecessary state artboards. Preserve unrelated IDs, variants, authored layout positions, and links on updates.

## Multiple canvases (versions)

A workspace may contain independent named canvases that share the project screen, variant, device, and tweak registries. In a single-canvas manifest with no `boards` array, the root `nodes`, `edges`, and `flows` are the original canvas, shown as Version 1. Opening it does not change the file.

When explicitly creating a second canvas, move the original graph into the first board unchanged and add the second board. The root graph arrays must then be empty; do not keep two active copies of the original graph. `boards` must be a nonempty array with unique IDs and case-insensitively unique names:

```json
"nodes": [],
"edges": [],
"flows": [],
"boards": [
  {"id":"version-1","name":"Version 1","nodes":[...],"edges":[...],"flows":[...]},
  {"id":"version-2","name":"Version 2","nodes":[],"edges":[],"flows":[]}
]
```

The `...` placeholders stand for existing unchanged graph entries. The first valid explicit migration saves the original file bytes once as `uiloom.before-boards.json` in the project folder; it is a backup, not a second active graph. Board-local node, edge, and flow IDs can repeat across canvases. Every edge source and destination, flow start, and flow edge must resolve inside its containing canvas. The active canvas is a viewer preference; Prototype uses that canvas's graph. Keep unrelated canvases, positions, links, and flow metadata intact when editing one canvas.

Reusing a screen definition shares its actual component and variants across canvases. If Version 2 changes the implementation while Version 1 must stay distinct, create a separate screen/variant/source definition and reference it only from Version 2. Canvases are not automatic source-code snapshots or a replacement for version control.
## Optional live Tweaks

The Prototype Properties sheet can display a project's declared preview data controls. Add a root-level `tweaks` array when there are meaningful live values to expose:

```json
"tweaks": [
  {"key":"weeklyHours", "label":"Weekly hours", "type":"number", "default":12.5, "min":0, "max":168, "step":0.5, "screen":"home"},
  {"key":"displayName", "label":"Display name", "type":"string", "default":"Fieldnotes"},
  {"key":"reminders", "label":"Reminders", "type":"boolean", "default":true},
  {"key":"result", "label":"Refresh outcome", "type":"select", "default":"success", "options":[{"value":"success","label":"Success"},{"value":"error","label":"Error"}]}
]
```

Keys are unique safe identifiers. `screen` is an optional registered screen ID restricting where the control appears; values remain preview-session data. Number defaults and bounds are finite, step is positive when supplied, and select defaults must be one of their unique string-valued options. String defaults can be empty. Declare only values your actual source consumes; avoid secrets or real personal data. Editing a tweak does not modify the graph, nodes, state fixtures, or source files.

Preview source reads the validated initial values from `window.__UILOOM_TWEAKS__` and can listen to `window.addEventListener('uiloom:tweaks', handler)`; `event.detail` is the complete immutable declared-value snapshot. For React, initialize the local value from that snapshot and subscribe in an effect, cleaning up on unmount. For HTML, update the relevant content directly from the event. The runtime accepts only parent-origin session messages and validates declared keys and values; undeclared keys are not passed through this tweak event. No source reload is required. Old manifests without `tweaks` need no changes.
## Dynamic website artboard height

Web source is measured in a separate passive frame at the actual logical target viewport, using `__board_preview&__board_measure`. Normal document scrolling needs no markup changes. If the page intentionally scrolls inside a fixed root shell, put `data-uiloom-document-root` on its natural content element (not the clipped scroller) so measurement sees the entire content. Keep fixed fixture heights out of that element. The probe observes layout changes, content mutations, load events, and fonts, reports each distinct bounded height to its parent, and can shrink back to the viewport minimum. Maximum measured height is 100,000 logical pixels for practical limits. The workspace uses the result transiently; this does not alter graph node positions or saved metadata. Prototype remains scrollable at the logical viewport.

The expanded visible Canvas frame is separate from its fixed measurement frame. Some arbitrary source styles (for example `100vh` on large sections or viewport-height media queries) may reflow differently when displayed in the expanded frame. This design measures the correct logical viewport and avoids feedback loops; it is not a pixel-exact full-page screenshot renderer. Keep the natural web document content independent of expanded frame height where possible. A full-page capture backend would be a separate improvement.
## Prototype device appearance and safe areas

Prototype Preview can simulate device chrome and logical safe-area insets. Live graph renderer source may consume CSS custom properties `--uiloom-safe-area-top`, `--uiloom-safe-area-bottom`, `--uiloom-safe-area-left`, and `--uiloom-safe-area-right` with `0px` fallbacks. The default is zero, and Canvas passive previews are unchanged. Use these values only in the appropriate app layout regions, not as duplicate global padding on an already-inset shell.

For example, `padding-top: calc(16px + var(--uiloom-safe-area-top, 0px));`. The validated active-device snapshot is available as `window.__UILOOM_DEVICE__`; listen to `uiloom:device` if code needs to react. Values are simulated CSS logical pixels, not native OS/browser environment insets. Web surfaces additionally accept simulated browser address bar placement (none, top or bottom) through the device appearance snapshot; app surfaces reject browser-bar placement. This is visual chrome and CSS space simulation, not a change to browser identity, native user agent, or operating-system status. The bridge accepts only the same-origin parent of the live frame and bounds values to its logical viewport. Appearance changes neither persist to graph metadata nor modify source files. Live web previews report coalesced real document/nested scroll direction for automatic chrome collapse. They do not intercept wheel/touch or send scroll messages from passive Canvas frames.

The preview exposes `--uiloom-overlay-clearance-top` and `--uiloom-overlay-clearance-bottom` for initial and terminal content spacing. Upper initial clearance may remain stable; bottom clearance follows the current expanded/collapsed chrome (for example 80→41→80px). It exposes current `--uiloom-overlay-obstruction-top/bottom` separately for source-owned fixed/sticky controls. These are independent of `--uiloom-safe-area-*`. Ordinary root documents receive neutral runtime leading/trailing spacers; nested documents using `data-uiloom-document-root` or custom layouts with `data-uiloom-overlay-managed` consume the variables themselves and opt out of automatic spacers. A document already at its scroll end stays aligned to the new end after clearance changes. The actual logical viewport remains the same size. Adaptive status icon tone is an approximate solid CSS-background contrast hint rather than native pixel sampling; gradients or images may require explicit source styling. See [device appearance](device-appearance.md) for simulation details.
## Local server endpoints

- `GET /__uiloom/project`: current validated manifest; 404 means no manifest has been created yet.
- `PUT /__uiloom/project`: complete JSON manifest. Invalid references or ambiguous links are rejected without replacing the existing file.
- `GET /__uiloom/updates?since=N`: debounced source revision updates (`revision`, `files`, `sources`, `error`). `sources` identifies the affected rendered entries, including fixture changes; position-only graph edits leave it empty.
- `POST /__uiloom/reload`: explicit rebuild and source invalidation for manual Reload; preserves the manifest, camera/layout metadata, and last working compiled output if compilation fails.
- `GET /__uiloom/render?screen=cart&variant=default&device=phone`: resolves source and fixture for the requested screen. Unsupported/unhandled variants return 404. Optional `__board_preview` disables CSS animations and transitions in passive previews.

These are local loopback APIs, not a published remote service. The existing implementation currently compiles source entries together; it does not promise per-file builds, cross-route arbitrary React state persistence, or device-native emulation. Long page height is currently explicit. Test actual rendered user journeys before calling them complete.

## Explorer inventory

Explorer discovers actual exported React source modules under project-local components and src/components folders; it lists files, not registered component instances. Assets are discovered under assets, src/assets, and public/assets: supported image, font, audio and video files only. Hidden directories, dependencies, tests and symlinks are excluded. Raster images may show a bounded local thumbnail; no source execution, component registration, or manifest fields are needed. Empty folders or projects show an empty list. This inventory is read-only and scoped to the active design project, not its parent application or unrelated local files.
