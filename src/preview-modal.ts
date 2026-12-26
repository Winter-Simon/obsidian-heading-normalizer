import { MarkdownView, Modal, Notice, setIcon, type App } from "obsidian";
import { shouldConfirmPreviewOnEnter } from "./confirm-shortcut";
import type { DuplicateTitleAction, OutlineRow } from "./heading-transformer";
import type { Messages } from "./messages";
import type { PreviewSession } from "./preview-session";
import { parseStartLevel } from "./settings";

const PAGE_SIZE = 100;

export class HeadingPreviewModal extends Modal {
  private submitted = false;
  private visible = PAGE_SIZE;
  private summary!: HTMLElement;
  private list!: HTMLElement;
  private applyButton!: HTMLButtonElement;
  private applyLabel!: HTMLSpanElement;
  private automatic!: HTMLOptionElement;
  private removal?: HTMLElement;
  private hint?: HTMLElement;
  private numberRemoval?: HTMLInputElement;
  private numberRemovalLabel?: HTMLSpanElement;
  private numberHint?: HTMLElement;

  constructor(
    app: App,
    private readonly session: PreviewSession,
    private readonly t: Messages,
    private readonly onDismiss: () => void,
  ) {
    super(app);
    this.modalEl.addClass("hn-modal-shell");
  }

  onOpen(): void {
    const { contentEl, t, session } = this;
    const { selection, startLevel } = session.options;
    this.setTitle(t.title);
    contentEl.addClass("hn-preview");
    const file = contentEl.createDiv({ cls: "hn-file" });
    setIcon(file.createSpan(), "file-text");
    file.createSpan({ text: session.basename + ".md" });
    if (selection) file.createSpan({ cls: "hn-scope", text: t.selected });

    if (session.result.canRemoveTitle || session.result.canRemoveDuplicatePart) this.addTitleOptions();
    if (session.result.outline.some(row => row.numberPrefix)) this.addNumberRemovalOption();
    const toolbar = contentEl.createDiv({ cls: "hn-toolbar" });
    const label = toolbar.createEl("label", { cls: "hn-start" });
    label.createSpan({ text: t.startLevel });
    const select = label.createEl("select", { cls: "dropdown", attr: { "aria-label": t.startLevel } });
    this.automatic = select.createEl("option", { value: "auto", text: t.auto });
    for (const level of ["1", "2"]) select.createEl("option", { value: level, text: "H" + level });
    select.value = String(startLevel ?? "auto");
    select.addEventListener("change", () => {
      session.update({ startLevel: parseStartLevel(select.value) });
      this.render();
    });

    this.summary = toolbar.createDiv({ cls: "hn-summary", attr: { role: "status" } });
    this.list = contentEl.createDiv({
      cls: "hn-list",
      attr: { tabindex: "0", role: "region", "aria-label": t.outline },
    });

    const actions = contentEl.createDiv({ cls: "hn-actions" });
    const undo = actions.createSpan({ cls: "hn-undo" });
    setIcon(undo.createSpan(), "undo-2");
    undo.createSpan({ text: t.undo });
    const cancel = actions.createEl("button", { text: t.cancel, cls: "hn-cancel" });
    cancel.addEventListener("click", () => this.close());
    this.applyButton = actions.createEl("button", {
      cls: "hn-apply",
      attr: { "aria-keyshortcuts": "Enter" },
    });
    this.applyLabel = this.applyButton.createSpan();
    this.applyButton.createEl("kbd", { text: "Enter", cls: "hn-apply-key" });
    this.applyButton.addEventListener("click", () => this.apply());
    contentEl.addEventListener("keydown", event => {
      const target = event.target as HTMLElement | null;
      if (!shouldConfirmPreviewOnEnter(event) || event.defaultPrevented ||
          target?.instanceOf(HTMLSelectElement) || target?.instanceOf(HTMLButtonElement)) return;
      event.preventDefault();
      event.stopPropagation();
      this.apply();
    });
    this.applyButton.addEventListener("keydown", event => {
      if (event.key === "Enter" && !shouldConfirmPreviewOnEnter(event)) {
        event.preventDefault();
        event.stopPropagation();
      }
    });
    this.render();
    // Enter confirms from the preview. Keep native Enter behavior for buttons and the level dropdown.
    const focus = this.applyButton.disabled ? cancel : this.applyButton;
    // Obsidian focuses the first input immediately after onOpen returns.
    queueMicrotask(() => {
      if (focus.isConnected) focus.focus({ preventScroll: true });
    });
  }

