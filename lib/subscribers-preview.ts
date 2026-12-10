/** Dev-only layout preview for /subscribers. Production never treats preview=1 as access. */

export const SUBSCRIBERS_PREVIEW_PATHS = ["/subscribers", "/subscribers/codes-email"] as const;

export function isSubscribersPreview(
  pathname: string,
  preview: string | null,
  nodeEnv = process.env.NODE_ENV,
): boolean {
  if (nodeEnv === "production" || preview !== "1") return false;
  return (SUBSCRIBERS_PREVIEW_PATHS as readonly string[]).includes(pathname);
}
