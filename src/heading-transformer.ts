export type HeadingChangeKind = "remove-duplicate-title" | "shift-level";

export interface HeadingChange {
  line: number;
  before: string;
  after: string;
  kind: HeadingChangeKind;
  fromLevel?: number;
  toLevel?: number;
}

export interface HeadingNormalizationResult {
  text: string;
  changed: boolean;
  removedDuplicateTitle: boolean;
  headingCount: number;
  shiftedHeadingCount: number;
  shiftBy: number;
  changes: HeadingChange[];
}

export interface HeadingNormalizationOptions {
  removeDuplicateTitle?: boolean;
}

interface SourceLine {
  text: string;
  eol: string;
}

interface ParsedHeading {
  indent: string;
  hashes: string;
  separator: string;
  content: string;
  level: number;
  headingText: string;
}

interface HeadingEntry {
  index: number;
  parsed: ParsedHeading;
}

function splitLines(source: string): SourceLine[] {
  const lines: SourceLine[] = [];
  let start = 0;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (character !== "\n" && character !== "\r") continue;

    const eol = character === "\r" && source[index + 1] === "\n" ? "\r\n" : character;
    lines.push({ text: source.slice(start, index), eol });
    if (eol === "\r\n") index += 1;
    start = index + 1;
  }

  if (start < source.length || lines.length === 0) {
    lines.push({ text: source.slice(start), eol: "" });
  }

  return lines;
}

function findBodyStart(lines: SourceLine[]): number {
  const firstLine = lines[0]?.text.replace(/^\uFEFF/, "").trim();
  if (firstLine !== "---") return 0;

  for (let index = 1; index < lines.length; index += 1) {
    if (/^(?:---|\.\.\.)$/.test(lines[index].text.trim())) return index + 1;
  }

  // An unterminated frontmatter block is ambiguous; fail closed and leave it untouched.
  return lines.length;
}

