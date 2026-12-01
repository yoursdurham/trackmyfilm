import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

import { AccountEmailCodeStep } from "../app/account/login/AccountLoginForm";
import AccountLoginForm from "../app/account/login/AccountLoginForm";
import {
  ACCOUNT_EMAIL_OTP_LABEL,
  accountEmailOtpParams,
  isAccountEmailOtp,
  verifyAccountEmailCode,
} from "../lib/account-email-otp";

describe("account email code", () => {
  it("accepts only a 6-digit code, which is the Supabase Email OTP length", () => {
    expect(isAccountEmailOtp("482913")).toBe(true);
    expect(isAccountEmailOtp("48291")).toBe(false);
    expect(isAccountEmailOtp("4829137")).toBe(false);
    expect(isAccountEmailOtp("12345678")).toBe(false);
    expect(isAccountEmailOtp("48 29 13")).toBe(false);
    expect(accountEmailOtpParams("avery.sample@example.com", "482913")).toEqual({
      email: "avery.sample@example.com",
      token: "482913",
      type: "email",
    });
  });

  it("verifies with supabase.auth.verifyOtp({ email, token, type: 'email' })", async () => {
    const verify = vi.fn(async () => ({ error: null }));
    const ok = await verifyAccountEmailCode(verify, "avery.sample@example.com", "482 913");
    expect(ok).toEqual({ ok: true });
    expect(verify).toHaveBeenCalledWith({
      email: "avery.sample@example.com",
      token: "482913",
      type: "email",
    });

    const rejected = await verifyAccountEmailCode(
      async () => ({ error: { message: "Token has expired or is invalid" } }),
      "avery.sample@example.com",
      "482913",
    );
    expect(rejected).toEqual({
      ok: false,
      message: "That code is invalid or has expired. Request a new one.",
    });
    expect(rejected).not.toEqual(expect.objectContaining({
      message: expect.stringContaining("Token has expired"),
    }));
  });

  it("shows the code step only after a link is requested", () => {
    const request = renderToStaticMarkup(<AccountLoginForm linkError={false} />);
    expect(request).toContain("Log in to your account");
    expect(request).toContain("We&#x27;ll email you a link to log in. No password to remember.");
    expect(request).not.toContain("First time here");
    expect(request).not.toContain("free account");
    expect(request).toContain('value=""');
    expect(request).not.toContain(ACCOUNT_EMAIL_OTP_LABEL);

    const prefilled = renderToStaticMarkup(
      <AccountLoginForm linkError={false} initialEmail="ada@example.com" />,
    );
    expect(prefilled).toContain('value="ada@example.com"');
    expect(prefilled).toContain("Log in to your account");
    expect(prefilled).not.toContain("Sending the link");
    expect(prefilled).not.toContain(ACCOUNT_EMAIL_OTP_LABEL);

    const step = renderToStaticMarkup(
      <AccountEmailCodeStep
        email="avery.sample@example.com"
        code="482913"
        loading={false}
        resending={false}
        error={null}
        onCodeChange={() => {}}
        onSubmit={() => {}}
        onUseDifferentEmail={() => {}}
        onResend={() => {}}
      />,
    );
    expect(step).toContain("Check your email");
    expect(step).toContain("We sent a link to log in to");
    expect(step).toContain("avery.sample@example.com");
    expect(step).toContain("Tap the link, or enter the 6-digit code below.");
    expect(step).toContain(ACCOUNT_EMAIL_OTP_LABEL);
    expect(step).toContain('value="482913"');
    expect(step).toContain('autoComplete="one-time-code"');
    expect(step).toContain('maxLength="6"');
    expect(step).toContain(">Log in<");
    expect(step).toContain("Use a different email");
    expect(step).toContain("Resend");
    expect(step).not.toContain("The link in that email");
    expect(step).not.toContain("browser");
    expect(step).not.toContain("token");
  });
});
