# Reviewing UILoom projects

The workspace provides three exclusive presentations using one project manifest and real screen source:

- **Canvas:** clean artboard review without node containers, ports or graph wires. Compare responsive devices and named states, pan, zoom, Fit, focus and arrange. The Explorer navigates registered nodes and flows. Its Components and Assets sections list actual files read-only from conventional project folders. Arrange and inspect existing instances; source editing remains a file-authoring task.
- **Nodes:** the same artboards with connection shells, action ports and graph wires. Node Properties and connection controls edit graph metadata, not application source. Wires reflect registered actions and destinations, and their routing is layout metadata. Auto-organize is an explicit layout operation; review the result and undo if necessary.
- **Prototype:** focus on an interactive screen at a logical device viewport. App/web surface determines available chrome and safe-area simulation. Device appearance is an optional visual simulation, not OS emulation. Project-declared Tweaks may change live session values without editing fixtures or graph metadata.

Canvas and Nodes share the same graph, artboard identity, positions, camera and source. Select an existing named agent-defined flow/device and press Play in either presentation to follow its explicit start node and action edges. Branch/retry navigation should use real source callbacks. Do not claim a branch works unless its destination and behavior are implemented and tested. Q cycles Canvas, Nodes and Prototype by default. Author new screens, states and named flows in project source and the manifest; neither the Explorer nor a visual connection creates actual application behavior.

The project can have named canvases with separate graph/layouts and a shared screen registry. Removing an instance removes incident links but not its original reusable screen source; deleting a canvas affects its graph, not the shared registry. Keep intentionally separate source definitions for versions that must render differently. Review destructive graph operations before confirming.

Graph state is persisted in the project `uiloom.json` through the validated local API. Agents can also update that file directly; preserve unrelated IDs, fixtures, layout and authored links. Browser view preferences are not the source of truth. Source compilation and rendering are separate from graph edits; preview frames can remount. Build failures must remain visible and preserve last-good output. Website canvas height is a document-height approximation; use Prototype for true viewport reflow and scroll behavior.

See [manifest contract](manifest.md) for current semantics. Only review trusted local source.
