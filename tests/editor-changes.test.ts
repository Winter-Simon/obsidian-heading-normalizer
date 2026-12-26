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

import { applyEditorChanges } from "./apply-edits";

describe("editor changes", () => {
  it("creates local edits equivalent to the complete transformation", () => {
    const source = "# Note\r\n## Chapter\r\n#### Detail\r\n";
    const result = normalizeHeadingHierarchy(source, "Note", { removeDuplicateTitle: true });
    const edits = createEditorChanges(source, result.changes);

    expect(edits).toEqual([
      {
        from: { line: 0, ch: 0 },
        to: { line: 1, ch: 0 },
        text: "",
      },
      {
        from: { line: 1, ch: 0 },
        to: { line: 1, ch: 2 },
        text: "#",
      },
      {
        from: { line: 2, ch: 0 },
        to: { line: 2, ch: 4 },
        text: "###",
      },
    ]);
    expect(applyEditorChanges(source, result.changes)).toBe(result.text);
  });

  it("combines a level change and number removal into one non-overlapping edit", () => {
    const source = "### 1.1 Title\n";
    const result = normalizeHeadingHierarchy(source, "Note", { removeHeadingNumberLines: [1] });

    expect(result.text).toBe("# Title\n");
    expect(createEditorChanges(source, result.changes)).toEqual([
      { from: { line: 0, ch: 1 }, to: { line: 0, ch: 7 }, text: "" },
    ]);
    expect(applyEditorChanges(source, result.changes)).toBe(result.text);
  });

  it("removes a lone title without touching a previous line break", () => {
    const changes: HeadingChange[] = [
      {
        line: 1,
        before: "# Note",
        after: "",
        kind: "remove-duplicate-title",
        fromLevel: 1,
      },
    ];

    expect(createEditorChanges("# Note", changes)).toEqual([
      {
        from: { line: 0, ch: 0 },
        to: { line: 0, ch: 6 },
        text: "",
      },
    ]);
  });

  it.each([
    "\uFEFF# Note\r\n## 🧪 Intro\r\n### Details",
    "\uFEFF## Title\r\n### 数字",
    "  ###\tChapter \n    ## code\r\n#### Next",
    "---\r\ntags: [test]\r\n---\r\n# Note\r\n\r\n#### 1.1 Title\t ##",
  ])("only replaces markers, preserving all other code units: %s", source => {
    for (const startLevel of ["auto", 1, 2] as const) {
      const result = normalizeHeadingHierarchy(source, "Note", { removeDuplicateTitle: true, startLevel });
      expect(applyEditorChanges(source, result.changes)).toBe(result.text);
    }
  });

  it("maps a cursor across the BOM and a removed first line", () => {
    const { changes } = normalizeHeadingHierarchy("\uFEFF# Note\n## Intro", "Note", { removeDuplicateTitle: true });
    expect(mapEditorPosition({ line: 1, ch: 4 }, changes)).toEqual({ line: 0, ch: 4 });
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
      { removeDuplicateTitle: true },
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
