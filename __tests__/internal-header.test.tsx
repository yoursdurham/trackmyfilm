import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PublicHeader from "@/components/PublicHeader";
import { PRINT_SALES_ADMIN_URL } from "@/lib/print-sales";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
}));

vi.mock("next/image", () => ({
  default: ({ alt }: { alt: string }) => <span>{alt}</span>,
}));

vi.mock("@/components/NewDropoffForm", () => ({
  default: () => null,
}));

import InternalHeader from "@/components/InternalHeader";

function renderStaffHeader() {
  const client = new QueryClient();
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <InternalHeader />
    </QueryClientProvider>,
  );
}

describe("staff print sales tab", () => {
  it("keeps the print sales admin URL in one place", () => {
    expect(PRINT_SALES_ADMIN_URL).toBe("https://prints.yoursdurham.com/admin");
  });

  it("adds Print Sales next to the other staff tabs and opens the print site in a new tab", () => {
    const html = renderStaffHeader();
    const printSales = html.match(/<a[^>]*href="https:\/\/prints\.yoursdurham\.com\/admin"[^>]*>[\s\S]*?<\/a>/)?.[0];

    expect(html).toContain(">Customers<");
    expect(html).toContain(">Subscribers<");
    expect(html).toContain(">Print Sales<");
    expect(printSales).toBeDefined();
    expect(printSales).toContain('target="_blank"');
    expect(printSales).toContain('rel="noopener noreferrer"');
    expect(printSales).toContain("Print Sales");
    expect(printSales).toContain("opens in a new tab");
    expect(html.indexOf(">Subscribers<")).toBeLessThan(html.indexOf(">Print Sales<"));
    expect(html.indexOf(">Print Sales<")).toBeLessThan(html.indexOf(">Displays<"));
  });

  it("keeps Print Sales off the public header", () => {
    const html = renderToStaticMarkup(<PublicHeader />);
    expect(html).not.toContain("Print Sales");
    expect(html).not.toContain(PRINT_SALES_ADMIN_URL);
  });
});
