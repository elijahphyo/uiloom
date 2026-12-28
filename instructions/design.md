# UILoom

UILoom is an agent-first design workspace, not a production app or a visual component editor. The agent authors the prototype; the user reviews real rendered screens in the bundled workspace. No existing application is required. Integrating designs into an existing codebase or implementing an approved design in another technology is outside this workflow; use `uiloom instructions handoff` after explicit approval.

## Start or reopen

This is the canonical design instruction set printed by `uiloom instructions design`. Resolve relative documentation paths from the installed instructions directory (the command prints its absolute reference base). A `start` request initializes or reopens the current design workspace; do not infer a new design brief or existing-app integration.

1. Use Node.js 20 or newer. With the npm-installed CLI, run `uiloom init "Project Name"` to create and register the project-local workspace; `uiloom start` starts or reuses its detached server and prints its verified URL. Open or reload that URL ([host instructions](references/hosts.md)). No agent or model quota is needed to start an existing design. For source-checkout diagnostics, use `node src/serve.mjs`. Do not rebuild the prebuilt viewer per project.
2. The default workspace is `.uiloom/`. Use `--project <explicit-directory>` only for an explicitly selected design workspace or example. Set up App, Website, or App + Website and the intended logical device sizes. Keep `uiloom.json`, prototype source and assets under that workspace. Start empty instead of importing examples unless requested.
3. `uiloom init` and ordinary `uiloom start` manage the owning project's short `AGENTS.md` block. `start --project` opens the selected directory without installing guidance. For an existing project, `uiloom update` refreshes the installed CLI and registered projects’ managed guidance, using installed guidance if offline. Never edit the managed AGENTS.md block manually. Preserve unrelated instructions. Keep the installed viewer, server and compiler read-only during design. Never copy the viewer or install project hooks.

## Design from the brief

Identify the intended users, primary tasks, target devices and visual direction. Use realistic synthetic data and interactive controls. Reuse relevant prototype source when revising a design. Compatible UI libraries may be imported read-only. Keep production code, services and private data outside the design workflow.

| Request | First step |
| --- | --- |
| Create a prototype or journey | Check the brief and applicable scenarios below. |
| Revise a state or respond to Canvas notes | Locate the board, node, variant, effective source and relevant feedback. Preserve unrelated work. |
| Change screens, states or links | Read the [manifest contract](references/manifest.md) and the [source adapter](references/react.md). Read the latest manifest again before writing. |
| Review a design | Inspect actual previews and exercise relevant actions. Leave source unchanged for review-only requests. |
| Hand off an approved revision | Follow `uiloom instructions handoff` for the requested scope. |

### Review applicability and scenarios

Before designing a new product or journey, review the brief and any existing specification. Identify users/roles, goals, entry points, primary outcomes, alternate paths, failures, and recovery/exit outcomes. For a focused revision, review only affected scenarios. Keep this coverage check concise in the existing brief or task plan; no separate specification files are required.

Consider only relevant categories. Keep irrelevant ones internal.

- Core journeys: home or entry, navigation, discovery/search, primary task, detail/edit and result.
- Identity/account lifecycle: onboarding, sign-in, registration, verification, recovery, session expiry, profile/settings, sign-out and account deletion with confirmation/recovery as applicable.
- Support, consent/permissions, privacy policy and terms: use approved content or actual destinations. Record missing policy content or requirements; never invent legal text or claim compliance.
- Public Web routes: not-found/recovery; commercial journeys: purchase/checkout, confirmations, billing, cancellation/refund where relevant.

Report material gaps, deferred work and unverified scenarios. Avoid generating unrelated screens, exhaustive checklists or separate specification files.

### Choose a screen or a state

