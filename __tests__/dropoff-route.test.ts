import { describe, it, expect, vi, beforeEach } from "vitest";

const mockCreateOrder = vi.fn();
const mockGetOrderByNumber = vi.fn();
const mockGetCustomerByEmailOrName = vi.fn();
const mockCreateCustomer = vi.fn();
const mockUpdateCustomer = vi.fn();
const mockSendOrderEmail = vi.fn();

vi.mock("@/lib/api-auth", () => ({
  requireAuth: vi.fn(async () => ({ id: "user-1", email: "staff@example.com" })),
}));

vi.mock("@/lib/db", () => ({
  getCustomerByEmailOrName: (...args: unknown[]) => mockGetCustomerByEmailOrName(...args),
  createCustomer: (...args: unknown[]) => mockCreateCustomer(...args),
  updateCustomer: (...args: unknown[]) => mockUpdateCustomer(...args),
  createOrder: (...args: unknown[]) => mockCreateOrder(...args),
  getOrderByNumber: (...args: unknown[]) => mockGetOrderByNumber(...args),
}));

vi.mock("@/lib/email-service", () => ({
  sendOrderEmail: (...args: unknown[]) => mockSendOrderEmail(...args),
}));

import { POST } from "@/app/api/dropoff/route";
import { orderNumbersMatch } from "../lib/validation";

const basePayload = {
  customer_name: "Jane Doe",
  customer_email: "jane@example.com",
  order_number: "JE9999",
  dropoff_date: "2026-09-29",
  roll_count: 2,
  film_type: "110",
  film_process: "Color",
  roll_details: [
    { film_type: "110", film_process: "Color", scan_size: "Standard" },
    { film_type: "110", film_process: "Color", scan_size: "Standard" },
  ],
  send_email: false,
};

