import { describe, expect, it } from "vitest";
import {
  createEditorChanges,
  mapEditorPosition,
  mapEditorSelections,
} from "../src/editor-changes";
import {
  normalizeHeadingHierarchy,
  type HeadingChange,
} from "../src/heading-transformer";

function applyEditorChanges(source: string, changes: HeadingChange[]): string {
  const lines = source.split(/(\r\n|\r|\n)/);
  const logicalLines: Array<{ text: string; eol: string }> = [];
  for (let index = 0; index < lines.length; index += 2) {
    logicalLines.push({ text: lines[index], eol: lines[index + 1] ?? "" });
  }

  for (const change of createEditorChanges(source, changes)) {
    const line = change.from.line;
    logicalLines[line].text = change.text;
    if (change.to.line > line) logicalLines[line].eol = "";
  }

  return logicalLines
    .filter((line, index) => {
      const removal = changes.find(
        (change) =>
          change.kind === "remove-duplicate-title" && change.line - 1 === index,
      );
      return !removal;
    })
    .map((line) => line.text + line.eol)
    .join("");
}

describe("editor changes", () => {
  it("creates local edits equivalent to the complete transformation", () => {
    const source = "# Note\r\n## Chapter\r\n#### Detail\r\n";
    const result = normalizeHeadingHierarchy(source, "Note");
    const edits = createEditorChanges(source, result.changes);

    expect(edits).toEqual([
      {
        from: { line: 0, ch: 0 },
        to: { line: 1, ch: 0 },
        text: "",
      },
      {
        from: { line: 1, ch: 0 },
        to: { line: 1, ch: 10 },
        text: "# Chapter",
      },
      {
        from: { line: 2, ch: 0 },
        to: { line: 2, ch: 11 },
        text: "### Detail",
      },
    ]);
    expect(applyEditorChanges(source, result.changes)).toBe(result.text);
  });

  it("removes a final title without consuming the previous line break", () => {
    const source = "Paragraph\n# Note";
    const result = normalizeHeadingHierarchy(source, "Note", {
      removeDuplicateTitle: true,
    });

    expect(result.removedDuplicateTitle).toBe(false);
    expect(createEditorChanges("# Note", [
      {
        line: 1,
        before: "# Note",
        after: "",
        kind: "remove-duplicate-title",
      },
    ])).toEqual([
      {
        from: { line: 0, ch: 0 },
        to: { line: 0, ch: 6 },
        text: "",
      },
    ]);
  });

  it("maps a cursor within shifted heading text", () => {
    const result = normalizeHeadingHierarchy("## Chapter\n### Section", "Note");

    expect(mapEditorPosition({ line: 0, ch: 5 }, result.changes)).toEqual({
      line: 0,
      ch: 4,
    });
    expect(mapEditorPosition({ line: 1, ch: 1 }, result.changes)).toEqual({
      line: 1,
      ch: 1,
    });
  });

  it("maps selections across a removed title and shifted headings", () => {
    const result = normalizeHeadingHierarchy(
      "# Note\n## Chapter\n#### Detail\n",
      "Note",
    );
    const selections = mapEditorSelections(
      [
        {
          anchor: { line: 0, ch: 3 },
          head: { line: 2, ch: 8 },
        },
      ],
      result.changes,
    );

    expect(selections).toEqual([
      {
        anchor: { line: 0, ch: 0 },
        head: { line: 1, ch: 7 },
      },
    ]);
  });
});
