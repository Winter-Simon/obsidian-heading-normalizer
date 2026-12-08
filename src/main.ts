import { MarkdownView, Modal, Notice, Plugin, type TFile } from "obsidian";
import {
  normalizeHeadingHierarchy,
  type HeadingChange,
  type HeadingNormalizationResult,
} from "./heading-transformer";
import { shouldConfirmPreviewOnEnter } from "./confirm-shortcut";

export default class HeadingNormalizerPlugin extends Plugin {
  onload(): void {
    this.addCommand({
      id: "normalize-heading-hierarchy",
      name: "Normalize heading hierarchy in current note",
      callback: () => this.openPreview(),
    });
  }

  private openPreview(): void {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    const file = view?.file;
    if (!view || !file) {
      new Notice("请先打开一篇 Markdown 笔记。");
      return;
    }

    const originalText = view.editor.getValue();
    const result = normalizeHeadingHierarchy(originalText, file.basename);
    new HeadingPreviewModal(this.app, view, file, originalText, result).open();
  }
}

class HeadingPreviewModal extends Modal {
  private readonly handleModalKeydown = (event: KeyboardEvent): void => {
    if (!shouldConfirmPreviewOnEnter(event)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    this.applyChanges();
  };

  constructor(
    app: HeadingNormalizerPlugin["app"],
    private readonly view: MarkdownView,
    private readonly file: TFile,
    private readonly originalText: string,
    private readonly result: HeadingNormalizationResult,
  ) {
    super(app);
    this.modalEl.addClass("hn-modal-shell");
    this.containerEl.addClass("hn-modal-container");
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("hn-modal");
    contentEl.createEl("h2", { text: "标题层级整理预览" });
    contentEl.createEl("p", {
      cls: "hn-summary hn-file-meta",
      text: `笔记：${this.file.basename}.md`,
    });

    if (!this.result.changed) {
      contentEl.createEl("p", {
        text: "没有发现需要调整的标题。当前笔记无需修改。",
      });
      this.renderActions(false);
      this.focusModalForKeyboardInput(false);
      return;
    }

    const summary: string[] = [];
    if (this.result.removedDuplicateTitle) summary.push("移除与文件名重复的首个一级标题 1 处");
    if (this.result.shiftedHeadingCount > 0) {
      summary.push(`调整标题层级 ${this.result.shiftedHeadingCount} 处`);
    }
    summary.push(`保留正文标题 ${this.result.headingCount} 个`);
    contentEl.createEl("p", {
      cls: "hn-summary hn-summary-stats",
      text: summary.join("；") + "。",
    });

    const list = contentEl.createDiv({ cls: "hn-change-list" });
    const visibleChanges = this.result.changes.slice(0, 40);
    for (const change of visibleChanges) this.renderChange(list, change);
    if (this.result.changes.length > visibleChanges.length) {
      contentEl.createEl("p", {
        cls: "hn-summary",
        text: `另有 ${this.result.changes.length - visibleChanges.length} 处变化未在预览中展开。`,
      });
    }

    contentEl.createEl("p", {
      cls: "hn-summary",
      text: "标题文字、编号和正文内容不会被改写。确认后可使用 Obsidian 的撤销命令恢复。",
    });
    this.renderActions(true);
    this.focusModalForKeyboardInput(true);
  }

  onClose(): void {
    this.modalEl.removeEventListener("keydown", this.handleModalKeydown, true);
    this.contentEl.empty();
  }

  private focusModalForKeyboardInput(canConfirm: boolean): void {
    // Capture Enter before a focused "Close" button can consume it.
    this.modalEl.tabIndex = -1;
    if (canConfirm) {
      this.modalEl.addEventListener("keydown", this.handleModalKeydown, true);
    }
    this.modalEl.focus({ preventScroll: true });
  }

  private renderChange(container: HTMLElement, change: HeadingChange): void {
    const row = container.createDiv({ cls: "hn-change" });
    row.createEl("span", { cls: "hn-line-number", text: `L${change.line}` });
    const before = row.createDiv({ cls: "hn-change-before" });
    before.createEl("code", { text: change.before });
    row.createEl("span", { cls: "hn-arrow", text: "→" });
    const after = row.createDiv({
      cls: change.after ? "hn-change-after" : "hn-change-after is-removed",
    });
    after.createEl("code", { text: change.after || "（删除重复标题）" });
  }

  private renderActions(canApply: boolean): void {
    const actions = this.contentEl.createDiv({ cls: "hn-actions" });
    const cancel = actions.createEl("button", { text: "关闭" });
    cancel.addEventListener("click", () => this.close());

    if (!canApply) return;

    const apply = actions.createEl("button", {
      text: "确认整理",
      cls: "mod-cta",
    });
    apply.setAttribute("aria-keyshortcuts", "Enter");
    apply.addEventListener("click", () => this.applyChanges());
  }

  private applyChanges(): void {
    const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (activeView !== this.view || activeView.file !== this.file) {
      new Notice("当前活动笔记已改变，未应用旧预览。请重新运行命令。");
      this.close();
      return;
    }

    const editor = this.view.editor;
    if (editor.getValue() !== this.originalText) {
      new Notice("笔记内容在预览期间发生变化，未覆盖新内容。请重新运行命令。");
      this.close();
      return;
    }

    const cursor = editor.getCursor();
    const lastLine = editor.lineCount() - 1;
    const end = { line: lastLine, ch: editor.getLine(lastLine).length };
    editor.replaceRange(this.result.text, { line: 0, ch: 0 }, end);

    const mappedCursor = mapCursor(cursor, this.result.changes);
    editor.setCursor(mappedCursor);
    new Notice("标题层级整理完成。可使用撤销命令恢复。");
    this.close();
  }
}

function mapCursor(
  cursor: { line: number; ch: number },
  changes: HeadingChange[],
): { line: number; ch: number } {
  let line = cursor.line;
  let ch = cursor.ch;
  const removed = changes.find((change) => change.kind === "remove-duplicate-title");

  if (removed) {
    const removedLine = removed.line - 1;
    if (line === removedLine) {
      line = Math.max(0, line - 1);
      ch = 0;
    } else if (line > removedLine) {
      line -= 1;
    }
  }

  const shifted = changes.find(
    (change) => change.kind === "shift-level" && change.line - 1 === cursor.line,
  );
  if (shifted && (!removed || cursor.line !== removed.line - 1)) {
    const oldPrefixLength = headingPrefixLength(shifted.before);
    const newPrefixLength = headingPrefixLength(shifted.after);
    ch =
      ch >= oldPrefixLength
        ? Math.max(0, ch + newPrefixLength - oldPrefixLength)
        : Math.min(ch, newPrefixLength);
  }

  return { line, ch };
}

function headingPrefixLength(line: string): number {
  return line.match(/^( {0,3}#{1,6}[ \t]*)/)?.[0].length ?? 0;
}
