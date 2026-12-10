import { SUBSCRIBER_CODES_EMAIL_HTML } from "@/lib/emails/subscriber-codes-template";
import {
  SUBSCRIBER_CODES_SUBJECT,
  SUBSCRIBER_CODES_TEMPLATE,
  subscriberFirstName,
} from "@/lib/subscriber-codes-email-label";

export const SUBSCRIBER_CODES_HEADER_URL = "https://trackmyfilm.com/email/subscriber-codes-header.png";

export const SUBSCRIBER_CODES_PREHEADER =
  "20% off developing, 40% off all printing, and a free set of 4x6” prints once a month.";

const FIRST_NAME_TOKEN = "{{{FIRST_NAME|there}}}";
const IMAGE_TOKEN = "IMAGE_URL_HERE";
const UNSUBSCRIBE_ROW =
  /<tr>\s*<td[^>]*>\s*<a\s+href="\{\{\{RESEND_UNSUBSCRIBE_URL\}\}\}"[^>]*>\s*Unsubscribe\s*<\/a>\s*<\/td>\s*<\/tr>/i;

export class SubscriberCodesEmailError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SubscriberCodesEmailError";
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Drops design notes. Leaves Outlook conditional comments in place. */
function stripNonConditionalComments(html: string): string {
  return html.replace(/<!--(?!\[if)[\s\S]*?-->/g, "");
}

export function assertNoSubscriberCodesPlaceholders(value: string): void {
  if (value.includes("{{{") || value.includes("}}}") || value.includes(IMAGE_TOKEN)) {
    throw new SubscriberCodesEmailError("Subscriber codes email still has an unfilled placeholder.");
  }
}

function subscriberCodesEmailText(firstName: string): string {
  return [
    `Hi ${firstName},`,
    "",
    "Thank you for being a film subscriber. Here are the codes for your perks — keep this note handy for checkout.",
    "",
    "FREE 4x6” PRINTS",
    "One free set of 4x6” prints with your developing. Once a month.",
    "Code: SUBFREEPRINTS",
    "",
    "20% OFF DEVELOPING",
    "Ongoing. Use on any order.",
    "Code: SUBDEV20",
    "",
    "40% OFF ALL PRINTING",
    "Applies to all printing, any size. Ongoing. Use on any order.",
    "Code: SUBPRINTS40",
    "",
    "How to use your codes",
    "Add developing or prints to your order at yoursdurham.com, then enter the matching code at checkout.",
    "https://www.yoursdurham.com/",
    "",
    "Order developing: https://www.yoursdurham.com/develop",
    "",
    "Questions? Just reply to this email.",
    "",
    "Yours,",
    "209 N. Gregson St.",
    "Durham, NC 27701",
    "https://www.yoursdurham.com/",
    "",
    "You're receiving this because you have a film subscription with Yours, Durham.",
  ].join("\n");
}

/**
 * Fills the approved HTML. Throws if a placeholder or the broadcast
 * unsubscribe link would still be in the message.
 */
export function buildSubscriberCodesEmail(template: string, firstName: string): { html: string; text: string } {
  const name = subscriberFirstName(firstName);
  let html = template.replace(UNSUBSCRIBE_ROW, "");
  html = stripNonConditionalComments(html);
  html = html.split(FIRST_NAME_TOKEN).join(escapeHtml(name));
  html = html.split(IMAGE_TOKEN).join(SUBSCRIBER_CODES_HEADER_URL);
  assertNoSubscriberCodesPlaceholders(html);
  if (/unsubscribe/i.test(html)) {
    throw new SubscriberCodesEmailError("Subscriber codes email still has an unsubscribe link.");
  }
  const text = subscriberCodesEmailText(name);
  assertNoSubscriberCodesPlaceholders(text);
  return { html, text };
}

export function renderSubscriberCodesEmail(input: { firstName: string }): {
  subject: string;
  html: string;
  text: string;
} {
  const built = buildSubscriberCodesEmail(SUBSCRIBER_CODES_EMAIL_HTML, input.firstName);
  return { subject: SUBSCRIBER_CODES_SUBJECT, ...built };
}

export type CodesEmailDelivery =
  | { ok: true; resendId: string }
  | { ok: false; error: string };

type FetchLike = typeof fetch;

async function readResendError(response: Response): Promise<string> {
  try {
    const body = await response.json() as { message?: string };
    return (body.message || `Resend returned ${response.status}`).slice(0, 500);
  } catch {
    return `Resend returned ${response.status}`;
  }
}

/**
 * Sends one transactional codes email through the same Resend account as the
 * other shop mail. Does not throw for a Resend rejection; the caller logs it.
 */
export async function deliverSubscriberCodesEmail(input: {
  to: string;
  html: string;
  text: string;
  idempotencyKey: string;
  fetchImpl?: FetchLike;
}): Promise<CodesEmailDelivery> {
  assertNoSubscriberCodesPlaceholders(input.html);
  assertNoSubscriberCodesPlaceholders(input.text);
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return { ok: false, error: "RESEND_API_KEY not configured" };

  const from = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";
  const replyTo = process.env.REPLY_TO_EMAIL || "hello@yoursdurham.com";
  const fetchImpl = input.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": input.idempotencyKey.slice(0, 256),
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        reply_to: replyTo,
        subject: SUBSCRIBER_CODES_SUBJECT,
        html: input.html,
        text: input.text,
        tags: [{ name: "template", value: SUBSCRIBER_CODES_TEMPLATE }],
      }),
    });
    if (!response.ok) return { ok: false, error: await readResendError(response) };
    const body = await response.json() as { id?: string };
    if (!body.id) return { ok: false, error: "Resend did not return an id." };
    return { ok: true, resendId: body.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : "The email service could not be reached.";
    return { ok: false, error: message.slice(0, 500) };
  }
}
