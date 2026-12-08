import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { createEditorChanges } from "../src/editor-changes";
import {
  normalizeHeadingHierarchy,
  type HeadingChange,
} from "../src/heading-transformer";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const vaultDir = resolve(
  repoRoot,
  "..",
  "..",
  "Test Vaults",
  "smart-workspace-test-vault",
);
const samplesDir = join(vaultDir, "Heading Normalizer 测试", "auto");
const available = existsSync(samplesDir);

const sampleFiles = available
  ? readdirSync(samplesDir)
      .filter((file) => file.endsWith(".md") && !file.endsWith(".expected.md"))
      .sort()
  : [];

describe.skipIf(!available)("测试库样本实测", () => {
  test("样本目录应包含至少一个样本", () => {
    expect(sampleFiles.length).toBeGreaterThan(0);
  });

  test.each(sampleFiles)("%s", (file) => {
    const sample = readFileSync(join(samplesDir, file), "utf8");
    const expectedPath = join(samplesDir, file.replace(/\.md$/, ".expected.md"));

    expect(existsSync(expectedPath), `缺少标准答案：${expectedPath}`).toBe(true);
    const expected = readFileSync(expectedPath, "utf8");
    const filename = basename(file, ".md");

    const result = normalizeHeadingHierarchy(sample, filename);
    expect(result.text, "转换结果与标准答案不符").toBe(expected);
    expect(applyLocalEdits(sample, result.changes), "局部编辑结果与整篇转换不一致").toBe(
      expected,
    );
  });
});

function applyLocalEdits(source: string, changes: HeadingChange[]): string {
  const parts = source.split(/(\r\n|\r|\n)/);
  const lines: Array<{ text: string; eol: string }> = [];
  for (let index = 0; index < parts.length; index += 2) {
    lines.push({ text: parts[index], eol: parts[index + 1] ?? "" });
  }

  for (const edit of createEditorChanges(source, changes)) {
    const line = edit.from.line;
    lines[line].text = edit.text;
    if (edit.to.line > line) lines[line].eol = "";
  }

  const removed = new Set(
    changes
      .filter((change) => change.kind === "remove-duplicate-title")
      .map((change) => change.line - 1),
  );

  return lines
    .filter((_, index) => !removed.has(index))
    .map((line) => line.text + line.eol)
    .join("");
}
