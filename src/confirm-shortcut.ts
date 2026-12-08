export function shouldConfirmPreviewOnEnter(
  event: Pick<KeyboardEvent, "key" | "isComposing" | "keyCode" | "repeat">,
): boolean {
  return (
    event.key === "Enter" &&
    !event.isComposing &&
    event.keyCode !== 229 &&
    !event.repeat
  );
}
