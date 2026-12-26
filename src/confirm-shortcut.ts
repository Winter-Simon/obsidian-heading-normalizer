export function shouldConfirmPreviewOnEnter(
  event: Pick<
    KeyboardEvent,
    | "key"
    | "isComposing"
    | "repeat"
    | "altKey"
    | "ctrlKey"
    | "metaKey"
    | "shiftKey"
  > & {
    // Some Windows IMEs signal candidate acceptance with 229 after composition ends.
    readonly keyCode?: number;
  },
): boolean {
  return (
    event.key === "Enter" &&
    !event.isComposing &&
    event.keyCode !== 229 &&
    !event.repeat &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey
  );
}
