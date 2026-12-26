import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { applyEditorChanges } from "./apply-edits";
import { normalizeHeadingHierarchy } from "../src/heading-transformer";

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
    const legacyExpected = readFileSync(expectedPath, "utf8");
    const filename = basename(file, ".md");

    // The 0.2 fixtures use opt-in removal and numbering. The previous empty
    // golden file for the lone title is intentionally superseded by protection.
    const result = normalizeHeadingHierarchy(sample, filename, {
      removeDuplicateTitle: true,
      matchNumberedTitle: true,
    });
    const expected = filename === "13-仅重复标题" ? sample : legacyExpected;
    if (filename === "13-仅重复标题") expect(result.reason).toBe("only-title");
    expect(result.text, "转换结果与标准答案不符").toBe(expected);
    expect(applyEditorChanges(sample, result.changes), "局部编辑结果与整篇转换不一致").toBe(
      expected,
    );
  });
});
