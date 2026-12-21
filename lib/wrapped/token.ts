import { createHmac, timingSafeEqual } from "node:crypto";
import { isValidEmail, normalizeEmail } from "@/lib/validation";
import { WRAPPED_YEAR } from "@/lib/wrapped/theme";

export type WrappedTokenPayload = {
  email: string;
  year: number;
};

function wrappedSecret(explicit?: string): string {
  return (explicit ?? process.env.WRAPPED_TOKEN_SECRET ?? "").trim();
}

export function signWrappedToken(
  payload: WrappedTokenPayload,
  secret = wrappedSecret(),
): string | null {
  const email = normalizeEmail(payload.email);
  if (!secret || !email || !isValidEmail(email)) return null;
  const year = payload.year || WRAPPED_YEAR;
  const body = Buffer.from(JSON.stringify({ e: email, y: year }), "utf8").toString("base64url");
  const sig = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyWrappedToken(
  token: string,
  secret = wrappedSecret(),
  expectedYear = WRAPPED_YEAR,
): WrappedTokenPayload | null {
  if (!secret || !token) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = createHmac("sha256", secret).update(body).digest("base64url");
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      e?: unknown;
      y?: unknown;
    };
    if (typeof parsed.e !== "string" || !isValidEmail(parsed.e)) return null;
    const year = typeof parsed.y === "number" ? parsed.y : Number(parsed.y);
    if (year !== expectedYear) return null;
    return { email: normalizeEmail(parsed.e), year };
  } catch {
    return null;
  }
}

export function wrappedPersonalPath(token: string, year = WRAPPED_YEAR): string {
  return `/wrapped/${year}/${encodeURIComponent(token)}`;
}
