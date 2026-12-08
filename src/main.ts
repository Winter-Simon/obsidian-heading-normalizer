import {
  MarkdownView,
  Modal,
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  setIcon,
  type App,
  type TFile,
} from "obsidian";
import {
  normalizeHeadingHierarchy,
  type HeadingChange,
  type HeadingNormalizationResult,
} from "./heading-transformer";
import {
  createEditorChanges,
  mapEditorSelections,
} from "./editor-changes";
import { shouldConfirmPreviewOnEnter } from "./confirm-shortcut";

interface HeadingNormalizerSettings {
  removeDuplicateTitle: boolean;
}

const DEFAULT_SETTINGS: HeadingNormalizerSettings = {
  removeDuplicateTitle: true,
};

export default class HeadingNormalizerPlugin extends Plugin {
  settings: HeadingNormalizerSettings = { ...DEFAULT_SETTINGS };

  async onload(): Promise<void> {
    await this.loadSettings();

    this.addCommand({
      id: "normalize-heading-hierarchy",
      name: "整理当前笔记的标题层级",
      callback: () => this.openPreview(),
    });
    this.addSettingTab(new HeadingNormalizerSettingTab(this.app, this));
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  private openPreview(): void {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    const file = view?.file;
    if (!view || !file) {
      new Notice("请先打开一篇 Markdown 笔记。");
      return;
    }

    const originalText = view.editor.getValue();
    const result = normalizeHeadingHierarchy(originalText, file.basename, {
      removeDuplicateTitle: this.settings.removeDuplicateTitle,
    });
    if (!result.changed) {
      new Notice("标题层级已经规整，无需修改。");
      return;
    }

    new HeadingPreviewModal(this.app, view, file, originalText, result).open();
  }
}

class HeadingNormalizerSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: HeadingNormalizerPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl).setName("标题层级整理").setHeading();
    new Setting(containerEl)
      .setName("移除重复的文档标题")
      .setDesc(
        "正文首个一级标题与文件名相同（忽略开头的自动编号，如「1 」「1.1 」）且标题前没有正文内容时，将其移除。",
      )
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.removeDuplicateTitle)
          .onChange(async (value) => {
            this.plugin.settings.removeDuplicateTitle = value;
            await this.plugin.saveSettings();
          }),
      );
  }
}

class HeadingPreviewModal extends Modal {
  private applyButton?: HTMLButtonElement;
  private cancelButton?: HTMLButtonElement;
  private applying = false;

  private readonly handleModalKeydown = (event: KeyboardEvent): void => {
    if (event.target === this.cancelButton) return;
    if (!shouldConfirmPreviewOnEnter(event)) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    this.applyChanges();
  };

  constructor(
    app: App,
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
    this.modalEl.setAttribute("aria-labelledby", "hn-preview-title");

    this.renderHeader();
    this.renderStats();
    if (this.result.removedDuplicateTitle) this.renderRemovalNotice();
    this.renderChanges();
    this.renderFooter();

    this.modalEl.addEventListener("keydown", this.handleModalKeydown, true);
    this.applyButton?.focus({ preventScroll: true });
  }

  onClose(): void {
    this.modalEl.removeEventListener("keydown", this.handleModalKeydown, true);
    this.contentEl.empty();
    this.applyButton = undefined;
    this.cancelButton = undefined;
  }

  private renderHeader(): void {
    const header = this.contentEl.createDiv({ cls: "hn-header" });
    const headingRow = header.createDiv({ cls: "hn-heading-row" });
    const icon = headingRow.createDiv({ cls: "hn-app-icon" });
    setIcon(icon, "heading");

    const heading = headingRow.createDiv({ cls: "hn-heading-copy" });
    heading.createEl("p", {
      cls: "hn-eyebrow",
      text: "HEADING NORMALIZER",
    });
    heading.createEl("h2", {
      text: "整理标题层级",
      attr: { id: "hn-preview-title" },
    });
    heading.createEl("p", {
      cls: "hn-subtitle",
      text: "理顺结构，保留每一个字。",
    });

    const file = header.createDiv({ cls: "hn-file" });
    const fileIcon = file.createSpan({ cls: "hn-file-icon" });
    setIcon(fileIcon, "file-text");
    file.createSpan({ cls: "hn-file-name", text: this.file.basename });
    file.createSpan({ cls: "hn-file-extension", text: ".md" });
  }

  private renderStats(): void {
    const stats = this.contentEl.createDiv({ cls: "hn-stats" });
    const items = [
      {
        label: "调整层级",
        value: this.result.shiftedHeadingCount,
        cls: "is-accent",
      },
      {
        label: "移除标题",
        value: this.result.removedDuplicateTitle ? 1 : 0,
        cls: this.result.removedDuplicateTitle ? "is-warning" : "",
      },
      { label: "保留标题", value: this.result.headingCount, cls: "" },
    ];

    for (const item of items) {
      const stat = stats.createDiv({ cls: `hn-stat ${item.cls}`.trim() });
      stat.createSpan({ cls: "hn-stat-value", text: String(item.value) });
      stat.createSpan({ cls: "hn-stat-label", text: item.label });
    }
  }

