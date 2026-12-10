/** Approved subscriber codes email. Filled in at send time. */
export const SUBSCRIBER_CODES_EMAIL_HTML = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>Your subscriber codes from Yours,</title>
<!--
  Subject: Your subscriber codes from Yours,
  Preheader: 20% off developing, 40% off all printing, and a free set of 4x6” prints once a month.

  Template variables (Resend triple-brace):
    {{{FIRST_NAME|there}}}
    {{{RESEND_UNSUBSCRIBE_URL}}}

  Codes are hardcoded (same for every subscriber, confirmed in Squarespace Discounts):
    SUBFREEPRINTS  free 4x6” prints add-on (100% off, once per customer email)
    SUBDEV20       20% off film developing
    SUBPRINTS40    40% off prints

  Images:
    Logo uses the live Squarespace URL.
    Hero uses IMAGE_URL_HERE — replace with a hosted URL for graphic-email-header-1200.png before sending.
-->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700;800&display=swap" rel="stylesheet">
<!--[if mso]>
<noscript>
  <xml>
    <o:OfficeDocumentSettings>
      <o:PixelsPerInch>96</o:PixelsPerInch>
    </o:OfficeDocumentSettings>
  </xml>
</noscript>
<style>table, td, th, div, p, a, h1, h2, span { font-family: 'Courier New', Courier, monospace !important; }</style>
<![endif]-->
<style>
  :root { color-scheme: light; supported-color-schemes: light; }
  html, body { margin: 0 !important; padding: 0 !important; height: 100% !important; width: 100% !important; }
  body { background-color: #F3EFE6; }
  * { -ms-text-size-adjust: 100%; -webkit-text-size-adjust: 100%; }
  table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
  img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
  a { color: #141414; }
  @media only screen and (max-width: 620px) {
    .wrap { width: 100% !important; max-width: 100% !important; }
    .px { padding-left: 20px !important; padding-right: 20px !important; }
    .h1 { font-size: 26px !important; line-height: 1.2 !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:#F3EFE6;width:100%;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#F3EFE6;opacity:0;">20% off developing, 40% off all printing, and a free set of 4x6&rdquo; prints once a month.&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F3EFE6" style="background-color:#F3EFE6;margin:0;padding:0;width:100%;border-collapse:collapse;">
  <tr>
    <td align="center" style="padding:28px 10px;">
      <table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;border-collapse:collapse;">

        <!-- Logo -->
        <tr>
          <td align="center" style="padding:8px 20px 10px;">
            <a href="https://www.yoursdurham.com/" target="_blank" style="text-decoration:none;">
              <img src="https://images.squarespace-cdn.com/content/v1/54b70f6ee4b04c160a2198d8/ace5b5bb-dbac-46fa-8adb-2b6748f106b8/Logo.png?format=1500w" width="180" alt="Yours, Durham" style="display:block;width:180px;max-width:180px;height:auto;border:0;">
            </a>
          </td>
        </tr>

        <!-- Optional hero. Replace IMAGE_URL_HERE with a hosted URL for graphic-email-header-1200.png. -->
        <tr>
          <td align="center" style="padding:10px 0 6px;">
            <img src="IMAGE_URL_HERE" width="600" alt="Your subscriber codes: free 4x6” prints once a month, 20% off developing, and 40% off all printing." style="display:block;width:100%;max-width:600px;height:auto;border:0;">
          </td>
        </tr>

        <!-- Intro -->
        <tr>
          <td class="px" style="padding:22px 40px 8px;font-family:'JetBrains Mono',ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace;color:#141414;">
            <p style="margin:0 0 14px;font-size:16px;line-height:1.55;font-weight:400;color:#141414;">Hi {{{FIRST_NAME|there}}},</p>
            <p style="margin:0;font-size:16px;line-height:1.55;font-weight:400;color:#141414;">Thank you for being a film subscriber. Here are the codes for your perks &mdash; keep this note handy for checkout.</p>
          </td>
        </tr>

        <!-- Perk 1: free prints -->
        <tr>
          <td class="px" style="padding:22px 40px 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;border:2px solid #141414;">
              <tr>
                <td style="padding:20px 22px 12px;font-family:'JetBrains Mono',ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace;color:#141414;">
                  <p style="margin:0 0 8px;font-size:18px;line-height:1.25;font-weight:800;letter-spacing:-0.02em;color:#141414;">FREE 4x6&rdquo; PRINTS</p>
                  <p style="margin:0;font-size:15px;line-height:1.45;font-weight:400;color:#141414;">One free set of 4x6&rdquo; prints with your developing. Once a month.</p>
                </td>
              </tr>
              <tr>
                <td style="padding:0 22px 18px;font-family:'JetBrains Mono',ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace;color:#141414;">
                  <p style="margin:0 0 8px;font-size:11px;line-height:1.2;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#141414;">Code</p>
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                    <tr>
                      <td bgcolor="#141414" style="background-color:#141414;padding:10px 16px;font-family:'JetBrains Mono',ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace;font-size:18px;line-height:1.2;font-weight:800;letter-spacing:0.08em;color:#F3EFE6;">SUBFREEPRINTS</td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- Perk 2: developing -->
        <tr>
          <td class="px" style="padding:16px 40px 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;border:2px solid #141414;">
              <tr>
                <td style="padding:20px 22px 12px;font-family:'JetBrains Mono',ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace;color:#141414;">
                  <p style="margin:0 0 8px;font-size:18px;line-height:1.25;font-weight:800;letter-spacing:-0.02em;color:#141414;">20% OFF DEVELOPING</p>
                  <p style="margin:0;font-size:15px;line-height:1.45;font-weight:400;color:#141414;">Ongoing. Use on any order.</p>
                </td>
              </tr>
              <tr>
                <td style="padding:0 22px 18px;font-family:'JetBrains Mono',ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace;color:#141414;">
                  <p style="margin:0 0 8px;font-size:11px;line-height:1.2;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#141414;">Code</p>
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                    <tr>
                      <td bgcolor="#141414" style="background-color:#141414;padding:10px 16px;font-family:'JetBrains Mono',ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace;font-size:18px;line-height:1.2;font-weight:800;letter-spacing:0.08em;color:#F3EFE6;">SUBDEV20</td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- Perk 3: printing -->
        <tr>
          <td class="px" style="padding:16px 40px 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;border:2px solid #141414;">
              <tr>
                <td style="padding:20px 22px 12px;font-family:'JetBrains Mono',ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace;color:#141414;">
                  <p style="margin:0 0 8px;font-size:18px;line-height:1.25;font-weight:800;letter-spacing:-0.02em;color:#141414;">40% OFF ALL PRINTING</p>
                  <p style="margin:0;font-size:15px;line-height:1.45;font-weight:400;color:#141414;">Applies to all printing, any size. Ongoing. Use on any order.</p>
                </td>
              </tr>
              <tr>
                <td style="padding:0 22px 18px;font-family:'JetBrains Mono',ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace;color:#141414;">
                  <p style="margin:0 0 8px;font-size:11px;line-height:1.2;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#141414;">Code</p>
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                    <tr>
                      <td bgcolor="#141414" style="background-color:#141414;padding:10px 16px;font-family:'JetBrains Mono',ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace;font-size:18px;line-height:1.2;font-weight:800;letter-spacing:0.08em;color:#F3EFE6;">SUBPRINTS40</td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- How to use -->
        <tr>
          <td class="px" style="padding:28px 40px 8px;font-family:'JetBrains Mono',ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace;color:#141414;">
            <p style="margin:0 0 10px;font-size:16px;line-height:1.3;font-weight:800;letter-spacing:-0.02em;color:#141414;">How to use your codes</p>
            <p style="margin:0;font-size:16px;line-height:1.55;font-weight:400;color:#141414;">Add developing or prints to your order at <a href="https://www.yoursdurham.com/" target="_blank" style="color:#141414;text-decoration:underline;">yoursdurham.com</a>, then enter the matching code at checkout.</p>
          </td>
        </tr>

        <!-- CTA -->
        <tr>
          <td align="center" class="px" style="padding:24px 40px 12px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
              <tr>
                <td bgcolor="#141414" align="center" style="background-color:#141414;">
                  <a href="https://www.yoursdurham.com/develop" target="_blank" style="display:inline-block;padding:16px 28px;font-family:'JetBrains Mono',ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace;font-size:16px;line-height:1.2;font-weight:700;color:#F3EFE6;text-decoration:none;">Order developing</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- Sign-off -->
        <tr>
          <td class="px" style="padding:8px 40px 28px;font-family:'JetBrains Mono',ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace;font-size:16px;line-height:1.55;color:#141414;">
            Questions? Just reply to this email.
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td align="center" class="px" style="padding:8px 40px 0;font-family:'JetBrains Mono',ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace;font-size:13px;line-height:1.7;color:#141414;">
            Yours,<br>
            209 N. Gregson St.<br>
            Durham, NC 27701<br>
            <a href="https://www.yoursdurham.com/" target="_blank" style="color:#141414;text-decoration:underline;">yoursdurham.com</a>
          </td>
        </tr>
        <tr>
          <td align="center" class="px" style="padding:16px 40px 8px;font-family:'JetBrains Mono',ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace;font-size:12px;line-height:1.6;color:#141414;">
            You&rsquo;re receiving this because you have a film subscription with <span style="white-space:nowrap;">Yours, Durham.</span>
          </td>
        </tr>
        <tr>
          <td align="center" class="px" style="padding:0 40px 32px;font-family:'JetBrains Mono',ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace;font-size:12px;line-height:1.6;color:#141414;">
            <a href="{{{RESEND_UNSUBSCRIBE_URL}}}" target="_blank" style="color:#141414;text-decoration:underline;">Unsubscribe</a>
          </td>
        </tr>

      </table>
    </td>
  </tr>
</table>
</body>
</html>
`;
