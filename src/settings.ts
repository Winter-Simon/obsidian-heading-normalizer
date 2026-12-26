import type { StartLevel } from "./heading-transformer";

export function readSettings(value: unknown) {
  const data = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const startLevel: StartLevel = data.startLevel === 1 || data.startLevel === 2
    ? data.startLevel : "auto";
  return {
    startLevel,
    removeDuplicateTitle: data.removeDuplicateTitle === true,
    matchNumberedTitle: data.matchNumberedTitle === true,
    preserveGaps: data.preserveGaps !== false,
    showInMenu: data.showInMenu !== false,
  };
}

export function parseStartLevel(value: string): StartLevel {
  return value === "1" ? 1 : value === "2" ? 2 : "auto";
}
