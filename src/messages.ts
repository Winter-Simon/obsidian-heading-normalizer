const en = {
  note: "Normalize headings in the current note",
  selection: "Normalize headings in the selection",
  title: "Normalize headings",
  selected: "Selection",
  noSelection: "Select one continuous range of text.",
  emptySelection: "No complete heading markers in the selection.",
  setext: "Only underlined headings found. These are left unchanged.",
  empty: "No Markdown headings beginning with # found.",
  frontmatter: "The frontmatter is not closed. No changes were made.",
  "only-title": "Kept the only heading in the note.",
  depth: "Some headings would go past H6. Choose a lower starting number or adjust the selection.",
  unchanged: "Headings already match the target levels.",
  stale: "The note, file name or selection changed. Run the command again.",
  failed: "No changes were applied. Check that the note is editable.",
  unexpected: "The note differs from the preview. Check it before trying again.",
  applied: "Headings updated. You can undo this edit.",
  error: "Could not verify the edit. Check the note before trying again.",
  auto: "Auto",
  startLevel: "Body starts at",
  startHelp: "Auto uses H1, H2 below a matching title, or one level below the preceding heading for a selection.",
  removeDuplicateTitle: "Remove matching title",
  removeHelp: "Preselect removal of a leading H1 matching the file name. You can change this in the preview. The only heading is always kept.",
  titleChoiceTitle: "The first heading repeats part of the file name",
  keepTitle: "Keep the title as written",
  removeDuplicatePart: "Remove only the repeated part",
  removeEntireTitle: "Remove the entire first heading",
  titlePartHint: "Review the retained text below. Removing a title prefix may affect links to it.",
  matchNumberedTitle: "Match numbered titles",
  numberHelp: "Ignore prefixes like “1 ” or “1.2 ” when matching a title. Four-digit years are kept.",
  preserveGaps: "Keep level gaps",
  gapHelp: "Keep the original spacing between levels. Turn off to make children exactly one level deeper than their parent.",
  showInMenu: "Show in editor menu",
  menuHelp: "Offer the selection command when text is selected, or the note command otherwise.",
  remove: "Remove matching title",
  onlyOnce: "Applies to this edit",
  warn: "Links to this heading may break.",
  removeHeadingNumbers: (count: number, selected = 0) => selected === count && count
    ? `Remove all detected heading numbers (${count})`
    : selected ? `Remove selected heading numbers (${selected}/${count})`
    : `Remove detected heading numbers (${count})`,
  numberReview: (count: number) => `${count} dotted number${count === 1 ? " may be" : "s may be"} part of the title. Check before removing.`,
  numberSummary: (count: number) => `Remove ${count} heading number${count === 1 ? "" : "s"}`,
  removeNumberPrefix: (prefix: string) => `Remove heading number ${prefix}`,
  numberLinksWarn: "Removing a prefix may change links to this heading.",
  numberNeedsReview: "Review",
  cancel: "Cancel",
  line: "Line",
  levels: "Level",
  outline: "Resulting outline",
  original: "Original outline",
  kept: "Keep",
  removed: "Remove",
  untitled: "Empty heading",
  undo: "You can undo this edit",
  more: (count: number) => `Show more (${count} left)`,
  shift: (n: number) => n === 0 ? "Keep levels" :
    `${n > 0 ? "Promote body" : "Demote body"} by ${Math.abs(n)}`,
  gaps: "Keep gaps",
  compact: "Close level gaps",
  apply: (count: number, remove: boolean, numbers = 0, removePart = false) => {
    if (removePart) {
      const numberText = numbers ? ` and remove ${numbers} heading number${numbers === 1 ? "" : "s"}` : "";
      return `Remove repeated title text${numberText}${count
        ? `, adjust ${count} heading level${count === 1 ? "" : "s"}` : ""}`;
    }
    if (numbers) {
      const numberText = `Remove ${numbers} heading number${numbers === 1 ? "" : "s"}`;
      if (remove) return count
        ? `Remove title and ${numberText.toLowerCase()}, adjust ${count} heading level${count === 1 ? "" : "s"}`
        : `Remove title and ${numberText.toLowerCase()}`;
      return count ? `${numberText}, adjust ${count} heading level${count === 1 ? "" : "s"}` : numberText;
    }
    if (remove) return count ? `Remove title and adjust ${count}` : "Remove title";
    return count ? `Apply ${count} change${count === 1 ? "" : "s"}` : "Apply";
  },
};

