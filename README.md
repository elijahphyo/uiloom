<div align="center">
  <img src="assets/uiloom-icon.svg" alt="UILoom" width="100" />

  <h1>UILoom</h1>

  <p><strong>Design first. Build what was approved.</strong></p>
  <p>The agent-first workspace for designing, testing, and handing off real UI prototypes.</p>

  <p>
    <a href="https://www.npmjs.com/package/uiloom"><img src="https://img.shields.io/npm/v/uiloom/next?label=npm%40next&amp;color=2563eb" alt="npm preview version"></a>
    <a href="https://www.npmjs.com/package/uiloom"><img src="https://img.shields.io/npm/dm/uiloom?color=2563eb" alt="npm downloads per month"></a>
    <a href="https://github.com/elijahphyo/uiloom/actions/workflows/test.yml"><img src="https://github.com/elijahphyo/uiloom/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-64748b" alt="MIT license"></a>
  </p>

  <p><a href="#quick-start">Quick start</a> · <a href="#workflow">Workflow</a> · <a href="#development">Development</a></p>
  <p><sub>Early development preview · Node.js 20+</sub></p>
</div>

<p align="center">
  <img src="assets/uiloom-workspace.webp" alt="UILoom Nodes workspace with responsive Fieldnotes artboards, states, and connections" width="100%">
</p>

## What is UILoom?

UILoom helps you design an app or website **before implementation**. Your coding agent creates real React or HTML prototypes from a brief. You review the screens, exercise UI states and user journeys, and approve the design before building the production app in your chosen framework.

No existing app, backend, mobile SDK, or emulator is required for design exploration.

| Canvas | Nodes | Prototype |
| :--- | :--- | :--- |
| Review clean artboards across devices and UI states. | Inspect screen connections and follow real user actions. | Interact with the actual rendered interface at its logical device size. |

<p align="center">
  <img src="assets/uiloom-prototype.webp" alt="UILoom Prototype mode showing the interactive Fieldnotes mobile app" width="100%">
</p>

## Quick start

Install the development preview from npm:

```bash
npm install -g uiloom@next
```

In your project directory:

```bash
uiloom init
uiloom start
```

Open the local URL printed by `start`. Initialization creates a project-local design workspace and adds a short managed instruction block to `AGENTS.md`, preserving existing guidance.

You can reopen the workspace anytime with `uiloom start`, even without an active coding agent. A fresh normal startup also performs initialization automatically.

## Workflow

### 1. Design

Tell your coding agent what you want to build.

> Use UILoom to design a mobile-first notes app, including onboarding, navigation, and meaningful empty and loading states.

The agent uses UILoom's design instructions to author screens, reusable components, assets, states, and connected flows. Review them in Canvas, Nodes, or Prototype.

### 2. Review

Explore responsive phone, tablet, and desktop views. Test real interactions, inspect shared components and assets in Explorer, and refine the prototype with your agent.

### 3. Handoff

Once you've explicitly approved the design, ask your agent to implement it in your target framework. UILoom's handoff instructions guide implementation against the approved source, assets, interactions, and visual references.

| Command | Purpose |
| :--- | :--- |
| `uiloom init` | Prepare the current project and install its agent guidance. |
| `uiloom start` | Open or reopen the local design workspace. |
| `uiloom instructions design` | Read the design authoring guidance. |
| `uiloom instructions handoff` | Read the approved-design implementation guidance. |

The short `AGENTS.md` block directs agents to the relevant instruction command only when needed. Full instructions are bundled in the npm package and are not copied into each project.

## Your project

```text
my-project/
├── AGENTS.md
├── .uiloom/
│   ├── uiloom.json
│   ├── screens/
│   ├── components/
│   └── assets/
└── ...                     # Your production code, if any
```

The design files are created as the prototype is authored; folders are included when needed. Each project has its own isolated workspace. The viewer, compiler, and instructions remain in the shared npm installation.

> [!NOTE]
> UILoom is a local design and review tool, not a production app runner or native device emulator. Only open trusted prototype source. Device previews simulate geometry and browser chrome; handoff is agent-guided, not automatic code export.

## Development

Clone the repository and install dependencies:

```bash
git clone https://github.com/elijahphyo/uiloom.git
cd uiloom
npm ci
npm run build:viewer
npm test
```

Launch the included Fieldnotes demo for local development:

```bash
node src/cli.mjs start --project examples/fieldnotes/unified
```

The demo is a source-repository example, not included in the published package. Use a copy for experiments that modify its design.

<details>
<summary>Repository structure and references</summary>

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

[MIT](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
