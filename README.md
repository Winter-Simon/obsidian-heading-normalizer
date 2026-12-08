# Obsidian Heading Normalizer

A small Obsidian plugin that normalizes heading levels in the active Markdown note without changing heading text or numbering.

## Behavior

- Operates only on the active Markdown note; it never scans or batch-edits the vault.
- Treats the file name (without `.md`) as the document title.
- Optionally removes the leading body heading when it is an ATX level-one heading (`#`) whose text matches the file name (ignoring a leading auto-number prefix such as `1 ` or `1.1 `) and sits at the very start of the body, before any substantive content.
- Finds the shallowest remaining ATX heading and shifts the hierarchy so that it becomes `#`.
- Preserves relative level gaps. For example, `## / #### / ###` becomes `# / ### / ##`.
- Preserves heading text, automatic numbering, punctuation, line endings, and all unrelated content.
- Ignores YAML frontmatter, fenced code blocks, indented code blocks, and HTML comments.
- Shows a preview and requires confirmation. The edit is applied through one editor transaction so it can be undone with Obsidian's Undo command.
- Preserves the cursor and selections while applying changes.
- Refuses to apply a stale preview if the note changed while the preview was open.
- When nothing needs changing, reports it directly instead of opening the preview.

Only ATX headings (`#` through `######`) are normalized in V1. Setext headings (`Title` followed by `===` or `---`) and headings inside blockquotes or raw HTML blocks are left unchanged.

## Settings

- **移除重复的文档标题** — Remove the leading body heading when it matches the file name (ignoring a leading auto-number prefix such as `1 ` or `1.1 `) and precedes all body content. Enabled by default.

## Development

```bash
npm install
npm test
npm run build
```

`npm test` also runs an integration suite against real sample notes placed in a local test vault at `../../Test Vaults/smart-workspace-test-vault` (skipped automatically when the vault is absent).

The production build creates `main.js` in the project root.

## Install locally

1. Build the plugin with `npm run build`.
2. Create `<Vault>/.obsidian/plugins/obsidian-heading-normalizer/` if it does not exist.
3. Copy `main.js`, `manifest.json`, and `styles.css` into that folder.
4. In Obsidian, open **Settings → Community plugins** and enable **Heading Normalizer**.
5. Open the command palette and run **整理当前笔记的标题层级**.

The plugin does not run automatically. Review the preview before confirming each edit.