export type Messages = typeof en;

const zh: Messages = {
  note: "整理当前笔记的标题层级",
  selection: "整理选中内容的标题层级",
  title: "整理标题层级",
  selected: "选中内容",
  noSelection: "请选择一段连续的内容。",
  emptySelection: "选区里没有完整的标题标记。",
  setext: "仅检测到下划线式标题，已保留原文。",
  empty: "未找到以 # 开头的 Markdown 标题。",
  frontmatter: "文档属性区未闭合，已跳过整理。",
  "only-title": "已保留笔记中唯一的标题。",
  depth: "部分标题会超过 H6。请调低起始级别或调整选区。",
  unchanged: "标题已经符合目标层级。",
  stale: "笔记、文件名或选区已变化，未应用旧预览。请重新运行命令。",
  failed: "未能应用修改，请检查笔记是否可编辑。",
  unexpected: "笔记与预览结果不同，请先检查内容再操作。",
  applied: "已整理标题，可撤销本次修改。",
  error: "无法确认修改结果，请先检查笔记内容。",
  auto: "自动",
  startLevel: "正文起始层级",
  startHelp: "自动模式下，全文从 H1 开始，保留同名首标题时正文从 H2 开始。选区接在上方标题的下一级。",
  removeDuplicateTitle: "默认移除同名首标题",
  removeHelp: "正文开头的 H1 与文件名一致时，预选移除。可在预览时取消。只有一个标题时始终保留。",
  matchNumberedTitle: "匹配带编号的首标题",
  numberHelp: "匹配文件名时忽略「1 」「1.2 」等前缀，保留四位年份。",
  preserveGaps: "保留层级间隔",
  gapHelp: "保留原文的跳级。关闭后，子标题只比父标题深一级。",
  showInMenu: "在编辑器菜单中显示",
  menuHelp: "选中文字时显示整理选区的命令，其余情况显示整理全文的命令。",
  remove: "移除同名首标题",
  titleChoiceTitle: "首标题与文件名部分重复",
  keepTitle: "保留原标题",
  removeDuplicatePart: "仅移除重复部分",
  removeEntireTitle: "移除整个首标题",
  titlePartHint: "请核对下方保留的文字。移除标题前缀可能影响指向该标题的链接。",
  onlyOnce: "仅对本次整理生效",
  warn: "指向该标题的链接可能失效。",
  removeHeadingNumbers: (count, selected = 0) => selected === count && count
    ? `移除全部识别到的标题编号（${count}）`
    : selected ? `移除选中的标题编号（${selected}/${count}）`
    : `移除识别到的标题编号（${count}）`,
  numberReview: count => `其中 ${count} 处点分数字可能是正文数值，请在应用前核对。`,
  numberSummary: count => `移除 ${count} 个标题编号`,
  removeNumberPrefix: prefix => `移除标题编号 ${prefix}`,
  numberLinksWarn: "移除编号可能影响指向该标题的链接。",
  numberNeedsReview: "需核对",
  cancel: "取消",
  line: "原行",
  levels: "层级变化",
  outline: "整理后大纲",
  original: "原始大纲",
  kept: "保留",
  removed: "移除",
  untitled: "空标题",
  undo: "本次修改可撤销",
  more: count => `继续查看（剩余 ${count} 处）`,
  shift: n => n === 0 ? "层级不变" : `正文${n > 0 ? "提升" : "下调"} ${Math.abs(n)} 级`,
  gaps: "保留层级间隔",
  compact: "修复层级跳跃",
  apply: (count, remove, numbers = 0, removePart = false) => {
    if (removePart) {
      const numberText = numbers ? `、移除 ${numbers} 个编号` : "";
      return `移除重复标题部分${numberText}${count ? `，调整 ${count} 处层级` : ""}`;
    }
    if (numbers) {
      if (remove) return count
        ? `移除首标题、${numbers} 个编号，并调整 ${count} 处层级`
        : `移除首标题和 ${numbers} 个编号`;
      return count ? `移除 ${numbers} 个编号并调整 ${count} 处层级` : `移除 ${numbers} 个编号`;
    }
    if (remove) return count ? `移除首标题并调整 ${count} 处` : "移除首标题";
    return count ? `应用 ${count} 处调整` : "应用";
  },
};

export function messages(language: string): Messages {
  return /^zh(?:[-_]|$)/i.test(language) ? zh : en;
}
