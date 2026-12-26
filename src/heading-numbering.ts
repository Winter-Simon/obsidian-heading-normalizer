export interface HeadingNumberMatch {
  prefix: string;
  confidence: "clear" | "review";
}

interface NumberedHeading {
  index: number;
  level: number;
  text: string;
}

const chineseNumerals = "〇零一二三四五六七八九十百千万两壹贰叁肆伍陆柒捌玖拾佰仟";
const explicitPatterns: RegExp[] = [
  new RegExp(`^([${chineseNumerals}]+[、．.])(?=\\s*\\S)`),
  new RegExp(`^(（[${chineseNumerals}]+）)(?=\\s*\\S)`),
  new RegExp(`^(\\([${chineseNumerals}]+\\))(?=\\s*\\S)`),
  /^(（\d{1,4}）)(?=\s*\S)/,
  /^(\(\d{1,4}\))(?=\s*\S)/,
  /^\d{1,4}[、．）)](?=\s*\S)/,
  /^(\d{1,3}\.)(?=[ \t]+\S)/,
];
const dottedPattern = /^(\d{1,3}(?:\.\d{1,3}){1,5})(?=[ \t]+\S)/;
const plainIntegerPattern = /^(\d{1,3})(?=[ \t]+\S)/;

function matchPrefix(text: string): HeadingNumberMatch | undefined {
  for (const pattern of explicitPatterns) {
    const match = text.match(pattern);
    if (match) return { prefix: match[1] ?? match[0], confidence: "clear" };
  }
  const dotted = text.match(dottedPattern);
  if (dotted) return { prefix: dotted[1], confidence: "review" };
  const plainInteger = text.match(plainIntegerPattern);
  return plainInteger ? { prefix: plainInteger[1], confidence: "review" } : undefined;
}

function hasConsecutiveSiblings(headings: NumberedHeading[], candidates: Map<number, HeadingNumberMatch>) {
  const groups = new Map<string, { index: number; last: number }[]>();
  const parents: NumberedHeading[] = [];

  for (const heading of headings) {
    while (parents.length && parents[parents.length - 1].level >= heading.level) parents.pop();
    const match = candidates.get(heading.index);
    if (match?.confidence === "review") {
      const parts = match.prefix.split(".").map(Number);
      const parent = parents[parents.length - 1]?.index ?? -1;
      const key = `${parent}/${parts.length}/${parts.slice(0, -1).join(".")}`;
      const group = groups.get(key) ?? [];
      group.push({ index: heading.index, last: parts[parts.length - 1] });
      groups.set(key, group);
    }
    parents.push(heading);
  }

  const confirmed = new Set<number>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    if (group.every((item, index) => index === 0 || item.last === group[index - 1].last + 1)) {
      for (const item of group) confirmed.add(item.index);
    }
  }
  return confirmed;
}

export function detectHeadingNumbers(headings: NumberedHeading[]): Map<number, HeadingNumberMatch> {
  const candidates = new Map<number, HeadingNumberMatch>();
  for (const heading of headings) {
    const match = matchPrefix(heading.text);
    if (match) candidates.set(heading.index, match);
  }

  const confirmed = hasConsecutiveSiblings(headings, candidates);
  for (const index of confirmed) {
    const candidate = candidates.get(index);
    if (candidate) candidate.confidence = "clear";
  }
  return candidates;
}