  onClose(): void {
    this.contentEl.empty();
    this.onDismiss();
  }

  private addTitleOptions(): void {
    if (this.session.result.titleMatch?.kind === "partial") {
      const group = this.contentEl.createDiv({
        cls: "hn-title-actions",
        attr: { role: "radiogroup", "aria-label": this.t.titleChoiceTitle },
      });
      group.createDiv({ cls: "hn-title-label", text: this.t.titleChoiceTitle });
      const choicesEl = group.createDiv({ cls: "hn-title-options" });
      const choices: { value: DuplicateTitleAction; text: string; available: boolean }[] = [
        { value: "keep", text: this.t.keepTitle, available: true },
        {
          value: "remove-duplicate-part",
          text: this.t.removeDuplicatePart,
          available: this.session.result.canRemoveDuplicatePart,
        },
        {
          value: "remove-title",
          text: this.t.removeEntireTitle,
          available: this.session.result.canRemoveTitle,
        },
      ];
      for (const choice of choices) {
        if (!choice.available) continue;
        const label = choicesEl.createEl("label", { cls: "hn-title-choice" });
        const radio = label.createEl("input", {
          type: "radio",
          attr: { name: "hn-title-action", value: choice.value },
        });
        radio.checked = this.session.result.titleAction === choice.value;
        radio.addEventListener("change", () => {
          if (radio.checked) this.session.update({ titleAction: choice.value });
          this.render();
        });
        label.createSpan({ text: choice.text });
        label.toggleClass("is-selected", radio.checked);
      }
      group.createDiv({ cls: "hn-title-hint", text: this.t.titlePartHint });
      this.removal = group;
      this.hint = group.querySelector<HTMLElement>(".hn-title-hint") ?? undefined;
      return;
    }

    const label = this.contentEl.createEl("label", { cls: "hn-remove" });
    const toggle = label.createEl("input", {
      type: "checkbox", attr: { "aria-label": this.t.remove },
    });
    toggle.checked = this.session.result.titleAction === "remove-title";
    toggle.addEventListener("change", () => {
      this.session.update({
        removeDuplicateTitle: toggle.checked,
        titleAction: toggle.checked ? "remove-title" : "keep",
      });
      this.render();
    });
    label.createSpan({ text: this.t.remove });
    this.removal = label;
    this.hint = label.createSpan({ cls: "hn-hint", attr: { "aria-live": "polite" } });
  }

  private addNumberRemovalOption(): void {
    const candidates = this.session.result.outline.filter(row => row.numberPrefix);
    const option = this.contentEl.createDiv({ cls: "hn-number-option" });
    const label = option.createEl("label", { cls: "hn-number-control" });
    const toggle = label.createEl("input", {
      type: "checkbox", attr: { "aria-label": this.t.removeHeadingNumbers(candidates.length) },
    });
    toggle.addEventListener("change", () => {
      this.session.update({
        removeHeadingNumberLines: toggle.checked ? candidates.map(row => row.line) : [],
      });
      this.render();
    });
    this.numberRemovalLabel = label.createSpan({ text: this.t.removeHeadingNumbers(candidates.length) });
    this.numberHint = option.createDiv({ cls: "hn-number-hint", attr: { "aria-live": "polite" } });
    this.numberRemoval = toggle;
  }

