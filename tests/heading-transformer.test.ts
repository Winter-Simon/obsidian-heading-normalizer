import { describe, expect, it } from "vitest";
import { normalizeHeadingHierarchy } from "../src/heading-transformer";

describe("normalizeHeadingHierarchy", () => {
  it("removes a matching filename H1 and shifts the remaining hierarchy", () => {
    const source = "# My Note\n## Chapter\n#### Detail\n";
    const result = normalizeHeadingHierarchy(source, "My Note", { removeDuplicateTitle: true });

    expect(result.text).toBe("# Chapter\n### Detail\n");
    expect(result.removedDuplicateTitle).toBe(true);
    expect(result.shiftBy).toBe(1);
  });

  it("normalizes remaining headings to H1 after removing the filename title", () => {
    const source = "# My Note\n### Chapter\n##### Detail\n";
    const result = normalizeHeadingHierarchy(source, "My Note", { removeDuplicateTitle: true });
    expect(result.text).toBe("# Chapter\n### Detail\n");
    expect(result.shiftBy).toBe(2);
  });

  it("preserves relative gaps instead of compressing skipped levels", () => {
    const result = normalizeHeadingHierarchy("## A\n#### B\n### C", "Note");
    expect(result.text).toBe("# A\n### B\n## C");
  });

  it("leaves a first H1 alone when it does not match the filename", () => {
    const source = "# Other title\n## Chapter\n";
    const result = normalizeHeadingHierarchy(source, "My Note", { removeDuplicateTitle: true });
    expect(result.text).toBe(source);
    expect(result.changed).toBe(false);
  });

  it("normalizes headings after YAML frontmatter without touching metadata", () => {
    const source = "---\ntitle: Example\ntags:\n  - physics\n---\n## Chapter\n### Section\n";
    const expected =
      "---\ntitle: Example\ntags:\n  - physics\n---\n# Chapter\n## Section\n";
    expect(normalizeHeadingHierarchy(source, "Example").text).toBe(expected);
  });

  it("does not interpret headings inside backtick or tilde fences", () => {
    const source = [
      "## Chapter",
      "```md",
      "# code heading",
      "###### deeper code heading",
      "```",
      "~~~text",
      "## more code",
      "~~~",
      "### Section",
    ].join("\n");
    const expected = [
      "# Chapter",
      "```md",
      "# code heading",
      "###### deeper code heading",
      "```",
      "~~~text",
      "## more code",
      "~~~",
      "## Section",
    ].join("\n");
    expect(normalizeHeadingHierarchy(source, "Note").text).toBe(expected);
  });

  it("does not interpret indented code as headings", () => {
    const source = "## Chapter\n    #### code\n\t### more code\n### Section\n";
    const expected = "# Chapter\n    #### code\n\t### more code\n## Section\n";
    expect(normalizeHeadingHierarchy(source, "Note").text).toBe(expected);
  });

  it("ignores headings inside HTML comments", () => {
    const source = "## Chapter\n<!--\n# hidden\n-->\n### Section\n";
    const expected = "# Chapter\n<!--\n# hidden\n-->\n## Section\n";
    expect(normalizeHeadingHierarchy(source, "Note").text).toBe(expected);
  });

  it("leaves raw HTML block contents untouched", () => {
    const source = "## Chapter\n<div>\n# HTML heading\n</div>\n\n### Section\n";
    const expected = "# Chapter\n<div>\n# HTML heading\n</div>\n\n## Section\n";
    expect(normalizeHeadingHierarchy(source, "Note").text).toBe(expected);
  });

  it("does not rewrite headings inside blockquotes", () => {
    const source = "## Chapter\n> ## quoted heading\n### Section\n";
    const expected = "# Chapter\n> ## quoted heading\n## Section\n";
    expect(normalizeHeadingHierarchy(source, "Note").text).toBe(expected);
  });

  it("returns unchanged content when there are no headings", () => {
    const source = "A paragraph.\n\nAnother paragraph.\n";
    const result = normalizeHeadingHierarchy(source, "Note");
    expect(result.text).toBe(source);
    expect(result.changed).toBe(false);
    expect(result.headingCount).toBe(0);
  });

  it("keeps a non-matching H1-only note unchanged", () => {
    const source = "# A real section\n";
    expect(normalizeHeadingHierarchy(source, "File").text).toBe(source);
  });

  it("promotes an isolated H6 to H1", () => {
    expect(normalizeHeadingHierarchy("###### Deep section", "Note").text).toBe(
      "# Deep section",
    );
  });

  it("preserves CRLF line endings", () => {
    const source = "## Chapter\r\n#### Detail\r\n";
    expect(normalizeHeadingHierarchy(source, "Note").text).toBe(
      "# Chapter\r\n### Detail\r\n",
    );
  });

  it("preserves automatic numbering and all heading text", () => {
    const source = "## 1. 第一章（自动编号）\n#### 1.1.2 子节：定义\n";
    const expected = "# 1. 第一章（自动编号）\n### 1.1.2 子节：定义\n";
    expect(normalizeHeadingHierarchy(source, "Note").text).toBe(expected);
  });

  it("does not empty a note even when title removal is enabled", () => {
    const result = normalizeHeadingHierarchy("# Note", "Note", { removeDuplicateTitle: true });
    expect(result.text).toBe("# Note");
    expect(result.removedDuplicateTitle).toBe(false);
  });

  it("removes a duplicate title with a leading auto-number prefix", () => {
    const source = "# 1 Note\n## Chapter\n### Section\n";
    const result = normalizeHeadingHierarchy(source, "Note", {
      removeDuplicateTitle: true,
      matchNumberedTitle: true,
    });

    expect(result.text).toBe("# Chapter\n## Section\n");
    expect(result.removedDuplicateTitle).toBe(true);
  });

  it("removes a duplicate title with a dotted auto-number prefix", () => {
    const source = "# 1.1 Note\n## Chapter\n";
    const result = normalizeHeadingHierarchy(source, "Note", {
      removeDuplicateTitle: true,
      matchNumberedTitle: true,
    });

    expect(result.text).toBe("# Chapter\n");
    expect(result.removedDuplicateTitle).toBe(true);
  });

  it("keeps a numbered heading that does not match the filename", () => {
    const source = "# 2 Some other title\n## Chapter\n";
    expect(normalizeHeadingHierarchy(source, "Note").text).toBe(source);
  });

  it("leaves an unterminated frontmatter block untouched", () => {
    const source = "---\ntitle: Note\n## not a body heading\n";
    expect(normalizeHeadingHierarchy(source, "Note").text).toBe(source);
  });

  it("does not remove a matching heading after substantive body content", () => {
    const source = "An introduction that must stay.\n\n# Note\n## Chapter\n";
    const result = normalizeHeadingHierarchy(source, "Note", { removeDuplicateTitle: true });

    expect(result.text).toBe(source);
    expect(result.removedDuplicateTitle).toBe(false);
  });

  it("can leave a duplicate document title in place when disabled", () => {
    const source = "# Note\n### Chapter\n";
    const result = normalizeHeadingHierarchy(source, "Note", {
      removeDuplicateTitle: false,
    });

    expect(result.text).toBe("# Note\n## Chapter\n");
    expect(result.removedDuplicateTitle).toBe(false);
  });

  it("recognizes a leading document title after blank lines", () => {
    const source = "\n# Note\n## Chapter\n";
    expect(normalizeHeadingHierarchy(source, "Note", { removeDuplicateTitle: true }).text)
      .toBe("\n# Chapter\n");
  });

  it("supports YAML frontmatter terminated by three dots", () => {
    const source = "---\ntitle: Note\n...\n## Chapter\n";
    expect(normalizeHeadingHierarchy(source, "Note").text).toBe(
      "---\ntitle: Note\n...\n# Chapter\n",
    );
  });

  it("does not mistake an inline heading comment for an HTML block", () => {
    const source = "## Chapter <!-- keep -->\n### Section\n";
    expect(normalizeHeadingHierarchy(source, "Note").text).toBe(
      "# Chapter <!-- keep -->\n## Section\n",
    );
  });
});
