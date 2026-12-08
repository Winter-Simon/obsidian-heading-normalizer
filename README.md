# Obsidian Heading Normalizer

A small Obsidian plugin that normalizes heading levels in the active Markdown note without changing heading text or numbering.

## Behavior

- Operates only on the active Markdown note; it never scans or batch-edits the vault.
- Treats the file name (without `.md`) as the document title.
- Removes the first body heading only when it is an ATX level-one heading (`#`) whose text exactly matches the file name.
- Finds the shallowest remaining ATX heading and shifts the hierarchy so that it becomes `#`.
- Preserves relative level gaps. For example, `## / #### / ###` becomes `# / ### / ##`.
- Preserves heading text, automatic numbering, punctuation, line endings, and all unrelated content.
- Ignores YAML frontmatter, fenced code blocks, indented code blocks, and HTML comments.
- Shows a preview and requires confirmation. The edit is applied through one editor replacement so it can be undone with Obsidian's Undo command.
- Refuses to apply a stale preview if the note changed while the preview was open.

Only ATX headings (`#` through `######`) are normalized in V1. Setext headings (`Title` followed by `===` or `---`) and headings inside blockquotes or raw HTML blocks are left unchanged.

## Development

```bash
npm install
npm test
npm run build
```

The production build creates `main.js` in the project root.

## Install locally

1. Build the plugin with `npm run build`.
2. Create `<Vault>/.obsidian/plugins/obsidian-heading-normalizer/` if it does not exist.
3. Copy `main.js`, `manifest.json`, and `styles.css` into that folder.
4. In Obsidian, open **Settings → Community plugins** and enable **Heading Normalizer**.
5. Open the command palette and run **Normalize heading hierarchy in current note**.

The plugin does not run automatically. Review the preview before confirming each edit.
