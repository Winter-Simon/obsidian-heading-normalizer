import {
  MarkdownView,
  Modal,
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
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

    contentEl.createEl("h2", { text: "整理标题层级" });
    contentEl.createEl("p", {
      cls: "hn-file",
      text: `笔记：${this.file.basename}.md`,
    });

    const summary: string[] = [];
    if (this.result.removedDuplicateTitle) summary.push("移除重复标题 1 处");
    if (this.result.shiftedHeadingCount > 0) {
      summary.push(`调整层级 ${this.result.shiftedHeadingCount} 处`);
    }
    summary.push(`保留标题 ${this.result.headingCount} 个`);
    contentEl.createEl("p", {
      cls: "hn-summary",
      text: summary.join("，") + "。",
    });

    const list = contentEl.createDiv({ cls: "hn-change-list" });
    const visibleChanges = this.result.changes.slice(0, 20);
    for (const change of visibleChanges) this.renderChange(list, change);
    if (this.result.changes.length > visibleChanges.length) {
      contentEl.createEl("p", {
        cls: "hn-more",
        text: `另有 ${this.result.changes.length - visibleChanges.length} 处变更未展开，确认后仍会应用。`,
      });
    }

    contentEl.createEl("p", {
      cls: "hn-note",
      text: "仅调整标题层级，不改动文字、编号与正文；一次撤销即可恢复。",
    });

    const actions = contentEl.createDiv({ cls: "hn-actions" });
    this.cancelButton = actions.createEl("button", {
      text: "取消",
      cls: "hn-cancel-button",
      attr: { type: "button" },
    });
    this.cancelButton.addEventListener("click", () => this.close());

    this.applyButton = actions.createEl("button", {
      text: "确认整理",
      cls: "mod-cta",
      attr: { type: "button", "aria-keyshortcuts": "Enter" },
    });
    this.applyButton.addEventListener("click", () => this.applyChanges());

    this.modalEl.addEventListener("keydown", this.handleModalKeydown, true);
    this.applyButton.focus({ preventScroll: true });
  }

  onClose(): void {
    this.modalEl.removeEventListener("keydown", this.handleModalKeydown, true);
    this.contentEl.empty();
    this.applyButton = undefined;
    this.cancelButton = undefined;
  }

  private renderChange(container: HTMLElement, change: HeadingChange): void {
    const removed = change.kind === "remove-duplicate-title";
    const row = container.createDiv({ cls: "hn-change" });
    row.createSpan({ cls: "hn-line", text: `L${change.line}` });
    row.createEl("code", { cls: "hn-before", text: change.before });
    row.createSpan({ cls: "hn-arrow", text: "→" });
    row.createEl("code", {
      cls: removed ? "hn-after hn-removed" : "hn-after",
      text: removed ? "（移除）" : change.after,
    });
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
