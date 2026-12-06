import { describe, expect, it } from "vitest";
import { weTransferCopyText } from "../lib/wetransfer-copy";

describe("weTransferCopyText", () => {
  it("joins the full name and the stored order number with a hyphen", () => {
    expect(weTransferCopyText("Audra Madrigal", "ETSY-2710")).toBe("Audra Madrigal-ETSY-2710");
    expect(weTransferCopyText("Ronni Ponek", "1302")).toBe("Ronni Ponek-1302");
  });

  it("does not add a hash or spaces around the hyphen", () => {
    expect(weTransferCopyText("Audra Madrigal", "ETSY-2710")).not.toContain("#");
    expect(weTransferCopyText("Audra Madrigal", "ETSY-2710")).not.toContain(" - ");
  });

  it("copies only the order number when the name is missing", () => {
    expect(weTransferCopyText("", "ETSY-2710")).toBe("ETSY-2710");
    expect(weTransferCopyText("   ", "ETSY-2710")).toBe("ETSY-2710");
    expect(weTransferCopyText(null, "ETSY-2710")).toBe("ETSY-2710");
  });

  it("trims surrounding space and keeps the order number as stored", () => {
    expect(weTransferCopyText("  Audra Madrigal  ", " ETSY-2710 ")).toBe("Audra Madrigal-ETSY-2710");
    expect(weTransferCopyText("Audra Madrigal", "#ETSY-2710")).toBe("Audra Madrigal-#ETSY-2710");
  });

  it("copies nothing when there is no order number", () => {
    expect(weTransferCopyText("Audra Madrigal", "")).toBe("");
    expect(weTransferCopyText(null, null)).toBe("");
  });
});
