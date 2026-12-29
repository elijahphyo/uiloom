<div align="center">
  <img src="assets/uiloom-icon.svg" alt="UILoom" width="100" />

  <h1>UILoom</h1>

  <p><strong>Design first. Build what was approved.</strong></p>
  <p>The agent-first workspace for designing, testing, and handing off real UI prototypes.</p>

  <p>
    <a href="https://www.npmjs.com/package/uiloom"><img src="https://img.shields.io/npm/v/uiloom/next?label=npm%40next&amp;color=2563eb" alt="npm preview version"></a>
    <a href="https://www.npmjs.com/package/uiloom"><img src="https://img.shields.io/npm/dm/uiloom?color=2563eb" alt="npm downloads per month"></a>
    <a href="https://github.com/elijahphyo/uiloom/actions/workflows/test.yml"><img src="https://github.com/elijahphyo/uiloom/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-64748b" alt="AGPL-3.0 license"></a>
  </p>

  <p><a href="#quick-start">Quick start</a> &middot; <a href="#workspace">Workspace</a> &middot; <a href="#workflow">Workflow</a> &middot; <a href="#faq">FAQ</a> &middot; <a href="CHANGELOG.md">Changelog</a> &middot; <a href="#development">Development</a></p>
  <p><sub>Public alpha &middot; Node.js 20+</sub></p>
</div>

## Why UILoom?

> Design decisions should happen before implementation, not after an agent has built the entire app.

UILoom gives your coding agent a project-local workspace for real HTML and React prototypes. Review working screens, responsive states and complete flows; point to the exact UI element you want changed; then approve the design before implementing the production app in your chosen framework.

- **Real UI, not screenshots.** Review the actual rendered prototype and test its interactions.
- **Your project, your files.** Screens, components, references and feedback stay alongside the source code.
- **Agent-first.** You direct the design; your coding agent authors it. No backend, mobile SDK or emulator is needed for design exploration.

## Quick start

Install the public alpha from npm:

```bash
npm install -g uiloom@next
```

In your project directory:

```bash
uiloom init "My Project"
uiloom start
```

Open the local URL printed by `start`. Initialization creates a project-local design workspace and adds a short managed instruction block to `AGENTS.md`, preserving existing guidance.

You can reopen the workspace anytime with `uiloom start`, even without an active coding agent. A normal `uiloom start` also manages this guidance. Starting an explicitly selected workspace with `--project` skips initialization.

## Workspace

UILoom is designed for desktop editing and review. Preview phone, tablet, desktop and web layouts inside the workspace. See the [interface specification](instructions/references/interface-design.md) for spacing, typography, grid and accessibility decisions.

Four views, one project. Each view has a distinct job in the design process.

**&#128444; Moodboard** &middot; Collect visual references in the shared asset library. Paste, import, organize, and arrange them on one infinite board.

<details>
<summary>View Moodboard screenshot</summary>

<img src="assets/uiloom-moodboard.webp" alt="Fieldnotes reference images and asset browser in UILoom Moodboard" width="100%" />

</details>

**&#128269; Canvas** &middot; Compare responsive screens and states, inspect real elements and components, and leave targeted feedback.

<details>
<summary>View Canvas screenshot</summary>

<img src="assets/uiloom-canvas.webp" alt="Fieldnotes screen states and selected element in UILoom Canvas" width="100%" />

</details>

**&#128279; Nodes** &middot; Map screen connections, state transitions and user journeys.

<details>
<summary>View Nodes screenshot</summary>

<img src="assets/uiloom-workspace.webp" alt="Fieldnotes workflow graph in UILoom Nodes" width="100%" />

</details>

**&#9654; Prototype** &middot; Test real interactions and navigation at the selected design size, or switch to another device preset for responsive testing without modifying the design.

<details>
<summary>View Prototype screenshot</summary>

<img src="assets/uiloom-prototype.webp" alt="Interactive mobile preview in UILoom Prototype" width="100%" />

</details>

## Workflow

### 1. Design

