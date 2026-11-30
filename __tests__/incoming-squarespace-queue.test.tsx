import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import IncomingSquarespaceQueue, {
  PENDING_INTAKE_ROW_LIMIT,
  PENDING_INTAKE_SECTION_STORAGE_KEY,
  pendingIntakeSectionStorageValue,
  readPendingIntakeSectionOpen,
  readPendingIntakeSectionSnapshot,
  resetPendingIntakeSectionStore,
  setPendingIntakeSectionOpen,
  visiblePendingIntakeDrafts,
} from "@/components/IncomingSquarespaceQueue";
import type { Customer, IncomingSquarespaceDraft, RollDetail } from "@/lib/types";

vi.mock("next/link", () => ({
  default: ({ children, href }: { children: ReactNode; href: string }) => <a href={href}>{children}</a>,
}));

const colorRoll: RollDetail = {
  film_type: "35mm",
  film_process: "Color",
  film_stock: "Kodak Portra 400",
  scan_size: "Standard",
};

const disposableRoll: RollDetail = {
  film_type: "Disposable Camera",
  film_process: "Color",
  scan_size: "Standard",
};

function customer(): Customer {
  return {
    id: "cust-ada",
    first_name: "Ada",
    last_name: "Lovelace",
    email: "ada@example.com",
    total_rolls: 4,
    total_dropoffs: 2,
  };
}

function draft(index: number, overrides: Partial<IncomingSquarespaceDraft> = {}): IncomingSquarespaceDraft {
  const number = String(1000 + index).padStart(5, "0");
  return {
    id: `draft-${index}`,
    squarespace_order_number: number,
    external_order_id: `ext-${index}`,
    customer_name: `Customer ${index}`,
    customer_email: `customer${index}@example.com`,
    dropoff_date: "2026-03-04",
    roll_count: index === 1 ? 1 : 2,
    roll_details: index === 2 ? [disposableRoll] : [colorRoll],
    notes: `Desk note ${index}`,
    squarespace_film_listing: `Portra listing ${index}`,
    squarespace_channel: index === 3 ? "pos" : "web",
    import_source: "squarespace",
    status: "Pending Intake",
    ...overrides,
  };
}

function renderQueue(
  drafts: IncomingSquarespaceDraft[],
  options: {
    customers?: Customer[];
    initialSectionOpen?: boolean;
    initialShowAll?: boolean;
    initialOpenDraftIds?: readonly string[];
  } = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <IncomingSquarespaceQueue
        preview={{ drafts, customers: options.customers }}
        initialSectionOpen={options.initialSectionOpen}
        initialShowAll={options.initialShowAll}
        initialOpenDraftIds={options.initialOpenDraftIds}
      />
    </QueryClientProvider>,
  );
}

function rowMarkup(html: string) {
  return html.split('data-testid="pending-intake-row"').slice(1);
}

