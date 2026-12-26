import type { EditorRange } from "obsidian";
import { detectHeadingNumbers } from "./heading-numbering";
import { readMarkdown, type Heading, type MarkdownDocument } from "./markdown";

export type HeadingChange = {
  line: number;
  before: string;
  after: string;
  fromLevel: number;
} & (
  | { kind: "remove-duplicate-title" }
  | { kind: "shift-level"; toLevel: number; removedNumberPrefix?: string; removedTitlePrefix?: string }
  | { kind: "remove-heading-number"; removedNumberPrefix: string }
  | { kind: "remove-duplicate-part"; removedTitlePrefix: string }
);

export type DuplicateTitleAction = "keep" | "remove-duplicate-part" | "remove-title";

export interface DuplicateTitleMatch {
  kind: "exact" | "partial";
  retainedText?: string;
  removedText?: string;
  removedTextLength: number;
}

export interface OutlineRow {
  line: number;
  title: string;
  fromLevel: number;
  toLevel: number | null;
  numberPrefix?: string;
  numberConfidence?: "clear" | "review";
  numberRemoved?: boolean;
  removedTitlePrefix?: string;
}

export interface HeadingNormalizationResult {
  text: string;
  changed: boolean;
  removedDuplicateTitle: boolean;
  canRemoveTitle: boolean;
  canRemoveDuplicatePart: boolean;
  removedDuplicateTitlePart: boolean;
  titleMatch?: DuplicateTitleMatch;
  titleAction: DuplicateTitleAction;
  headingCount: number;
  shiftedHeadingCount: number;
  removedHeadingNumberCount: number;
  shiftBy: number;
  targetLevel: number;
  changes: HeadingChange[];
  outline: OutlineRow[];
  reason: "frontmatter" | "empty" | "only-title" | "setext" | "depth" | "unchanged" | null;
}

export type StartLevel = "auto" | 1 | 2;

export interface HeadingNormalizationOptions {
  startLevel?: StartLevel;
  preserveGaps?: boolean;
  selection?: EditorRange;
  removeDuplicateTitle?: boolean;
  titleAction?: DuplicateTitleAction;
  matchNumberedTitle?: boolean;
  /** One-based source lines whose recognized heading-number prefixes should be removed. */
  removeHeadingNumberLines?: number[];
}

function matchFilename(text: string, filename: string, matchNumbered = false): DuplicateTitleMatch | undefined {
  if (!filename) return;
  let numberLength = 0;
  if (matchNumbered) {
    // Accept outline numbers, but never strip a four-digit year.
    numberLength = text.match(/^\d{1,3}(?:\.\d{1,3})*\.?[ \t]+/)?.[0].length ?? 0;
  }
  const candidate = text.slice(numberLength);
  if (candidate === filename) {
    return { kind: "exact", removedTextLength: text.length };
  }
  if (!candidate.startsWith(filename)) return;

  const tail = candidate.slice(filename.length);
  const separator = tail.match(/^(?:[ \t]*[·•|—–:：/][ \t]*|[ \t]+-[ \t]+)(?=\S)/u)?.[0];
  if (!separator) return;
  const retainedText = tail.slice(separator.length);
  if (!retainedText) return;
  const removedTextLength = numberLength + filename.length + separator.length;
  return {
    kind: "partial",
    retainedText,
    removedText: text.slice(0, removedTextLength),
    removedTextLength,
  };
}

function minimumLevel(headings: Heading[]): number {
  return headings.reduce((min, h) => Math.min(min, h.level), 7);
}

function inSelection(heading: Heading, { from, to }: EditorRange): boolean {
  const { index, hashStart, level } = heading;
  return (index > from.line || (index === from.line && hashStart >= from.ch)) &&
    (index < to.line || (index === to.line && hashStart + level <= to.ch));
}

function levelUnderParent({ headings, setext }: MarkdownDocument, first: Heading): number {
  const parent = headings[headings.indexOf(first) - 1];
  let previous = parent?.index ?? -1;
  let level = parent?.level ?? 0;
  for (const anchor of setext) {
    if (anchor.index >= first.index) break;
    if (anchor.index > previous) {
      previous = anchor.index;
      level = anchor.level;
    }
  }
  return level + 1;
}

function compactLevels(headings: Heading[], target: number): number[] {
  const parents: number[] = [];
  return headings.map(({ level }) => {
    while (parents.length && parents[parents.length - 1] >= level) parents.pop();
    parents.push(level);
    return target + parents.length - 1;
  });
}

