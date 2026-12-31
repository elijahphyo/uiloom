# Changelog

[Back to README](README.md)

Notable changes to UILoom, grouped by release. Entries focus on changes that affect the design, review, and handoff workflow.

## [0.3.0-alpha.7] - 2027-01-01

### Added

- Explicit live screen groups preserve a shared renderer and source-authored transitions across separate prototype screens.

## [0.3.0-alpha.6] - 2027-01-01

### Changed

- Organize by Workflow now groups each screen and its states in journey order, with automatic arrows.

### Fixed

- Retry transient Windows file replacement errors without bypassing edit locks or revision checks.

## [0.3.0-alpha.5] - 2027-01-01

### Performance

- Large boards load previews only as needed and reduce offscreen rendering, keeping Canvas and Flows responsive.
- Organizing layouts runs in the background; automatic arrow filtering reduces clutter on dense boards.

### Changed

- Replaced Nodes with Flows: screen artboards, collapsible states and directional connections.
- Simplified journey controls and made Prototype playback independent of Flows.
- Updated Fieldnotes and managed agent guidance (v5). Existing projects require no migration.

### Fixed

- Made connection edits safer across shared journeys and kept folded states selectable.
- Improved feedback draft recovery and prevented offscreen previews from stealing focus.
- Refined iPhone status-bar sizing and alignment without changing safe areas.

## [0.3.0-alpha.4] - 2026-12-30

### Fixed

- Keep workspace controls centered and preserve the canvas position when side panels change.
- Organize Canvas previews by workflow or screen.
- Simplify read-only editing mode and automatically reveal an unambiguously updated screen.

## [0.3.0-alpha.3] - 2026-12-30

### Fixed

- Canvas and Nodes status icons adapt to the actual rendered background.
- Device chrome visibility uses an eye icon and affects Canvas and Nodes only; Prototype retains configured hardware chrome.
- Grouped iPhone 17 models with equivalent logical display presets.
- Clarified safe-area and hardware-chrome authoring guidance.

## [0.3.0-alpha.2] - 2026-12-30

### Added

- Canvas actions available from right-click and a three-dot menu.
- Device chrome visibility toggle without changing safe-area spacing.

### Fixed

- Canvas and Nodes now use the same simulated app device insets and noninteractive hardware chrome as Prototype, without changing authored viewport sizes or canvas positions. Full-page Web previews retain natural document height and mark the initial viewport boundary.
- Reduced bright frame seams at fractional zoom and guarded accidental Ctrl-wheel zoom in Prototype.
- Shortened the README.

## [0.3.0-alpha.1] - 2026-12-28

### Added

- Canvas Feedback with element picking, grouped pins, draft recovery, reattachment history, scope selection and threaded user and agent replies.
- Revision-checked handoffs for selected notes and proposals, explicit deferral, decision history and recovery of implemented work awaiting verification. The mixed Fieldnotes demo includes three sample threads.

- Separate project-level proposals and screen states, with compatibility for legacy manifests. Add cooperative agent editing sessions to protect supported browser writes during direct source edits.

- Agent-authored state proposals, approval/rejection review, a unified review command with optional proposal/note filters, an acknowledged decision history, separate open/resolved design notes, and managed AGENTS.md guidance.

- Named Phone, Foldable, Tablet and Desktop device profiles, with matching simulated safe areas and hardware geometry.
- Auto-saving Workspace and Canvas Settings, with device support selected per canvas, collapsible device categories, explicit device selection for new canvases, and a stable-width selector.
- Optional responsive review: choose the supported design devices in Canvas Settings; Prototype independently tests the selected live screen on other presets without creating or changing artboards.
- Separate Prototype control and Debug panels. Project-defined Environment, Data and validated one-shot Events support screen scopes, real source behavior and existing Custom state transitions. The Fieldnotes demo uses authored iPhone 16 and iPad viewports in each App and Website canvas, with independent Free, Pro and Team flows sharing real notification and account states. Environment changes select authored flow contexts, not artificial navigation edges.
- Replaced workflow auto-organize with a connectivity-aware, multi-entry layout that preserves separate review states, aligns entries, and converges actual shared paths without inventing connections.
- Simplified Explorer hierarchy in single-device views: state rows focus their placed preview directly; device rows remain in All viewports.
- Explorer screen/node search highlights and fits matching previews, dims unrelated artboards and wires, and focuses the selected result without changing the project layout.
- Review text scaling and reduced CSS motion, and adapt authored static CSS safe-area expressions to simulated insets without editing source files.

