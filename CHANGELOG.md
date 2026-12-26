# Changelog

## 0.7.1

### Changed

- Rework title-choice and heading-number controls as responsive, theme-aware groups, with each hint on its own line.
- Keep the primary action on the Obsidian accent color and display Enter as its keyboard shortcut.

### Keyboard

- Press Enter from preview content or a selection checkbox to apply the changes. Native button and level-dropdown behavior is preserved.
- Ignore Enter during IME composition, key repeat, or modified shortcuts.

## 0.7.0

### New

- Detect a leading H1 that contains the file name plus a clearly separated suffix. Preview can keep the full title, remove only the repeated prefix, or remove the whole heading.
- When the whole matching title is removed, promote its first body section to the selected starting level even when later sections were already top-level headings.

### Safety

- Automatically ignore a leading number when consecutive heading numbers confirm it. Ambiguous numbers still require the matching setting or an explicit number-removal selection.
- Show the exact title text removed and retained in the resulting outline before applying.

## 0.6.0

### New

- Detect common Chinese, parenthesized and Arabic numbering prefixes at the start of Markdown headings, including plain integers used by automatic numbering plugins. Remove all detected prefixes or choose individual headings in the preview. Number removal is off by default for each preview.
- Review isolated dotted numbers separately because they may be values in the heading text. Consecutive sibling numbering patterns receive a higher-confidence match.

### Safety

- Preserve heading text and numbering until the user selects prefixes for removal. Warn that heading links may need updates.
- Apply numbering removal and level normalization in the same editor transaction so one undo restores both.

## 0.5.0

### New

- Preview the resulting outline with source line numbers, indentation, level changes and a separate removal warning. Review long outlines in groups of 100.
- Normalize one continuous selection using the surrounding document as context. Keep whole-note and selection commands in the command palette and offer the relevant one in the editor menu.
- Choose Auto, H1 or H2 as the body start. Optionally close skipped levels.
- Use English or Simplified Chinese automatically. Index settings for search on Obsidian 1.13 and later.

### Changed

- Keep matching titles by default. Numbered-title matching is opt-in and never strips four-digit years. Protect a lone heading.
- Keep the document title and normalize its body independently. Use underlined headings as context without rewriting them.
- Change only the heading markers or the confirmed title line. Apply changes and mapped selections in a single editor transaction with its own undo origin.

### Fixed

- Protect multiline YAML values, Obsidian and HTML comments, fenced examples, display math and the byte order mark.
- Reject stale previews after file changes, renames, editor changes or selection changes.
- Return focus to the editor after applying. Block accidental confirmation during IME input, key repeat and interaction with other controls.

### Upgrade

- The plugin ID changed from `obsidian-heading-normalizer` to `heading-normalizer`. Disable the old copy before enabling the new one. Review settings and reassign custom hotkeys.
- The minimum Obsidian version is now 1.8.7 for language detection.
