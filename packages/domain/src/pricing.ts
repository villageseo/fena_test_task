import { VAT_RATE_PERCENT, roundPercent, type Category, type Country } from "./money.js";

export type QuoteLineInput = {
  productId: string;
  name: string;
  category: Category;
  quantity: number;
  unitPriceMinor: number;
};

export type CouponInput = {
  code: string;
  discountPercentage: number;
  category: Category;
};

export type QuotedLine = QuoteLineInput & {
  exVatMinor: number;
  discountMinor: number;
  discountedExVatMinor: number;
  vatMinor: number;
  payableMinor: number;
};

export type Quote = {
  vatRatePercent: number;
  lines: QuotedLine[];
  discountMinor: number;
  vatMinor: number;
  payableMinor: number;
};

export class PricingError extends Error {
  readonly code = "coupon_not_applicable" as const;

  constructor() {
    super("coupon_not_applicable");
    this.name = "PricingError";
  }
}

function lineIsEligible(category: Category, coupon: CouponInput): boolean {
  return coupon.category === null || coupon.category === category;
}

export function quoteOrder(input: {
  country: Country;
  lines: QuoteLineInput[];
  coupon?: CouponInput | null;
}): Quote {
  const coupon = input.coupon ?? null;
  if (coupon && !input.lines.some((line) => lineIsEligible(line.category, coupon))) {
    throw new PricingError();
  }

  const vatRatePercent = VAT_RATE_PERCENT[input.country];
  const lines = input.lines.map((line) => {
    const exVatMinor = line.unitPriceMinor * line.quantity;
    const discountMinor =
      coupon && lineIsEligible(line.category, coupon)
        ? roundPercent(exVatMinor, coupon.discountPercentage)
        : 0;
    const discountedExVatMinor = exVatMinor - discountMinor;
    const vatMinor = roundPercent(discountedExVatMinor, vatRatePercent);
    return {
      ...line,
      exVatMinor,
      discountMinor,
      discountedExVatMinor,
      vatMinor,
      payableMinor: discountedExVatMinor + vatMinor,
    };
  });

  let discountMinor = 0;
  let vatMinor = 0;
  let payableMinor = 0;
  for (const line of lines) {
    discountMinor += line.discountMinor;
    vatMinor += line.vatMinor;
    payableMinor += line.payableMinor;
  }

  return { vatRatePercent, lines, discountMinor, vatMinor, payableMinor };
}
