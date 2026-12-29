# UILoom interface specification

UILoom is a desktop design and review tool. The canvas should get the available space. A reviewer needs to move between a real preview, its definition and a conversation without losing the point of interest. Fieldnotes is the responsive example project. Its reading and touch requirements apply inside the device frame. A phone preview never turns the editor itself into a phone app.

These are UILoom design decisions for the workspace and examples. Respect an existing project's design system and user brief when authoring other prototypes. Never load the workspace stylesheet into a user's document.

## Principles and sources

| Source | What UILoom takes from it |
| --- | --- |
| Apple HIG [Layout](https://developer.apple.com/design/human-interface-guidelines/layout), [Typography](https://developer.apple.com/design/human-interface-guidelines/typography), [Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility) | Start with the task and reading order. Keep controls predictable, respect safe areas and test enlarged text, keyboard access, contrast and reduced motion. |
| Fluent 2 [Layout](https://fluent2.microsoft.design/layout), [Design tokens](https://fluent2.microsoft.design/design-tokens), [Typography](https://fluent2.microsoft.design/typography) | Use a four-pixel base. Give common relationships names and separate data labels from reading text. |
| Ant Design [Grid](https://github.com/ant-design/ant-design/blob/master/components/grid/index.en-US.md) | Compose wide work areas from 24 tracks. A row of three equal cards spans 8 + 8 + 8. |
| Material 3 [Window size classes](https://developer.android.com/develop/ui/compose/layouts/adaptive/use-window-size-classes) and [Canonical layouts](https://developer.android.com/develop/ui/compose/layouts/adaptive/canonical-layouts) | Change the arrangement of supporting panes when available space changes. Test height independently of width. |
| Atlassian [Spacing](https://atlassian.design/foundations/spacing/) | Prefer even steps on the four-pixel scale for major groups. Use whitespace to communicate relationships before adding separators. |
| Carbon [Spacing](https://carbondesignsystem.com/elements/spacing/overview/) and [2x Grid](https://carbondesignsystem.com/elements/2x-grid/overview/) | Align related content to common edges. Use small steps inside components and larger ones between regions. |
| W3C [WCAG 2.2 quick reference](https://www.w3.org/WAI/WCAG22/quickref/) | Measure text and non-text contrast, keyboard focus, target sizes and reflow. |

## One spacing scale

The source of truth is `src/viewer/design-tokens.css`. A suffix counts four-pixel steps. For example `--space-3` is 12 CSS pixels. The build exports these same values to the examples, including a self-contained theme example. Edit the source and run `npm run build:viewer`.

| Relationship | Token | Value |
| --- | --- | ---: |
| Icon and label | `--gap-icon` | 4px |
| Closely related controls | `--gap-related` | 8px |
| Field rows | `--gap-field` | 12px |
| Card insets and related groups | `--gap-group` | 16px |
| Sections | `--gap-section` | 24px |
| Major regions | `--space-8`, `--space-10`, `--space-12`, `--space-16` | 32, 40, 48, 64px |

Use zero for flush or joined controls. Choose a named token for other gaps and padding. Borders, focus rings, icon artwork, text metrics, safe-area values and measurements of a simulated browser are geometry. Do not round a phone bezel, an artboard coordinate or a chart value to a layout gap.

## Desktop workspace

- Keep the mode switch and editing dock aligned to the visible canvas. Give document controls enough width for the viewport picker, history, theme and reload. At 1200px and above, keep the standard Canvas actions in one row. On narrower desktop windows, wrap whole groups and recompute the available preview area from the measured toolbar.
- The Explorer uses 21% of the window within 268–320px. The inspector uses 22% within 284–344px. Collapse either pane to reclaim space. Panning and zooming affect the graph only. Keep panels scrollable and the document's layout stable.
- Use a 32px target for tool buttons and 36–40px for form actions. Keep dense controls at least 24px square or provide an equivalent labeled target. Preserve native Space and Enter activation. Keep a visible focus ring. Escape closes feedback and returns focus to its trigger.
- Keep a pin visible next to its thread. Label the scope and action explicitly. A selection, warning or review decision needs a text, shape or icon cue alongside color.

## Responsive design documents

These are CSS adaptations of window-size concepts. Native point and dp measurements do not map universally to CSS pixels.

| Available width | Page inset | Gutter | Layout |
| --- | ---: | ---: | --- |
| Under 600px | 16px | 16px | Stack content. Give navigation labels room and keep dialog actions reachable by scrolling. |
| 600–839px | 24px | 20px | Put related content side by side when it fits. The app overview uses a 13/11 split. Journal cards wrap at their minimum readable width. |
| 840–1199px | 32px | 24px | Use 24 tracks. A desktop sidebar spans 5 and its work area spans 19. Hero halves span 12 each. |
| 1200px and up | 48px | 24px | Retain the grid and cap web content at 1200px. Keep forms narrower for comfortable reading. |

For short windows, allow scrolling and release sticky navigation that would cover content. Let safe-area insets and simulated browser overlays protect the document once. Reflow a screen's existing states across sizes. Keep the editor's desktop controls independent of these breakpoints.

## Type and interaction

Use system fonts and relative sizes. Default-size equivalents below assume a 16px root. The roles are local choices.

| Role | Size | Use |
| --- | --- | --- |
| Caption | 12px | Secondary metadata, timestamps, chart axes |
| Label | 13px | Desktop tree rows, compact buttons and field labels |
| UI | 14px | Instructions, form input, comments and short descriptions |
| Body and reading | 16–17px | Fieldnotes content and profile inputs |
| Heading and section | 20–24px | Setup, dialogs and section hierarchy |
| Title and page | 28–32px | Screen titles |
| Feature and display | 40–52px | Spacious introductions and key totals |

Use 1.4 line height for compact controls, 1.5 for prose and approximately 1.15 for headings. Allow labels and long content to wrap. Use 44px targets on touch-first designs. Keep visible switch tracks inside generous hit regions. Give charts a readable alternative and inputs persistent labels. Avoid color-only distinctions. Respect reduced motion, forced colors and reduced transparency in workspace chrome.

## Contrast and verification

Aim for 4.5 to 1 on normal text and 3 to 1 on large text, essential control boundaries and meaningful graphics. The following ratios are computed for the solid sRGB token pairs. Check the rendered result separately wherever layers or transparency change the background.

| Pair | Foreground | Background | Ratio |
| --- | --- | --- | ---: |
| Workspace text | #eef2f8 | #222831 | 13.20 |
| Workspace metadata | #b4bfce | #222831 | 7.97 |
| Keyboard focus | #9acbff | #222831 | 8.73 |
| Primary action | #ffffff | #3264ae | 5.88 |
| Fieldnotes secondary text, light | #485e51 | #f7f9f4 | 6.61 |
| Fieldnotes secondary text, dark | #b6c8ba | #151e19 | 9.71 |

Run `npm run build:viewer -- --check` and `npm test`. With Python Playwright and Chromium available, run `python test/design_audit.py` and `python test/browser_smoke.py`. Check the desktop modes, setup, feedback, menus, dialogs and keyboard recovery. Render every implemented example state in each supported theme and device. Check enlarged type, overflow, control names, contrast and measured Web layouts on both Canvas and Nodes. Review gradients, imagery and assistive technology behavior separately. Automated checks cover only part of accessibility.
