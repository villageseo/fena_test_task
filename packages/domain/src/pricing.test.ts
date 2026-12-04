import { describe, expect, it } from "vitest";
import { PricingError, quoteOrder } from "./pricing.js";

describe("quoteOrder", () => {
  it("charges 20% VAT on a GB line of 1000", () => {
    const quote = quoteOrder({
      country: "GB",
      lines: [line({ unitPriceMinor: 1000 })],
    });
    expect(quote.lines[0]).toMatchObject({ vatMinor: 200, payableMinor: 1200, discountMinor: 0 });
    expect(quote.payableMinor).toBe(1200);
    expect(Number.isInteger(quote.payableMinor)).toBe(true);
  });

  it("charges 23% VAT on an IE line of 1000", () => {
    const quote = quoteOrder({
      country: "IE",
      lines: [line({ unitPriceMinor: 1000 })],
    });
    expect(quote.lines[0]).toMatchObject({ vatMinor: 230, payableMinor: 1230 });
  });

  it("rounds the 999 / 10% / GB case half away from zero", () => {
    const quote = quoteOrder({
      country: "GB",
      lines: [line({ unitPriceMinor: 999 })],
      coupon: { code: "TEN", discountPercentage: 10, category: null },
    });
    expect(quote.lines[0]).toMatchObject({
      discountMinor: 100,
      discountedExVatMinor: 899,
      vatMinor: 180,
      payableMinor: 1079,
    });
    expect(quote.payableMinor).toBe(1079);
  });

  it("discounts only furniture lines and totals 1680", () => {
    const quote = quoteOrder({
      country: "GB",
      lines: [
        line({ productId: "chair", category: "furniture", unitPriceMinor: 1000 }),
        line({ productId: "cable", category: "electronics", unitPriceMinor: 500 }),
      ],
      coupon: { code: "FURN", discountPercentage: 10, category: "furniture" },
    });
    expect(quote.lines[0]?.discountMinor).toBe(100);
    expect(quote.lines[1]?.discountMinor).toBe(0);
    expect(quote.payableMinor).toBe(1680);
  });

  it("does not discount an uncategorized line with a furniture coupon", () => {
    const quote = quoteOrder({
      country: "GB",
      lines: [
        line({ category: "furniture", unitPriceMinor: 1000 }),
        line({ productId: "crate", category: null, unitPriceMinor: 1400 }),
      ],
      coupon: { code: "FURN", discountPercentage: 10, category: "furniture" },
    });
    expect(quote.lines[1]?.discountMinor).toBe(0);
    expect(quote.lines[0]?.discountMinor).toBe(100);
  });

  it("discounts every line when the coupon has no category", () => {
    const quote = quoteOrder({
      country: "GB",
      lines: [
        line({ unitPriceMinor: 1000, category: "furniture" }),
        line({ productId: "crate", unitPriceMinor: 500, category: null }),
      ],
      coupon: { code: "ALL", discountPercentage: 10, category: null },
    });
    expect(quote.lines.every((entry) => entry.discountMinor > 0)).toBe(true);
    expect(quote.lines[0]?.discountedExVatMinor).toBe(900);
    expect(quote.lines[1]?.discountedExVatMinor).toBe(450);
  });

  it("rejects a category coupon that matches no lines", () => {
    expect(() =>
      quoteOrder({
        country: "GB",
        lines: [line({ category: "furniture" })],
        coupon: { code: "TECH", discountPercentage: 5, category: "electronics" },
      }),
    ).toThrow(PricingError);
  });
});

function line(overrides: Partial<Parameters<typeof quoteOrder>[0]["lines"][number]> = {}) {
  return {
    productId: "p1",
    name: "Item",
    category: "furniture" as const,
    quantity: 1,
    unitPriceMinor: 1000,
    ...overrides,
  };
}
