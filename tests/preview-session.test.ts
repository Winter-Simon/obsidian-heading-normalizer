import { describe, expect, it, vi } from "vitest";
import type { EditorTransaction, MarkdownView } from "obsidian";
import { createPreview } from "../src/preview-session";

function fixture() {
  const file = { path: "Note.md", basename: "Note" };
  const editor = {
    getValue: () => "# Note\n### Body",
    listSelections: () => [{ anchor: { line: 1, ch: 5 }, head: { line: 0, ch: 1 } }],
    transaction: vi.fn<(tx: EditorTransaction, origin?: string) => void>(),
  };
  const view = { editor, file, getMode: () => "source" } as unknown as MarkdownView;
  const preview = createPreview(view, file, { removeDuplicateTitle: true });
  return { editor, file, view, preview };
}

describe("confirming a preview", () => {
  it("keeps number removal optional until selected in the preview", () => {
    const file = { path: "Record.md", basename: "Record" };
    let value = "# 一、背景\n## 二、方法";
    const editor = {
      getValue: () => value,
      listSelections: () => [{ anchor: { line: 0, ch: 0 }, head: { line: 0, ch: 0 } }],
      transaction: vi.fn<(tx: EditorTransaction, origin?: string) => void>(),
    };
    const view = { editor, file, getMode: () => "source" } as unknown as MarkdownView;
    const preview = createPreview(view, file, {});
    expect(preview.result.text).toBe(value);

    preview.update({ removeHeadingNumberLines: [1] });
    expect(preview.result.text).toBe("# 背景\n## 二、方法");
    editor.transaction.mockImplementation(() => { value = preview.result.text; });
    expect(preview.apply(view)).toBe("applied");
    expect(value).toBe("# 背景\n## 二、方法");
    expect(editor.transaction).toHaveBeenCalledTimes(1);
  });

  it("rejects a rename even if the same TFile and editor are still active", () => {
    const { editor, view, file, preview } = fixture();
    file.path = "Renamed.md";
    file.basename = "Renamed";
    expect(preview.apply(view)).toBe("stale");
    expect(editor.transaction).not.toHaveBeenCalled();
  });

  it("rejects a changed editor buffer, a switched note and a stale selection", () => {
    const { editor, view, preview, file } = fixture();
    expect(preview.apply(null)).toBe("stale");
    const scoped = createPreview(view, file, { selection: {
      from: { line: 1, ch: 0 }, to: { line: 1, ch: 8 },
    } });
    expect(scoped.apply(view)).toBe("stale");
    editor.getValue = () => "incoming edits";
    expect(preview.apply(view)).toBe("stale");
    expect(editor.transaction).not.toHaveBeenCalled();
  });

  it("sends reverse selections with the single edit transaction", () => {
    const { editor, view, preview } = fixture();
    editor.transaction.mockImplementation(() => { editor.getValue = () => "# Body"; });
    expect(preview.apply(view)).toBe("applied");
    expect(editor.transaction).toHaveBeenCalledTimes(1);
    // Without an origin CodeMirror can merge this with a preceding paste.
    expect(editor.transaction.mock.calls[0][1]).toBe("heading-normalizer");
    expect(editor.transaction.mock.calls[0][0].selections).toEqual([
      { from: { line: 0, ch: 3 }, to: { line: 0, ch: 0 } },
    ]);
    expect(preview.apply(view)).toBe("stale");
  });

  it("distinguishes a rejected edit from a transaction that changed the note", () => {
    const { editor, view, preview } = fixture();
    expect(preview.apply(view)).toBe("failed");
    editor.transaction.mockImplementation(() => { editor.getValue = () => "different result"; });
    expect(preview.apply(view)).toBe("unexpected");
  });
});
