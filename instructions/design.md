# UILoom

UILoom is an agent-first design workspace, not a production app or a visual component editor. The agent authors the prototype; the user reviews real rendered screens in the bundled workspace. No existing application is required. Integrating designs into an existing codebase or implementing an approved design in another technology is outside this workflow; use `uiloom instructions handoff` after explicit approval.

## Start or reopen

This is the canonical design instruction set printed by `uiloom instructions design`. Resolve relative documentation paths from the installed instructions directory (the command prints its absolute reference base). A `start` request initializes or reopens the current design workspace; do not infer a new design brief or existing-app integration.

1. Use Node.js 20 or newer. With the npm-installed CLI, run `uiloom init` to create the project-local workspace when needed; `uiloom start` also initializes a normal project if needed, then starts or reuses its detached server and prints its verified URL. Open or reload that URL ([host instructions](references/hosts.md)). No agent or model quota is needed to start an existing design. For source-checkout diagnostics, use `node src/serve.mjs`. Do not rebuild the prebuilt viewer per project.
2. The default workspace is `.uiloom/`. Use `--project <explicit-directory>` only for an explicitly selected design workspace or example. Set up App, Website, or App + Website and the intended logical device sizes. Keep `uiloom.json`, prototype source and assets under that workspace. Start empty instead of importing examples unless requested.
3. Do not generate or copy an `AGENTS.md` independently. Only `uiloom init` adds or updates the short managed UILoom block while preserving unrelated instructions. Do not duplicate the viewer, install hooks, or change unrelated instructions. Treat the installed UILoom viewer, server and compiler as read-only (except one-time dependency setup); ordinary design edits belong only in the owning project's `.uiloom/` or explicitly selected design workspace.

## Design from the brief

Identify the audience, primary tasks, target devices, visual direction and meaningful journeys. Design a coherent standalone UI from the brief, with realistic synthetic data and actual interactive controls. Reuse existing UILoom prototype source when revising it; do not require, import, integrate with, or change an existing production application.

Read the [manifest contract](references/manifest.md) before creating or changing graph data; use the [React and HTML source adapter](references/react.md) for actionable screen behavior.

- Author one reusable default-exported React JSX/TSX screen or HTML page across its responsive targets and fixtures. Reuse real shared components (buttons, navigation, cards, patterns) when meaningful in `.uiloom/components/`; avoid compulsory component libraries for tiny or one-off prototypes. Keep screen definitions separate from reusable UI and styles.
- Put actual reusable logos, icons, generated images, illustrations, fonts and other design assets in `.uiloom/assets/`, organized by meaningful names and referenced with relative paths. Preserve rights and provenance; use local assets rather than remote hotlinks by default. Avoid repeated binary/data-URI copies, empty placeholders, needless extraction of one-off inline SVG, secrets or production records. Explorer's Components and Assets panels are read-only inventory of these real files, not an editor or asset generator. Add a sibling `.preview.jsx` or `.preview.tsx` fixture when a component needs representative props or shared styles; use the real component, never a screenshot substitute.
- Each screen has a canonical `default` variant for ordinary populated content. Add only meaningful named variants (`loading`, `empty`, `error`, `partial`, `blocked`, `success`, `custom`, or additional normal variants) that the source supports. Mark unsupported variants `unhandled`; keep local hover/focus/control behavior inside the screen unless materially important to the journey. Optional Tweaks represent values actually consumed by the source.
- Register actual actions and named flows with explicit starts and destinations using the callback/bridge. Connections stay within a device lane; each action on a source node has one destination per flow. Branches, retries and outcomes use distinct real actions. Keep stable screen/variant/node/action/flow IDs, user layout and unrelated graph data. Let the viewer arrange and route the graph; do not hand-route decorative connectors or duplicate sources per artboard. Multiple canvases share reusable source but retain their own graph layouts.

## Review and approval

Use **Canvas** for clean responsive artboards, **Nodes** for their graph, and **Prototype** for the interactive logical device viewport. The Explorer helps navigate registered nodes and flows and inspect available source assets/components. Author behavior in source and manifest, not through visual decoration. See [review controls](references/review.md) and [device appearance](references/device-appearance.md).

Validate the manifest, inspect actual selected viewports and meaningful states, and play the declared actions/flows. Fix source errors and verify the last-good render remains available. Distinguish implemented, unhandled and untested behavior. Preview frames can remount; simulated browser/device chrome is not native OS emulation. Use only trusted local preview source.

Stop design changes when the user approves the named canvas/selected scope; do not imply approval from a rendered screen. An explicitly requested approval snapshot or implementation handoff belongs to `uiloom-handoff`. Do not publish, commit, modify production source or other projects unless expressly authorized.
