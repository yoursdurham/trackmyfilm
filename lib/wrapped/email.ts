import { escapeHtml } from "@/lib/marketing/render";
import { shortStockName, type WrappedStats } from "@/lib/wrapped/stats";
import { dropoffWord } from "@/lib/wrapped/slides";
import { BUTTER, INK, LILAC, PINK, SAGE, SHOP_NAME } from "@/lib/wrapped/theme";

const FONT = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

function card(label: string, value: string, note: string, bg: string): string {
  return `<td style="width:50%;padding:6px;vertical-align:top;">
    <div style="background:${bg};border:3px solid ${INK};border-radius:16px;padding:14px 14px 12px;box-shadow:4px 4px 0 ${INK};">
      <div style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;font-weight:700;color:${INK};">${escapeHtml(label)}</div>
      <div style="font-size:28px;line-height:1.05;font-weight:800;color:${INK};margin-top:6px;">${escapeHtml(value)}</div>
      <div style="font-size:12px;line-height:1.4;font-weight:700;color:${INK};margin-top:8px;">${escapeHtml(note)}</div>
    </div>
  </td>`;
}

export function wrappedEmailSubject(stats: WrappedStats): string {
  const name = stats.firstName.trim();
  return name ? `Your ${stats.year} in film is here, ${name}` : `Your ${stats.year} in film is here`;
}

export function renderWrappedEmailHtml(input: {
  stats: WrappedStats;
  yearUrl: string;
  storyUrl: string;
  postUrl: string;
  unsubscribeUrl: string;
  logoUrl?: string;
}): string {
  const { stats } = input;
  const name = stats.firstName.trim() || "there";
  const top = stats.topStock ? shortStockName(stats.topStock) : "your film";
  const filmsTried = stats.distinctStocks === 1
    ? "1 film"
    : `${stats.distinctStocks} films tried`;
  const topRolls = `${stats.topStockCount} ${stats.topStockCount === 1 ? "roll" : "rolls"}`;
  const colorNote = stats.color + stats.blackAndWhite === 0
    ? "process not recorded"
    : `${stats.color} color, ${stats.blackAndWhite} black & white`;
  const formatValue = stats.mm35 && stats.mm120
    ? `${stats.mm35} / ${stats.mm120}`
    : stats.mm35
      ? "35mm"
      : stats.mm120
        ? "120"
        : "—";
  const formatNote = stats.mm35 && stats.mm120
    ? `${Math.round((100 * stats.mm35) / (stats.mm35 + stats.mm120))}% of your rolls were 35mm`
    : stats.mm35
      ? "all 35mm"
      : stats.mm120
        ? "all 120"
        : "formats from this year";

  return `<!doctype html>
<html>
<body style="margin:0;padding:0;background:#F7F3EC;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F3EC;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${BUTTER};border:3px solid ${INK};border-radius:20px;overflow:hidden;font-family:${FONT};color:${INK};">
        <tr>
          <td style="background:${INK};padding:22px 24px 18px;">
            <img src="${escapeHtml(input.logoUrl || "https://trackmyfilm.com/yours-logo.png")}" alt="${escapeHtml(SHOP_NAME)}" width="160" style="display:block;width:160px;height:auto;">
          </td>
        </tr>
        <tr>
          <td style="background:${PINK};padding:24px 24px 24px;">
            <div style="font-size:32px;line-height:1.05;font-weight:800;">${escapeHtml(name)}'s ${stats.year}<br>in film</div>
            <div style="font-size:14px;font-weight:700;margin-top:10px;">Your year with Track My Film, all in one place.</div>
          </td>
        </tr>
        <tr>
          <td style="padding:22px 18px 8px;font-size:15px;line-height:1.55;font-weight:600;">
            Hi ${escapeHtml(name)},<br><br>
            Thanks for bringing your film to us this year. Here's a look back at your ${stats.year}.
          </td>
        </tr>
        <tr>
          <td style="padding:8px 12px 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
              <tr>
                ${card("Rolls dropped off", String(stats.rolls), `across ${stats.dropoffs} ${dropoffWord(stats.dropoffs)}`, BUTTER)}
                ${card("Top film", top, `${topRolls} · ${filmsTried}`, LILAC)}
              </tr>
              <tr>
                ${card("Color vs. black & white", `${stats.colorPercent}%`, colorNote, SAGE)}
                ${card("35mm vs. 120", formatValue, formatNote, BUTTER)}
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:10px 18px 0;">
            <div style="background:${INK};color:${BUTTER};border-radius:16px;padding:18px 18px 16px;">
              <div style="font-size:36px;font-weight:800;color:${SAGE};line-height:1;">${stats.miles}</div>
              <div style="font-size:14px;font-weight:700;margin-top:8px;line-height:1.45;">miles saved of driving to the lab in Raleigh. ${stats.dropoffs} ${dropoffWord(stats.dropoffs)} × 32 miles each. We drove your film there for you.</div>
            </div>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:22px 18px 8px;">
            <a href="${escapeHtml(input.yearUrl)}" style="display:inline-block;background:${LILAC};color:${INK};text-decoration:none;font-weight:800;font-size:16px;padding:12px 22px;border:3px solid ${INK};border-radius:999px;box-shadow:4px 4px 0 ${INK};">See your full year →</a>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:8px 18px 22px;font-size:13px;font-weight:700;line-height:1.5;">
            Want to share it? Download your story card:<br>
            <a href="${escapeHtml(input.storyUrl)}" style="color:${INK};">Story card (9:16)</a>
            &nbsp;·&nbsp;
            <a href="${escapeHtml(input.postUrl)}" style="color:${INK};">Post (4:5)</a>
          </td>
        </tr>
        <tr>
          <td style="background:${PINK};padding:16px 20px;font-size:12px;font-weight:700;line-height:1.5;">
            Thanks for a great year!<br>
            ${escapeHtml(SHOP_NAME)} Durham · Track My Film<br>
            You're getting this because you dropped off film with us in ${stats.year}.<br>
            <a href="${escapeHtml(input.unsubscribeUrl)}" style="color:${INK};">Unsubscribe</a>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export function renderWrappedEmailText(input: {
  stats: WrappedStats;
  yearUrl: string;
  unsubscribeUrl: string;
}): string {
  const { stats } = input;
  const name = stats.firstName.trim() || "there";
  return [
    `Hi ${name},`,
    "",
    `Thanks for bringing your film to us this year. Here's a look back at your ${stats.year}.`,
    "",
    `Rolls dropped off: ${stats.rolls} across ${stats.dropoffs} ${dropoffWord(stats.dropoffs)}`,
    stats.topStock ? `Top film: ${shortStockName(stats.topStock)} (${stats.topStockCount} ${stats.topStockCount === 1 ? "roll" : "rolls"})` : "",
    `Color: ${stats.colorPercent}%`,
    `Miles saved: ${stats.miles}`,
    "",
    `See your full year: ${input.yearUrl}`,
    "",
    `Unsubscribe: ${input.unsubscribeUrl}`,
    "",
    `${SHOP_NAME} Durham · Track My Film`,
  ].filter((line) => line !== "").join("\n");
}