describe("POST /api/dropoff — 110 film", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetOrderByNumber.mockResolvedValue(null);
    mockGetCustomerByEmailOrName.mockResolvedValue({
      id: "cust-1",
      first_name: "Jane",
      total_rolls: 0,
      total_dropoffs: 0,
    });
    mockCreateCustomer.mockResolvedValue({
      id: "cust-new",
      first_name: "Jane",
      total_rolls: 0,
      total_dropoffs: 0,
    });
    mockCreateOrder.mockImplementation(async (data: Record<string, unknown>) => ({
      id: "order-1",
      ...data,
    }));
    mockUpdateCustomer.mockResolvedValue({});
  });

  it("accepts a 2-roll order with string film_type 110 on order and roll_details", async () => {
    const req = new Request("http://localhost/api/dropoff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(basePayload),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.success).toBe(true);

    expect(mockCreateOrder).toHaveBeenCalledTimes(1);
    const orderArg = mockCreateOrder.mock.calls[0][0];
    expect(orderArg.film_type).toBe("110");
    expect(typeof orderArg.film_type).toBe("string");
    expect(orderArg.roll_details).toHaveLength(2);
    expect(orderArg.roll_details[0].film_type).toBe("110");
    expect(orderArg.roll_details[1].film_type).toBe("110");
    expect(orderArg).not.toHaveProperty("order_date");
  });

  it("leaves order_date empty on a hand-entered drop-off", async () => {
    const req = new Request("http://localhost/api/dropoff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...basePayload, order_date: "2026-01-02" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    expect(mockCreateOrder.mock.calls[0][0]).not.toHaveProperty("order_date");
  });

  it("does not store a film stock on a disposable camera", async () => {
    const req = new Request("http://localhost/api/dropoff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...basePayload,
        order_number: "DISP-1",
        roll_count: 1,
        film_type: "Disposable Camera",
        film_stock: "unknown",
        roll_details: [{
          film_type: "Disposable Camera",
          film_process: "Color",
          scan_size: "Standard",
          film_stock: "Kodak Gold 200",
          film_stock_confidence: 80,
        }],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    const orderArg = mockCreateOrder.mock.calls[0][0];
    expect(orderArg.film_type).toBe("Disposable Camera");
    expect(orderArg.film_stock).toBeUndefined();
    expect(orderArg.roll_details[0].film_stock).toBeUndefined();
    expect(orderArg.roll_details[0].film_stock_confidence).toBeUndefined();
  });

  it("coerces numeric 110 to string film_type", async () => {
    const req = new Request("http://localhost/api/dropoff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...basePayload,
        film_type: 110,
        roll_details: [
          { film_type: 110, film_process: "Color", scan_size: "Standard" },
          { film_type: "110", film_process: "Color", scan_size: "Standard" },
        ],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    const orderArg = mockCreateOrder.mock.calls[0][0];
    expect(orderArg.film_type).toBe("110");
    expect(orderArg.roll_details[0].film_type).toBe("110");
  });

  it("creates a new customer with core fields only (no migration-010 columns)", async () => {
    mockGetCustomerByEmailOrName.mockResolvedValue(null);

    const req = new Request("http://localhost/api/dropoff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...basePayload,
        customer_email: "new.person@example.com",
        order_number: "JE-NEW-001",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);

    expect(mockCreateCustomer).toHaveBeenCalledTimes(1);
    const createArg = mockCreateCustomer.mock.calls[0][0];
    expect(createArg).toMatchObject({
      first_name: "Jane",
      email: "new.person@example.com",
      normalized_name: "jane doe",
      total_rolls: 0,
      total_dropoffs: 0,
    });
    expect(createArg).not.toHaveProperty("user_id");
    expect(createArg).not.toHaveProperty("default_film_type");
    expect(createArg).not.toHaveProperty("default_film_process");
    expect(createArg).not.toHaveProperty("default_scan_size");

    const body = await res.json();
    expect(body.customer.isNew).toBe(true);
    expect(mockCreateOrder).toHaveBeenCalledTimes(1);
  });

  it("creates new customer with 2 rolls of 110 film", async () => {
    mockGetCustomerByEmailOrName.mockResolvedValue(null);

    const req = new Request("http://localhost/api/dropoff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...basePayload,
        customer_email: "new110@example.com",
        order_number: "JE-NEW-110",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    expect(mockCreateCustomer).toHaveBeenCalledTimes(1);
    const orderArg = mockCreateOrder.mock.calls[0][0];
    expect(orderArg.film_type).toBe("110");
    expect(orderArg.roll_count).toBe(2);
  });

  it("rejects 01034 when 1034 already exists, and the other way around", async () => {
    mockGetOrderByNumber.mockImplementation(async (orderNumber: string) => (
      orderNumbersMatch(String(orderNumber), "1034")
        ? { id: "existing", order_number: "1034" }
        : null
    ));

    for (const orderNumber of ["01034", "1034", "001034"]) {
      const res = await POST(new Request("http://localhost/api/dropoff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...basePayload, order_number: orderNumber }),
      }));
      expect(res.status).toBe(409);
      const body = await res.json();
      expect(body.error).toMatch(/already exists/);
    }
    expect(mockCreateOrder).not.toHaveBeenCalled();
    expect(mockGetOrderByNumber).toHaveBeenCalledWith("01034");
    expect(mockGetOrderByNumber).toHaveBeenCalledWith("1034");
  });

  it("stores a new Squarespace number with its leading zero", async () => {
    mockGetOrderByNumber.mockResolvedValue(null);
    const res = await POST(new Request("http://localhost/api/dropoff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...basePayload, order_number: " 01034 " }),
    }));
    expect(res.status).toBe(201);
    expect(mockCreateOrder.mock.calls[0][0].order_number).toBe("01034");
  });

  it("rejects invalid film_type in roll_details", async () => {
    const req = new Request("http://localhost/api/dropoff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...basePayload,
        roll_details: [
          { film_type: "70mm", film_process: "Color", scan_size: "Standard" },
        ],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/roll_details\[0\]\.film_type/);
    expect(mockCreateOrder).not.toHaveBeenCalled();
  });
});