> Use UILoom to design a mobile-first notes app, including onboarding, navigation, and meaningful empty and loading states.

Your agent authors the screens, reusable components and assets with UILoom's design instructions. One screen/state definition powers its device previews.

### 2. Review

Test interactions, explore responsive views and attach design notes to actual elements. In Canvas, choose the note tool or select an element in the Elements tree. Confirm the target and scope, then save. Open **Feedback** to search notes and proposals across canvases, resume drafts, reply or reopen a conversation.

Choose **Review** for a read-only assessment or **Apply** to request prototype changes. Select **Copy instruction** and paste into your coding agent. The instruction identifies the workspace and exact saved revisions. For a batch, select the rows and check the count first. The agent can ask questions or post verification results in the same thread. You normally close the note. A linked proposal still requires a separate decision.

### 3. Handoff

Explicitly approve the design, then ask your agent to implement it in your target framework. The handoff guide uses the approved source, assets, interactions and visual references to guide implementation.

| Command | Purpose |
| :--- | :--- |
| `uiloom init "My Project"` | Initialize a uniquely named project. |
| `uiloom` / `uiloom help` | Show command guide, version and update status. |
| `uiloom list` | List registered projects and running status. |
| `uiloom start [name]` | Select a project, check updates, then open the workspace. Optional: `--port <number>`. |
| `uiloom stop [name]` | Stop the selected workspace server. |
| `uiloom remove [name]` | Confirm deletion of that project’s UILoom workspace. |
| `uiloom uninstall` | Remove the global CLI only; preserve projects. |
| `uiloom review` | List outstanding proposal decisions and open design notes; the agent runs this when asked. |
| `uiloom edit begin` / `uiloom edit end <id>` | Acquire or release an agent editing session for direct design edits. |
| `uiloom edit status` / `uiloom edit recover <id>` | Inspect a session; recover a stopped agent only with interactive confirmation. |
| `uiloom validate` | Check the manifest, implemented source paths and journey warnings without opening the workspace. |
| `uiloom instructions design` | Read the design authoring guidance. |
| `uiloom instructions handoff` | Read the approved-design implementation guidance. |
| `uiloom --version` | Show the installed version. |
| `uiloom check-update` | Check the current npm release channel. |
| `uiloom update` | Update the global CLI and refresh managed guidance across registered projects. |

