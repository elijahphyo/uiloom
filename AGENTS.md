# Working on UILoom

This repository contains the UILoom CLI, local server and review workspace. The managed guidance for a user's design project lives in `src/init.mjs`. Keep repository maintenance instructions here and prototype authoring guidance in `instructions/`.

## Where changes belong

- Use `src/screen-types.mjs` for the two surfaces and eight state kinds. Keep manifest v1 IDs stable. The validator and render context live in `src/uiloom-model.mjs`. Update the manifest reference and regression tests when behavior changes.
- Keep setup and reopening safe for existing projects. Preserve content outside the managed markers in the project's `AGENTS.md`. Test initialization in a temporary directory.
- Edit viewer source in `src/viewer/`. Run `npm run build:viewer` after changing viewer code or imported modules and include the updated tracked bundle. Never edit the generated bundle by hand.
- Preserve board-local IDs, annotations, user layout and shared definitions when editing graphs. Exercise concurrent viewer and file edits in a temporary workspace. Use copies of Fieldnotes for tests that save data.
- Keep the CLI guides usable from the installed package. Resolve links relative to the printed instructions directory. Keep implementation or handoff separate from design approval.

## Verification

Use Node 20 or newer. Run `npm ci` if dependencies are missing, then `npm run build:viewer -- --check` and `npm test`. Validate the mixed demo with `node src/cli.mjs validate --project examples/fieldnotes/unified`. For viewer behavior, check the affected interactions in a real browser, including a recovery path where relevant. Report any checks you could not run.
