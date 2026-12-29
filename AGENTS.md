# Working on UILoom

This repository contains the UILoom CLI, local server and review workspace. The managed guidance for a user's design project lives in `src/init.mjs`. Keep repository maintenance instructions here and prototype authoring guidance in `instructions/`.

## Where changes belong

- Use `src/screen-types.mjs` for the two surfaces and eight state kinds. Keep manifest v1 IDs stable; canonical persisted state keys are `states`/`state`, with legacy runtime aliases retained for compatibility. Keep proposals separate from screen states. The validator and render context live in `src/uiloom-model.mjs`. Reject conflicting aliases before normalization. Update the manifest reference and regression tests when behavior changes.
- Keep setup and reopening safe for existing projects. Preserve content outside the managed markers in the project's `AGENTS.md`. Test initialization in a temporary directory.
- UILoom is a desktop workspace. Keep responsive design rules inside the preview documents. Follow [the interface specification](instructions/references/interface-design.md) and edit the shared scale in `src/viewer/design-tokens.css`. The viewer build syncs the standalone example styles. Run `python test/design_audit.py` for broad visual regression checks after changing styles. Preserve simulated hardware dimensions and the user's graph coordinates.
- Edit viewer source in `src/viewer/`. Run `npm run build:viewer` after changing viewer code or imported modules and include the updated tracked bundle. Never edit the generated bundle by hand.
- Preserve board-local IDs, annotations, user layout and shared definitions when editing graphs. Exercise concurrent viewer and file edits in a temporary workspace, including agent editing sessions and stale proposal revisions. Keep unsaved review drafts available during agent edits. Exercise stale feedback, Debug resets, return navigation and measured Web layouts when touching those paths. Use copies of Fieldnotes for tests that save data.
- Treat feedback as user data. Keep the original target, text history, replies, status and links across validated writes. Keep the iframe opaque. Only exchange bounded inspection metadata with the expected window. Flag ambiguous targets and require explicit reattachment. Preserve local drafts across mode changes and concurrent edits.
- Keep note and proposal handoffs scoped to the workspace and exact item revision. Review is read-only. Apply covers the selected prototype items. The user closes notes unless they delegate resolution. Exercise wrong-workspace, stale-token, interrupted-verification and explicit deferral paths. A linked proposal needs its own decision.
- Keep the CLI guides usable from the installed package. Resolve links relative to the printed instructions directory. Keep implementation or handoff separate from design approval.

## Verification

Use Node 20 or newer. Run `npm ci` if dependencies are missing, then `npm run build:viewer -- --check` and `npm test`. Validate the mixed demo with `node src/cli.mjs validate --project examples/fieldnotes/unified`. For viewer behavior, check the affected interactions in a real browser, including a recovery path where relevant. Report any checks you could not run.
