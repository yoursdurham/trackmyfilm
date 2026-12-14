# Resend order emails

Paste the HTML into a new template in the Resend dashboard, then publish it. The app sends the template id from the environment variable. It does not upload this file.

| File | Template name | Env | Suggested subject |
| --- | --- | --- | --- |
| `scans-only-ready.html` | `scans_only_ready` | `RESEND_TEMPLATE_SCANS_ONLY_READY` | Your scans are ready |
| `film-drop-received-account-block.html` | `film_drop_received` | `RESEND_TEMPLATE_FILM_DROP_RECEIVED` | Your film has been received! |

`scans_only_ready` is the Scans Only version of the process-only completion email. It is sent when a Scans Only order is marked Scans Sent, and when that customer asks for the download link again. It includes `{{wetransfer_link}}` and does not include an account link.

Run `supabase/migrations/026_scans_only_ready_email.sql` before relying on the send timestamp.

## Add the account block to `film_drop_received`

`film-drop-received-account-block.html` is a fragment, not a whole email. The app does not publish it. Paste it into the existing template in the Resend dashboard.

1. Deploy the app change that sends `account_url` (or publish the variable first; see the fallback below). Run `supabase/migrations/031_account_sign_in_rate_limits.sql` so the sign-in cap is shared across servers.
2. Open Resend → Templates → `film_drop_received`. Editing the published template creates a draft. The live email keeps sending until you publish.
3. Add a string variable named `account_url`. Set the fallback to `https://trackmyfilm.com/account/login` so a send without the variable still opens sign-in.
4. In the HTML, after the Track / F.A.Q. / Shop button row and before the cream "Yours, Durham" box, paste the `<tr>` from `film-drop-received-account-block.html`. The button uses `{{{account_url}}}`, the same triple-brace syntax as `{{{tracking_url}}}`.
5. In the plain-text body, after the Shop line and before "Yours, Durham", paste:

```
YOUR FILM, ALL TOGETHER
Keep track of every roll
Log in to your account at Yours, to see all your orders and the film stocks you've shot in one place.
Log in to your account: {{{account_url}}}
```

6. Publish the template. Drafts do not send. Send yourself a drop-off email and confirm the button opens `https://trackmyfilm.com/account/login?email=` with the customer address filled in, and that the page does not send a sign-in email until the button on that page is pressed.

## Days since the last drop

The app sends the third footer cell. Published templates still print `{{{days_since_first_drop}}}` next to the words "days since your first drop". Resend has no `if`, so the label has to be a variable too. Do not publish these edits from a script. Deploy the app first, then edit each template in the dashboard. Editing a published template creates a draft. The live email keeps the old cell until you publish.

These six templates share the same footer. `scans_only_ready` (alias `scans-only-ready`) has no stats box, so leave it alone.

| Template name | Alias |
| --- | --- |
| `film_drop_received` | `film_drop_received` |
| `film_at_lab` | `film_at_lab` |
| `scans_sent` | `scans_sent` |
| `process_only_finished` | `process_only_finished` |
| `film_delay` | `film_delay` |
| `partial_scans_sent` | `partial_scans_sent` |

On each of those six:

1. Add two string variables, both with an empty fallback: `days_since_last_drop` and `days_since_last_drop_label`. Leave `days_since_first_drop` in the variable list. The app still sends it, so a draft that still mentions it will not go blank.
2. In the HTML, the third cell is the last 33% column. Replace only the two text nodes. Leave the `td` and `div` styles as they are.

Replace:

```html
<div style="font-size:26px;font-weight:800;line-height:1.2;">{{{days_since_first_drop}}}</div><div style="font-size:12px;line-height:1.4;padding-top:6px;">days since your first drop</div>
```

with:

```html
<div style="font-size:26px;font-weight:800;line-height:1.2;">{{{days_since_last_drop}}}</div><div style="font-size:12px;line-height:1.4;padding-top:6px;">{{{days_since_last_drop_label}}}</div>
```

3. In the plain-text body, replace:

```
Days since your first drop: {{{days_since_first_drop}}}
```

with:

```
{{{days_since_last_drop}}} {{{days_since_last_drop_label}}}
```

That line reads "21 days since your last drop", "1 day since your last drop", or "first drop with us!".

4. Publish the template. The title "Your film so far", the other two cells, and "Thanks for shooting with us!" stay as they are.

The big line is the number of calendar days between this order's drop-off date and the customer's most recent earlier drop. One day uses the label "day since your last drop". No earlier drop sends `first` and `drop with us!`, which keeps the third column instead of a hole or a 0.

## Status notice on `film_drop_received`

The copy and the expiry live in `lib/film-drop-status-notice.ts`. The template only has empty slots, filled when the app sends the email.

Add two string variables, both with an empty fallback: `status_notice_html` and `status_notice_text`. In the HTML, put `{{{status_notice_html}}}` on its own row directly under "Hey {{{first_name}}}! We've got your film." In the plain-text body, put `{{{status_notice_text}}}` on the blank line before `Received:`. An empty value adds no notice. Do not paste the notice copy into the template.
