import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { SUBSCRIBER_CODES_EMAIL_HTML } from "@/lib/emails/subscriber-codes-template";
import {
  SUBSCRIBER_CODES_PREHEADER,
  SubscriberCodesEmailError,
  buildSubscriberCodesEmail,
  deliverSubscriberCodesEmail,
  renderSubscriberCodesEmail,
} from "@/lib/subscriber-codes-email";
import {
  SUBSCRIBER_CODES_SUBJECT,
  codesEmailSentLabel,
  formatCodesEmailSentOn,
  subscriberFirstName,
} from "@/lib/subscriber-codes-email-label";

const mockRequireAuth = vi.fn();
const mockGet = vi.fn();
const mockRecord = vi.fn();

vi.mock("@/lib/api-auth", () => ({
  requireAuth: () => mockRequireAuth(),
}));

vi.mock("@/lib/film-subscribers-db", () => ({
  getFilmSubscriber: (...args: unknown[]) => mockGet(...args),
  recordSubscriberEmail: (...args: unknown[]) => mockRecord(...args),
  SubscriberStorageError: class SubscriberStorageError extends Error {
    status: number;
    constructor(message: string, status = 500) {
      super(message);
      this.status = status;
    }
  },
}));

import { GET, POST } from "@/app/api/subscribers/[id]/codes-email/route";

const subscriber = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Alex Rivera",
  email: "Alex.Sample@example.com",
  codes_email_sent_at: null,
};

