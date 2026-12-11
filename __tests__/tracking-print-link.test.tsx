import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("preview=scans-only"),
}));

import TrackingHome from "@/app/tracking/TrackingHome";

describe("tracking print link", () => {
  it("sends people who want prints to the print site", () => {
    const client = new QueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <TrackingHome milesSaved={null} logInToViewOrders={null} resultAccountLink={null} />
      </QueryClientProvider>,
    );
    expect(html).toContain('href="https://prints.yoursdurham.com"');
    expect(html).toContain("Want to add prints?");
    expect(html).not.toContain("yoursdurham.com/filmdev");
    expect(html).not.toContain("yoursdurham.com/printing");
  });
});