describe("Pending Intake queue", () => {
  afterEach(() => {
    resetPendingIntakeSectionStore();
    vi.unstubAllGlobals();
  });

  it("remembers an open section unless it was closed", () => {
    expect(PENDING_INTAKE_SECTION_STORAGE_KEY).toBe("trackmyfilm.pending-intake-section:v1");
    expect(readPendingIntakeSectionOpen(null)).toBe(true);
    expect(readPendingIntakeSectionOpen("open")).toBe(true);
    expect(readPendingIntakeSectionOpen("")).toBe(true);
    expect(readPendingIntakeSectionOpen("closed")).toBe(false);
    expect(pendingIntakeSectionStorageValue(true)).toBe("open");
    expect(pendingIntakeSectionStorageValue(false)).toBe("closed");
  });

  it("saves the open or closed choice for the next visit", () => {
    const stored = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => stored.get(key) ?? null,
        setItem: (key: string, value: string) => { stored.set(key, value); },
      },
      addEventListener: () => {},
      removeEventListener: () => {},
    });

    setPendingIntakeSectionOpen(false);
    expect(stored.get(PENDING_INTAKE_SECTION_STORAGE_KEY)).toBe("closed");
    expect(readPendingIntakeSectionSnapshot()).toBe(false);

    setPendingIntakeSectionOpen(true);
    expect(stored.get(PENDING_INTAKE_SECTION_STORAGE_KEY)).toBe("open");
    expect(readPendingIntakeSectionSnapshot()).toBe(true);
  });

  it("shows the loading header before orders arrive", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <IncomingSquarespaceQueue />
      </QueryClientProvider>,
    );
    expect(html).toContain("Pending Intake");
    expect(html).toContain("Check Squarespace");
    expect(html).toContain("Loading incoming orders");
    expect(html).toContain('aria-expanded="true"');
    expect(html).not.toContain("data-testid=\"pending-intake-row\"");
  });

  it("keeps the first 8 orders until the rest are requested", () => {
    const drafts = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((index) => draft(index));
    expect(PENDING_INTAKE_ROW_LIMIT).toBe(8);
    expect(visiblePendingIntakeDrafts(drafts, false).map((item) => item.id)).toEqual(
      drafts.slice(0, 8).map((item) => item.id),
    );
    expect(visiblePendingIntakeDrafts(drafts.slice(0, 8), false)).toHaveLength(8);
    expect(visiblePendingIntakeDrafts(drafts, true)).toHaveLength(9);
  });

  it("renders a compact row and hides the extra detail", () => {
    const html = renderQueue([
      draft(1, { customer_id: "cust-ada", customer_name: "Squarespace Name" }),
      draft(2),
    ], { customers: [customer()] });
    const rows = rowMarkup(html);
    const date = format(parseISO("2026-03-04"), "MMM d, yyyy");

    expect(html).toContain("Pending Intake");
    expect(html).toContain("2 pending");
    expect(html).toContain("Check Squarespace");
    expect(html).toContain('aria-expanded="true"');
    expect(html).not.toContain("pending-intake-show-all");
    expect(html.match(/Pending Intake/g)).toHaveLength(1);

    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("01001");
    expect(rows[0]).toContain("Ada Lovelace");
    expect(rows[0]).not.toContain("Squarespace Name");
    expect(rows[0]).toContain("1 roll");
    expect(rows[0]).toContain(date);
    expect(rows[0]).not.toContain("Disposable");
    expect(rows[1]).toContain("01002");
    expect(rows[1]).toContain("Customer 2");
    expect(rows[1]).toContain("2 rolls");
    expect(rows[1]).toContain(">Disposable<");

    for (const row of rows) {
      expect(row).toContain(">Edit<");
      expect(row).toContain(">Dismiss<");
      expect(row).toContain("Approve &amp; Receive");
      expect(row).toContain("Send confirmation email");
      expect(row).toContain("bg-amber-600");
      expect(row).toContain("flex-wrap");
      expect(row).toContain("sm:flex-nowrap");
      expect(row).toContain("sm:truncate");
      expect(row).toContain("sm:w-auto");
      expect(row).toContain("pl-5");
      expect(row).not.toContain("Pending Intake");
      expect(row).not.toContain("@example.com");
      expect(row).not.toContain("Linked customer");
      expect(row).not.toContain("Customer listed film");
      expect(row).not.toContain("Notes:");
      expect(row).not.toContain("Kodak Portra 400");
      expect(row).not.toContain('data-testid="pending-intake-details"');
    }
  });

  it("shows the hidden detail only for an opened row", () => {
    const html = renderQueue([
      draft(1, { customer_id: "cust-ada", customer_name: "Squarespace Name" }),
      draft(3),
    ], {
      customers: [customer()],
      initialOpenDraftIds: ["draft-1"],
    });
    const rows = rowMarkup(html);

    expect(rows[0]).toContain('data-testid="pending-intake-details"');
    expect(rows[0]).toContain("customer1@example.com");
    expect(rows[0]).toContain('href="/customers/cust-ada"');
    expect(rows[0]).toContain("Linked customer");
    expect(rows[0]).toContain("Kodak Portra 400");
    expect(rows[0]).toContain("Customer listed film:");
    expect(rows[0]).toContain("Portra listing 1");
    expect(rows[0]).toContain("Notes:");
    expect(rows[0]).toContain("Desk note 1");
    expect(rows[1]).toContain(">POS<");
    expect(rows[1]).not.toContain("customer3@example.com");
    expect(rows[1]).not.toContain('data-testid="pending-intake-details"');
  });

  it("shows the first 8 orders and a button for the rest", () => {
    const drafts = Array.from({ length: 11 }, (_, index) => draft(index + 1));
    const html = renderQueue(drafts);

    expect(rowMarkup(html)).toHaveLength(8);
    expect(html).toContain("01001");
    expect(html).toContain("01008");
    expect(html).not.toContain("01009");
    expect(html).not.toContain("01011");
    expect(html).toContain("11 pending");
    expect(html).toContain(">Show all 11<");

    const all = renderQueue(drafts, { initialShowAll: true });
    expect(rowMarkup(all)).toHaveLength(11);
    expect(all).toContain("01011");
    expect(all).not.toContain("pending-intake-show-all");
  });

  it("collapses the list and keeps the header and Check Squarespace", () => {
    const html = renderQueue(
      [draft(1), draft(2)],
      { initialSectionOpen: false },
    );

    expect(html).toContain("Pending Intake");
    expect(html).toContain("2 pending");
    expect(html).toContain("Check Squarespace");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("01001");
    expect(html).not.toContain("data-testid=\"pending-intake-row\"");
    expect(html).not.toContain("customer1@example.com");
  });

  it("keeps the empty message when nothing is waiting", () => {
    const html = renderQueue([]);
    expect(html).toContain("0 pending");
    expect(html).toContain("No Squarespace orders waiting.");
    expect(html).toContain("Approve &amp; Receive");
    expect(html).not.toContain("pending-intake-show-all");
    expect(html).not.toContain("data-testid=\"pending-intake-row\"");
  });
});
