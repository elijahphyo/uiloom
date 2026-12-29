# Opening UILoom

Run `uiloom start` from the intended initialized owning project with the npm-installed CLI. Do not initialize a different directory merely to open a workspace. The terminal may offer a package update; accepting it requires the user's authorization. It starts or reuses the detached local server, prints its verified URL and exits; open or reload that URL. The default target is `.uiloom/`; add `--project <directory>` only for an explicitly selected workspace. This does not initialize/register the alternate folder or retarget the ordinary review/edit commands. Reading instructions and review data does not need a running viewer. For foreground diagnostics, use `node src/serve.mjs` from a source checkout.

- **Codex:** reuse the current in-app tab when appropriate, or open a visible in-app browser tab (`cua.createBrowserTab("iab", url, { visible: true })` if that API is available). If unavailable, use the system browser.
- **Antigravity / other coding agents:** open the printed local URL in the user's browser or send the URL if opening is unavailable. No agent-specific hooks are needed to use UILoom.

For any embedded browser, disable host-level device emulation because UILoom controls its own logical viewport. Reveal the actual tab before claiming it is visible. Verify first-run setup or the expected project name, canvas, and viewer controls. Do not change browser/device zoom to compensate for canvas scaling. Reopening the same workspace should use the same local URL; an updated packaged runtime can restart at that URL without changing the project's files.
