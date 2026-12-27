# React authoring

Node 20+ and the HTTP viewer are required. UILoom includes React 19, React DOM and esbuild. The npm package installs its dependencies automatically. For source development, run `npm ci` at the repository root. A design project does not need its own copy of the workspace frontend or a separate build for each screen.

Default-export React function components in `.jsx` or `.tsx` files under the project workspace. Register each screen in `uiloom.json` with stable ID, renderer, source, device IDs, canonical Default, other actual variant fixtures, and exposed actions. Keep shared modules and styles outside the screen registry; use reusable JSX/TSX in `components/` when meaningful and real reusable images, icons, illustrations, fonts and other assets in `assets/`, with relative references. Tiny prototypes do not need a component library or empty folders. The Explorer inventory is read-only and renders component thumbnails. For components requiring props, context or shared styles, place a sibling `Button.preview.jsx` (or matching TSX extension) beside `Button.jsx`; default-export a representative preview importing the real component and its styles. Otherwise UILoom attempts to render exported components with no props. Preview fixtures are not listed separately. See [manifest schema and examples](manifest.md).

```jsx
import { Button } from '../components/Button';
import '../styles.css';

export default function Checkout({ fixture, variant, device, navigate }) {
  const items = fixture?.items ?? [];
  return <main>
    <h1>Checkout</h1>
    {variant.kind === 'empty' ? <p>Your cart is empty.</p> : <p>{items.length} items</p>}
    <Button onClick={() => navigate('continue')}>Continue</Button>
  </main>;
}
```

The manifest must actually register `continue` and the intended destination, and the fixture should be realistic synthetic data. The graph frame receives `fixture`, `screen`, `variant`, `device`, and `navigate(actionId)`. A plain HTML screen receives context as `window.__UILOOM__` and uses `window.uiloomNavigate(actionId)`. For live Tweaks and device inset metadata, follow the manifest and device appearance references.

- Share ordinary components, imported browser-compatible CSS and local assets. TypeScript is transpiled (not type-checked); bring precompiled CSS for styling toolchains that require a separate compiler.
- UILoom renders project code in browser frames and watches source/imported shared files. Saving relevant source can rebuild affected preview entries; a failed build preserves the last successful output. Use Reload (R) if a watcher misses a change.
- In live Prototype Preview, transitions between implemented variants of the same screen, device, and effective React source preserve the iframe and mounted component. The renderer supplies updated `variant` and `fixture` props; reconcile fixture-owned conditions when the variant changes while preserving unrelated local or shared session state. Do not key the entire screen by variant. Other screens, alternate source variants, generic HTML, or source edits may remount; do not assume arbitrary state transfers across route mounts. Keep component-level interactions live inside the UI.
- Treat the screen code as executable; open only trusted local source and exclude production credentials or private records.

- Source-defined cross-screen entry animations may read the optional transient `entry` prop (`window.__UILOOM__.entry` in a live graph frame) with `{fromScreen, action}`. UILoom supplies it only when the foreground preview follows a validated declared graph edge to another screen, not for same-source state changes, passive Canvas, direct selection or ordinary manual reload. The source chooses whether and how to animate; no automatic transition style is imposed and no animation field is written into project data.