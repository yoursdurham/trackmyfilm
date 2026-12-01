/** Where a recovery link should land after the session cookie is written. */
export const PASSWORD_UPDATE_PATH = "/login/update-password";

export const ACCOUNT_PATH = "/account";
export const ACCOUNT_LOGIN_PATH = "/account/login";

const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F]/;

/**
 * Accept only same-site paths. Reject protocol-relative URLs, backslashes,
 * and control characters so `next` and `redirectTo` cannot leave this site.
 * `new URL` also treats `\` as `/`, which would turn `/\\evil.com` into
 * another host, so the origin is checked after that parse.
 */
export function safeNextPath(
  next: string | null | undefined,
  origin = "https://trackmyfilm.com",
): string | null {
  if (!next) return null;
  if (CONTROL_CHARACTERS.test(next) || next.includes("\\")) return null;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("://")) return null;
  try {
    const url = new URL(next, origin);
    if (url.origin !== origin) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

export function isAccountFlowPath(next: string | null | undefined): boolean {
  if (!next) return false;
  return next === ACCOUNT_PATH || next.startsWith(`${ACCOUNT_PATH}/`);
}

/** Failed customer links return to the account sign-in page, not the staff login. */
export function confirmFailurePath(next: string | null | undefined): string {
  return isAccountFlowPath(next) ? `${ACCOUNT_LOGIN_PATH}?error=link` : "/login?error=reset";
}

/** Sign-out from the profile page. Staff paths and off-site values are ignored. */
export function safeCustomerSignOutPath(next: string | null | undefined): string | null {
  const path = safeNextPath(next);
  if (path !== ACCOUNT_LOGIN_PATH) return null;
  return path;
}
