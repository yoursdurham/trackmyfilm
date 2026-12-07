import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const mockRequireAuth = vi.fn();
const mockList = vi.fn();
const mockCreate = vi.fn();
const mockLog = vi.fn();
const mockDelete = vi.fn();
const mockCreateOrder = vi.fn();
const mockCreateShipment = vi.fn();

vi.mock("@/lib/api-auth", () => ({
  requireAuth: () => mockRequireAuth(),
}));

vi.mock("@/lib/film-subscribers-db", () => ({
  listFilmSubscribers: () => mockList(),
  createFilmSubscriber: (...args: unknown[]) => mockCreate(...args),
  logSubscriberPerk: (...args: unknown[]) => mockLog(...args),
  deleteSubscriberPerk: (...args: unknown[]) => mockDelete(...args),
  createSubscriberOrder: (...args: unknown[]) => mockCreateOrder(...args),
  createSubscriberShipment: (...args: unknown[]) => mockCreateShipment(...args),
  SubscriberStorageError: class SubscriberStorageError extends Error {
    status: number;
    constructor(message: string, status = 500) {
      super(message);
      this.status = status;
    }
  },
}));

import { GET, POST } from "@/app/api/subscribers/route";
import { POST as logPerk } from "@/app/api/subscribers/[id]/perks/route";
import { DELETE } from "@/app/api/subscribers/[id]/perks/[perkId]/route";
import { POST as createOrder } from "@/app/api/subscribers/[id]/orders/route";
import { POST as createShipment } from "@/app/api/subscribers/[id]/shipments/route";

describe("subscriber routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAuth.mockResolvedValue({ id: "staff-1", email: "staff@example.com" });
  });

  it("requires a staff session before listing or saving", async () => {
    mockRequireAuth.mockResolvedValue(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));

    const listed = await GET();
    const created = await POST(new Request("http://localhost/api/subscribers", {
      method: "POST",
      body: JSON.stringify({ name: "Jordan Lee", email: "jordan@example.com", plan: "35mm", start_date: "2026-03-04" }),
    }));

    expect(listed.status).toBe(401);
    expect(created.status).toBe(401);
    expect(mockList).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("rejects a subscriber without a plan before writing", async () => {
    const res = await POST(new Request("http://localhost/api/subscribers", {
      method: "POST",
      body: JSON.stringify({ name: "Jordan Lee", email: "jordan@example.com", start_date: "2026-03-04" }),
    }));
    expect(res.status).toBe(400);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("requires a staff session before logging or removing a perk", async () => {
    mockRequireAuth.mockResolvedValue(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    const params = Promise.resolve({ id: "sub-1", perkId: "perk-1" });

    const logged = await logPerk(new Request("http://localhost/api/subscribers/sub-1/perks", {
      method: "POST",
      body: JSON.stringify({ perk_code: "SUBFREEPRINTS", used_on: "2026-12-02" }),
    }), { params: Promise.resolve({ id: "sub-1" }) });
    const removed = await DELETE(new Request("http://localhost/api/subscribers/sub-1/perks/perk-1", {
      method: "DELETE",
    }), { params });

    expect(logged.status).toBe(401);
    expect(removed.status).toBe(401);
    expect(mockLog).not.toHaveBeenCalled();
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it("requires a staff session and a real order before writing one", async () => {
    mockRequireAuth.mockResolvedValue(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    const denied = await createOrder(new Request("http://localhost/api/subscribers/sub-1/orders", {
      method: "POST",
      body: JSON.stringify({ placed_on: "2026-12-01", amount: "36" }),
    }), { params: Promise.resolve({ id: "sub-1" }) });
    expect(denied.status).toBe(401);
    expect(mockCreateOrder).not.toHaveBeenCalled();

    mockRequireAuth.mockResolvedValue({ id: "staff-1", email: "staff@example.com" });
    const invalid = await createOrder(new Request("http://localhost/api/subscribers/sub-1/orders", {
      method: "POST",
      body: JSON.stringify({ placed_on: "2026-02-31", amount: "36" }),
    }), { params: Promise.resolve({ id: "sub-1" }) });
    expect(invalid.status).toBe(400);
    expect(mockCreateOrder).not.toHaveBeenCalled();
  });

  it("rejects a shipment with no film before writing", async () => {
    const res = await createShipment(new Request("http://localhost/api/subscribers/sub-1/shipments", {
      method: "POST",
      body: JSON.stringify({
        shipped_on: "2026-12-03",
        items: [{ film_name: "", quantity: 1 }],
      }),
    }), { params: Promise.resolve({ id: "sub-1" }) });
    expect(res.status).toBe(400);
    expect(mockCreateShipment).not.toHaveBeenCalled();
  });
});