export function normalizeHeadingHierarchy(
  source: string,
  filename: string,
  options: HeadingNormalizationOptions = {},
): HeadingNormalizationResult {
  return planHeadings(readMarkdown(source), filename, options);
}

/** Reuse the parsed snapshot when an option changes in the preview. */
export function planHeadings(
  document: MarkdownDocument,
  filename: string,
  options: HeadingNormalizationOptions,
): HeadingNormalizationResult {
  const { lines, bodyStart } = document;
  const { selection, startLevel = "auto", preserveGaps = true } = options;
  const headings = selection
    ? document.headings.filter(heading => inSelection(heading, selection))
    : document.headings;
  const headingNumbers = detectHeadingNumbers(document.headings);
  const removeHeadingNumberLines = new Set(options.removeHeadingNumberLines ?? []);
  const first = headings[0];
  const firstNumber = first && headingNumbers.get(first.index);
  const firstNumberSelected = first && removeHeadingNumberLines.has(first.index + 1);
  const titleMatch = !selection && first !== undefined ? matchFilename(
    first.text,
    filename,
    options.matchNumberedTitle || firstNumber?.confidence === "clear" || !!firstNumberSelected,
  ) : undefined;
  const matches = titleMatch !== undefined &&
    lines.slice(bodyStart, first.index).every(line => line.text.trim() === "");
  const hasTitle = matches && first !== undefined && first.level === 1;
  const exposesFrontmatter = first?.index === 0 && /^---[ \t]*$/.test(lines[1]?.text ?? "");
  const canRemoveTitle = hasTitle && headings.length > 1 && !exposesFrontmatter;
  const canRemoveDuplicatePart = hasTitle && titleMatch?.kind === "partial";
  const requestedTitleAction = options.titleAction ?? (options.removeDuplicateTitle ? "remove-title" : "keep");
  const titleAction: DuplicateTitleAction = requestedTitleAction === "remove-title"
    ? canRemoveTitle ? "remove-title" : "keep"
    : requestedTitleAction === "remove-duplicate-part"
      ? canRemoveDuplicatePart ? "remove-duplicate-part" : "keep"
      : "keep";
  const remove = titleAction === "remove-title";
  const removePart = titleAction === "remove-duplicate-part";
  const rest = headings.slice(1);
  // If promotion would create a unique document title, normalize its children
  // on this same pass. A subsequent default pass must leave the note alone.
  const uniqueRoot = matches && first !== undefined && rest.length > 0 && minimumLevel(rest) > first.level;
  const title = hasTitle || (uniqueRoot && startLevel === "auto") ? first : undefined;
  const body = title ? rest : headings;
  const setextRoot = first && document.setext.some(h => h.level === 1 && h.index < first.index)
    && minimumLevel(headings) > 1;
  let automatic = 1;
  if (selection && first) automatic = levelUnderParent(document, first);
  else if ((uniqueRoot && !remove) || setextRoot) automatic = 2;
  const targetLevel = startLevel === "auto" ? automatic : startLevel;
  let shiftBy = body.length ? minimumLevel(body) - targetLevel : 0;
  const levels = preserveGaps
    ? body.map(heading => heading.level - shiftBy)
    : compactLevels(body, targetLevel);
  if (remove && first && body.length) {
    // Deleting a document title exposes its first child as a document root.
    // Normalize that opening section independently when later roots were already H1.
    const openingBlock: Heading[] = [];
    for (const heading of body) {
      if (heading.level <= first.level) break;
      openingBlock.push(heading);
    }
    if (openingBlock.length) {
      shiftBy = minimumLevel(openingBlock) - targetLevel;
      const openingLevels = preserveGaps
        ? openingBlock.map(heading => heading.level - shiftBy)
        : compactLevels(openingBlock, targetLevel);
      for (const [index, heading] of openingBlock.entries()) {
        levels[body.indexOf(heading)] = openingLevels[index];
      }
    }
  }
  const blocked = levels.some(level => level > 6);
  const changes: HeadingChange[] = [];
  const outline: OutlineRow[] = [];
  const output = lines.map(line => line.text + line.eol);
  let removedHeadingNumberCount = 0;
  for (const [position, heading] of headings.entries()) {
    const { index, level, hashStart } = heading;
    const before = lines[index].text;
    const detectedNumber = headingNumbers.get(index);
    const originalBodyStart = hashStart + level;
    const originalPrefixStart = originalBodyStart +
      (before.slice(originalBodyStart).match(/^[ \t]*/)?.[0].length ?? 0);
    const number = detectedNumber &&
      before.slice(originalPrefixStart, originalPrefixStart + detectedNumber.prefix.length) === detectedNumber.prefix
      ? detectedNumber : undefined;
    let next: number | null = level;
    if (!blocked) {
      if (heading === title) next = remove ? null : 1;
      else next = levels[title ? position - 1 : position];
    }
    const line = index + 1;
    const removeTitlePart = !blocked && next !== null && heading === title && removePart &&
      titleMatch?.kind === "partial";
    const removeNumber = !blocked && next !== null && !removeTitlePart && !!number &&
      removeHeadingNumberLines.has(line);
    const displayedTitle = removeTitlePart && titleMatch?.kind === "partial"
      ? titleMatch.retainedText ?? heading.text
      : removeNumber && number
      ? heading.text.slice(number.prefix.length).trimStart()
      : heading.text;
    outline.push({
      line,
      title: displayedTitle,
      fromLevel: level,
      toLevel: next,
      ...(number && !removeTitlePart ? { numberPrefix: number.prefix, numberConfidence: number.confidence } : {}),
      ...(removeNumber ? { numberRemoved: true } : {}),
      ...(removeTitlePart && titleMatch?.kind === "partial" && titleMatch.removedText
        ? { removedTitlePrefix: titleMatch.removedText } : {}),
    });
    if (next === level && !removeNumber && !removeTitlePart) continue;

    if (next === null) {
      const after = before.startsWith("\uFEFF") ? "\uFEFF" : "";
      changes.push({ line, kind: "remove-duplicate-title", before, after, fromLevel: level });
      output[index] = after;
    } else {
      let after = before.slice(0, hashStart) + "#".repeat(next) + before.slice(hashStart + level);
      let removedNumberPrefix: string | undefined;
      let removedTitlePrefix: string | undefined;
      if (removeTitlePart && titleMatch?.kind === "partial") {
        const contentStart = hashStart + next +
          (before.slice(originalBodyStart).match(/^[ \t]*/)?.[0].length ?? 0);
        removedTitlePrefix = titleMatch.removedText;
        after = after.slice(0, contentStart) + after.slice(contentStart + titleMatch.removedTextLength);
      }
      if (removeNumber && number) {
        const bodyStart = hashStart + next;
        const body = after.slice(bodyStart);
        const prefixStart = bodyStart + (body.match(/^[ \t]*/)?.[0].length ?? 0);
        const actualPrefix = after.slice(prefixStart, prefixStart + number.prefix.length);
        if (actualPrefix !== number.prefix) throw new Error("Heading number preview did not match the source line.");
        const suffix = after.slice(prefixStart + number.prefix.length).replace(/^[ \t]+/, "");
        after = after.slice(0, prefixStart) + suffix;
        removedHeadingNumberCount += 1;
        removedNumberPrefix = number.prefix;
      }
      if (next === level) {
        if (removedTitlePrefix) {
          changes.push({ line, kind: "remove-duplicate-part", before, after, fromLevel: level, removedTitlePrefix });
        } else if (removedNumberPrefix) {
          changes.push({ line, kind: "remove-heading-number", before, after, fromLevel: level, removedNumberPrefix });
        } else continue;
      } else {
        changes.push({
            line,
            kind: "shift-level",
            before,
            after,
            fromLevel: level,
            toLevel: next,
            ...(removedNumberPrefix ? { removedNumberPrefix } : {}),
            ...(removedTitlePrefix ? { removedTitlePrefix } : {}),
          });
      }
      output[index] = after + lines[index].eol;
    }
  }

  const removedDuplicateTitle = remove && !blocked;
  const removedDuplicateTitlePart = !blocked && removePart && changes.some(change =>
    change.kind === "remove-duplicate-part" ||
    (change.kind === "shift-level" && change.removedTitlePrefix !== undefined));
  let reason: HeadingNormalizationResult["reason"] = null;
  if (document.unclosedFrontmatter) reason = "frontmatter";
  else if (blocked) reason = "depth";
  else if (!headings.length) reason = !selection && document.setext.length ? "setext" : "empty";
  else if (hasTitle && headings.length === 1 && !changes.length) reason = "only-title";
  else if (!changes.length) reason = "unchanged";

  return {
    text: output.join(""),
    changed: changes.length > 0,
    removedDuplicateTitle,
    canRemoveTitle,
    canRemoveDuplicatePart,
    ...(matches && titleMatch ? { titleMatch } : {}),
    titleAction,
    headingCount: headings.length - Number(removedDuplicateTitle),
    shiftedHeadingCount: changes.filter(change => change.kind === "shift-level").length,
    removedHeadingNumberCount,
    removedDuplicateTitlePart,
    shiftBy,
    targetLevel,
    changes,
    outline,
    reason,
  };
}
