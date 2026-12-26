import type { EditorRange, EditorSelection, MarkdownView, TFile } from "obsidian";
import { createEditorChanges, mapEditorSelections } from "./editor-changes";
import { planHeadings, type HeadingNormalizationOptions } from "./heading-transformer";
import { readMarkdown } from "./markdown";

export function selectionRange(selections: EditorSelection[]): EditorRange | undefined {
  if (selections.length !== 1) return;
  const { anchor, head } = selections[0];
  const direction = anchor.line - head.line || anchor.ch - head.ch;
  if (!direction) return;
  return direction < 0 ? { from: anchor, to: head } : { from: head, to: anchor };
}

function sameRange(a: EditorRange, b?: EditorRange): boolean {
  return !!b && a.from.line === b.from.line && a.from.ch === b.from.ch &&
    a.to.line === b.to.line && a.to.ch === b.to.ch;
}

type ApplyOutcome = "applied" | "stale" | "failed" | "unexpected" | "unchanged";

export function createPreview(
  view: MarkdownView,
  file: Pick<TFile, "basename" | "path">,
  initial: HeadingNormalizationOptions,
) {
  const { editor } = view;
  const { basename, path } = file;
  const source = editor.getValue();
  const document = readMarkdown(source);
  const options = {
    ...initial,
    ...(initial.removeHeadingNumberLines
      ? { removeHeadingNumberLines: [...initial.removeHeadingNumberLines] }
      : {}),
  };
  let result = planHeadings(document, basename, options);

  return {
    basename,
    get result() { return result; },
    get options(): Readonly<HeadingNormalizationOptions> { return options; },

    update(changes: Pick<HeadingNormalizationOptions,
      "removeDuplicateTitle" | "titleAction" | "startLevel" | "removeHeadingNumberLines">) {
      Object.assign(options, {
        ...changes,
        ...(changes.removeHeadingNumberLines
          ? { removeHeadingNumberLines: [...changes.removeHeadingNumberLines] }
          : {}),
      });
      result = planHeadings(document, basename, options);
    },

    apply(activeView: MarkdownView | null): ApplyOutcome {
      if (activeView !== view || view.file !== file || file.path !== path ||
          file.basename !== basename || view.editor !== editor || view.getMode() !== "source" ||
          editor.getValue() !== source) return "stale";
      const selections = editor.listSelections();
      if (options.selection && !sameRange(options.selection, selectionRange(selections))) return "stale";
      if (!result.changed) return "unchanged";

      // Submit selection endpoints in the new document along with the edits.
      // A separate setSelections call could fail after a successful write.
      const mapped = mapEditorSelections(selections, result.changes);
      try {
        // An explicit origin keeps a recent paste out of this undo step.
        editor.transaction({
          changes: createEditorChanges(source, result.changes),
          selections: mapped.map(({ anchor, head }) => ({ from: anchor, to: head })),
        }, "heading-normalizer");
      } catch (error) {
        console.error("Heading Normalizer: editor transaction failed", error);
      }
      const actual = editor.getValue();
      if (actual === result.text) return "applied";
      return actual === source ? "failed" : "unexpected";
    },
  };
}

export type PreviewSession = ReturnType<typeof createPreview>;
