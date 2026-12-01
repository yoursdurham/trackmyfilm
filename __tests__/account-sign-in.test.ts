import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const generateLink = vi.hoisted(() => vi.fn(async (): Promise<{
  data: { properties: { hashed_token: string; email_otp?: string } } | null;
  error: { message: string } | null;
}> => ({
  data: { properties: { hashed_token: "hashed-token", email_otp: "482913" } },
  error: null,
})));
const createUser = vi.hoisted(() => vi.fn(async () => ({
  data: { user: { id: "user-1" } },
  error: null as { message: string } | null,
})));
const signUp = vi.hoisted(() => vi.fn());
const customerLookup = vi.hoisted(() => ({ result: "known" as "known" | "missing" | "error" }));
const from = vi.hoisted(() => vi.fn());
const rpc = vi.hoisted(() => vi.fn());
const createClient = vi.hoisted(() => vi.fn(() => ({
  auth: { admin: { generateLink, createUser }, signUp },
  from,
  rpc,
})));
const fetchMock = vi.hoisted(() => vi.fn(async () => new Response(JSON.stringify({ id: "email_1" }), { status: 200 })));

vi.mock("@supabase/supabase-js", () => ({
  createClient,
}));

import { ACCOUNT_SIGN_IN_SUBJECT } from "../lib/account-sign-in-email";
import { ACCOUNT_EMAIL_UNKNOWN_MESSAGE } from "../lib/account-email-otp";
import { ACCOUNT_SIGN_IN_MESSAGE, POST, resetAccountSignInStateForTests } from "../app/api/account/sign-in/route";

function customerQuery(table: string) {
  let pattern = "";
  const chain = {
    select() { return chain; },
    ilike(_column: string, value: string) {
      pattern = value;
      return chain;
    },
    limit() {
      if (customerLookup.result === "error") {
        return Promise.resolve({ data: null, error: { message: "db down" } });
      }
      if (customerLookup.result === "missing" || table !== "customers") {
        return Promise.resolve({ data: [], error: null });
      }
      const email = pattern.replace(/\\([\\%_])/g, "$1");
      return Promise.resolve({ data: [{ email }], error: null });
    },
  };
  return chain;
}

const ORIGINAL_ENV = {
  STAFF_EMAILS: process.env.STAFF_EMAILS,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  CUSTOMER_ACCOUNTS_ENABLED: process.env.CUSTOMER_ACCOUNTS_ENABLED,
  CUSTOMER_ACCOUNT_TESTERS: process.env.CUSTOMER_ACCOUNT_TESTERS,
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
  REPLY_TO_EMAIL: process.env.REPLY_TO_EMAIL,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
};

function restoreEnv(name: keyof typeof ORIGINAL_ENV) {
  const value = ORIGINAL_ENV[name];
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

function restoreAccountEnv() {
  (Object.keys(ORIGINAL_ENV) as Array<keyof typeof ORIGINAL_ENV>).forEach(restoreEnv);
}

function request(email: unknown, ip = "203.0.113.10") {
  return new Request("http://localhost:3000/api/account/sign-in", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify({ email }),
  });
}

function sentEmail() {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("https://api.resend.com/emails");
  expect(init.method).toBe("POST");
  const headers = init.headers as Record<string, string>;
  expect(headers.Authorization).toBe("Bearer re_test");
  return JSON.parse(String(init.body)) as {
    from: string;
    to: string[];
    reply_to: string;
    subject: string;
    html: string;
    text: string;
    template?: unknown;
  };
}