describe("subscriber codes email", () => {
  it("keeps the approved html as the template", () => {
    const file = readFileSync("lib/emails/subscriber-codes.html", "utf8");
    expect(SUBSCRIBER_CODES_EMAIL_HTML).toBe(file);
  });

  it("uses the first name, the order-email shell, and no leftover placeholders", () => {
    const message = renderSubscriberCodesEmail({ firstName: "Alex Rivera" });
    expect(message.subject).toBe("Your subscriber codes from Yours,");
    expect(message.html).toContain("Hi Alex,");
    expect(message.html).toContain("background-color:#FFF6D3");
    expect(message.html).toContain("https://resend-attachments.s3.amazonaws.com/2e2b8c4f-a332-479f-bf11-dffb26cc7d90");
    expect(message.html).toContain("background-color:#A1CC93");
    expect(message.html).toContain("Order developing");
    expect(message.html).toContain("https://www.yoursdurham.com/develop");
    expect(message.html).toContain("Order prints");
    expect(message.html).toContain("https://prints.yoursdurham.com");
    expect(message.html.match(/SUBFREEPRINTS/g)).toEqual(["SUBFREEPRINTS"]);
    expect(message.html.match(/SUBDEV20/g)).toEqual(["SUBDEV20"]);
    expect(message.html.match(/SUB40PRINTS/g)).toEqual(["SUB40PRINTS", "SUB40PRINTS"]);
    expect(message.html).not.toContain("SUBPRINTS40");
    expect(message.html).toContain("One free set of 4x6&rdquo; prints with your developing. Once a month.");
    expect(message.html).toContain("20% off developing. Ongoing. Use on any order.");
    expect(message.html).toContain("40% off prints with code SUB40PRINTS at");
    expect(message.html).toContain(">prints.yoursdurham.com</a>.");
    expect(message.html).toContain("How to use your codes");
    expect(message.html).toContain("Questions? Just reply to this email.");
    expect(message.html).toContain("You&rsquo;re receiving this because you have a film subscription with");
    expect(message.html).toContain("Yours, Durham.");
    expect(message.html).toContain("4x6&rdquo; prints once a month");
    expect(message.html).toContain(SUBSCRIBER_CODES_PREHEADER.replace("4x6”", "4x6&rdquo;"));
    expect(message.html).toContain("<!--[if mso]>");
    expect(message.html).not.toMatch(/subscriber-codes-header/i);
    expect(message.html).not.toMatch(/unsubscribe/i);
    expect(message.html).not.toContain("{{{");
    expect(message.html).not.toContain("}}}");
    expect(message.html).not.toContain("IMAGE_URL_HERE");
    expect(message.text).toContain("Hi Alex,");
    expect(message.text).toContain("SUB40PRINTS");
    expect(message.text).not.toContain("SUBPRINTS40");
    expect(message.text).toContain("40% off prints with code SUB40PRINTS at prints.yoursdurham.com.");
    expect(message.text).toContain("Order prints: https://prints.yoursdurham.com");
    expect(message.text).toContain("Add developing to your order at yoursdurham.com, then enter the matching code at checkout. Order prints at prints.yoursdurham.com.");
    expect(message.text).not.toMatch(/unsubscribe/i);
  });

  it("falls back to there and escapes a name that is not plain text", () => {
    expect(subscriberFirstName("")).toBe("there");
    expect(subscriberFirstName("   ")).toBe("there");
    expect(subscriberFirstName("{{{FIRST_NAME|there}}}")).toBe("there");
    expect(renderSubscriberCodesEmail({ firstName: "" }).html).toContain("Hi there,");

    const messy = renderSubscriberCodesEmail({ firstName: "Alex<script>" });
    expect(messy.html).toContain("Hi Alex&lt;script&gt;,");
    expect(messy.html).not.toContain("Alex<script>");
  });

  it("throws when a placeholder would survive", () => {
    expect(() => buildSubscriberCodesEmail("<p>{{{OTHER}}}</p>", "Alex")).toThrow(SubscriberCodesEmailError);
    expect(() => buildSubscriberCodesEmail("<p>IMAGE_URL_HERE</p><p>Hi {{{FIRST_NAME|there}}},</p>", "Alex")).toThrow(SubscriberCodesEmailError);
    expect(buildSubscriberCodesEmail("<p>Hi {{{FIRST_NAME|there}}},</p>", "Alex").html).toContain("Hi Alex,");
  });

  it("formats the send day in Eastern time", () => {
    expect(formatCodesEmailSentOn("2026-12-11T03:30:00.000Z")).toBe("Dec 10, 2026");
    expect(formatCodesEmailSentOn("2026-12-11T05:00:00.000Z")).toBe("Dec 11, 2026");
    expect(codesEmailSentLabel("2026-12-10T16:30:00.000Z")).toBe("Codes email sent Dec 10, 2026");
    expect(codesEmailSentLabel("not-a-date")).toBeNull();
  });

  it("refuses to call Resend when the message still has a placeholder", async () => {
    const fetchImpl = vi.fn();
    await expect(deliverSubscriberCodesEmail({
      to: "alex.sample@example.com",
      html: "<p>IMAGE_URL_HERE</p>",
      text: "Hi Alex,",
      idempotencyKey: "subscriber-codes/test",
      fetchImpl,
    })).rejects.toThrow(SubscriberCodesEmailError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("subscriber codes email route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAuth.mockResolvedValue({ id: "staff-1", email: "staff@example.com" });
    mockGet.mockResolvedValue(subscriber);
    mockRecord.mockResolvedValue({ id: "log-1", sent_at: "2026-12-10T16:30:00.000Z" });
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_FROM_EMAIL", "Yours, <no-reply@trackmyfilm.com>");
    vi.stubEnv("REPLY_TO_EMAIL", "hello@yoursdurham.com");
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("Resend was called unexpectedly");
    }));
  });

  it("requires a staff session before previewing or sending", async () => {
    mockRequireAuth.mockResolvedValue(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    const params = { params: Promise.resolve({ id: subscriber.id }) };

    const preview = await GET(new Request("http://localhost/api/subscribers/x/codes-email"), params);
    const sent = await POST(new Request("http://localhost/api/subscribers/x/codes-email", { method: "POST" }), params);

    expect(preview.status).toBe(401);
    expect(sent.status).toBe(401);
    expect(mockGet).not.toHaveBeenCalled();
    expect(mockRecord).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not call Resend for an address it cannot use", async () => {
    mockGet.mockResolvedValue({ ...subscriber, email: "not-an-email" });
    const sent = await POST(new Request("http://localhost/api/subscribers/x/codes-email", { method: "POST" }), {
      params: Promise.resolve({ id: subscriber.id }),
    });
    expect(sent.status).toBe(400);
    expect(mockRecord).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends through Resend and records the id", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ id: "re_email_123" }));
    vi.stubGlobal("fetch", fetchImpl);

    const sent = await POST(new Request("http://localhost/api/subscribers/x/codes-email", { method: "POST" }), {
      params: Promise.resolve({ id: subscriber.id }),
    });

    expect(sent.status).toBe(200);
    expect(await sent.json()).toEqual({ sent_at: "2026-12-10T16:30:00.000Z" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer re_test",
      "Idempotency-Key": expect.stringMatching(/^subscriber-codes\/11111111-/),
    });
    const body = JSON.parse(String(init.body)) as {
      from: string;
      to: string[];
      reply_to: string;
      subject: string;
      html: string;
      text: string;
    };
    expect(body.from).toBe("Yours, <no-reply@trackmyfilm.com>");
    expect(body.reply_to).toBe("hello@yoursdurham.com");
    expect(body.to).toEqual(["alex.sample@example.com"]);
    expect(body.subject).toBe(SUBSCRIBER_CODES_SUBJECT);
    expect(body.html).toContain("Hi Alex,");
    expect(body.html).not.toContain("{{{");
    expect(body.html).not.toContain("IMAGE_URL_HERE");
    expect(body.text).toContain("Hi Alex,");
    expect(mockRecord).toHaveBeenCalledWith(expect.objectContaining({
      subscriberId: subscriber.id,
      template: "subscriber_codes",
      toEmail: "alex.sample@example.com",
      resendId: "re_email_123",
      status: "sent",
      error: null,
    }));
  });

  it("logs a failed send and does not claim it was delivered", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ message: "domain is not verified" }, { status: 403 })));
    const sent = await POST(new Request("http://localhost/api/subscribers/x/codes-email", { method: "POST" }), {
      params: Promise.resolve({ id: subscriber.id }),
    });
    expect(sent.status).toBe(502);
    expect(await sent.json()).toEqual({ error: "The codes email could not be sent. Nothing was delivered." });
    expect(mockRecord).toHaveBeenCalledWith(expect.objectContaining({
      status: "failed",
      resendId: null,
      error: "domain is not verified",
    }));
  });
});