  private render(): void {
    const focusedElement = activeDocument.activeElement;
    const focusedLine = focusedElement?.instanceOf(HTMLInputElement) &&
      focusedElement.classList.contains("hn-number-toggle")
      ? focusedElement.dataset.line : undefined;
    const { result, options } = this.session;
    const {
      reason, shiftedHeadingCount, removedDuplicateTitle, removedDuplicateTitlePart,
      removedHeadingNumberCount,
      shiftBy, targetLevel,
    } = result;
    const { t, applyButton } = this;
    this.automatic.setText(options.startLevel === "auto" && reason !== "depth"
      ? `${t.auto} · H${targetLevel}` : t.auto);
    this.list.setAttribute("aria-label", reason === "depth" ? t.original : t.outline);
    this.removal?.toggleClass("is-removing", removedDuplicateTitle || removedDuplicateTitlePart);
    this.hint?.setText(removedDuplicateTitle ? t.warn : removedDuplicateTitlePart
      ? t.titlePartHint : t.onlyOnce);
    this.hint?.toggleAttribute("hidden", this.session.result.titleMatch?.kind === "partial" &&
      !removedDuplicateTitle && !removedDuplicateTitlePart);
    this.removal?.querySelectorAll<HTMLInputElement>(".hn-title-choice input")
      .forEach(radio => radio.parentElement?.toggleClass("is-selected", radio.checked));
    const candidates = result.outline.filter(row => row.numberPrefix);
    const selectedNumberLines = new Set(options.removeHeadingNumberLines ?? []);
    const selectedNumbers = candidates.filter(row => selectedNumberLines.has(row.line)).length;
    if (this.numberRemoval) {
      this.numberRemoval.checked = candidates.length > 0 && selectedNumbers === candidates.length;
      this.numberRemoval.indeterminate = selectedNumbers > 0 && selectedNumbers < candidates.length;
      this.numberRemoval.disabled = reason === "depth";
      this.numberRemoval.setAttribute("aria-label", t.removeHeadingNumbers(candidates.length, selectedNumbers));
      this.numberRemoval.setAttribute("aria-checked", this.numberRemoval.indeterminate
        ? "mixed" : String(this.numberRemoval.checked));
    }
    this.numberRemovalLabel?.setText(t.removeHeadingNumbers(candidates.length, selectedNumbers));
    this.numberRemoval?.closest(".hn-number-option")?.toggleClass("is-removing", removedHeadingNumberCount > 0);
    const reviewCount = candidates.filter(row => row.numberConfidence === "review").length;
    this.numberHint?.setText([
      reviewCount ? t.numberReview(reviewCount) : "",
      selectedNumbers ? t.numberLinksWarn : "",
    ].filter(Boolean).join(" "));

    const info: string[] = [];
    if (shiftedHeadingCount) {
      info.push(options.preserveGaps === false ? t.compact :
        shiftBy ? `${t.shift(shiftBy)} · ${t.gaps}` : t.gaps);
    }
    if (removedHeadingNumberCount) info.push(t.numberSummary(removedHeadingNumberCount));
    if (!info.length) info.push(options.preserveGaps === false ? t.compact : t.gaps);
    this.summary.setText(reason ? t[reason] : info.join(" · "));
    this.summary.toggleClass("is-warning", reason === "depth");
    this.renderOutline();
    if (focusedLine) {
      Array.from(this.list.querySelectorAll<HTMLInputElement>(".hn-number-toggle"))
        .find(toggle => toggle.dataset.line === focusedLine)
        ?.focus({ preventScroll: true });
    }
    applyButton.disabled = !result.changed;
    applyButton.toggleClass("mod-warning", false);
    applyButton.toggleClass("mod-cta", true);
    this.applyLabel.setText(t.apply(shiftedHeadingCount, removedDuplicateTitle,
      removedHeadingNumberCount, removedDuplicateTitlePart));
  }

