import { describe, expect, it } from "vitest";
import {
  CONTENT_SECURITY_POLICY_REPORT_ONLY,
  STRICT_TRANSPORT_SECURITY,
  securityHeaderRules,
} from "../lib/security-headers";

describe("security headers", () => {
  it("sends a report-only content security policy and HSTS with subdomains", () => {
    expect(CONTENT_SECURITY_POLICY_REPORT_ONLY).toContain("https://*.supabase.co");
    expect(CONTENT_SECURITY_POLICY_REPORT_ONLY).toContain("wss://*.supabase.co");
    expect(CONTENT_SECURITY_POLICY_REPORT_ONLY).toContain("https://va.vercel-scripts.com");
    expect(CONTENT_SECURITY_POLICY_REPORT_ONLY).toContain("https://vitals.vercel-insights.com");
    expect(CONTENT_SECURITY_POLICY_REPORT_ONLY).toContain("font-src 'self'");
    expect(CONTENT_SECURITY_POLICY_REPORT_ONLY).toContain("img-src 'self'");
    expect(STRICT_TRANSPORT_SECURITY).toBe("max-age=63072000; includeSubDomains");

    const rules = securityHeaderRules();
    for (const rule of rules) {
      const names = rule.headers.map((header) => header.key);
      expect(names).toContain("Content-Security-Policy-Report-Only");
      expect(names).toContain("Strict-Transport-Security");
    }
    const site = rules.find((rule) => !rule.source.startsWith("/embed"));
    const embed = rules.find((rule) => rule.source.startsWith("/embed"));
    expect(site?.headers.some((header) => header.key === "Content-Security-Policy")).toBe(false);
    expect(embed?.headers.some((header) => header.key === "Content-Security-Policy")).toBe(true);
  });
});