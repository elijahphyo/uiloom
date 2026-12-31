# React authoring

Node 20+ and the HTTP viewer are required. UILoom includes React 19, React DOM and esbuild. The npm package installs its dependencies automatically. For source development, run `npm ci` at the repository root. A design project does not need its own copy of the workspace frontend or a separate build for each screen.

Default-export React function components in `.jsx` or `.tsx` files under the project workspace. Register each screen in `uiloom.json` with stable ID, renderer, source, device IDs, canonical Default, other actual state fixtures, and exposed actions. Keep shared modules and styles outside the screen registry; use reusable JSX/TSX in `components/` when meaningful and real reusable images, icons, illustrations, fonts and other assets in `assets/`, with relative references. Tiny prototypes do not need a component library or empty folders. The Explorer inventory is read-only and renders component thumbnails. For components requiring props, context or shared styles, place a sibling `Button.preview.jsx` (or matching TSX extension) beside `Button.jsx`; default-export a representative preview importing the real component and its styles. Otherwise UILoom attempts to render exported components with no props. A fixture with a matching local component is not listed separately. A standalone `.preview.jsx` or `.preview.tsx` default-exporting a real imported component appears as Referenced in Explorer; a local implementation appears as Local. See [manifest schema and examples](manifest.md).

## Preview themes

Theme support is optional: preserve existing single-theme screens and only introduce multiple themes when the user requests them. A theme-aware screen declares `"themes": ["light", "dark"]` on its screen definition. React receives the selected `theme` prop; HTML receives `window.__UILOOM__.theme`. Both can use `html[data-uiloom-theme="dark"]` and `color-scheme` for actual source-authored tokens. The viewer updates these without inverting pixels. Theme-aware live screens reuse the transition protocol and preserve unrelated local state; existing HTML without a variant handler can still respond to the document theme, while source/state changes retain normal remount behavior. Theme selection does not add states, duplicate nodes, alter the manifest or change UILoom's own chrome.

## Assets and visual references

Keep reusable images, fonts, illustrations and icons under `assets/` using meaningful names and relative paths. Preserve provenance and avoid remote hotlinks, repeated binary copies and placeholder assets. Moodboard stores image references in `moodboard.json` and uses the same asset library, normally `assets/references/`. Inspect only images relevant to the brief. Treat reference material as inspiration until approved for use with the necessary rights. Never put secrets or production records in the workspace.

## Reuse existing component libraries (optional)

Do not recreate existing components to populate Explorer. Import the real browser-compatible React component in a screen or standalone `components/Button.preview.tsx`, and provide representative props or synthetic fixture data. For example:

```tsx
import { Button } from 'my-ui-library';
export default function Preview() {
  return <Button>Continue</Button>;
}
```

Put shared CSS imports, theme and providers in a workspace-root `component-preview.jsx` or `component-preview.tsx` (one only). Its default export receives `children` and wraps all component previews. Screens can import the same wrapper explicitly if needed. For example:

```jsx
import 'my-ui-library/styles.css';
export default function PreviewProvider({children}) {
  return <div data-theme="light">{children}</div>;
}
```

Usually existing dependencies are resolved through normal Node resolution. If the design workspace is in a monorepo and the UI package is installed in a different app, add an optional workspace-root `uiloom.config.json`:

```json
{
  "resolveFrom": "../apps/web",
  "tsconfig": "tsconfig.json"
}
```

`resolveFrom` is relative to the design workspace root and adds that selected directory's dependency locations to screen and component import resolution; `tsconfig` is optional, relative to `resolveFrom` (or the workspace root when omitted), and can provide TypeScript aliases. UILoom does not install or scan external projects automatically. Use browser-compatible React 19 components, trusted imports and either compiled CSS or optional Tailwind v4 compilation (below); native-only components or app-specific backend/router context require an appropriate prototype wrapper. Avoid production data or secrets. Local preview edits refresh Explorer; for external library edits not seen by the source watcher, use Reload (R).

### Optional Tailwind and shadcn/ui

Use the actual requested library, not a visual imitation. For shadcn/ui, reuse the project's existing component source and utilities, theme tokens, and installed dependencies. If the user requests a new library, install it only in the design project with their chosen package manager. UILoom never installs a component library or Tailwind automatically.

