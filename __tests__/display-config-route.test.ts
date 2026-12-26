import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockGetDisplayBySlug = vi.fn();
const mockTouch = vi.fn();

vi.mock("next/cache", () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown) => (...args: unknown[]) => fn(...args),
  revalidateTag: () => {},
}));

vi.mock("@/lib/db", () => ({
  getDisplayBySlug: (...args: unknown[]) => mockGetDisplayBySlug(...args),
  touchDisplayHeartbeat: (...args: unknown[]) => mockTouch(...args),
  getFilmMenuUpdatedAt: () => Promise.resolve("2026-10-01T15:00:00.000Z"),
}));

vi.mock("@/lib/film-metrics-cache", () => ({
  getCachedFilmMetrics: () => {
    throw new Error("config must not load film stats");
  },
}));

vi.mock("@/lib/film-menu-cache", () => ({
  getCachedFilmMenu: () => {
    throw new Error("config must not load the film menu");
  },
}));

const mockAgenda = vi.fn();

vi.mock("@/lib/studio-calendar-cache", () => ({
  getCachedStudioAgenda: (...args: unknown[]) => mockAgenda(...args),
}));

import { GET } from "@/app/api/displays/[slug]/config/route";
import { displayBuildId } from "@/lib/display";

const row = {
  id: "display-1",
  slug: "front-window",
  name: "Front Window",
  location: "Window",
  orientation: "landscape",
  resolution: "1920x1080",
  mode: "film_menu",
  playlist_id: null,
  theme: "yours-dark",
  is_enabled: true,
  last_seen: "2026-10-08T18:00:00.000Z",
  last_client: null,
  override_mode: null,
  override_payload: null,
  show_open_sign: true,
  open_sign_mode: "auto",
  open_sign_until: null,
  show_studio_bookings: false,
  customer_email: "secret@example.com",
};

function get(slug = "front-window", query = "") {
  return GET(new Request(`http://localhost/api/displays/${slug}/config${query}`), {
    params: Promise.resolve({ slug }),
  });
}

describe("GET /api/displays/:slug/config", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetDisplayBySlug.mockResolvedValue(row);
    mockTouch.mockResolvedValue(true);
    mockAgenda.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns the row settings and does not write last_seen", async () => {
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body).toMatchObject({
      mode: "film_menu",
      theme: "yours-dark",
      isEnabled: true,
      overrideMode: null,
      openSignMode: "auto",
      showOpenSign: true,
      showStudioBookings: false,
      buildId: displayBuildId(),
      menuRevision: "2026-10-01T15:00:00.000Z",
    });
    expect(JSON.stringify(body)).not.toMatch(/secret@|customer_email/);
    expect(body).not.toHaveProperty("last_seen");
    expect(body).not.toHaveProperty("studioInfoLines");
    expect(body).not.toHaveProperty("studioCheckoutLines");
    expect(mockAgenda).not.toHaveBeenCalled();
    expect(mockTouch).not.toHaveBeenCalled();
    expect(mockGetDisplayBySlug).toHaveBeenCalledTimes(1);
  });

  it("does not check in a staff preview", async () => {
    const response = await get("front-window", "?preview=1");
    expect(response.status).toBe(200);
    expect(mockTouch).not.toHaveBeenCalled();
  });

  it("keeps the Open sign off every screen except the front window", async () => {
    mockGetDisplayBySlug.mockResolvedValue({
      ...row,
      slug: "studio-vertical",
      open_sign_mode: "on",
      show_open_sign: true,
      open_sign_until: "2026-10-09T04:00:00.000Z",
    });
    const response = await get("studio-vertical");
    const body = await response.json();
    expect(body.openSignMode).toBe("off");
    expect(body.showOpenSign).toBe(false);
    expect(body.openSignUntil).toBeNull();
  });

  it("does not load a Peerspace booking or studio lines onto the front window", async () => {
    mockGetDisplayBySlug.mockResolvedValue({
      ...row,
      mode: "film_stats",
      show_studio_bookings: true,
      studio_info_lines: ["Wi-Fi: ExampleNet, password example123"],
      studio_checkout_lines: ["Press the lock on the door on your way out."],
    });
    mockAgenda.mockResolvedValue({
      bookings: [],
      input: {
        welcome: {
          firstName: "Jaylen",
          sessionType: "Studio Rental",
          start: "10:00 AM",
          end: "12:00 PM",
        },
      },
      status: { configured: true, connected: true, bookingsLeftToday: 1, nextBookingStart: "10:00 AM" },
    });
    const body = await (await get()).json();
    expect(body.mode).toBe("film_stats");
    expect(body.showStudioBookings).toBe(false);
    expect(body).not.toHaveProperty("studioInfoLines");
    expect(body).not.toHaveProperty("studioCheckoutLines");
    expect(JSON.stringify(body)).not.toMatch(/Jaylen|example123|lock|Wi-Fi/i);
    expect(mockAgenda).not.toHaveBeenCalled();
  });

  it("leaves studio lines off a front-window film stats screen", async () => {
    mockGetDisplayBySlug.mockResolvedValue({
      ...row,
      mode: "film_stats",
      studio_info_lines: ["Wi-Fi: ExampleNet, password example123"],
      studio_checkout_lines: ["Press the lock on the door on your way out."],
    });
    const body = await (await get()).json();
    expect(body.mode).toBe("film_stats");
    expect(body).not.toHaveProperty("studioInfoLines");
    expect(body).not.toHaveProperty("studioCheckoutLines");
    expect(JSON.stringify(body)).not.toContain("example123");
    expect(JSON.stringify(body)).not.toContain("lock");
  });

  it("keeps guest lines on the studio welcome screen and drops checkout lines", async () => {
    mockGetDisplayBySlug.mockResolvedValue({
      ...row,
      slug: "studio-vertical",
      mode: "film_stats",
      show_studio_bookings: true,
      studio_info_lines: ["Wi-Fi: ExampleNet, password example123"],
      studio_checkout_lines: ["Press the lock on the door on your way out."],
    });
    mockAgenda.mockResolvedValue({
      bookings: [],
      input: {
        welcome: {
          firstName: "Faith",
          sessionType: "1 Hour Session",
          start: "2:00 PM",
          end: "3:00 PM",
        },
      },
      status: { configured: true, connected: true, bookingsLeftToday: 1, nextBookingStart: "2:00 PM" },
    });
    const body = await (await get("studio-vertical")).json();
    expect(body.mode).toBe("film_stats");
    expect(body.studioInfoLines).toEqual(["Wi-Fi: ExampleNet, password example123"]);
    expect(body).not.toHaveProperty("studioCheckoutLines");
    expect(mockAgenda).toHaveBeenCalled();
  });

  it("does not look up a malformed slug", async () => {
    const response = await get("../film_orders");
    expect(response.status).toBe(404);
    expect(mockGetDisplayBySlug).not.toHaveBeenCalled();
    expect(mockTouch).not.toHaveBeenCalled();
  });
});
