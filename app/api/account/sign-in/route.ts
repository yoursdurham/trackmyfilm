import { NextResponse } from "next/server";
import { ACCOUNT_EMAIL_UNKNOWN_MESSAGE, ACCOUNT_SIGN_IN_MESSAGE } from "@/lib/account-email-otp";
import { sendAccountSignInEmail } from "@/lib/account-sign-in-email";
import {
  isAccountSignInRateLimited,
  resetAccountSignInRateLimitForTests,
} from "@/lib/account-sign-in-rate-limit";
import { customerAccountsEnabled, customerAccountTestAllowed } from "@/lib/customer-accounts";
import { staffEmailAllowlist } from "@/lib/staff-auth";
import { isValidEmail, normalizeEmail } from "@/lib/validation";

export { ACCOUNT_SIGN_IN_MESSAGE };

function genericResponse() {
  return NextResponse.json({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
}

function unknownEmailResponse() {
  return NextResponse.json({ success: false, message: ACCOUNT_EMAIL_UNKNOWN_MESSAGE });
}

/** Clears the per-instance rate-limit fallback. Tests only. */
export function resetAccountSignInStateForTests() {
  resetAccountSignInRateLimitForTests();
}

function getClientIp(req: Request) {
  const forwardedFor = req.headers.get("x-forwarded-for");
  const forwardedIp = forwardedFor?.split(",")[0]?.trim();
  return forwardedIp || req.headers.get("x-real-ip") || "unknown";
}

function appOrigin(req: Request) {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === "https:" || url.protocol === "http:") return url.origin;
    } catch {
      // Fall through to the request origin.
    }
  }
  return new URL(req.url).origin;
}

async function readEmail(req: Request) {
  try {
    const body = await req.json() as { email?: unknown };
    return typeof body.email === "string" ? normalizeEmail(body.email) : "";
  } catch {
    return "";
  }
}

/**
 * Sends a log-in link and a 6-digit code in the same email. The code is never
 * included in this response.
 *
 * The link is created with the service-role admin API and the message is sent
 * by this app. signUp and signInWithOtp are not used. Open sign-up is off, so
 * a new auth user is created only for an email already on a customer or an order.
 * An address that is not in the shop gets one friendly note. That note does
 * not mention any other address. Rate limits and mail failures keep the
 * generic sentence.
 *
 * While CUSTOMER_ACCOUNTS_ENABLED is off, mail goes out only for
 * CUSTOMER_ACCOUNT_TESTERS and STAFF_EMAILS. Every other address gets the
 * same sentence and no mail, so the response does not reveal who is allowed.
 *
 * The attempt cap is shared across instances (migration 031), per IP and per
 * target email. A store that cannot be reached falls back to this instance's
 * memory. Either way a limited attempt stays the generic sentence.
 */
export async function POST(req: Request) {
  const email = await readEmail(req);
  if (await isAccountSignInRateLimited(getClientIp(req), email)) return genericResponse();
  if (!customerAccountsEnabled() && !customerAccountTestAllowed(email)) return genericResponse();
  return sendMagicLink(req, email);
}

async function sendMagicLink(req: Request, email: string) {
  if (!isValidEmail(email)) {
    return customerAccountsEnabled() ? unknownEmailResponse() : genericResponse();
  }

  // Don't mint a public customer session until the shop has named its staff emails.
  // Hidden testing is already limited to explicit tester and staff addresses.
  if (customerAccountsEnabled() && !staffEmailAllowlist()) {
    console.error("[account/sign-in] STAFF_EMAILS is not set, so no log-in link was sent.");
    return genericResponse();
  }

  const delivery = await sendAccountSignInEmail(email, appOrigin(req), {
    requireKnownCustomer: customerAccountsEnabled(),
  });
  if (delivery === "unknown") return unknownEmailResponse();
  return genericResponse();
}
