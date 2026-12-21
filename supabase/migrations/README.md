# Database Migrations

Run these in order in: **Supabase Dashboard → SQL Editor → New Query**

| File | What it does | Required |
|---|---|---|
| `001_initial_schema.sql` | Creates tables, indexes, RLS | Yes — run first |
| `002_import_base44_data.sql` | Imports test data from Base44 exports | Optional — dev/reference only |
| `009_add_film_delay_email_sent_at.sql` | Adds `film_delay_email_sent_at` to film_orders | Yes |
| `010_customer_profile_fields.sql` | Adds customer profile/preference columns, email uniqueness, `updated_at` | Yes |
| `011_backfill_customer_orders.sql` | Backfills customers from unlinked orders by email | Yes — run after 010 |
| `012_partial_scan_deliveries.sql` | Partial Color/B&W scan links and timestamps on mixed orders | Yes — for partial scan workflow |
| `013_allow_110_film_type.sql` | Extends `film_type` CHECK constraints to include `110` | Run if 110 orders fail DB validation |
| `014_add_scan_notes.sql` | Adds optional `scan_notes` on `film_orders` for scans_sent emails | Yes — when using customer scan notes |
| `015_incoming_squarespace_drafts.sql` | Creates `incoming_squarespace_drafts` (Pending Intake queue) | Yes — before using Squarespace intake |
| `016_hard_delete_intake_rows.sql` | Deletes leftover dismissed and orphaned intake rows, and links accepted drafts to film orders with `ON DELETE CASCADE` | Yes — after 015. Deleting a film order still removes its accepted intake row |
| `017_displays.sql` | Creates `displays` (RLS on, no policies) and seeds `studio-vertical` | Yes — before using Displays or `/display/studio-vertical`. Safe to run again. |
| `018_film_menu.sql` | Creates `film_menus` (RLS on, no policies) and seeds the studio film menu | Yes — before using the Film menu screen. Safe to run again; it will not overwrite later edits. |
| `019_display_studio_bookings.sql` | Adds the studio-bookings switch and the guest info / checkout lines on `displays` (RLS stays on, no policies) | Yes — before using studio bookings on the screen. Safe to run again; it will not reset a switch or lines you have edited. |
| `020_add_order_hold_reason.sql` | Adds optional staff-only `hold_reason` on `film_orders` for the On Hold status | Yes — before relying on the On Hold reason. The status itself can be saved before this runs; the reason is skipped until the column exists. Safe to run again. |
| `021_keep_dismissed_squarespace_orders.sql` | Allows `incoming_squarespace_drafts.status = 'dismissed'` again so a dismissed Squarespace order is not imported a second time | Yes — before Dismiss can stick. Pending Intake, Check Squarespace, and Approve & Receive keep working before this runs; Dismiss returns an error until it does. Safe to run again. |
| `023_customer_account_rls.sql` | Lets a signed-in customer read only their own orders and contact fields. Staff notes and hold reasons stay unreadable. | Yes — before `/account` can show orders. Run it yourself in the SQL editor. Safe to run again. |
| `026_scans_only_ready_email.sql` | Adds `scans_only_ready_emailed_at` on `film_orders` so the Scans Only completion email is recorded once. Scans Only itself is the `scan_size` value `Scans Only` inside `roll_details`. | Yes — before Scans Only completion emails can store a timestamp. The app does not run this file. Safe to run again. |
| `030_rls_auth_initplan.sql` | Recreates the customer read policies so `auth.jwt()` runs once per query, and adds an expression index on `lower(trim(customers.email))`. | Yes — after 023, when the database advisor warns that those policies re-check auth on every row. Safe to run again. The app does not run this file. |
| `031_squarespace_pos_customer_link.sql` | Lets a Squarespace draft have a blank customer name, stores `customer_id` when the order email matches a customer, and stores `squarespace_channel` (`web` or `pos`). | Yes — before Check Squarespace can save POS orders or a blank name. Until it runs, Check Squarespace reports that this file still needs to be run. Safe to run again. The app does not run this file. |
| `033_marketing_email.sql` | Marketing subscriptions, segments, campaigns, automations, deliveries, and audit tables. Starters stay off. Does not email anyone. Skips `032`, which belongs to the unmerged rewards work. | Yes — before Marketing → Email can save anything. Run it yourself in the SQL editor. Safe to run again. The app does not run this file. |
| `034_public_order_track_rate_limits.sql` | Per-IP counters for public order tracking, about 10 lookups every 10 minutes. anon and authenticated cannot read the table. | Yes — so the cap is shared across servers. Until it runs, each server keeps its own cap. Safe to run again. The app does not run this file. |
| `035_add_order_date.sql` | Adds nullable `order_date` on `film_orders` for the Squarespace order day. Does not change `dropoff_date` and does not backfill existing rows. | Yes — before Approve & Receive can store the Squarespace order day. Until it runs, the drop-off is still saved and the order date is skipped. Safe to run again. The app does not run this file. |
| `036_film_subscribers.sql` | Creates `film_subscribers` and `subscriber_perk_uses` for the staff subscription page. RLS is on, forced, and denied for anon and authenticated. Service role only. | Yes — before Subscribers can save anyone. Until it runs, the page asks you to run this file. Safe to run again. The app does not run this file. |
| `037_subscriber_frequency_and_shipments.sql` | Adds billing `frequency` on `film_subscribers`, plus `subscriber_orders`, `subscriber_shipments`, and `subscriber_shipment_items`. RLS is on, forced, and denied for anon and authenticated. Service role only. A shipment can optionally point at an order; deleting the order keeps the shipment. | Yes — before frequency, orders, or film shipments can be saved. Run it after 036. Safe to run again. The app does not run this file. |
| `039_wrapped_sends.sql` | Records each live 2026 Wrapped email so a re-run never double-sends. RLS is on, forced, and denied for anon and authenticated. Service role only. | Yes — before the Wrapped send tool can record a live send. Safe to run again. The app does not run this file. |

## Notes

- Migration 002 only contains Justin's 6 test orders from development. Skip it if you want to start with a clean database.
- Real customer data comes from **Customers → Import from Sheet** once the app is live.
- If the schema ever needs to change, add a new file: `003_description.sql`