  private renderOutline(): void {
    const { list, t } = this;
    const { outline, reason } = this.session.result;
    const scrollTop = list.scrollTop;
    list.empty();
    const table = list.createEl("table", { cls: "hn-outline" });
    const header = table.createEl("thead").createEl("tr");
    for (const text of [t.line, t.levels, reason === "depth" ? t.original : t.outline]) {
      header.createEl("th", { text, attr: { scope: "col" } });
    }
    const body = table.createEl("tbody");
    let rendered = 0;
    const more = list.createEl("button", { cls: "hn-more" });
    const appendRows = () => {
      for (; rendered < Math.min(outline.length, this.visible); rendered++) {
        this.renderRow(body, outline[rendered]);
      }
      if (rendered === outline.length) more.remove();
      else more.setText(t.more(outline.length - rendered));
    };
    more.addEventListener("click", () => {
      const scroll = list.scrollTop;
      this.visible += PAGE_SIZE;
      appendRows();
      list.focus({ preventScroll: true });
      list.scrollTop = scroll;
    });
    appendRows();
    list.scrollTop = scrollTop;
  }

  private renderRow(body: HTMLElement, row: OutlineRow): void {
    const { fromLevel, toLevel, line, title } = row;
    const tr = body.createEl("tr");
    tr.toggleClass("is-removed", toLevel === null);
    tr.createEl("td", { cls: "hn-line", text: String(line) });
    const delta = tr.createEl("td").createSpan({ cls: "hn-delta" });
    delta.createSpan({ text: "H" + fromLevel });
    if (toLevel === null || fromLevel === toLevel) {
      delta.createSpan({ cls: "hn-state", text: toLevel === null ? this.t.removed : this.t.kept });
    } else {
      delta.createSpan({ text: "→" });
      delta.createSpan({ cls: "hn-next", text: "H" + toLevel });
    }
    const titleCell = tr.createEl("td");
    const entry = titleCell.createSpan({
      cls: `hn-entry hn-depth-${toLevel ?? fromLevel}`,
    });
    if (row.removedTitlePrefix) {
      entry.createSpan({ cls: "hn-title-prefix", text: row.removedTitlePrefix });
      entry.createSpan({ text: title || this.t.untitled });
      return;
    }
    if (row.numberPrefix && toLevel !== null) {
      const toggle = entry.createEl("input", {
        type: "checkbox",
        attr: {
          "aria-label": this.t.removeNumberPrefix(row.numberPrefix),
          "data-line": String(line),
        },
      });
      toggle.addClass("hn-number-toggle");
      toggle.checked = (this.session.options.removeHeadingNumberLines ?? []).includes(line);
      toggle.disabled = this.session.result.reason === "depth";
      toggle.addEventListener("change", () => {
        const selected = new Set(this.session.options.removeHeadingNumberLines ?? []);
        if (toggle.checked) selected.add(line);
        else selected.delete(line);
        this.session.update({ removeHeadingNumberLines: [...selected] });
        this.render();
      });
      if (row.numberRemoved) {
        entry.createSpan({ cls: "hn-number-prefix is-removed", text: row.numberPrefix });
        entry.createSpan({ text: title || this.t.untitled });
      } else {
        const remainingTitle = title.startsWith(row.numberPrefix)
          ? title.slice(row.numberPrefix.length).trimStart() : title;
        entry.createSpan({ cls: "hn-number-prefix", text: row.numberPrefix });
        entry.createSpan({ text: remainingTitle || this.t.untitled });
      }
      if (row.numberConfidence === "review") {
        entry.setAttribute("title", this.t.numberReview(1));
        entry.createSpan({ cls: "hn-number-review", text: this.t.numberNeedsReview });
      }
      return;
    }
    entry.setText(title || this.t.untitled);
  }

  private apply(): void {
    if (this.submitted || !this.session.result.changed) return;
    this.submitted = true;
    let restoreFocus: MarkdownView | null = null;
    try {
      const active = this.app.workspace.getActiveViewOfType(MarkdownView);
      const outcome = this.session.apply(active);
      this.shouldRestoreSelection = false;
      if (outcome !== "stale") restoreFocus = active;
      new Notice(this.t[outcome]);
    } catch (error) {
      console.error("Heading Normalizer: could not verify changes", error);
      new Notice(this.t.error);
    } finally {
      this.close();
      if (restoreFocus && this.app.workspace.getActiveViewOfType(MarkdownView) === restoreFocus) {
        restoreFocus.editor.focus();
      }
    }
  }
}
