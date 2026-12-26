# Heading Normalizer

[简体中文](./README.zh-CN.md) · [Changelog](./CHANGELOG.md) · [MIT](./LICENSE)

Bring headings copied from another document into the right place in your outline. Preview the resulting hierarchy, keep or remove a matching title, then apply one undoable edit in Obsidian.

![Normalize a note, preview the outline and remove a matching title](./assets/preview-en.gif)

## Use it

1. Open a Markdown note in **Editing view**. To work on an excerpt, select one continuous range including its heading markers.
2. Open the command palette and search for **Heading Normalizer**. Choose **Normalize headings in the current note** or **Normalize headings in the selection**. The editor context menu offers the command for your current selection.
3. Review the original line numbers and the new outline. Override **Body starts at**, choose whether to remove a matching title, or select detected heading-number prefixes to remove in bulk or one at a time. When a title includes the file name and a suffix, keep it, remove only the repeated part, or remove the whole first heading. Long outlines load 100 rows at a time. Applying affects the full previewed scope.
4. Press **Enter** or choose **Apply** to confirm. Press **Esc** to cancel. Use **Ctrl+Z** or **Cmd+Z** to undo.

For example, a file named `Field notes.md` can keep its title or use the file name alone.

| Original | Keep title (default) | Remove title |
| --- | --- | --- |
| `# Field notes` | `# Field notes` | Removed |
| `### 1 Setup` | `## 1 Setup` | `# 1 Setup` |
| `##### 1.1 Detail` | `#### 1.1 Detail` | `### 1.1 Detail` |

For a title with extra information, choose what to keep.

| Original title | Choice | Preview |
| --- | --- | --- |
| `# 1 2026-12-26 · Xingye` | Keep the title | `# 1 2026-12-26 · Xingye` |
| Same | Remove only the repeated part | `# Xingye` |
| Same | Remove the entire first heading | Remove the title and promote `## 1.1 Focus` to `# 1.1 Focus` |

## Defaults and options

| Setting | Default | Effect |
| --- | --- | --- |
| Body starts at | Auto | The shallowest heading becomes H1. Under a single matching document title, the body starts at H2. A selection starts one level below the nearest preceding heading, or at H1 without a parent. Choose H1 or H2 to override. |
| Remove matching title | Off | Preselect removal of an opening H1 that matches the file name without `.md`. The preview always requires confirmation. |
| Match numbered titles | Off | Also match unconfirmed prefixes like `1 `, `1. ` or `1.2 `. Four-digit years are never stripped. Numbering confirmed by consecutive headings is also matched automatically. |
| Remove heading numbers | Off for each preview | Recognize prefixes like `一、`, `（一）`, `1`, `1.` and `1.1`. Select all matches, then clear individual rows, or choose individual rows directly. This choice is not saved as a default. |
| Keep level gaps | On | Preserve relative gaps within the body. Turn this off to place each child directly below its parent. |
| Show in editor menu | On | Offer a context menu command while editing. |

Matching is case-sensitive. Partial matches require an explicit separator such as `·`, `—` or `:` after the file name, followed by non-empty text. Only blank lines may precede the title after frontmatter. A lone heading cannot be removed as a whole, though its repeated file-name part can still be trimmed. The plugin keeps a title if removing it would expose a leading `---` as a new frontmatter delimiter. Removing title text may break links or embeds pointing to that heading. Other notes are never scanned or updated.

## What changes

- Only the `#` markers of regular Markdown headings (H1–H6), explicitly selected numbering prefixes at the start of headings, and any explicitly removed title line. Number removal never scans ordinary paragraphs or code.
- Isolated dotted numbers can be heading numbers or values in the title. The preview marks these for review. Removing a prefix can affect links to the heading.
- Underlined (Setext) headings provide context and stay unchanged. The scanner skips common fenced and indented code, blockquotes, callouts, nested list content, HTML blocks, comments (`%%` and HTML), and display math. Check the preview for unusual or mixed syntax.
- A selection must include the entire opening marker of each heading. Selection mode never removes a title. Multiple disjoint selections are rejected by the selection command.
- An unterminated properties block, a result beyond H6 or a stale preview prevents the edit. If the note changes, rerun the command.
- The plugin works offline and runs only on demand. Other plugins can make separate edits. For example, **Number Headings** may renumber the note after normalization. Undo its change first, then undo the heading adjustment.

## Install manually

Obsidian 1.8.7 or later is required. Place `main.js`, `manifest.json` and `styles.css` together in `<vault>/.obsidian/plugins/heading-normalizer/`, then enable **Heading Normalizer** in **Settings → Community plugins**.

**Upgrading from the local 0.2.0 build:** disable `obsidian-heading-normalizer` first. The community ID is now `heading-normalizer`. Settings and hotkeys use the new ID. Review the new defaults and reassign any custom shortcut. Do not enable both copies.

## Development

Use Node.js 24 and npm. Run `npm ci` and `npm run check` for lint, type checks, tests and a production build. The build writes `main.js` in the repository root. Use `npm run dev` for an unminified build with source maps.

The optional vault suite reads paired local samples from `../../Test Vaults/smart-workspace-test-vault/Heading Normalizer 测试/auto`. It skips when the fixture directory is absent. The repository tests run independently of any user vault.