describe("POST /api/account/sign-in", () => {
  beforeEach(() => {
    generateLink.mockClear();
    generateLink.mockResolvedValue({
      data: { properties: { hashed_token: "hashed-token", email_otp: "482913" } },
      error: null,
    });
    createUser.mockClear();
    createUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    signUp.mockClear();
    customerLookup.result = "known";
    from.mockReset();
    from.mockImplementation((table: string) => customerQuery(table));
    createClient.mockClear();
    rpc.mockReset();
    rpc.mockResolvedValue({
      data: null,
      error: { code: "PGRST202", message: "Could not find the function" },
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockClear();
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: "email_1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    resetAccountSignInStateForTests();
    process.env.STAFF_EMAILS = "owner@shop.test";
    process.env.CUSTOMER_ACCOUNTS_ENABLED = "true";
    delete process.env.CUSTOMER_ACCOUNT_TESTERS;
    delete process.env.NEXT_PUBLIC_APP_URL;
    process.env.RESEND_API_KEY = "re_test";
    process.env.RESEND_FROM_EMAIL = "Yours Durham <no-reply@trackmyfilm.com>";
    process.env.REPLY_TO_EMAIL = "hello@yoursdurham.com";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-test";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    restoreAccountEnv();
  });

  it("mails a magic link from the app and keeps the same response", async () => {
    const res = await POST(request("  Ada@Example.com "));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
    expect(createClient).toHaveBeenCalledWith(
      "https://example.supabase.co",
      "service-role-test",
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    expect(generateLink).toHaveBeenCalledWith({
      type: "magiclink",
      email: "ada@example.com",
      options: { redirectTo: "http://localhost:3000/auth/confirm?next=/account" },
    });
    const body = sentEmail();
    expect(body).toMatchObject({
      from: "Yours Durham <no-reply@trackmyfilm.com>",
      to: ["ada@example.com"],
      reply_to: "hello@yoursdurham.com",
      subject: ACCOUNT_SIGN_IN_SUBJECT,
    });
    expect(body.template).toBeUndefined();
    expect(body.html).toContain("Log in to your account");
    expect(body.html).toContain("Log in to your account →");
    expect(body.html).toContain("482913");
    expect(body.html.indexOf("Log in to your account →")).toBeLessThan(body.html.indexOf("482913"));
    expect(body.html).toContain("http://localhost:3000/auth/confirm?token_hash=hashed-token&amp;type=magiclink&amp;next=%2Faccount");
    expect(body.html).toContain("http://localhost:3000/logo.png");
    expect(body.html).not.toContain("WeTransfer");
    expect(body.html).not.toContain("access your scans");
    expect(body.text).toContain("Log in to your account: http://localhost:3000/auth/confirm?token_hash=hashed-token&type=magiclink&next=%2Faccount");
    expect(body.text).toContain("Or enter this code: 482913");
    expect(body.html).toContain("Or enter this code: <strong>482913</strong>");
    expect(from).toHaveBeenCalledWith("customers");
    expect(signUp).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });

  it("uses the same message when the link cannot be minted or Resend rejects it", async () => {
    const invalid = await POST(request("not-an-email"));
    expect(await invalid.json()).toEqual({ success: false, message: ACCOUNT_EMAIL_UNKNOWN_MESSAGE });
    expect(generateLink).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();

    generateLink.mockResolvedValueOnce({
      data: null,
      error: { message: "Signups not allowed for this instance" },
    });
    const refused = await POST(request("new@example.com", "203.0.113.11"));
    expect(refused.status).toBe(200);
    expect(await refused.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
    expect(fetchMock).not.toHaveBeenCalled();

    generateLink.mockResolvedValueOnce({
      data: { properties: { hashed_token: "" } },
      error: null,
    });
    const empty = await POST(request("empty@example.com", "203.0.113.15"));
    expect(await empty.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(new Response("nope", { status: 422 }));
    const rejected = await POST(request("ada@example.com", "203.0.113.16"));
    expect(rejected.status).toBe(200);
    expect(await rejected.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
  });

  it("does not mint a link when Resend or the service role is missing", async () => {
    delete process.env.RESEND_API_KEY;
    const res = await POST(request("ada@example.com", "203.0.113.17"));
    expect(await res.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
    expect(generateLink).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not send a link when STAFF_EMAILS is unset, and still answers the same way", async () => {
    delete process.env.STAFF_EMAILS;
    const res = await POST(request("ada@example.com", "203.0.113.12"));
    expect(await res.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
    expect(generateLink).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rate-limits by IP without a different response", async () => {
    const ip = "203.0.113.13";
    for (let i = 0; i < 3; i += 1) {
      const res = await POST(request(`person${i}@example.com`, ip));
      expect(await res.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
    }
    expect(generateLink).toHaveBeenCalledTimes(3);
    const limited = await POST(request("person4@example.com", ip));
    expect(limited.status).toBe(200);
    expect(await limited.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
    expect(generateLink).toHaveBeenCalledTimes(3);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("asks the shared limiter once for the IP and the normalized email", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const res = await POST(request("  Ada@Example.com ", "203.0.113.81"));
    expect(await res.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("consume_account_sign_in_rate_limit", {
      p_ip_bucket: "ip:203.0.113.81",
      p_email_bucket: "email:ada@example.com",
      p_window_seconds: 60,
      p_max: 3,
    });
    expect(generateLink).toHaveBeenCalledTimes(1);
    expect(from).toHaveBeenCalledWith("customers");
  });

  it("does not open an email bucket for an address that cannot receive mail", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const res = await POST(request("not-an-email", "203.0.113.82"));
    expect(await res.json()).toEqual({ success: false, message: ACCOUNT_EMAIL_UNKNOWN_MESSAGE });
    expect(rpc).toHaveBeenCalledWith("consume_account_sign_in_rate_limit", {
      p_ip_bucket: "ip:203.0.113.82",
      p_email_bucket: "",
      p_window_seconds: 60,
      p_max: 3,
    });
    expect(generateLink).not.toHaveBeenCalled();
  });

  it("keeps the same response when the shared rate limit refuses, and does not send", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const res = await POST(request("ada@example.com", "203.0.113.80"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
    expect(generateLink).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("stops mailing one address after three sends from different IPs", async () => {
    const counts = new Map<string, number>();
    rpc.mockImplementation(async (_name: string, args: {
      p_ip_bucket: string;
      p_email_bucket: string;
      p_max: number;
    }) => {
      const bump = (bucket: string) => {
        if (!bucket) return false;
        const next = (counts.get(bucket) ?? 0) + 1;
        counts.set(bucket, next);
        return next > args.p_max;
      };
      const limited = bump(args.p_ip_bucket) || bump(args.p_email_bucket);
      return { data: limited, error: null };
    });

    for (let i = 0; i < 3; i += 1) {
      const res = await POST(request("Ada@Example.com", `198.51.100.${i}`));
      expect(await res.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
    }
    expect(generateLink).toHaveBeenCalledTimes(3);

    const limited = await POST(request("ada@example.com", "198.51.100.20"));
    expect(limited.status).toBe(200);
    expect(await limited.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
    expect(generateLink).toHaveBeenCalledTimes(3);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("prefers NEXT_PUBLIC_APP_URL for the magic-link redirect", async () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://trackmyfilm.com/";
    await POST(request("ada@example.com", "203.0.113.14"));
    expect(generateLink).toHaveBeenCalledWith({
      type: "magiclink",
      email: "ada@example.com",
      options: { redirectTo: "https://trackmyfilm.com/auth/confirm?next=/account" },
    });
    const body = sentEmail();
    expect(body.html).toContain("https://trackmyfilm.com/auth/confirm?token_hash=hashed-token&amp;type=magiclink&amp;next=%2Faccount");
    expect(body.html).toContain("https://trackmyfilm.com/logo.png");
  });

  it("escapes a token that contains HTML in the mailed link", async () => {
    generateLink.mockResolvedValueOnce({
      data: { properties: { hashed_token: "a<b>&\"c" } },
      error: null,
    });
    await POST(request("ada@example.com", "203.0.113.18"));
    const body = sentEmail();
    expect(body.html).toContain("token_hash=a%3Cb%3E%26%22c");
    expect(body.html).not.toContain("a<b>");
    expect(body.text).toContain("token_hash=a%3Cb%3E%26%22c");
    expect(body.text).not.toContain("&amp;");
  });

  it("tells the visitor when the email is not in the shop and does not create an account", async () => {
    customerLookup.result = "missing";
    const res = await POST(request("missing@example.com", "203.0.113.40"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: false, message: ACCOUNT_EMAIL_UNKNOWN_MESSAGE });
    expect(generateLink).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
    expect(signUp).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("creates an auth user with the admin API when the customer has no login yet", async () => {
    generateLink
      .mockResolvedValueOnce({ data: null, error: { message: "User not found" } })
      .mockResolvedValueOnce({
        data: { properties: { hashed_token: "hashed-token", email_otp: "482913" } },
        error: null,
      });
    const res = await POST(request("ada@example.com", "203.0.113.41"));
    expect(await res.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
    expect(createUser).toHaveBeenCalledWith({ email: "ada@example.com", email_confirm: true });
    expect(generateLink).toHaveBeenCalledTimes(2);
    expect(signUp).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the magic link and omits a code that is not 6 digits", async () => {
    generateLink.mockResolvedValueOnce({
      data: { properties: { hashed_token: "hashed-token", email_otp: "12345678" } },
      error: null,
    });
    const res = await POST(request("ada@example.com", "203.0.113.19"));
    expect(await res.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
    const body = sentEmail();
    expect(body.html).toContain("token_hash=hashed-token");
    expect(body.html).not.toContain("12345678");
    expect(body.html).not.toContain("Or enter this code");
    expect(body.text).not.toContain("12345678");
  });
});

describe("POST /api/account/sign-in while accounts are hidden", () => {
  beforeEach(() => {
    generateLink.mockClear();
    generateLink.mockResolvedValue({
      data: { properties: { hashed_token: "hashed-token", email_otp: "482913" } },
      error: null,
    });
    rpc.mockReset();
    rpc.mockResolvedValue({
      data: null,
      error: { code: "PGRST202", message: "Could not find the function" },
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockClear();
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: "email_1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    resetAccountSignInStateForTests();
    process.env.STAFF_EMAILS = "owner@shop.test";
    process.env.CUSTOMER_ACCOUNT_TESTERS = "friend@example.com";
    delete process.env.CUSTOMER_ACCOUNTS_ENABLED;
    delete process.env.NEXT_PUBLIC_APP_URL;
    process.env.RESEND_API_KEY = "re_test";
    process.env.RESEND_FROM_EMAIL = "Yours Durham <no-reply@trackmyfilm.com>";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-test";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    restoreAccountEnv();
  });

  it("answers the same way and sends no mail for an email that is not a tester or staff", async () => {
    const res = await POST(request("ada@example.com", "203.0.113.20"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
    expect(generateLink).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends a link when the address is listed in STAFF_EMAILS", async () => {
    const res = await POST(request(" Owner@Shop.test ", "203.0.113.21"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
    expect(generateLink).toHaveBeenCalledWith({
      type: "magiclink",
      email: "owner@shop.test",
      options: { redirectTo: "http://localhost:3000/auth/confirm?next=/account" },
    });
    expect(sentEmail().to).toEqual(["owner@shop.test"]);
  });

  it("sends a link for a tester address, ignoring case", async () => {
    const res = await POST(request(" Friend@Example.com ", "203.0.113.22"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
    expect(generateLink).toHaveBeenCalledWith({
      type: "magiclink",
      email: "friend@example.com",
      options: { redirectTo: "http://localhost:3000/auth/confirm?next=/account" },
    });
    expect(sentEmail().subject).toBe(ACCOUNT_SIGN_IN_SUBJECT);
  });

  it("still sends a tester link when STAFF_EMAILS is unset, and stays quiet for everyone else", async () => {
    delete process.env.STAFF_EMAILS;
    const stranger = await POST(request("ada@example.com", "203.0.113.23"));
    expect(stranger.status).toBe(200);
    expect(await stranger.json()).toEqual({ success: true, message: ACCOUNT_SIGN_IN_MESSAGE });
    expect(generateLink).not.toHaveBeenCalled();

    const tester = await POST(request("friend@example.com", "203.0.113.24"));
    expect(tester.status).toBe(200);
    expect(generateLink).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
