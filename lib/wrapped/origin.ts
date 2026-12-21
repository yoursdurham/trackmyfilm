import { APP_ORIGIN } from "@/lib/marketing/types";

export function wrappedOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  return APP_ORIGIN;
}
