# Changelog

[Back to README](README.md)

Notable changes to UILoom, grouped by release. Entries focus on changes that affect the design, review, and handoff workflow.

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
