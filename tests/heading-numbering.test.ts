import { describe, expect, it } from "vitest";
import { normalizeHeadingHierarchy } from "../src/heading-transformer";

describe("removing heading number prefixes", () => {
  it("removes selected common prefixes and keeps the rest of each heading", () => {
    const source = [
      "# 一、研究背景",
      "## （一）已有方法",
      "### 1. 实验步骤",
      "#### 1.1.1 数据校验",
    ].join("\n");
    const result = normalizeHeadingHierarchy(source, "Record", {
      removeHeadingNumberLines: [1, 2, 3, 4],
    });

    expect(result.text).toBe([
      "# 研究背景",
      "## 已有方法",
      "### 实验步骤",
      "#### 数据校验",
    ].join("\n"));
    expect(result.removedHeadingNumberCount).toBe(4);
  });

  it("keeps detected prefixes until their lines are explicitly selected", () => {
    const result = normalizeHeadingHierarchy("# 一、研究背景\n## 二、研究方法", "Record");

    expect(result.text).toBe("# 一、研究背景\n## 二、研究方法");
    expect(result.outline.map(row => row.numberPrefix)).toEqual(["一、", "二、"]);
    expect(result.removedHeadingNumberCount).toBe(0);
  });

  it("flags isolated dotted numbers for review and confirms a consecutive section series", () => {
    const source = [
      "# 2026 研究计划",
      "## 3.5 eV 数据",
      "## 1.1 背景",
      "## 1.2 方法",
    ].join("\n");
    const result = normalizeHeadingHierarchy(source, "Record");

    expect(result.outline.map(row => [row.numberPrefix, row.numberConfidence])).toEqual([
      [undefined, undefined],
      ["3.5", "review"],
      ["1.1", "clear"],
      ["1.2", "clear"],
    ]);
    expect(result.text).toBe(source);
  });

  it("recognizes plain integers used by automatic heading numbering", () => {
    const source = [
      "# 1 研究背景",
      "## 1.1 方法",
      "## 1.2 结果",
      "## 2026 研究计划",
    ].join("\n");
    const result = normalizeHeadingHierarchy(source, "Record");

    expect(result.outline.map(row => [row.numberPrefix, row.numberConfidence])).toEqual([
      ["1", "review"],
      ["1.1", "clear"],
      ["1.2", "clear"],
      [undefined, undefined],
    ]);
    expect(result.text).toBe(source);
  });

  it("preserves marker indentation and closing hashes while removing a prefix", () => {
    const source = "  ####\t（一）\t方法  ###";
    const result = normalizeHeadingHierarchy(source, "Record", { removeHeadingNumberLines: [1] });

    expect(result.text).toBe("  #\t方法  ###");
    expect(result.removedHeadingNumberCount).toBe(1);
  });

  it("can remove a number from a matching title without deleting the only heading", () => {
    const result = normalizeHeadingHierarchy("# 1. Note", "Note", {
      matchNumberedTitle: true,
      removeHeadingNumberLines: [1],
    });

    expect(result.text).toBe("# Note");
    expect(result.reason).toBeNull();
    expect(result.canRemoveTitle).toBe(false);
    expect(result.removedDuplicateTitle).toBe(false);
  });

  it("only removes selected numbered headings and leaves fenced examples untouched", () => {
    const source = [
      "# 一、记录",
      "## （一）方法",
      "### （二）结果",
      "```md",
      "## （三）代码示例",
      "```",
    ].join("\n");
    const result = normalizeHeadingHierarchy(source, "Record", {
      selection: { from: { line: 1, ch: 0 }, to: { line: 2, ch: 0 } },
      removeHeadingNumberLines: [2, 3],
    });

    expect(result.text).toBe([
      "# 一、记录",
      "## 方法",
      "### （二）结果",
      "```md",
      "## （三）代码示例",
      "```",
    ].join("\n"));
    expect(result.outline.map(row => row.line)).toEqual([2]);
    expect(result.removedHeadingNumberCount).toBe(1);
  });
});