function parseAtxHeading(line: string): ParsedHeading | null {
  const match = line.match(/^( {0,3})(#{1,6})(?=[ \t]|$)([ \t]*)(.*)$/);
  if (!match) return null;

  const content = match[4];
  const headingText = content.replace(/[ \t]+#+[ \t]*$/, "").trim();
  return {
    indent: match[1],
    hashes: match[2],
    separator: match[3],
    content,
    level: match[2].length,
    headingText,
  };
}

function collectHeadings(lines: SourceLine[], startIndex: number): HeadingEntry[] {
  const headings: HeadingEntry[] = [];
  let fence: { character: "`" | "~"; length: number } | null = null;
  let htmlBlock:
    | { kind: "blank-line" }
    | { kind: "closing-tag"; value: string }
    | { kind: "terminator"; value: string }
    | null = null;

  for (let index = startIndex; index < lines.length; index += 1) {
    const line = lines[index].text;

    if (fence) {
      const closing = line.match(/^ {0,3}(`+|~+)[ \t]*$/);
      if (
        closing &&
        closing[1][0] === fence.character &&
        closing[1].length >= fence.length
      ) {
        fence = null;
      }
      continue;
    }

    const opening = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (opening && !(opening[1][0] === "`" && opening[2].includes("`"))) {
      fence = {
        character: opening[1][0] as "`" | "~",
        length: opening[1].length,
      };
      continue;
    }

    if (/^(?: {4,}|\t)/.test(line)) continue;

    if (htmlBlock) {
      if (htmlBlock.kind === "blank-line" && line.trim() === "") {
        htmlBlock = null;
      } else if (
        htmlBlock.kind === "closing-tag" &&
        new RegExp(`</${htmlBlock.value}\\s*>`, "i").test(line)
      ) {
        htmlBlock = null;
      } else if (htmlBlock.kind === "terminator" && line.includes(htmlBlock.value)) {
        htmlBlock = null;
      }
      continue;
    }

    const commentStart = line.match(/^ {0,3}<!--/);
    if (commentStart) {
      const commentIndex = line.indexOf("<!--");
      if (!line.slice(commentIndex + 4).includes("-->")) {
        htmlBlock = { kind: "terminator", value: "-->" };
      }
      continue;
    }

    const specialHtmlTag = line.match(/^ {0,3}<(script|pre|style|textarea)\b/i);
    if (specialHtmlTag) {
      const closingTag = new RegExp(`</${specialHtmlTag[1]}\\s*>`, "i");
      if (!closingTag.test(line)) {
        htmlBlock = { kind: "closing-tag", value: specialHtmlTag[1] };
      }
      continue;
    }

    const declaration = line.match(/^ {0,3}(<\?|<!\[CDATA\[|<![A-Z])/);
    if (declaration) {
      const terminator = declaration[1] === "<?"
        ? "?>"
        : declaration[1] === "<![CDATA["
          ? "]]>"
          : ">";
      if (!line.includes(terminator)) {
        htmlBlock = { kind: "terminator", value: terminator };
      }
      continue;
    }

    const blockTag = line.match(
      /^ {0,3}<(?:address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h1|h2|h3|h4|h5|h6|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul)\b/i,
    );
    const genericHtmlTag = line.match(/^ {0,3}<\/?[A-Za-z][A-Za-z0-9-]*(?=[ \t/>])[^>]*>/);
    if (blockTag || genericHtmlTag) {
      htmlBlock = { kind: "blank-line" };
      continue;
    }

    const parsed = parseAtxHeading(line);
    if (parsed) headings.push({ index, parsed });
  }

  return headings;
}

function renderHeading(parsed: ParsedHeading, level: number): string {
  return parsed.indent + "#".repeat(level) + parsed.separator + parsed.content;
}

const AUTO_NUMBER_PREFIX = /^\d+(?:\.\d+)*\.?\s+/;

function stripAutoNumberPrefix(text: string): string {
  return text.replace(AUTO_NUMBER_PREFIX, "");
}

function matchesFilename(headingText: string, filename: string): boolean {
  return (
    headingText === filename || stripAutoNumberPrefix(headingText) === filename
  );
}

/**
 * Normalizes ATX heading levels while preserving all non-heading source text.
 * filename must be the file basename without its .md extension.
 */
export function normalizeHeadingHierarchy(
  source: string,
  filename: string,
  options: HeadingNormalizationOptions = {},
): HeadingNormalizationResult {
  const lines = splitLines(source);
  const bodyStart = findBodyStart(lines);
  const headings = collectHeadings(lines, bodyStart);
  const firstHeading = headings[0];
  const isLeadingDocumentTitle =
    firstHeading !== undefined &&
    lines
      .slice(bodyStart, firstHeading.index)
      .every((line) => line.text.trim() === "");
  const removeIndex =
    options.removeDuplicateTitle !== false &&
    isLeadingDocumentTitle &&
    firstHeading.parsed.level === 1 &&
    filename.length > 0 &&
    matchesFilename(firstHeading.parsed.headingText, filename)
      ? firstHeading.index
      : -1;

  const retainedHeadings = headings.filter((heading) => heading.index !== removeIndex);
  const minimumLevel = retainedHeadings.reduce(
    (minimum, heading) => Math.min(minimum, heading.parsed.level),
    7,
  );
  const shiftBy = minimumLevel === 7 ? 0 : minimumLevel - 1;
  const changes: HeadingChange[] = [];
  const updatedLines = new Map<number, string>();

  if (removeIndex >= 0) {
    changes.push({
      line: removeIndex + 1,
      before: lines[removeIndex].text,
      after: "",
      kind: "remove-duplicate-title",
      fromLevel: 1,
    });
  }

  let shiftedHeadingCount = 0;
  if (shiftBy > 0) {
    for (const heading of retainedHeadings) {
      const newLevel = Math.max(1, heading.parsed.level - shiftBy);
      if (newLevel === heading.parsed.level) continue;

      const before = lines[heading.index].text;
      const after = renderHeading(heading.parsed, newLevel);
      updatedLines.set(heading.index, after);
      changes.push({
        line: heading.index + 1,
        before,
        after,
        kind: "shift-level",
        fromLevel: heading.parsed.level,
        toLevel: newLevel,
      });
      shiftedHeadingCount += 1;
    }
  }

  const output: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (index === removeIndex) continue;
    output.push((updatedLines.get(index) ?? lines[index].text) + lines[index].eol);
  }

  changes.sort((left, right) => left.line - right.line);
  const text = output.join("");

  return {
    text,
    changed: changes.length > 0,
    removedDuplicateTitle: removeIndex >= 0,
    headingCount: retainedHeadings.length,
    shiftedHeadingCount,
    shiftBy,
    changes,
  };
}
