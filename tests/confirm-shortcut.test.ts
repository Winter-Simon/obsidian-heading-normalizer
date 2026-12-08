import { describe, expect, it } from "vitest";
import { shouldConfirmPreviewOnEnter } from "../src/confirm-shortcut";

describe("preview Enter confirmation shortcut", () => {
  const normalEnter = {
    key: "Enter",
    isComposing: false,
    keyCode: 13,
    repeat: false,
  };

  it("confirms when Enter is pressed in the preview", () => {
    expect(shouldConfirmPreviewOnEnter(normalEnter)).toBe(true);
  });

  it("does not confirm for other keys", () => {
    expect(
      shouldConfirmPreviewOnEnter({ ...normalEnter, key: "Escape" }),
    ).toBe(false);
  });

  it("does not confirm while an IME composition is active", () => {
    expect(
      shouldConfirmPreviewOnEnter({ ...normalEnter, isComposing: true }),
    ).toBe(false);
  });

  it("does not confirm for the IME candidate-selection key code", () => {
    expect(
      shouldConfirmPreviewOnEnter({ ...normalEnter, keyCode: 229 }),
    ).toBe(false);
  });

  it("does not confirm on key repeat", () => {
    expect(
      shouldConfirmPreviewOnEnter({ ...normalEnter, repeat: true }),
    ).toBe(false);
  });

  it("still confirms when the close or confirm button has focus", () => {
    // Button focus does not change the key event predicate: the modal's
    // capture listener runs before the browser's default button activation.
    expect(shouldConfirmPreviewOnEnter(normalEnter)).toBe(true);
  });
});
