import { describe, expect, it } from "vitest";
import { normalizeHeadingHierarchy as normalize } from "../src/heading-transformer";

describe("document title policy", () => {
  it("retains the matching document title and promotes its body to H2 by default", () => {
    const result = normalize("# Note\n### One\n##### Sub\n### Two", "Note");
    expect(result.text).toBe("# Note\n## One\n#### Sub\n## Two");
    expect(result.canRemoveTitle).toBe(true);
    expect(result.removedDuplicateTitle).toBe(false);
  });

  it("allows removal in preview even if levels are already correct", () => {
    const source = "# Note\n## Body";
    expect(normalize(source, "Note")).toMatchObject({ canRemoveTitle: true, changed: false });
    expect(normalize(source, "Note", { removeDuplicateTitle: true }).text).toBe("# Body");
  });

  it("keeps the sole heading even with deletion enabled", () => {
    const source = "---\ntags: [example]\n---\n# Note\n";
    expect(normalize(source, "Note", { removeDuplicateTitle: true })).toMatchObject({
      text: source, changed: false, canRemoveTitle: false, reason: "only-title",
    });
  });

  it("does not assume a number is an outline prefix", () => {
    for (const number of ["1", "1.2", "2026"]) {
      const source = "# " + number + " Note\n## Body";
      expect(normalize(source, "Note", { removeDuplicateTitle: true }).text).toBe(source);
    }
  });

  it("recognizes a dated daily title with an author suffix as a partial filename match", () => {
    const source = [
      "# 1 2026-12-26 · 星野",
      "## 1.1 专注",
      "# 2 浮记",
      "# 3 随手记",
    ].join("\n");
    const result = normalize(source, "2026-12-26");

    expect(result).toMatchObject({
      canRemoveTitle: true,
      canRemoveDuplicatePart: true,
      titleMatch: { kind: "partial", retainedText: "星野" },
      titleAction: "keep",
      changed: false,
    });
  });

  it("removes only the repeated filename and its confirmed outline number", () => {
    const source = [
      "# 1 2026-12-26 · 星野",
      "## 1.1 专注",
      "# 2 浮记",
      "# 3 随手记",
    ].join("\n");
    const result = normalize(source, "2026-12-26", { titleAction: "remove-duplicate-part" });

    expect(result.text).toBe([
      "# 星野",
      "## 1.1 专注",
      "# 2 浮记",
      "# 3 随手记",
    ].join("\n"));
    expect(result).toMatchObject({
      changed: true,
      removedDuplicateTitle: false,
      removedDuplicateTitlePart: true,
      removedHeadingNumberCount: 0,
    });
    expect(result.outline[0]).toMatchObject({
      line: 1, title: "星野", removedTitlePrefix: "1 2026-12-26 · ",
    });
  });

  it("requires the numbered-title setting when the leading number is unconfirmed", () => {
    const source = "# 1 2026-12-26 · 星野\n## 专注";

    expect(normalize(source, "2026-12-26").canRemoveTitle).toBe(false);
    expect(normalize(source, "2026-12-26", { matchNumberedTitle: true }).canRemoveTitle).toBe(true);
  });

  it("promotes the first body heading when the entire partially matching title is removed", () => {
    const source = [
      "# 1 2026-12-26 · 星野",
      "## 1.1 专注",
      "# 2 浮记",
      "# 3 随手记",
    ].join("\n");
    const result = normalize(source, "2026-12-26", { titleAction: "remove-title" });

    expect(result.text).toBe([
      "# 1.1 专注",
      "# 2 浮记",
      "# 3 随手记",
    ].join("\n"));
    expect(result.removedDuplicateTitle).toBe(true);
  });

  it("does not offer whole-title deletion for a lone title but can remove the repeated part", () => {
    const source = "# 2026-12-26 · 星野";
    const result = normalize(source, "2026-12-26", { titleAction: "remove-duplicate-part" });

    expect(result.text).toBe("# 星野");
    expect(result.canRemoveTitle).toBe(false);
    expect(result.removedDuplicateTitlePart).toBe(true);
  });

  it("does not strip a year even when matching numbers", () => {
    const source = "# 2026 研究计划\n## 秋季";
    expect(normalize(source, "研究计划", {
      removeDuplicateTitle: true, matchNumberedTitle: true,
    }).text).toBe(source);
  });

  it("never treats a lower-level heading as an existing duplicate H1", () => {
    expect(normalize("## Note\n### Section", "Note", { removeDuplicateTitle: true }))
      .toMatchObject({ text: "# Note\n## Section", canRemoveTitle: false });
  });

  it("preserves a BOM when deleting the first heading", () => {
    expect(normalize("\uFEFF# Note\r\n### One", "Note", { removeDuplicateTitle: true }).text)
      .toBe("\uFEFF# One");
  });

  it("keeps multiple top-level sections as siblings", () => {
    const source = "# Note\n### Intro\n# Appendix";
    expect(normalize(source, "Note").text).toBe(source);
  });

  it("is stable on the second default pass across every three-level pattern", () => {
    for (let a = 1; a <= 6; a++) {
      for (let b = 1; b <= 6; b++) {
        for (let c = 1; c <= 6; c++) {
          const source = "#".repeat(a) + " Note\n" + "#".repeat(b) + " B\n" + "#".repeat(c) + " C";
          const once = normalize(source, "Note");
          expect(normalize(once.text, "Note").changed, source).toBe(false);
        }
      }
    }
  });
});
