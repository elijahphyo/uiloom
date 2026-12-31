# UILoom manifest and authoring reference

The canonical project manifest is `uiloom.json`. For a regular project it lives at `.uiloom/uiloom.json`, alongside source and local assets. The runtime reads and validates it through `/__uiloom/project`; `PUT` replaces the complete valid document atomically. Direct file editing is supported only in a coordinated agent editing session for an initialized project; read the design guide first. Keep original stable IDs when changing labels or layout. Version 1 permits a new project with no screens, nodes, edges, or flows, but at least one device is required.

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
      "states":[{"id":"default", "name":"Default", "kind":"default", "status":"implemented", "fixture":{"items":["Sketchbook","Pencil"]}}],
      "actions":[{"id":"checkout", "name":"Checkout"}]
    },
    {
      "id":"checkout", "name":"Checkout", "source":"checkout.jsx", "renderer":"react",
      "devices":["phone"],
      "states":[{"id":"default", "name":"Default", "kind":"default", "status":"implemented"}],
      "actions":[]
    }
  ],
  "nodes":[
    {"id":"phone-cart", "screen":"cart", "state":"default", "device":"phone", "x":0, "y":0},
    {"id":"phone-checkout", "screen":"checkout", "state":"default", "device":"phone", "x":550, "y":0}
  ],
  "edges":[{"id":"go-checkout", "from":"phone-cart", "action":"checkout", "to":"phone-checkout"}],
  "flows":[{"id":"buy", "name":"Checkout", "start":"phone-cart", "edges":["go-checkout"]}]
}
```

Optional screen field `"themes": ["light", "dark"]` declares source-supported preview themes. Register the screen and every state once. The active theme is a viewer preference, independent of device, state, graph and source. A screen may explicitly declare only one theme; unsupported selections use its first declared theme. Legacy screens without this field keep their authored presentation. Do not introduce multi-theme support unless requested by the user; preserve existing authored themes. Do not declare a theme until the actual source implements it. Single-theme projects need no theme metadata, setup prompt or switcher.

Optional screen field `"liveStates": true` enables same-source, same-screen live state transitions for HTML; React defaults to live states. An opted-in HTML source supplies the callback described in [renderer authoring](react.md). It is not a new state kind or animation preset.

Optional `"liveGroup": "app-shell"` on separate screen definitions opts those screens into one persistent live renderer when their effective source, renderer, surface, supported device and theme declarations match. Each screen keeps its independent states, artboards, and authored navigation edges. React must accept `screen` and `fixture` props without keying the whole shell by screen; HTML must opt into live states and apply the new `screen` as well as `variant` in `uiloomApplyVariant`. Separate source files or groups still reload normally; passive previews remain independent.

Use a registered action in `cart.jsx`.

```jsx
export default function Cart({ fixture, navigate }) {
  return <main><h1>Cart</h1><p>{fixture.items.length} items</p><button onClick={() => navigate('checkout')}>Checkout</button></main>;
}
```

The destination `checkout.jsx` can start as a separate screen component.

```jsx
export default function Checkout() {
  return <main><h1>Checkout</h1></main>
}
```

HTML screens use `renderer: "html"` and a relative `.html` source. Their graph preview provides `window.__UILOOM__` with `fixture`, `screen`, `variant`, and `device`; call `window.uiloomNavigate('action-id')` to emit a navigation action. Prototype source runs in a browser frame. No production network or credentials are required to use fixture data.

## Manifest rules

- `product`: optional `app`, `website`, or `mixed` (App + Website). The `platform` (`mobile`, `website`, `desktop`) is required; if `product` is omitted, `platform: website` derives Website, otherwise App. Device targets are independent of product type. Device IDs are project-defined with logical `width`/`height` in pixels; a screen's `devices` must refer to project devices.
- Screen `surface`: `app` (App screen) or `web` (Web page), the only two screen types; explicit for every screen in mixed projects. Single-product screens may omit it and inherit the product; incompatible explicit surfaces are rejected. When converting an older workspace to mixed, assign existing screens their previous effective surface. Keep screen IDs and nodes intact when adding device targets; do not discard in-use devices.
- `screens`: unique logical screen IDs; require one canonical state with ID `default` and kind `default` for the expected ready render of each distinct screen (including named legal, not-found or confirmation screens). Screen roles are names, not enums; device and surface are independent of state kind. A state is scoped to its screen ID plus state ID, not to a device or canvas. Reuse that definition across responsive viewports and canvas instances; do not generate another Loading/Empty/etc. state simply for a second device. A distinct state needs different source or state intent, and similarly named states on different screens are independent. Additional named normal states may also use kind `default`, with distinct IDs and case-insensitively unique names. Add states only as needed. `source` is a relative HTML or JSX/TSX file. States can optionally override `source` within the same renderer type. Implemented states must have a source; a draft screen or state may be `unhandled` with no source.
### State kinds

`kind` is one of eight lowercase values. The canonical state requires both `id: "default"` and `kind: "default"`. Other named states may share any kind, including `default`. Give each a descriptive name and stable ID, such as `no-matches`. Pick the primary condition and put secondary details in the fixture.

| Kind | Meaning | Examples |
| --- | --- | --- |
| `default` | Expected ready interface | Untouched form, normal content, Free and Pro plan entries, dedicated receipt or 404 page |
| `loading` | Waiting for data or an operation | Initial load, refresh, pending submission |
| `empty` | A valid collection or query returned nothing | First-use list, no search matches |
| `error` | Failed operation or screen-level validation requiring feedback or correction | Payment failed in a sheet, failed initial offline request |
| `partial` | Some usable content or functionality remains during degradation | Cached data while offline, one unavailable section. Ordinary pagination is normal. |
| `blocked` | Progress requires a known prerequisite | Authentication, permission, consent, verification, plan eligibility |
| `success` | Explicit feedback that an action completed | Payment confirmed within checkout |
| `custom` | An independently reviewable interaction or domain state outside the other kinds | Navigation open, editing mode, bulk selection |

A separate Terms page is a screen. Open navigation leading to Terms can be a `custom` state, with an action for dismissal and one for the destination. Reuse existing states for recovery. Keep routine control behavior local. A modal displaying a declined payment still uses `error`. Avoid adding a kind for its presentation or another state just for a viewport.

`fixture` is an optional JSON object passed to the entry component. The source reads it or the state ID to implement the scenario. `kind` classifies the state. `status` describes implementation, with `implemented` and `unhandled` as its only values. Track verification and approval separately.

### Graph entries

- `nodes`: unique graph-instance IDs; reference a screen, its `state`, and one allowed device. A node is the placed preview of that definition on a canvas, so multiple responsive previews can refer to the same screen/state without creating duplicate logical definitions. Keep authoring of screens and states in the agent-owned source/manifest; users review those previews and record feedback in Canvas. `x`/`y` are canvas coordinates. Optional `height` is the initial website artboard fallback. The workspace dynamically measures web document height at the selected fixed logical viewport, never below viewport height; automatic measurements remain transient, not saved graph edits. Prototype stays at the logical viewport with scrolling.
- `annotations`: optional design-note array scoped to the current graph (inside each board, or at the root for a single canvas). Each note has `id`, `node` (the local node ID), normalized `x` and `y` fractions 0–1 from the top-left of the actual artboard content, optional `element` inspection metadata (tag, DOM selector, bounded text, DOM ancestry, optional observed data-component identifier and normalized visible element rectangle), and `text` (1–2000 characters). The node resolves the screen, state, and device. A note moves with its artboard, not with the canvas camera. Example: `{"id":"feedback-1","node":"phone-cart","x":0.4,"y":0.8,"text":"Make the checkout button more prominent."}`. Treat notes as user feedback. Resolve the node's screen/state/device and corresponding source entry; use the saved DOM selector/text/ancestry as a targeted locator for the actual rendered element, with normalized coordinates only as fallback. The DOM ancestry is not a React component stack. Inspect only the relevant output and source, instead of scanning unrelated screens or loading a full DOM export. Verify the selector still matches after source/layout changes before revising. Preserve notes unless the user asks to remove them; an explicit layout change may shift the relative content under a pin.
A collapsed group, its visible representative, arrow filter and camera belong to the local viewer. Store only the original placements and exact actions. Two journeys can share a display name. Identify them by board and flow ID. A shared edge has one source, trigger, target and route across all its owners. To redirect just one owner, create a new edge ID and substitute it only in that owner's edge list. Leave the reverse action and the other owners' layout intact.

- `edges`: unique IDs; `from` and `to` are node IDs, `action` is a registered action on the source screen. Connections must stay in the same device lane. Connections can converge, branch from distinct actions, or cycle for retry and recovery. An optional `waypoint: {"x": 500, "y": 230}` stores a user-adjusted bend in absolute canvas coordinates; omit it (or use `null`) for automatic routing. An optional `routing` field (`"freeform"` or `"orthogonal"`) records the visual route style; omit it for default freeform curves. Organize by Screen may set orthogonal routes and optional `routePoints`, an ordered list of 1 to 8 finite canvas-coordinate points for persisted corners. `routePoints` is valid only for orthogonal routes. An optional `cornerRadius` (finite 0–48 canvas pixels) rounds orthogonal corners for saved layout routes; omission or zero retains sharp corners. It is valid only with orthogonal routing. Organize by Workflow restores automatic routing for affected placements. Routing style and waypoints are layout metadata, not part of action semantics. Agents should preserve existing manual routing metadata but never need to generate it. A given source/action must have one destination in a particular named flow.
- `flows` have unique IDs. Each `start` identifies a placed preview and `edges` lists board-local edge IDs. Flows can share states and edges. Restrict playback to the chosen flow even when an action also exists elsewhere. Explore board includes all edges and requires an explicit choice between distinct destinations for the same source/action. Keep terminal and comparison states independent where appropriate.
- Flows groups placements by screen and device for display only. Canvas and Flows use the same `nodes`, coordinates and annotations. A shared line can display several actions. Each direction retains its own ID, action, destination, route and memberships. Never create a reverse edge just to implement history Back. State kinds do not imply transitions, outcomes or membership.

Use `status: "unhandled"` to explicitly record work still to do. An unhandled source does not return a runnable preview. A state may be registered without any canvas node until it is needed; this avoids making dozens of unnecessary state artboards. Preserve unrelated IDs, states, authored layout positions, and links on updates.

## Multiple canvases (versions)

A workspace may contain independent named canvases that share the project screen, state, device, and tweak registries. In a single-canvas manifest with no `boards` array, the root `nodes`, `edges`, and `flows` are the original canvas, shown as Canvas 1 with internal ID `version-1`. Opening it does not change the file.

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

The `...` placeholders stand for existing unchanged graph entries. The first valid migration saved via the viewer or project API backs up the original bytes once as `uiloom.before-boards.json`. Direct file edits skip this backup. Board-local node, edge, and flow IDs can repeat across canvases. Every edge source and destination, flow start, and flow edge must resolve inside its containing canvas. The active canvas is a viewer preference; Prototype uses that canvas's graph. Keep unrelated canvases, positions, links, and flow metadata intact when editing one canvas.

A canvas can declare a nonempty `devices` list of device IDs from the shared project catalog. Every placed node must use one of that canvas’s devices. Omitted lists are backward-compatible with the project catalog. Canvas settings select supported devices without modifying unrelated canvases; adding a device does not automatically create authored previews.

Reusing a screen definition shares its actual component and states across canvases. If Version 2 changes the implementation while Version 1 must stay distinct, create a separate screen/state/source definition and reference it only from Version 2. Canvases are not automatic source-code snapshots or a replacement for version control.
## Optional live Tweaks

The optional Debug panel in Prototype displays declared Data, Environment and Events controls independently of Prototype control. Add a root-level `tweaks` array when there are meaningful live values to expose:

```json
"tweaks": [
  {"key":"weeklyHours", "label":"Weekly hours", "type":"number", "default":12.5, "min":0, "max":168, "step":0.5, "screen":"home"},
  {"key":"displayName", "label":"Display name", "type":"string", "default":"Fieldnotes"},
  {"key":"reminders", "label":"Reminders", "type":"boolean", "default":true, "category":"environment"},
  {"key":"result", "label":"Refresh outcome", "type":"select", "default":"success", "options":[{"value":"success","label":"Success"},{"value":"error","label":"Error"}]},
  {"key":"receive-notification", "label":"Receive notification", "type":"event", "screens":["home"], "category":"events"}
]
```

Keys are unique safe identifiers. Optional `screen` (one registered screen ID) or `screens` (a nonempty list of registered IDs) restrict where the control appears; optional `states` narrows it to declared state IDs on each scoped screen; omit both for project-wide controls. Optional `category` is `data` or `environment` for values, and `events` for event triggers. Events have no default or persistent value; each click dispatches one validated `uiloom:event` with `event.detail.key` to the live source. Values remain preview-session data. Number defaults and bounds are finite, step is positive when supplied, and select defaults must be one of their unique string-valued options. String defaults can be empty. Declare only values your actual source consumes; avoid secrets or real personal data. Editing a tweak does not modify the graph, nodes, state fixtures, or source files.

Preview source reads the validated initial values from `window.__UILOOM_TWEAKS__` and can listen to `window.addEventListener('uiloom:tweaks', handler)`; `event.detail` is the complete immutable declared-value snapshot. For React, initialize the local value from that snapshot and subscribe in an effect, cleaning up on unmount. For HTML, update the relevant content directly from the event. The runtime accepts only parent-origin session messages and validates declared keys and values; undeclared keys are not passed through this tweak event. No source reload is required. Source handles scoped events via `window.addEventListener("uiloom:event", handler)`, validates the registered action, and uses the normal navigation contract when an event leads to another state. Connect only real actions that belong to a journey. Standalone comparison states can remain unconnected. For distinct role or subscription journeys, create separate named flows with explicit start nodes, use a declared Environment tweak value in the start state fixture, and reuse downstream nodes/edges only where the actual interaction matches. Selecting a flow applies its declared entry fixture values. Reset tweaks and Reset session retain the active flow's Environment values from its entry fixture, including on shared states. Selecting an Environment value switches to the unique matching flow when its start fixture explicitly declares that value for the current device/surface; shared states stay mounted, otherwise its entry opens. Environment switches are context selections, not graph actions. Shared state actions can resolve to distinct destinations per named flow. Do not invent edges connecting unrelated entries; terminal outcomes are optional and can be shared. Meaningful UI conditions should be authored and placed in Canvas as existing states (use Custom when appropriate) and connected in Flows through real actions; never invent a new Event or Animation state kind. Numeric/text variations and animation intermediates need no duplicate previews. Old manifests without `tweaks` need no changes.
## Dynamic website artboard height

Web source is measured in a separate passive frame at the actual logical target viewport, using `__board_preview&__board_measure`. Normal document scrolling needs no markup changes. If the page intentionally scrolls inside a fixed root shell, put `data-uiloom-document-root` on its natural content element (not the clipped scroller) so measurement sees the entire content. Keep fixed fixture heights out of that element. The probe observes layout changes, content mutations, load events, and fonts, reports each distinct bounded height to its parent, and can shrink back to the viewport minimum. Maximum measured height is 100,000 logical pixels for practical limits. The workspace uses the result transiently; this does not alter graph node positions or saved metadata. Prototype remains scrollable at the logical viewport.

The expanded visible Canvas frame is separate from its fixed measurement frame. Some arbitrary source styles (for example `100vh` on large sections or viewport-height media queries) may reflow differently when displayed in the expanded frame. This design measures the correct logical viewport and avoids feedback loops; it is not a pixel-exact full-page screenshot renderer. Keep the natural web document content independent of expanded frame height where possible. A full-page capture backend would be a separate improvement.
## Prototype device appearance and safe areas

Prototype Preview can simulate device chrome and logical safe-area insets. Live graph renderer source may consume CSS custom properties `--uiloom-safe-area-top`, `--uiloom-safe-area-bottom`, `--uiloom-safe-area-left`, and `--uiloom-safe-area-right` with `0px` fallbacks. The default is zero, and Canvas passive previews are unchanged. Use these values only in the appropriate app layout regions, not as duplicate global padding on an already-inset shell.

For example, `padding-top: calc(16px + var(--uiloom-safe-area-top, 0px));`. The validated active-device snapshot is available as `window.__UILOOM_DEVICE__`; listen to `uiloom:device` if code needs to react. Values are simulated CSS logical pixels, not native OS/browser environment insets. Web surfaces additionally accept simulated browser address bar placement (none, top or bottom) through the device appearance snapshot; app surfaces reject browser-bar placement. This is visual chrome and CSS space simulation, not a change to browser identity, native user agent, or operating-system status. The bridge accepts only the same-origin parent of the live frame and bounds values to its logical viewport. Appearance changes neither persist to graph metadata nor modify source files. Live web previews report coalesced real document/nested scroll direction for automatic chrome collapse. They do not intercept wheel/touch or send scroll messages from passive Canvas frames.

The preview exposes `--uiloom-overlay-clearance-top` and `--uiloom-overlay-clearance-bottom` for initial and terminal content spacing. Upper initial clearance may remain stable; bottom clearance follows the current expanded/collapsed chrome (for example 80→41→80px). It exposes current `--uiloom-overlay-obstruction-top/bottom` separately for source-owned fixed/sticky controls. These are independent of `--uiloom-safe-area-*`. Ordinary root documents receive neutral runtime leading/trailing spacers; nested documents using `data-uiloom-document-root` or custom layouts with `data-uiloom-overlay-managed` consume the variables themselves and opt out of automatic spacers. A document already at its scroll end stays aligned to the new end after clearance changes. The actual logical viewport remains the same size. Adaptive status icon tone is an approximate solid CSS-background contrast hint rather than native pixel sampling; gradients or images may require explicit source styling. See [device appearance](device-appearance.md) for simulation details.
## Local server endpoints

- `GET /__uiloom/project` returns the current validated runtime representation and its `ETag`. The runtime preserves compatibility names (`variants`, `variant`, `liveVariants`); persisted JSON uses `states`, `state`, `liveStates`. Do not mix old and new aliases in one input. HTTP 404 means no manifest exists yet.
- `PUT /__uiloom/project` accepts a complete manifest. Send `If-Match` with the exact tag from GET or the last successful PUT. Use `If-None-Match: *` for creation. Browser writes require a precondition. A mismatch returns HTTP 412. Read the current project and reconcile changes before retrying. The viewer can download a copy of pending edits on conflict. Supported browser mutation requests return HTTP 423 while the agent editing session is active. Direct file authors must coordinate their writes; revision checking and atomic replacement are not an OS file lock. Never retry a stale write blindly.
- `GET /__uiloom/updates?since=N`: debounced source revision updates (`revision`, `files`, `sources`, `error`). `sources` identifies the affected rendered entries, including fixture changes; position-only graph edits leave it empty. `agentEditing` indicates the active session or null.
- `GET /__uiloom/edit-status`: returns the active editing session or null after queued viewer writes settle.
- `POST /__uiloom/reload`: explicit rebuild and source invalidation for manual Reload; preserves the manifest, camera/layout metadata, and last working compiled output if compilation fails.
- `GET /__uiloom/render?screen=cart&variant=default&device=phone`: resolves source and fixture for the requested screen. Unsupported/unhandled states return 404. Optional `__board_preview` disables CSS animations and transitions in passive previews.

These are local loopback APIs, not a published remote service. The existing implementation currently compiles source entries together; it does not promise per-file builds, cross-route arbitrary React state persistence, or device-native emulation. Web heights are measured dynamically with an optional saved fallback. Test actual rendered user journeys before calling them complete.

## Explorer inventory

Explorer discovers actual exported React source modules under project-local components and src/components folders; it lists files, not registered component instances. Assets are discovered under assets, src/assets, and public/assets: supported image, font, audio and video files only. Hidden directories, dependencies, tests and symlinks are excluded. Raster images may show a bounded local thumbnail; no source execution, component registration, or manifest fields are needed. Empty folders or projects show an empty list. Inventory discovery is read-only and scoped to the design workspace. Separate asset controls can import images and create folders under `assets/`. Moodboard positions are stored in `moodboard.json`.

## Validation

`uiloom validate` checks the local manifest and implemented entry files without creating a workspace, updating agent guidance or starting a server. Use `--project <directory>` to check a selected workspace. Errors produce a nonzero exit. Warnings identify duplicate placements, unhandled destinations, ambiguous routes outside named flows and edges unreachable from a flow start. An intentionally unplaced state is valid. Validation does not compile components or exercise actions.

## Proposal and note metadata

Review records live in the optional project-level `proposals` array. Each references one registered logical state (unique pair of screen and state IDs, independent of devices and canvases):

```json
"proposals": [
  {
    "screen": "account",
    "state": "session-expired",
    "proposal": "Show a sign-in recovery state.",
    "decision": "pending"
  }
]
```

The state itself is registered under that screen's `states` with implementation `status: "unhandled"`. A draft can exist without a proposal. Approval requires a description. Legacy decisions without descriptions remain readable and produce validation warnings. Validation also flags implemented states with pending or rejected proposals. Text fields are plain text (maximum 2,000 characters); the user comment `note` additionally has a limit of 100 whitespace-separated words. Decision is independently `pending` (default), `approved`, or `rejected`; approval is not actual implementation. `acknowledged` is optional boolean (default false), not a verification flag. The agent acknowledges the precise revision only after handling the decision. A user decision/comment change resets acknowledgment and creates a fresh revision. Preserve identity and review history; never discard a rejection to avoid the user decision. Changed scope requires a new pending revision and explicit review.

Use the opaque revision returned by the review CLI for `--decide` and `--ack`. It covers the screen and state IDs, stored revision, description, comment and decision. `review --history <screen-id>` also supplies this token. The token remains valid across an implementation status change so a verified decision can be acknowledged. Preserve the optional managed `reviewedScope` field on decided records. It identifies the description and target that were reviewed. If those fields change under an existing scope, the validator returns the proposal to pending and clears acknowledgment. Older decisions without this field acquire it on the next validated save.

The ordinary review queue includes every unacknowledged approval or rejection, including an implemented state awaiting verification. Pending decisions appear under `review --pending`. The CLI refuses `--ack` on an approved unhandled state. Explicit `--defer` records `deferred` and hides the decision until requeued. Preserve managed `acknowledgedRevision`, `lastDecision` and `history`. A changed comment or decision invalidates acknowledgment. A changed description requires a new decision. Older records acquire this metadata on validated save. See the [design guide](../design.md#propose-and-decide-missing-states).

### Feedback records

Keep notes in the owning graph's `annotations`. Use the stable canvas ID plus note ID. The single-canvas ID is `version-1`. Existing point-only notes remain valid. Additional fields are optional.

| Field | Contract |
| --- | --- |
| `status` | `open` by default or `resolved`. The user decides when to close the thread unless they delegate. |
| `scope` | `preview` by default, `devices` for this state on all supported sizes, or `component` for an identified `element.component`. |
| `context` | Captured `screen`, `state`, `device`, `source`, positive viewport `width` and `height`, and `theme` of `light`, `dark` or `default` for an unthemed source. |
| `previousTargets` | Earlier anchors, each with `x`, `y` and optional `element` and `context`. Reattachment preserves earlier evidence. |
| `thread` | Ordered events with unique `id`, `author` (`user` or `agent`), `kind`, `text` (1–2,000 characters) and timestamp `at`. Both authors may reply, link, resolve or reopen. Agent kinds also include `question`, `blocked` and `verified`. User `edit` stores the previous wording and `reattach` records a target change. |
| `links` | Unique `{screen,state}` references to existing project proposals. A link never changes approval or note status. |

The CLI computes a content revision from the workspace, canvas, saved note and related preview definition. It changes after thread or target edits. Source file contents can still change separately. Recheck the actual rendered target before acting. Use the [feedback commands](../design.md#work-through-a-note) to append replies. Never infer approval from a thread label such as Ready for review.

### Compatibility

Older manifests with no review records remain valid. Legacy nested state `suggestion` records migrate to root-level proposals on the next validated save, and duplicate records for the same screen/state are rejected. Canonical persisted screen state arrays use `states`, graph nodes use `state`, same-source HTML opt-in uses `liveStates`, and tweak scopes use `states`. Legacy `variants`, `variant`, and `liveVariants` remain accepted on read. Write only the canonical spelling. If both spellings appear on the same record, their values must agree. Conflicts fail validation before any data is replaced. Renderer props, bridge callbacks and render URL parameters retain their original variant terminology for compatibility with existing source.

The transient `.agent-edit.json` session is not review metadata and must not be included in a design snapshot or committed to version control. Use the edit CLI rather than manipulating it directly.
