import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import NewDropoffForm from "@/components/NewDropoffForm";
import { todayDateOnly } from "@/lib/dropoff-date";
import type { IncomingSquarespaceDraft } from "@/lib/types";

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogHeader: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
}));

function draft(dropoffDate: string | null): IncomingSquarespaceDraft {
  return {
    id: "draft-1",
    squarespace_order_number: "01050",
    external_order_id: "ext-1",
    customer_name: "Justin Eisner",
    customer_email: "contact@justineisner.com",
    dropoff_date: dropoffDate,
    roll_count: 1,
    roll_details: [{ film_type: "35mm", film_process: "Color", scan_size: "Standard" }],
    notes: null,
    import_source: "squarespace",
    status: "Pending Intake",
  };
}

describe("New Drop-off date defaults", () => {
  it("starts a hand-entered drop-off on today in Eastern time and shows no order date", () => {
    const html = renderToStaticMarkup(
      <NewDropoffForm open onOpenChange={() => {}} />,
    );
    expect(html).toContain(`value="${todayDateOnly()}"`);
    expect(html).not.toContain("Order date:");
  });

  it("keeps the drop-off on today and shows the Squarespace order date underneath", () => {
    const html = renderToStaticMarkup(
      <NewDropoffForm open onOpenChange={() => {}} incomingDraft={draft("2026-10-03")} />,
    );
    expect(html).toContain("Approve &amp; Receive");
    expect(html).toContain(`value="${todayDateOnly()}"`);
    expect(html).not.toContain('value="2026-10-03"');
    expect(html).toContain("Order date: Oct 3, 2026");
  });

  it("shows nothing under the drop-off date when Squarespace has no order date", () => {
    const html = renderToStaticMarkup(
      <NewDropoffForm open onOpenChange={() => {}} incomingDraft={draft(null)} />,
    );
    expect(html).toContain(`value="${todayDateOnly()}"`);
    expect(html).not.toContain("Order date:");
  });
});