1. Choose the preview surface. App (`app`) uses an application viewport. Web (`web`) includes websites and browser-based applications. Device size is independent.
2. Give each independently navigable destination or distinct task a stable screen ID. Terms of Service, a dedicated receipt page and a dedicated 404 page each have their own canonical `default` variant. A blank form can be the expected ready interface.
3. Add a named variant for a condition on the same screen that needs independent review, comparison or playback. Use only the eight lowercase [state kinds](references/manifest.md#state-kinds). Several variants can share a kind. Choose the primary condition and express secondary details in the fixture.
4. Use `custom` for meaningful interaction or domain states outside the other seven kinds. Keep ordinary focus, hover, pressed states and transient controls local. Include entry, exit, cancellation or recovery where relevant. A closed state can reuse the existing default. Use one transition contract: trigger a named graph action, apply the resolved state in the existing source, and let the source animate it. Preserve the same mounted UI for meaningful interaction states wherever possible; see the [renderer transition contract](references/react.md).
5. Reuse screen and variant IDs across devices and canvases for the same scenario. Each placement gets its own node ID. Use `unhandled` for a registered draft. Keep testing and approval evidence separate from implementation status.

### Author the prototype

- Author one reusable default-exported React JSX/TSX screen or HTML page across its responsive targets and fixtures. Reuse real shared components (buttons, navigation, cards, patterns) when meaningful in `.uiloom/components/`; avoid compulsory component libraries for tiny or one-off prototypes. Keep screen definitions separate from reusable UI and styles. For genuine reusable components, mark the root with a descriptive data-component attribute when practical (for example data-component="FocusChartCard"). Use meaningful, stable data-ui identifiers for important nested controls or parts that reviewers may annotate; do not invent components or label every decorative wrapper purely for inspection.
- Theme support is optional. Keep an existing single-theme design as authored; do not ask users to choose additional themes, generate a second palette, or declare multiple themes unless the user requests multi-theme support. For requested or already-supported themes, declare only implemented themes on the screen, author real tokens in the source, and reuse every screen, variant and device placement. Themes are not states. Verify each supported theme and retain existing behavior.
- Keep reusable [assets and visual references](references/react.md#assets-and-visual-references) in the workspace. Check the optional `moodboard.json` and relevant images before designing. Confirm rights and intended use before placing imagery in a screen.
- Use [component previews and library imports](references/react.md#reuse-existing-component-libraries-optional) when needed. Use real components and only declare Tweaks consumed by the source.
- Register actual actions and named flows with explicit starts and destinations using the callback/bridge. Connections stay within a device lane; each action on a source node has one destination per flow. Branches, retries and outcomes use distinct real actions. Keep stable screen/variant/node/action/flow IDs, user layout and unrelated graph data. Let the viewer arrange and route the graph; do not hand-route decorative connectors or duplicate sources per artboard. Multiple canvases share reusable source but retain their own graph layouts.

## Review and approval

Use **Canvas** for clean responsive screen previews and user feedback, **Nodes** for their workflow graph, and **Prototype** for the interactive logical device viewport. Use **Moodboard** to review reference imagery organized in the existing asset library. Canvas Explorer groups App and Web screens by their real registered state IDs and placed device previews; its Components and Assets views inspect available source files. Users review and give notes in Canvas; the agent authors and edits screen/state definitions and source. Nodes can organize graph instances of existing definitions and connections, not author application UI. Author behavior in source and manifest, not through visual decoration. See [review controls](references/review.md) and [device appearance](references/device-appearance.md).

When revising from Canvas feedback, read the applicable graph's optional annotations in uiloom.json. Identify each note's node, screen, state, device, source entry and bounded DOM target metadata; inspect only that element and the relevant component/source. Coordinates are fallback anchors, not guessed implementation selectors. Do not assume DOM ancestry reveals React ownership. Preserve unrelated notes and source.

Run `uiloom validate` in the owning project or `uiloom validate --project <directory>` for an explicit workspace. Resolve errors and review warnings. Open the viewer, inspect target viewports, exercise declared actions and verify meaningful recovery paths. Check keyboard use, focus, contrast and responsive usability. Verify the last working render remains available after a build failure. Use trusted source only. Frames may remount and simulated device chrome does not emulate the OS.

Before requesting approval, summarize affected scenarios as **verified**, **rendered but untested**, **unhandled** or **missing**. Include the device, action and observed result for important journeys. Flag material scope exclusions. A valid manifest and a directly opened state cannot prove the user can reach it.

Stop design changes when the user approves the named canvas/selected scope; do not imply approval from a rendered screen. For a requested approval snapshot or implementation handoff, read `uiloom instructions handoff`. Do not publish, commit, modify production source or other projects unless expressly authorized.
