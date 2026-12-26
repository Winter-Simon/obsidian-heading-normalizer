import { describe, expect, it } from "vitest";
import { normalizeHeadingHierarchy as normalize } from "../src/heading-transformer";
import { applyEditorChanges } from "./apply-edits";
import { selectionRange } from "../src/preview-session";

describe("preview and editor invariants", () => {
  it("applies a partial title trim and promotes the first section after full title removal", () => {
    const source = [
      "# 1 2026-12-26 · 星野",
      "## 1.1 专注",
      "# 2 浮记",
      "# 3 随手记",
    ].join("\n");
    for (const titleAction of ["remove-duplicate-part", "remove-title"] as const) {
      const plan = normalize(source, "2026-12-26", { titleAction });
      expect(applyEditorChanges(source, plan.changes)).toBe(plan.text);
    }
    expect(normalize(source, "2026-12-26", { titleAction: "remove-title" }).outline[1].toLevel)
      .toBe(1);
  });

  it("preserves heading spacing and closing hashes when trimming the repeated part", () => {
    const source = "#\t2026-12-26 — 星野  ###";
    const plan = normalize(source, "2026-12-26", { titleAction: "remove-duplicate-part" });

    expect(plan.text).toBe("#\t星野  ###");
    expect(applyEditorChanges(source, plan.changes)).toBe(plan.text);
  });

  it("keeps a lone lower-level heading's target consistent with the preview", () => {
    const plan = normalize("## Note", "Note");
    expect(plan.targetLevel).toBe(1);
    expect(plan.outline[0].toLevel).toBe(plan.targetLevel);
  });

  it("keeps every edit in the legal range and matches the preview across modes", () => {
    const prefix = "\uFEFF---\r\ndescription: |\r\n  ---\r\n  # literal\r\n---\r\n";
    const protectedText = "\n%%\n### hidden\n%%\n~~~md\n# code\n~~~\n";
    for (const startLevel of ["auto", 1, 2] as const) {
      for (const preserveGaps of [false, true]) {
        for (const removeDuplicateTitle of [false, true]) {
          for (let a = 1; a <= 6; a++) {
            for (let b = 1; b <= 6; b++) {
              const source = prefix + "# Note\r\n  " + "#".repeat(a) +
                "\t1.1 A ##" + protectedText + "#".repeat(b) + " 🧪";
              const plan = normalize(source, "Note", { startLevel, preserveGaps, removeDuplicateTitle });
              expect(applyEditorChanges(source, plan.changes)).toBe(plan.text);
              expect(plan.text.startsWith(prefix)).toBe(true);
              expect(plan.text).toContain(protectedText);
              expect(plan.outline.every(row => row.toLevel === null ||
                (row.toLevel >= 1 && row.toLevel <= 6))).toBe(true);
              expect(plan.shiftedHeadingCount + Number(plan.removedDuplicateTitle))
                .toBe(plan.changes.length);
            }
          }
        }
      }
    }
  });

  it("normalizes reversed endpoints and refuses empty or disjoint selections", () => {
    const from = { line: 2, ch: 3 };
    const to = { line: 5, ch: 0 };
    expect(selectionRange([{ anchor: to, head: from }])).toEqual({ from, to });
    expect(selectionRange([{ anchor: to, head: to }])).toBeUndefined();
    expect(selectionRange([{ anchor: from, head: from }, { anchor: to, head: to }]))
      .toBeUndefined();
  });
});