### Fixed

- Batch feedback verifies targets across canvases after preview components finish mounting; missing or ambiguous targets still block Apply.

## [0.2.0-alpha.3] - 2026-12-28

### Added

- Optional Tailwind v4 compilation for real project-owned React component libraries, including shadcn/ui. Screens and component previews share the same CSS compilation path.
- Light and Dark as source-supported preview themes, with an optional one-click top-toolbar switcher across Canvas, Nodes and Prototype. One screen and state graph serves both themes without duplicating previews. Fieldnotes includes real Light and Dark palettes; single-theme projects are unchanged.

- Streamlined CLI with named projects, persistent IDs, project discovery, safe start/stop, configurable ports and graceful error messages.
- `uiloom update` updates the global CLI and all registered projects’ managed instructions without touching designs. Startup offers available updates; explicit Remove and Uninstall separate project deletion from client removal.
- Terminal updates reuse verified staging and rollback; existing design files and user-authored instructions are preserved.
- Aligned Check for updates, Update & relaunch, and What’s new; successful in-app relaunches also refresh initialized project guidance.

## [0.2.0-alpha.2] - 2026-12-28

### Added

- Shared live state-transition contract for HTML and React prototypes. Opted-in HTML screens can follow Nodes connections without remounting, preserving source-authored animations and local session state.

### Changed

- Documented one action-to-state transition workflow for agents, with a safe reload fallback for unsupported state changes.

## [0.2.0-alpha.1] - 2026-12-27

### Added

- Moodboard, an infinite reference canvas with clipboard paste, image imports, nested asset folders, and direct drag-and-drop from Explorer.
- Asset previews, copy-path and reveal-in-file-manager actions, plus confirmed permanent deletion that cleans up Moodboard references.
- Screens and Elements hierarchies with named UI elements, color-coded states, device previews, and element-specific feedback.
- Settings for projects, preferences, keyboard shortcuts, and software updates.
- Optional Update & relaunch for supported global npm installations, with a one-time release-notes view after an update.
- uiloom validate for checking manifest definitions, source paths, and journey warnings without opening the workspace.

### Changed

- Separated the workspace into four focused modes: Moodboard, Canvas, Nodes, and Prototype.
- Refined Explorer, toolbar layout, context-menu icons, component previews, and selection behavior.
- Nodes wires and relevant panels are visible by default; explicit panel preferences are remembered.
- Improved agent guidance for reusable components, meaningful interaction states, conditional screen coverage, and approved design handoff.
- Adopted AGPL-3.0-only for new releases; earlier MIT releases retain their original license.

### Fixed

- Prevented stale viewer saves from silently overwriting external agent edits.
- Improved flow connection editing, cross-surface navigation, and loading-state playback.
- Corrected component preview alignment and browser zoom/context-menu interference.

## [0.1.0-dev.1] - 2026-12-27

### Fixed

- Explorer now renders real component and asset thumbnails, with expanded previews on selection.

## [0.1.0-dev.0] - 2026-12-27

### Added

- Initial public npm development preview, including project initialization and local workspace startup.
- Canvas, Nodes, and Prototype for real HTML and React screens, responsive previews, states, and flows.
- Project-local designs, component and asset browsing, and on-demand agent design and handoff instructions.

### Fixed

- Cross-platform viewer bundling and reproducible GitHub Actions build verification.
