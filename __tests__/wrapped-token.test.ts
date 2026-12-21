import { describe, expect, it } from "vitest";
import { signWrappedToken, verifyWrappedToken } from "@/lib/wrapped/token";

const SECRET = "wrapped-test-secret";

describe("wrapped tokens", () => {
  it("round-trips a signed personal link", () => {
    const token = signWrappedToken({ email: "Jane@Example.com", year: 2026 }, SECRET);
    expect(token).toBeTruthy();
    expect(verifyWrappedToken(token!, SECRET, 2026)).toEqual({
      email: "jane@example.com",
      year: 2026,
    });
  });

  it("rejects a tampered token, the wrong secret, and the wrong year", () => {
    const token = signWrappedToken({ email: "jane@example.com", year: 2026 }, SECRET)!;
    expect(verifyWrappedToken(`${token}x`, SECRET, 2026)).toBeNull();
    expect(verifyWrappedToken(token, "other-secret", 2026)).toBeNull();
    expect(verifyWrappedToken(token, SECRET, 2025)).toBeNull();
    expect(verifyWrappedToken("not-a-token", SECRET, 2026)).toBeNull();
  });

  it("does not put the email in the token as plain text", () => {
    const token = signWrappedToken({ email: "jane@example.com", year: 2026 }, SECRET)!;
    expect(token.includes("jane@example.com")).toBe(false);
  });
});
