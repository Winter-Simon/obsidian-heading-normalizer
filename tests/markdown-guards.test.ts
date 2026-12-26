import { describe, expect, it } from "vitest";
import { normalizeHeadingHierarchy as normalize } from "../src/heading-transformer";

describe("protected content", () => {
  it("keeps indented YAML scalar delimiters and ATX-like values intact", () => {
    const yaml = "---\ndescription: |\n  ---\n  ## property\n  ...\n  # also a property\n---\n";
    expect(normalize(yaml + "## Body", "Note").text).toBe(yaml + "# Body");
  });

  it.each([
    "%%\n### hidden\n%%",
    "text %%\n# hidden\n%% end",
    "$$\n### math\n$$",
    "text <!--\n### hidden\n-->",
    "<!--\n```js\n-->",
    "<pre>\n```js\n</pre>",
    "%%\n<!--\n```\n$$\n%%",
    "```md\n%%\n<!--\n$$\n```",
    "~~~\n%%\n~~~",
    "text `%%` and `$$` here",
    "\\%% escaped",
    "%% first %% and %% second %%",
    "    %% indented code",
    "> [!info]\n> ## inside a callout",
  ])("leaves protected content out of the hierarchy: %s", (part) => {
    expect(normalize("## First\n" + part + "\n### Last", "Note").text)
      .toBe("# First\n" + part + "\n## Last");
  });

  it("handles a block comment starting at the end of a heading", () => {
    const source = "## Normal %%\n# hidden\n%%\n### Body";
    expect(normalize(source, "Note").text).toBe("# Normal %%\n# hidden\n%%\n## Body");
  });

  it("protects a list's indented heading and fenced example", () => {
    const part = "- Note\n  ## Nested\n- ```md\n  ### Example\n  ```";
    expect(normalize(part + "\n\n### Body", "Note").text).toBe(part + "\n\n# Body");
  });

  it("keeps a leading Setext H1 as the root without touching it", () => {
    const source = "Title\n===\n\n## Body\n### Part\n\nSection\n---\n";
    expect(normalize(source, "Title", { removeDuplicateTitle: true }).text).toBe(source);
    expect(normalize("Title\n===\n\n#### A\n##### B", "Title").text)
      .toBe("Title\n===\n\n## A\n### B");
  });

  it("recognizes an underline only when preceded by a visible paragraph", () => {
    expect(normalize("```\nTitle\n===\n```\n## A", "Title").text)
      .toBe("```\nTitle\n===\n```\n# A");
    expect(normalize("Title\n===\n", "Title").reason).toBe("setext");
  });

  it("can infer a selection parent from a Setext heading", () => {
    const selection = { from: { line: 3, ch: 0 }, to: { line: 3, ch: 7 } };
    expect(normalize("Section\n---\n\n##### A", "Title", { selection }).text)
      .toBe("Section\n---\n\n### A");
  });

  it("will not expose a horizontal rule as an opening YAML marker", () => {
    const source = "# Note\n---\n## Part\n---\n### Next";
    const result = normalize(source, "Note", { removeDuplicateTitle: true });
    expect(result.canRemoveTitle).toBe(false);
    expect(result.text).toBe(source);
  });

  it("preserves the byte order mark when raising the first heading", () => {
    expect(normalize("\uFEFF## Title\n### Body", "Note").text).toBe("\uFEFF# Title\n## Body");
  });
});
