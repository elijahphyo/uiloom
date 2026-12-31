<div align="center">
  <img src="assets/uiloom-icon.svg" alt="UILoom" width="96" />
  <h1>UILoom</h1>
  <p><strong>Design first. Build what was approved.</strong></p>
  <p>A local, agent-first workspace for designing and testing real HTML and React UI before implementation.</p>
  <p>
    <a href="https://www.npmjs.com/package/uiloom"><img src="https://img.shields.io/npm/v/uiloom/next" alt="npm"></a>
    <a href="https://github.com/elijahphyo/uiloom/actions/workflows/test.yml"><img src="https://github.com/elijahphyo/uiloom/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="License"></a>
  </p>
  <img src="assets/uiloom-prototype.webp" alt="UILoom workspace" width="100%" />
</div>

## Quick start

Requires Node.js 20+.

```bash
npm install -g uiloom@next
```

In your project directory:

```bash
uiloom init "My Project"
uiloom start
```

Open the local URL. Ask your coding agent to design your app with UILoom. Guidance is added to `AGENTS.md` automatically.

## Workspace

- **[Moodboard](assets/uiloom-moodboard.webp):** Collect visual references.
- **[Canvas](assets/uiloom-canvas.webp):** Review screens, states, responsive layouts and feedback.
- **Flows** groups the same artboards by screen and device. Trace directional actions, edit a connection or play a journey or open an independent Prototype run.
- **[Prototype](assets/uiloom-prototype.webp):** Test interactions on simulated devices.

## Workflow

1. **Design:** Your agent creates real, editable prototypes.
2. **Review:** Test screens and leave feedback; copy review or apply instructions to your agent.
3. **Handoff:** Approve the design before implementing the production app.

Designs and feedback live in your project's `.uiloom/` directory. UILoom runs locally, uses your own coding agent, and does not require a backend or native emulator.

## Commands

| Command | Purpose |
|---|---|
| `uiloom start [name]` | Open a project |
| `uiloom stop [name]` | Stop its server |
| `uiloom list` | List projects |
| `uiloom update` | Update UILoom |
| `uiloom validate` | Validate the design |
| `uiloom help` | All commands |

## Documentation

[Design guide](instructions/design.md) · [Handoff guide](instructions/handoff.md) · [Device appearance](instructions/references/device-appearance.md) · [Changelog](CHANGELOG.md)

## Development

```bash
npm ci
npm run build:viewer
npm test
```

Run the [Fieldnotes demo](examples/fieldnotes/unified):

```bash
node src/cli.mjs start --project examples/fieldnotes/unified
```

## License

[AGPL-3.0-only](LICENSE). Your own designs and applications are not subject to the AGPL merely because you use UILoom. Copied UILoom code and assets retain their applicable licenses.
