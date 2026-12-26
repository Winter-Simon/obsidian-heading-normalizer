import { expect, it } from "vitest";
import { readSettings } from "../src/settings";
import { messages } from "../src/messages";

it("accepts only known, correctly typed preferences", () => {
  expect(readSettings(null)).toEqual({
    startLevel: "auto", removeDuplicateTitle: false, matchNumberedTitle: false,
    preserveGaps: true, showInMenu: true,
  });
  expect(readSettings({
    startLevel: 6, removeDuplicateTitle: "true", preserveGaps: 0, extra: true,
  })).toEqual(readSettings(null));
  expect(readSettings({ startLevel: 2, showInMenu: false })).toMatchObject({
    startLevel: 2, showInMenu: false,
  });
});

it("localizes commands and notices, with an English fallback", () => {
  expect(messages("zh-CN").note).toContain("当前笔记");
  expect(messages("zh").note).toContain("当前笔记");
  expect(messages("de").note).toBe(messages("en").note);
  expect(messages("en").apply(1, false)).toBe("Apply 1 change");
  expect(messages("zh").apply(0, true)).toBe("移除首标题");
});