**Component libraries:** Reuse real React components from an existing library or project. Optional Tailwind v4 compilation supports shadcn/ui and other Tailwind-based libraries without bundling them or forcing Tailwind on plain CSS projects. See [component authoring and styling](instructions/references/react.md#reuse-existing-component-libraries-optional).

For theme-aware projects, a theme toggle switches between Light and Dark without duplicating screens or workflow states. Try the [Fieldnotes theme example](examples/fieldnotes/themes) with `uiloom start --project examples/fieldnotes/themes` from a cloned repository. The actual prototype source owns both themes; single-theme projects need no additional setup or theme control.

Use `uiloom validate --project <directory>` to check an explicit design workspace. Verify interactions in the viewer after validation. The [state guide](instructions/references/manifest.md#state-kinds) explains when to choose a screen, named state or local interaction.

The managed `AGENTS.md` block directs agents to the relevant instruction command only when needed. Keep custom instructions outside the reserved managed markers; an unrecognized block is preserved rather than overwritten. Full instructions are bundled in the npm package and are not copied into each project.

<details>
<summary>Agent-facing review commands and safeguards</summary>

These are terminal commands for the agent, not separate skills:

| Command | Purpose |
| :--- | :--- |
| `uiloom review --proposals` / `--notes` | Narrow the active queue to decisions or notes. |
| `uiloom review --resolved` | Find closed threads and their current revisions. |
| `uiloom review --pending` | List proposals awaiting a user's explicit decision. |
| `uiloom review --history <screen-id>` | List state IDs, decisions and current review tokens for a screen. |
| `uiloom review --decide <screen> <state> <revision> <decision> [comment]` | Record an explicit approval or rejection with the current revision. |
| `uiloom review --ack <screen> <state> <revision>` | Acknowledge a handled decision after verification or rejection. |
| `uiloom review --defer <screen> <state> <revision>` | Explicitly defer approved, unhandled work. |
| `uiloom feedback show <workspace> <canvas> <note> <revision>` | Read one exact note and its thread. |
| `uiloom feedback proposal <workspace> <screen> <state> <revision>` | Read one exact proposal. |
| `uiloom feedback reply`, `link`, `resolve`, `reopen` | Update one thread with revision checks. See the [feedback workflow](instructions/design.md#work-through-a-note). |

Review commands protect the intended initialized project context rather than silently selecting a different project. Project-local authoring and feedback processing are guided by the managed `AGENTS.md`; there is no separate skill installation. `uiloom edit begin` locks supported browser writes during direct source edits. The agent releases its session before waiting for approval, on cancellation, or after verification. Recovery is interactive and must only be used once the previous agent stops. Direct filesystem writers must cooperate with the session; it is not an OS permission boundary.

See [design instructions](instructions/design.md) for the complete review/edit workflow and [manifest contract](instructions/references/manifest.md) for stored metadata.

</details>

### CLI lifecycle

- **Project selection:** Inside a project, Start, Stop and Remove select it automatically. Elsewhere, choose a registered project or specify its unique name. If a folder moves, open its new location to reconnect its persistent ID. Missing projects stay unavailable; copies need a new name and ID.
- **Server ports:** Start picks a free port automatically. Use `--port <number>` for a preferred port; a busy explicit port produces a clear message. An already running project reuses its existing URL. Use `--project <path>` to open an explicit design workspace.
- **Updates:** Start checks for a new release and prompts before installing it. Declining or being offline does not prevent launch. `uiloom update` updates the global CLI and refreshes registered projects' managed guidance without launching servers. Stop running workspaces before a terminal update.
- **In the workspace:** Open **Settings > About & updates**, then **Update & relaunch**. After confirmation, UILoom replaces the current server on the same port. Stop other running workspaces first.
- **Project safety:** Updates replace only the versioned, UILoom-managed AGENTS.md block. Designs, assets, notes, custom skills and user instructions remain intact. Remove deletes the selected .uiloom directory only after confirmation and refuses active editing sessions; Uninstall removes the global CLI and preserves projects. Do not approve a shared CLI update while an agent is working.

For a project-local installation, use its package manager to update the CLI before refreshing guidance.

## Your project

```text
my-project/
|-- AGENTS.md
|-- .uiloom/
|   |-- .project.json      # Project identity
|   |-- uiloom.json        # Design and review metadata
|   |-- uiloom.config.json # Optional renderer configuration
|   |-- .agent-edit.json   # Transient active session only (do not commit)
|   |-- moodboard.json       # Created when references are added
|   |-- screens/
|   |-- components/
|   `-- assets/
`-- ...                     # Your production code, if any
```

The design files are created as the prototype is authored; folders are included when needed. Each project has its own isolated workspace. The viewer, compiler, and instructions remain in the shared npm installation. Existing browser-compatible React libraries can be imported rather than copied; optional standalone component preview files are shown as Referenced in Explorer. See [component reuse and preview setup](instructions/references/react.md#reuse-existing-component-libraries-optional).

> [!NOTE]
> UILoom is a local design and review tool, not a production app runner or native device emulator. Only open trusted prototype source. Device previews simulate geometry and browser chrome; handoff is agent-guided, not automatic code export.

## FAQ

**Why not just use Figma with MCP?**

Figma is a mature design tool with excellent manual editing and collaboration. Its [MCP server](https://developers.figma.com/docs/figma-mcp-server/) can read design context, create native design content, and capture a live web UI as editable layers. UILoom starts from a different source of truth: the prototype is already working HTML or React code in your project. The agent edits those files directly, and you review the rendered result rather than maintaining a separate design document.

<details>
<summary><strong>Who is UILoom for?</strong></summary>

Developers, solo builders, and teams who work with coding agents and want to decide on a UI before implementing the product. It is especially useful for exploring alternative designs, responsive layouts, loading/error/empty states, and complete user journeys without building the backend or setting up a mobile emulator first.

</details>

<details>
<summary><strong>When is Figma the better choice?</strong></summary>

When you need hands-on visual design, vector editing, sophisticated design-system authoring, or real-time collaboration with designers. UILoom deliberately focuses on agent-authored, local prototypes and visual feedback rather than replacing those tools. You can use both in the same project.

</details>

<details>
<summary><strong>What happens when a design is approved?</strong></summary>

The screen source, shared components, assets, state definitions and element-specific feedback stay with the project. The implementation agent can reuse compatible code or translate the approved design into another framework. UILoom does not automatically produce production-ready code or replace native-device testing.

</details>

<details>
<summary><strong>Do I need an AI subscription to review a prototype?</strong></summary>

No. The workspace runs locally and can be reopened with `uiloom start`. Authoring and handoff use your own coding agent. UILoom itself does not provide or charge for model usage.

</details>

## Development

<details>
<summary>Build, test, and contribute locally</summary>

Clone the repository and install dependencies:

```bash
git clone https://github.com/elijahphyo/uiloom.git
cd uiloom
npm ci
npm run build:viewer
npm test
```

For an optional end-to-end check, run `python test/browser_smoke.py` with Python Playwright and Chromium installed. Set `UILOOM_CHROMIUM` to a local Chromium executable if needed. The checks create temporary projects and exercise concurrent edits, HTML and React actions, connection changes, undo and recovery.

Launch the included Fieldnotes demo for local development:

```bash
node src/cli.mjs start --project examples/fieldnotes/unified
```

Open **Canvas → Feedback** to try three example threads. Review the weekly total question, follow the display-name note to its session-expiry proposal, or choose Resolved to inspect the reset confirmation. These are sample conversations. Use a copy when experimenting with saves.

Fieldnotes demonstrates all eight state kinds on both App and Web. Try these paths in **Prototype**.

- Choose a Free, Pro or Team flow in **Prototype control**. These named Default states share the same Home screen. Use **Debug** to receive a notification, visit Settings, return Home and mark it read. Resetting Debug keeps the selected plan.
- On Home, choose a **Refresh outcome** in **Debug > Data**, then refresh. Retry from a failed or partial refresh simulates a successful recovery.
- In **Settings**, change **Reminders** or **Quiet hours**. Open **Your account → Reset preferences**. This opens **Confirm reset**, a Custom state shared across device sizes. Cancel keeps your choices. Reset turns reminders on and quiet hours off while preserving your display name.

The demo is available in the source repository and excluded from the published package. Use a copy for experiments that modify its design.

### Repository structure and references

| Directory | Purpose |
| :--- | :--- |
| `src/` | CLI, server, renderer, workspace frontend, and manifest validation. |
| `instructions/` | [Design](instructions/design.md) and [handoff](instructions/handoff.md) guidance. |
| `assets/` | Branding and README visuals. |
| `examples/` | Fieldnotes design examples. |
| `scripts/` | Viewer build script. |
| `test/` | Regression tests. |

- [Manifest and graph contract](instructions/references/manifest.md)
- [React and HTML source adapter](instructions/references/react.md)
- [Review controls](instructions/references/review.md)
- [Device appearance](instructions/references/device-appearance.md)
- [Opening UILoom](instructions/references/hosts.md)

Before release, verify the built viewer and inspect the npm package:

```bash
npm run build:viewer -- --check
npm test
npm pack --dry-run
```

</details>

## License

Copyright &copy; 2026 UILoom contributors.

UILoom is licensed under the [GNU Affero General Public License, version 3 only (AGPL-3.0-only)](LICENSE). The corresponding source and build instructions are available in this repository.

Using UILoom to create or review your own designs and applications does not by itself place your project under the AGPL. If you copy UILoom's actual code, examples, templates, or assets, the applicable licenses for those materials still apply. The generated managed guidance in your own project can be copied, adapted, and distributed freely without applying UILoom's AGPL to your project. Third-party assets retain their own terms.
