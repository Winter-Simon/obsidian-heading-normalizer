interface SourceLine {
  text: string;
  eol: string;
}

export interface Heading {
  index: number;
  level: number;
  hashStart: number;
  text: string;
}

export interface MarkdownDocument {
  lines: SourceLine[];
  headings: Heading[];
  setext: Pick<Heading, "index" | "level">[];
  bodyStart: number;
  unclosedFrontmatter: boolean;
}

function splitLines(source: string): SourceLine[] {
  const parts = source.split(/(\r\n|\n|\r)/);
  const lines: SourceLine[] = [];
  for (let index = 0; index < parts.length; index += 2) {
    lines.push({ text: parts[index], eol: parts[index + 1] ?? "" });
  }
  return lines;
}

function findBodyStart(lines: SourceLine[]): number {
  if (!/^\uFEFF?---[ \t]*$/.test(lines[0].text)) return 0;
  // An indented delimiter is data, e.g. a line in a YAML block scalar.
  for (let index = 1; index < lines.length; index += 1) {
    if (/^(?:---|\.\.\.)[ \t]*$/.test(lines[index].text)) return index + 1;
  }
  return -1;
}

type Delimiter = "%%" | "$$" | "-->";

// A protected span can start partway through a normal line. Its contents,
// including apparent fences or other opening tokens, have no syntactic effect.
function openSpan(line: string, end: Delimiter | null): Delimiter | null {
  let i = 0;
  while (i < line.length) {
    if (end) {
      const closing = line.indexOf(end, i);
      if (closing < 0) return end;
      i = closing + end.length;
      end = null;
    } else if (line[i] === "\\") {
      i += 2;
    } else if (line[i] === "`") {
      const start = i++;
      while (line[i] === "`") i++;
      const ticks = line.slice(start, i);
      const closing = line.indexOf(ticks, i);
      if (closing !== -1) i = closing + ticks.length;
    } else if (line.startsWith("<!--", i)) {
      end = "-->";
      i += 4;
    } else if (line.startsWith("%%", i) || line.startsWith("$$", i)) {
      end = line[i] === "%" ? "%%" : "$$";
      i += 2;
    } else {
      i++;
    }
  }
  return end;
}

function htmlBlockEnd(line: string): RegExp | null {
  const special = line.match(/^ {0,3}<(script|pre|style|textarea)\b/i);
  if (special) return new RegExp(`</${special[1]}\\s*>`, "i");
  if (/^ {0,3}<\?/.test(line)) return /\?>/;
  if (/^ {0,3}<!\[CDATA\[/.test(line)) return /\]\]>/;
  if (/^ {0,3}<![A-Z]/.test(line)) return />/;
  if (
    /^ {0,3}<\/?[A-Za-z][A-Za-z0-9-]*(?=[ \t/>])[^>]*>/.test(line) ||
    /^ {0,3}<(?:address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul)\b/i.test(line)
  ) return /^\s*$/;
  return null;
}

export function readMarkdown(source: string): MarkdownDocument {
  const lines = splitLines(source);
  const bodyStart = findBodyStart(lines);
  const headings: Heading[] = [];
  const setext: MarkdownDocument["setext"] = [];
  let paragraphLine = -2;
  if (bodyStart < 0) {
    return { lines, headings, setext, bodyStart: lines.length, unclosedFrontmatter: true };
  }

  let blockEnd: RegExp | null = null;
  let span: Delimiter | null = null;
  let listIndent = 0;
  for (let index = bodyStart; index < lines.length; index++) {
    const raw = lines[index].text;
    const line = index === 0 ? raw.replace(/^\uFEFF/, "") : raw;
    if (blockEnd) {
      if (blockEnd.test(line)) blockEnd = null;
      continue;
    }
    if (span) {
      span = openSpan(line, span);
      continue;
    }

    if (listIndent && (line.trim() === "" || line.startsWith(" ".repeat(listIndent)))) {
      continue;
    }
    listIndent = 0;
    if (/^(?: {4}| {0,3}[\t>])/.test(line)) continue;
    const item = line.match(/^ {0,3}(?:[-+*]|\d{1,9}[.)])[ \t]+/);
    if (item) {
      listIndent = item[0].length;
      continue;
    }

    const fence = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence && !(fence[1][0] === "`" && fence[2].includes("`"))) {
      blockEnd = new RegExp(`^ {0,3}${fence[1][0]}{${fence[1].length},}[ \\t]*$`);
      continue;
    }
    const htmlEnd = htmlBlockEnd(line);
    if (htmlEnd) {
      if (!htmlEnd.test(line)) blockEnd = htmlEnd;
      continue;
    }

    span = openSpan(line, null);
    const underline = line.match(/^ {0,3}(=+|-+)[ \t]*$/);
    if (underline && paragraphLine === index - 1) {
      setext.push({ index, level: underline[1][0] === "=" ? 1 : 2 });
      continue;
    }
    const match = line.match(/^( {0,3})(#{1,6})(?=[ \t]|$)(.*)$/);
    if (match) {
      headings.push({
        index,
        hashStart: raw.length - line.length + match[1].length,
        level: match[2].length,
        text: match[3].trimEnd().replace(/[ \t]#+$/, "").trim(),
      });
    } else if (line.trim() && !underline && !span && !/^ {0,3}(?:%%|<!--)/.test(line)) {
      paragraphLine = index;
    }
  }

  return { lines, headings, setext, bodyStart, unclosedFrontmatter: false };
}
