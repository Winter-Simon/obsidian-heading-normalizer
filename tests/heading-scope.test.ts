import { describe, expect, it } from "vitest";
import { normalizeHeadingHierarchy as normalize } from "../src/heading-transformer";

function range(start: number, end: number, startColumn = 0, endColumn = 0) {
  return { from: { line: start, ch: startColumn }, to: { line: end, ch: endColumn } };
}

describe("normalization options and outline", () => {
  it("supports both promotion and demotion, retaining spaces, numbering and closing hashes", () => {
    const source = "# A\r\n  ###\t1. B  ###  \r\n";
    const result = normalize(source, "Note", { startLevel: 2 });
    expect(result.text).toBe("## A\r\n  ####\t1. B  ###  \r\n");
    expect(result.outline).toEqual([
      { line: 1, title: "A", fromLevel: 1, toLevel: 2 },
      { line: 2, title: "1. B", fromLevel: 3, toLevel: 4, numberPrefix: "1.", numberConfidence: "clear" },
    ]);
  });

  it("can compact gaps without turning sibling sections into children", () => {
    const source = "## A\n##### B\n###### C\n### D\n#### E\n## F";
    const { text } = normalize(source, "Note", { preserveGaps: false });
    expect(text).toBe("# A\n## B\n### C\n## D\n### E\n# F");
    expect(normalize(text, "Note", { preserveGaps: false }).changed).toBe(false);
  });

  it("never applies a partial plan if any heading would exceed H6", () => {
    const source = "# A\n###### B";
    expect(normalize(source, "Note", { startLevel: 2 })).toMatchObject({
      text: source, changes: [], changed: false, reason: "depth",
    });
  });

  it("reports unclosed metadata separately from no headings and already normalized", () => {
    expect(normalize("---\ntitle: example\n### Data", "Note").reason).toBe("frontmatter");
    expect(normalize("Body", "Note").reason).toBe("empty");
    expect(normalize("# Body", "Note").reason).toBe("unchanged");
  });
});

describe("selection", () => {
  it("infers the preceding parent and excludes an endpoint at column zero", () => {
    const source = "## Parent\ntext\n##### A\n###### B\n### Not selected";
    const result = normalize(source, "Note", { selection: range(2, 4) });
    expect(result.text).toBe("## Parent\ntext\n### A\n#### B\n### Not selected");
    expect(result.targetLevel).toBe(3);
    expect(result.outline.map(row => row.line)).toEqual([3, 4]);
  });

  it("does not remove a title or change unselected characters", () => {
    const source = "# Note\n## First\n### Last";
    const result = normalize(source, "Note", {
      selection: range(0, 2), removeDuplicateTitle: true, startLevel: 2,
    });
    expect(result.text).toBe("## Note\n### First\n### Last");
    expect(result.canRemoveTitle).toBe(false);
  });

  it("does not touch a line whose heading marker is only partially selected", () => {
    const source = "### Some\n#### Other";
    const result = normalize(source, "Note", { selection: range(0, 1, 1, 2) });
    expect(result.text).toBe(source);
    expect(result.reason).toBe("empty");
  });

  it("parses the full source before restricting a selection inside a fenced block", () => {
    const source = "# Parent\n```md\n### Example\n```\n#### A\n#### B";
    const result = normalize(source, "Note", { selection: range(2, 5) });
    expect(result.text).toBe("# Parent\n```md\n### Example\n```\n## A\n#### B");
  });

  it("does not silently clamp the child of an H6", () => {
    const source = "###### Parent\n### A\n";
    const selection = range(1, 2);
    expect(normalize(source, "Note", { selection }).reason).toBe("depth");
    expect(normalize(source, "Note", { selection, startLevel: 1 }).text)
      .toBe("###### Parent\n# A\n");
  });
});
