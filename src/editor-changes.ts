import type { EditorChange, EditorPosition, EditorSelection } from "obsidian";
import type { HeadingChange } from "./heading-transformer";

function changedText(before: string, after: string) {
  let prefix = 0;
  while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) prefix++;
  let suffix = 0;
  while (
    suffix < before.length - prefix && suffix < after.length - prefix &&
    before[before.length - suffix - 1] === after[after.length - suffix - 1]
  ) suffix++;
  return {
    start: prefix,
    end: before.length - suffix,
    text: after.slice(prefix, after.length - suffix),
  };
}

export function createEditorChanges(source: string, changes: HeadingChange[]): EditorChange[] {
  const lineCount = source.split(/\r\n|\r|\n/).length;
  return changes.map(change => {
    const line = change.line - 1;
    if (change.kind === "remove-duplicate-title") {
      return {
        from: { line, ch: change.after.length }, // Leave any BOM in place.
        to: line + 1 < lineCount
          ? { line: line + 1, ch: 0 }
          : { line, ch: change.before.length },
        text: "",
      };
    }
    if (change.kind === "remove-heading-number" || change.kind === "remove-duplicate-part" ||
        (change.kind === "shift-level" &&
          (change.removedNumberPrefix !== undefined || change.removedTitlePrefix !== undefined))) {
      const edit = changedText(change.before, change.after);
      return {
        from: { line, ch: edit.start },
        to: { line, ch: edit.end },
        text: edit.text,
      };
    }
    const ch = change.before.indexOf("#");
    return {
      from: { line, ch },
      to: { line, ch: ch + change.fromLevel },
      text: "#".repeat(change.toLevel),
    };
  });
}

export function mapEditorPosition(position: EditorPosition, changes: HeadingChange[]): EditorPosition {
  let { line, ch } = position;
  const shifted = changes.find(change => change.line === line + 1 && change.kind !== "remove-duplicate-title");
  if (shifted) {
    const edit = changedText(shifted.before, shifted.after);
    if (ch >= edit.end) ch += edit.text.length - (edit.end - edit.start);
    else if (ch > edit.start) ch = edit.start + Math.min(ch - edit.start, edit.text.length);
  }

  const removed = changes.find(change => change.kind === "remove-duplicate-title");
  if (removed) {
    if (line === removed.line - 1) ch = Math.min(ch, removed.after.length);
    if (line === removed.line) ch += removed.after.length;
    if (line >= removed.line) line--;
  }
  return { line, ch };
}

export function mapEditorSelections(
  selections: EditorSelection[],
  changes: HeadingChange[],
): EditorSelection[] {
  return selections.map(({ anchor, head }) => ({
    anchor: mapEditorPosition(anchor, changes),
    head: mapEditorPosition(head, changes),
  }));
}