  private renderRemovalNotice(): void {
    const notice = this.contentEl.createDiv({ cls: "hn-removal-notice" });
    const icon = notice.createSpan({ cls: "hn-notice-icon" });
    setIcon(icon, "alert-triangle");
    const copy = notice.createDiv();
    copy.createEl("strong", { text: "将移除重复的文档标题" });
    copy.createEl("p", {
      text: "该标题与文件名相同，且位于正文开头；其余内容不会被删除。",
    });
  }

  private renderChanges(): void {
    const section = this.contentEl.createDiv({ cls: "hn-preview-section" });
    const sectionHeader = section.createDiv({ cls: "hn-section-header" });
    sectionHeader.createEl("h3", { text: "变更明细" });
    sectionHeader.createSpan({
      cls: "hn-count-badge",
      text: `${this.result.changes.length} 处`,
    });

    const list = section.createDiv({
      cls: "hn-change-list",
      attr: { role: "list", "aria-label": "标题变更预览" },
    });
    const visibleChanges = this.result.changes.slice(0, 40);
    for (const change of visibleChanges) this.renderChange(list, change);

    if (this.result.changes.length > visibleChanges.length) {
      section.createEl("p", {
        cls: "hn-overflow-note",
        text: `为保持预览流畅，另有 ${this.result.changes.length - visibleChanges.length} 处变更未展开；确认后仍会一并应用。`,
      });
    }
  }

  private renderChange(container: HTMLElement, change: HeadingChange): void {
    const removed = change.kind === "remove-duplicate-title";
    const row = container.createDiv({
      cls: `hn-change ${removed ? "is-removed" : "is-shifted"}`,
      attr: { role: "listitem" },
    });

    const meta = row.createDiv({ cls: "hn-change-meta" });
    meta.createSpan({
      cls: "hn-line-number",
      text: `第 ${change.line} 行`,
    });
    meta.createSpan({
      cls: "hn-change-kind",
      text: removed ? "移除重复标题" : "调整标题层级",
    });

    if (!removed) {
      const levels = meta.createSpan({ cls: "hn-levels" });
      levels.createSpan({ cls: "hn-level is-old", text: `H${change.fromLevel}` });
      const arrow = levels.createSpan({ cls: "hn-level-arrow" });
      setIcon(arrow, "arrow-right");
      levels.createSpan({ cls: "hn-level is-new", text: `H${change.toLevel}` });
    }

    const comparison = row.createDiv({ cls: "hn-comparison" });
    this.renderSource(comparison, "整理前", change.before, "is-before");
    const arrow = comparison.createSpan({ cls: "hn-comparison-arrow" });
    setIcon(arrow, "arrow-right");
    this.renderSource(
      comparison,
      "整理后",
      removed ? "此行将从笔记中移除" : change.after,
      removed ? "is-after is-empty" : "is-after",
    );
  }

  private renderSource(
    container: HTMLElement,
    label: string,
    text: string,
    cls: string,
  ): void {
    const source = container.createDiv({ cls: `hn-source ${cls}` });
    source.createSpan({ cls: "hn-source-label", text: label });
    source.createEl("code", { text });
  }

  private renderFooter(): void {
    const footer = this.contentEl.createDiv({ cls: "hn-footer" });
    const assurance = footer.createDiv({ cls: "hn-assurance" });
    const undo = assurance.createSpan({ cls: "hn-assurance-icon" });
    setIcon(undo, "undo-2");
    assurance.createSpan({ text: "仅修改所列内容，一次撤销即可恢复" });

    const actions = footer.createDiv({ cls: "hn-actions" });
    const shortcuts = actions.createDiv({ cls: "hn-shortcuts" });
    shortcuts.createEl("kbd", { text: "Enter" });
    shortcuts.createSpan({ text: "确认" });
    shortcuts.createEl("kbd", { text: "Esc" });
    shortcuts.createSpan({ text: "取消" });

    this.cancelButton = actions.createEl("button", {
      text: "取消",
      cls: "hn-cancel-button",
      attr: { type: "button" },
    });
    this.cancelButton.addEventListener("click", () => this.close());

    this.applyButton = actions.createEl("button", {
      cls: "mod-cta hn-apply-button",
      attr: {
        type: "button",
        "aria-keyshortcuts": "Enter",
      },
    });
    const check = this.applyButton.createSpan({ cls: "hn-button-icon" });
    setIcon(check, "check");
    this.applyButton.createSpan({ text: "确认整理" });
    this.applyButton.addEventListener("click", () => this.applyChanges());
  }

  private applyChanges(): void {
    if (this.applying) return;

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

    this.applying = true;
    try {
      const selections = editor.listSelections();
      const mappedSelections = mapEditorSelections(selections, this.result.changes);
      editor.transaction({
        changes: createEditorChanges(this.originalText, this.result.changes),
      });

      if (mappedSelections.length === 1) {
        editor.setSelection(mappedSelections[0].anchor, mappedSelections[0].head);
      } else if (mappedSelections.length > 1) {
        editor.setSelections(mappedSelections);
      }

      new Notice("标题层级整理完成，可使用撤销命令恢复。");
      this.close();
    } catch (error) {
      console.error("Heading Normalizer: failed to apply changes", error);
      new Notice("整理未完成，请重新生成预览后再试。");
      this.applying = false;
    }
  }
}
