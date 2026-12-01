import { NextResponse } from "next/server";
import { isStaffRequest, requireAuth } from "@/lib/api-auth";
import { updateDisplay } from "@/lib/db";
import { clearFilmDeparturesCache } from "@/lib/film-departures-cache";
import { clearFilmMenuCache } from "@/lib/film-menu-cache";
import { clearFilmMetricsCache } from "@/lib/film-metrics-cache";
import { readKioskDisplay } from "@/lib/display-row-cache";
import { displayNow } from "@/lib/display-clock";
import { displayConfigFingerprint, toDisplayConfig } from "@/lib/display-config";
import { forgetDisplayPayload, readFreshDisplayPayload, rememberDisplayPayload } from "@/lib/display-payload-cache";
import { publicPayloadWithFilm } from "@/lib/display-screen";
import { DISPLAY_REFRESH_QUERY } from "@/lib/display-schedule";
import {
  displayBuildId,
  isDisplaySlug,
  isSelectableDefaultMode,
  isSelectableDisplayTheme,
  sanitizeCustomMessage,
} from "@/lib/display";
import { toAdminDisplay } from "@/lib/display-admin";
import { endOfShopDay, FRONT_WINDOW_SLUG, isOpenSignMode } from "@/lib/shop-hours";
import { sanitizeStudioLines } from "@/lib/studio-info";

function json(body: unknown, status = 200, cacheControl = "no-store") {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": cacheControl },
  });
}

/** Public kiosk polls can sit on the CDN. Staff preview and signed-in browsers do not. */
function publicCacheControl(req: Request): string {
  const url = new URL(req.url);
  if (url.searchParams.get("preview") === "1") return "private, no-store";
  const cookie = req.headers.get("cookie") ?? "";
  if (/(?:^|;\s*)sb-/.test(cookie)) return "private, no-store";
  return "public, s-maxage=60, stale-while-revalidate=60";
}

async function readSlug(params: Promise<{ slug: string }>) {
  const { slug } = await params;
  return slug;
}

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = await readSlug(params);
  if (!isDisplaySlug(slug)) return json({ error: "Unknown screen" }, 404);

  const url = new URL(req.url);
  const preview = url.searchParams.get("preview") === "1";
  const refreshRequested = url.searchParams.get(DISPLAY_REFRESH_QUERY) === "1";
  const force = refreshRequested && await isStaffRequest();
  const now = displayNow();
  const fresh = preview || force;

  try {
    // Routine polls reuse the data-cached row. A signed-in staff refresh or a
    // staff preview reads Supabase and skips the in-memory film copies.
    // A public ?refresh=1 is ignored.
    if (fresh) {
      clearFilmMenuCache();
      clearFilmMetricsCache();
      clearFilmDeparturesCache();
    }
    const row = await readKioskDisplay(slug, fresh);
    if (!row) return json({ error: "Unknown screen" }, 404);
    const fingerprint = displayConfigFingerprint(toDisplayConfig(row, displayBuildId()));
    if (!preview && !force) {
      const saved = readFreshDisplayPayload(slug, now.getTime(), fingerprint);
      if (saved) return json(saved, 200, publicCacheControl(req));
    }
    const payload = await publicPayloadWithFilm(row);
    if (!preview) rememberDisplayPayload(slug, payload, now, fingerprint);
    return json(payload, 200, publicCacheControl(req));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[GET /api/displays/:slug]", message);
    return json({ error: "Failed to load display" }, 500);
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;

  const slug = await readSlug(params);
  if (!isDisplaySlug(slug)) return json({ error: "Unknown screen" }, 404);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  if (!body || typeof body !== "object") return json({ error: "Invalid JSON" }, 400);
  const record = body as Record<string, unknown>;

  const patch: {
    mode?: string;
    theme?: string;
    override_mode?: string | null;
    override_payload?: { message: string } | null;
    show_studio_bookings?: boolean;
    show_open_sign?: boolean;
    open_sign_mode?: "auto" | "on" | "off";
    open_sign_until?: string | null;
    studio_info_lines?: string[];
    studio_checkout_lines?: string[];
  } = {};

  if ("mode" in record) {
    if (typeof record.mode !== "string" || !isSelectableDefaultMode(record.mode, slug)) {
      return json({ error: "That default mode is not available." }, 400);
    }
    patch.mode = record.mode;
  }

  if ("theme" in record) {
    if (typeof record.theme !== "string" || !isSelectableDisplayTheme(record.theme)) {
      return json({ error: "That theme is not available." }, 400);
    }
    patch.theme = record.theme;
  }

  if ("showStudioBookings" in record) {
    if (typeof record.showStudioBookings !== "boolean") {
      return json({ error: "Show studio bookings must be on or off." }, 400);
    }
    patch.show_studio_bookings = record.showStudioBookings;
  }

  if ("openSignMode" in record) {
    if (slug !== FRONT_WINDOW_SLUG) {
      return json({ error: "The Open sign is only for the front window." }, 400);
    }
    if (!isOpenSignMode(record.openSignMode)) {
      return json({ error: "Open sign must be Auto, On now, or Off." }, 400);
    }
    patch.open_sign_mode = record.openSignMode;
    patch.open_sign_until = record.openSignMode === "on" ? endOfShopDay(new Date()).toISOString() : null;
    patch.show_open_sign = record.openSignMode !== "off";
  }

  if ("studioInfoLines" in record) {
    if (!Array.isArray(record.studioInfoLines)) {
      return json({ error: "Studio info must be a list of lines." }, 400);
    }
    patch.studio_info_lines = sanitizeStudioLines(record.studioInfoLines);
  }

  if ("studioCheckoutLines" in record) {
    if (!Array.isArray(record.studioCheckoutLines)) {
      return json({ error: "Checkout notes must be a list of lines." }, 400);
    }
    patch.studio_checkout_lines = sanitizeStudioLines(record.studioCheckoutLines);
  }

  if (record.clearOverride === true) {
    patch.override_mode = null;
    patch.override_payload = null;
  } else if ("overrideMessage" in record) {
    const message = sanitizeCustomMessage(record.overrideMessage);
    if (!message) return json({ error: "Enter a message, or clear the override." }, 400);
    patch.override_mode = "custom_message";
    patch.override_payload = { message };
  }

  if (Object.keys(patch).length === 0) return json({ error: "Nothing to update." }, 400);

  try {
    const updated = await updateDisplay(slug, patch);
    if (!updated) return json({ error: "Unknown screen" }, 404);
    forgetDisplayPayload(slug);
    return json(toAdminDisplay(updated));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[PATCH /api/displays/:slug]", message);
    return json({ error: "Failed to update display" }, 500);
  }
}