If the source imports raw Tailwind v4 CSS, opt in with `"tailwind": true` in `uiloom.config.json`. Install `tailwindcss`, `@tailwindcss/postcss` and `postcss` in the owning project (or the app selected by `resolveFrom`). Import the real stylesheet in screens and in the shared component-preview wrapper; keep its theme tokens and CSS directives. CSS package imports can resolve from the selected app. Use `@source` for any additional external class sources, and test actual computed styles, keyboard/overlay interactions, and both authored themes if applicable. Tailwind v3 and other CSS tooling can supply compiled CSS instead. Plain CSS needs no opt-in.

```jsx
import { Button } from '../components/Button';
import '../styles.css';

export default function Checkout({ fixture, variant, device, navigate }) {
  const items = fixture?.items ?? [];
  return <main>
    <h1>Checkout</h1>
    {variant === 'empty' ? <p>Your cart is empty.</p> : <p>{items.length} items</p>}
    <Button onClick={() => navigate('continue')}>Continue</Button>
  </main>;
}
```

Register `continue` and the intended destination in the manifest. The graph frame receives `fixture`, `screen`, `variant`, `device` and `navigate(actionId)`. The three identifiers are strings. The renderer uses the historical `variant` prop and callback names for source compatibility; the persisted manifest uses `states` and `state`. The example assumes a state whose ID is `empty`. To support several IDs of the same kind, branch on a shared fixture field or the actual data. Keep the fixture consistent with the component's expected data shape. A plain HTML screen receives context as `window.__UILOOM__` and uses `window.uiloomNavigate(actionId)`. For live Tweaks and device inset metadata, follow the manifest and device appearance references.

For a live HTML graph frame, the helper is installed before page scripts. For example, a registered retry action can be triggered with `<button onclick="window.uiloomNavigate('retry')">Retry</button>`. A passive preview can mount before playback. Skip automatic navigation and timers when `new URLSearchParams(location.search).has('__board_preview')`. Flows Play mounts a fresh live frame on entry. Switching between that run and Prototype keeps its live document and applies viewport updates in place. A simulated test preset does not change the authored device lane. Do not resubmit forms, clear drafts or trigger another navigation on resize. For intentional persistence through a source change or restart use explicit, non-sensitive fixture or session data. Never read arbitrary form content across the sandbox. Clean up timers when leaving a state.

- Share ordinary components, imported browser-compatible CSS and local assets. TypeScript is transpiled (not type-checked); bring precompiled CSS for styling toolchains that require a separate compiler.
- UILoom renders project code in browser frames and watches source/imported shared files. Saving relevant source can rebuild affected preview entries; a failed build preserves the last successful output. Use Reload (R) if a watcher misses a change.
- **One transition contract:** call a declared navigation action; the graph resolves the destination; the source applies the destination state and owns its animation. In live Prototype and Flows playback, implemented variants of the same screen, device and effective source can preserve the iframe and local session. React receives updated `variant` and `fixture` props (do not key the whole screen by variant). HTML can opt in with `"liveStates": true` on the screen, and define `window.uiloomApplyVariant = ({variant, fixture}) => { /* apply the state using existing UI code */ }`. Handle the initial fixture as usual; the callback applies subsequent validated states synchronously and must not emit another navigation action. Use the real animation logic in this callback, not a simulated screenshot change. Return `false` if unable to apply the target; UILoom can reload that state as a fallback. Other screens, alternate source variants, non-opted-in HTML and source edits may remount. Do not assume local state transfers across remounts.
- Treat the screen code as executable; open only trusted local source and exclude production credentials or private records.

- **Shared live renderer:** screens with an explicitly matching `liveGroup` and compatible effective source, device, renderer, surface and themes can switch screen IDs in one mounted document. Apply `screen`, `variant`, and fixture updates inside the existing app shell. Do not issue another navigation action when applying the graph-selected destination. Maintain real motion and session state in source. A new group, source, or device still uses a fresh document.
- For cross-screen navigation that mounts a new document, source-defined entry animations may read the optional transient `entry` prop (`window.__UILOOM__.entry` in a live graph frame) with `{fromScreen, action}`. UILoom supplies it only when the foreground preview follows a validated declared graph edge to another screen, not for same-source state changes, passive Canvas, direct selection or ordinary manual reload. The source chooses whether and how to animate; no automatic transition style is imposed and no animation field is written into project data.