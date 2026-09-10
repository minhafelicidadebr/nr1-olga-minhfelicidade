import { describe, expect, it } from "vitest";
import { classifyOperationalError, safeOperationalMessage } from "./error-taxonomy";

describe("operational error taxonomy", () => {
  it("marks only transient failures retryable", () => {
    expect(classifyOperationalError(new Error("request timeout"))).toEqual({
      code: "TIMEOUT",
      retryable: true,
    });
    expect(classifyOperationalError(new Error("forbidden_or_not_found"))).toEqual({
      code: "FORBIDDEN",
      retryable: false,
    });
    expect(classifyOperationalError(new Error("stale_version"))).toEqual({
      code: "CONFLICT",
      retryable: false,
    });
  });

  it("returns a safe message without the original payload", () => {
    const error = new Error('token=secret@example.invalid answers={"1A":4}');
    const message = safeOperationalMessage(error);
    expect(message).toContain("VALIDATION_FAILED");
    expect(message).not.toContain("secret@example.invalid");
    expect(message).not.toContain("1A");
  });
});
