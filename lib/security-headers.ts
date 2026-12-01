export const SITE_HEADER_SOURCE = "/((?!embed(?:/|$)).*)";
export const EMBED_HEADER_SOURCE = "/embed/:path*";

export const EMBED_FRAME_ANCESTORS =
  "frame-ancestors 'self' https://www.yoursdurham.com https://yoursdurham.com";

type SecurityHeader = { key: string; value: string };

/**
 * Report-only, so a mismatch is logged and the page still loads.
 * next/font serves the typeface from this site. Supabase is auth, data,
 * and storage. Vercel Analytics loads va.vercel-scripts.com and posts to
 * vitals.vercel-insights.com. Preview comments can use vercel.live.
 */
export const CONTENT_SECURITY_POLICY_REPORT_ONLY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  "script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com https://vercel.live",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.supabase.co https://www.yoursdurham.com https://yoursdurham.com",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://va.vercel-scripts.com https://vitals.vercel-insights.com https://vercel.live",
  "media-src 'self' blob:",
  "frame-src 'self' https://vercel.live",
  "worker-src 'self' blob:",
].join("; ");

/** includeSubDomains is safe on trackmyfilm.com. It does not cover other sites. */
export const STRICT_TRANSPORT_SECURITY = "max-age=63072000; includeSubDomains";

const sharedSecurityHeaders: SecurityHeader[] = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: STRICT_TRANSPORT_SECURITY },
  { key: "Content-Security-Policy-Report-Only", value: CONTENT_SECURITY_POLICY_REPORT_ONLY },
  { key: "X-Powered-By", value: "" },
];

export function siteSecurityHeaders(): SecurityHeader[] {
  return [{ key: "X-Frame-Options", value: "SAMEORIGIN" }, ...sharedSecurityHeaders];
}

export function embedSecurityHeaders(): SecurityHeader[] {
  return [
    ...sharedSecurityHeaders,
    { key: "Content-Security-Policy", value: EMBED_FRAME_ANCESTORS },
  ];
}

export function securityHeaderRules() {
  return [
    { source: SITE_HEADER_SOURCE, headers: siteSecurityHeaders() },
    { source: EMBED_HEADER_SOURCE, headers: embedSecurityHeaders() },
  ];
}
