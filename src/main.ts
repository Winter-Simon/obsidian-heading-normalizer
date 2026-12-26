import {
  getLanguage,
  MarkdownView,
  Notice,
  Plugin,
  PluginSettingTab,
  requireApiVersion,
  Setting,
  type Editor,
} from "obsidian";
import { messages } from "./messages";
import { HeadingPreviewModal } from "./preview-modal";
import { createPreview, selectionRange } from "./preview-session";
import { parseStartLevel, readSettings } from "./settings";

export default class HeadingNormalizerPlugin extends Plugin {
  settings = readSettings(null);
  readonly labels = messages(getLanguage());
  private preview?: HeadingPreviewModal;

  async onload(): Promise<void> {
    this.settings = readSettings(await this.loadData());
    const t = this.labels;
    this.addCommand({
      id: "normalize-heading-hierarchy",
      name: t.note,
      editorCheckCallback: (checking, editor) => this.run(checking, editor, false),
    });
    this.addCommand({
      id: "normalize-heading-selection",
      name: t.selection,
      editorCheckCallback: (checking, editor) => this.run(checking, editor, true),
    });
    this.registerEvent(this.app.workspace.on("editor-menu", (menu, editor) => {
      if (!this.settings.showInMenu) return;
      const selected = editor.somethingSelected();
      if (!this.run(true, editor, selected)) return;
      menu.addItem(item => item
        .setTitle(selected ? t.selection : t.note)
        .setIcon("list-tree")
        .onClick(() => { this.run(false, editor, selected); }));
    }));
    this.addSettingTab(new HeadingSettingsTab(this));
  }

  onunload(): void {
    this.preview?.close();
  }

  private run(checking: boolean, editor: Editor, selected: boolean): boolean {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    const file = view?.file;
    if (!file || file.extension !== "md" || view.editor !== editor || view.getMode() !== "source") {
      return false;
    }
    if (selected && !editor.somethingSelected()) return false;
    if (checking) return true;

    const selection = selected ? selectionRange(editor.listSelections()) : undefined;
    if (selected && !selection) {
      new Notice(this.labels.noSelection);
      return true;
    }
    const session = createPreview(view, file, { ...this.settings, selection });
    const { reason, canRemoveTitle, canRemoveDuplicatePart } = session.result;
    const hasHeadingNumbers = session.result.outline.some(row => row.numberPrefix);
    const hasPreviewChoice = (reason === "unchanged" &&
      (canRemoveTitle || canRemoveDuplicatePart || hasHeadingNumbers)) ||
      (reason === "only-title" && (canRemoveDuplicatePart || hasHeadingNumbers));
    if (reason && reason !== "depth" &&
        !hasPreviewChoice) {
      new Notice(selected && reason === "empty" ? this.labels.emptySelection : this.labels[reason]);
      return true;
    }

    this.preview?.close();
    this.preview = new HeadingPreviewModal(this.app, session, this.labels, () => {
      this.preview = undefined;
    });
    this.preview.open();
    return true;
  }
}

class HeadingSettingsTab extends PluginSettingTab {
  constructor(private readonly owner: HeadingNormalizerPlugin) {
    super(owner.app, owner);
  }

  getSettingDefinitions() {
    const { labels: t, settings } = this.owner;
    const toggles = [
      ["removeDuplicateTitle", t.removeHelp],
      ["matchNumberedTitle", t.numberHelp],
      ["preserveGaps", t.gapHelp],
      ["showInMenu", t.menuHelp],
    ] as const;
    return [
      {
        name: t.startLevel,
        desc: t.startHelp,
        render: (row: Setting) => {
          row.addDropdown(dropdown => dropdown
            .addOption("auto", t.auto).addOption("1", "H1").addOption("2", "H2")
            .setValue(String(settings.startLevel))
            .onChange(async value => {
              settings.startLevel = parseStartLevel(value);
              await this.owner.saveData(settings);
            }));
        },
      },
      ...toggles.map(([key, desc]) => ({
        name: t[key],
        desc,
        render: (row: Setting) => {
          row.addToggle(toggle => toggle.setValue(settings[key]).onChange(async value => {
            settings[key] = value;
            await this.owner.saveData(settings);
          }));
        },
      })),
    ];
  }

  display(): void {
    if (requireApiVersion("1.13.0")) {
      // The pre-1.13 typings declare display as abstract.
      PluginSettingTab.prototype.display.call(this);
      return;
    }
    // Pre-1.13 hosts do not render or index setting definitions.
    this.containerEl.empty();
    for (const { name, desc, render } of this.getSettingDefinitions()) {
      render(new Setting(this.containerEl).setName(name).setDesc(desc));
    }
  }
}
