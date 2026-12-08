import type {
  EditorChange,
  EditorPosition,
  EditorSelection,
} from "obsidian";
import type { HeadingChange } from "./heading-transformer";

export function createEditorChanges(
  source: string,
  changes: HeadingChange[],
): EditorChange[] {
  const lineCount = source.split(/\r\n|\r|\n/).length;

  return changes.map((change) => {
    const line = change.line - 1;
    const removeFollowingBreak =
      change.kind === "remove-duplicate-title" && line + 1 < lineCount;

    return {
      from: { line, ch: 0 },
      to: removeFollowingBreak
        ? { line: line + 1, ch: 0 }
        : { line, ch: change.before.length },
      text: change.kind === "remove-duplicate-title" ? "" : change.after,
    };
  });
}

export function mapEditorPosition(
  position: EditorPosition,
  changes: HeadingChange[],
): EditorPosition {
  let line = position.line;
  let ch = position.ch;
  const removed = changes.find(
    (change) => change.kind === "remove-duplicate-title",
  );

  if (removed) {
    const removedLine = removed.line - 1;
    if (line === removedLine) {
      ch = 0;
    } else if (line > removedLine) {
      line -= 1;
    }
  }

  const shifted = changes.find(
    (change) =>
      change.kind === "shift-level" && change.line - 1 === position.line,
  );
  if (shifted && position.line !== (removed?.line ?? 0) - 1) {
    const oldPrefixLength = headingPrefixLength(shifted.before);
    const newPrefixLength = headingPrefixLength(shifted.after);
    ch =
      ch >= oldPrefixLength
        ? Math.max(0, ch + newPrefixLength - oldPrefixLength)
        : Math.min(ch, newPrefixLength);
  }

  return { line, ch };
}

export function mapEditorSelections(
  selections: EditorSelection[],
  changes: HeadingChange[],
): EditorSelection[] {
  return selections.map((selection) => ({
    anchor: mapEditorPosition(selection.anchor, changes),
    head: mapEditorPosition(selection.head, changes),
  }));
}

function headingPrefixLength(line: string): number {
  return line.match(/^( {0,3}#{1,6}[ \t]*)/)?.[0].length ?? 0;
}
