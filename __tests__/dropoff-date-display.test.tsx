import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import CustomerProfileOrderHistory from "@/components/CustomerProfileOrderHistory";
import OrderCard from "@/components/OrderCard";
import OrderDetailsReadOnly from "@/components/OrderDetailsReadOnly";
import type { FilmOrder } from "@/lib/types";

vi.mock("next/link", () => ({
  default: ({ children, href }: { children: ReactNode; href: string }) => <a href={href}>{children}</a>,
}));

function order(): FilmOrder {
  return {
    id: "etsy-2710",
    order_number: "ETSY-2710",
    customer_id: "cust-audra",
    customer_name: "Audra Madrigal",
    customer_email: "audee10@yahoo.com",
    status: "Received by Yours",
    status_history: [],
    status_updated_at: "2026-12-06T16:22:00.000Z",
    film_type: "35mm",
    film_process: "Black & White",
    film_stock: "Ilford HP5 Plus 400",
    roll_count: 1,
    roll_details: [
      {
        film_type: "35mm",
        film_process: "Black & White",
        film_stock: "Ilford HP5 Plus 400",
        scan_size: "Standard",
        prints_4x6: true,
      },
    ],
    dropoff_date: "2026-12-06",
    dropoff_number: 1,
  };
}

function render(node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderToStaticMarkup(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

describe("date-only drop-off display", () => {
  it("shows the stored calendar day on the customer order list and the read-only details", () => {
    const history = render(<CustomerProfileOrderHistory orders={[order()]} />);
    const details = render(<OrderDetailsReadOnly order={order()} showDashboardLink={false} />);

    expect(history).toContain("Dec 6, 2026");
    expect(history).not.toContain("Dec 5, 2026");
    expect(details).toContain("Dec 6, 2026");
    expect(details).not.toContain("Dec 5, 2026");
  });

  it("shows the stored calendar day on the order card", () => {
    const html = render(
      <OrderCard
        order={order()}
        onStatusChange={async () => {}}
        onDelete={() => {}}
      />,
    );

    expect(html).toContain("Dec 6, 2026");
    expect(html).not.toContain("Dec 5, 2026");
    expect(html).not.toContain("Order date:");
  });

  it("shows the Squarespace order date under the drop-off only when the days differ", () => {
    const placed = order();
    placed.order_date = "2026-10-03";
    const sameDay = order();
    sameDay.order_date = "2026-12-06";

    const history = render(<CustomerProfileOrderHistory orders={[placed]} />);
    const hidden = render(<CustomerProfileOrderHistory orders={[sameDay]} />);
    const details = render(<OrderDetailsReadOnly order={placed} showDashboardLink={false} />);
    const card = render(
      <OrderCard
        order={placed}
        onStatusChange={async () => {}}
        onDelete={() => {}}
      />,
    );

    expect(history).toContain("Order date: Oct 3, 2026");
    expect(history).toContain("Dec 6, 2026");
    expect(hidden).not.toContain("Order date:");
    expect(details).toContain("Order date: Oct 3, 2026");
    expect(card).toContain("Order date: Oct 3, 2026");
    expect(card).not.toContain("Oct 2, 2026");
  });
});
