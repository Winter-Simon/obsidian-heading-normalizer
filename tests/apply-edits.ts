import { createEditorChanges } from "../src/editor-changes";
import type { HeadingChange } from "../src/heading-transformer";

// Apply the actual editor ranges, in reverse, to the original UTF-16 offsets.
// Deriving the result from change.kind would hide incorrect from/to positions.
export function applyEditorChanges(source: string, changes: HeadingChange[]): string {
  const starts = [0];
  for (const match of source.matchAll(/\r\n|\r|\n/g)) {
    starts.push(match.index + match[0].length);
  }
  for (const { from, to, text } of createEditorChanges(source, changes).reverse()) {
    const end = to ?? from;
    source = source.slice(0, starts[from.line] + from.ch) + text +
      source.slice(starts[end.line] + end.ch);
  }
  return source;
}
