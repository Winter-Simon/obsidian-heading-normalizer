import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("keeps release metadata in sync with the community identifier", () => {
  const read = (path: string) => JSON.parse(
    readFileSync(new URL("../" + path, import.meta.url), "utf8"),
  ) as { version: string; id?: string };
  const manifest = read("manifest.json");
  expect(manifest.id).toBe("heading-normalizer");
  expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
  expect(read("package.json").version).toBe(manifest.version);
  expect(read("package-lock.json").version).toBe(manifest.version);
});
