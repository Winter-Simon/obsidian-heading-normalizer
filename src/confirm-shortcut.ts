export function shouldConfirmPreviewOnEnter(
  event: Pick<
    KeyboardEvent,
    | "key"
    | "isComposing"
    | "keyCode"
    | "repeat"
    | "altKey"
    | "ctrlKey"
    | "metaKey"
    | "shiftKey"
  >,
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
