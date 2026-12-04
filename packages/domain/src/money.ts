export const COUNTRIES = ["GB", "IE"] as const;
export type Country = (typeof COUNTRIES)[number];

export const CURRENCIES = ["GBP", "EUR"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const CATEGORIES = ["furniture", "electronics"] as const;
export type Category = (typeof CATEGORIES)[number] | null;

export const ORDER_STATUSES = ["awaiting_payment", "completed", "abandoned", "refunded"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ["pending", "paid", "expired", "refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const CONFIRMATION_STATUSES = ["queued", "retrying", "delivered", "undelivered"] as const;
export type ConfirmationStatus = (typeof CONFIRMATION_STATUSES)[number];

export const VAT_RATE_PERCENT: Record<Country, number> = {
  GB: 20,
  IE: 23,
};

export const PAYMENT_WINDOW = "10 minutes";
export const MAX_CONFIRMATION_ATTEMPTS = 5;

/** Round `amountMinor * percent / 100` half away from zero. */
export function roundPercent(amountMinor: number, percent: number): number {
  const sign = amountMinor < 0 ? -1 : 1;
  const amount = Math.abs(amountMinor);
  return sign * Math.floor((amount * percent + 50) / 100);
}

export function isCountry(value: string): value is Country {
  return value === "GB" || value === "IE";
}

export function isCurrency(value: string): value is Currency {
  return value === "GBP" || value === "EUR";
}

export function isCategory(value: string | null): value is Category {
  return value === null || value === "furniture" || value === "electronics";
}

export function parseOrderStatus(value: string): OrderStatus {
  if (
    value === "awaiting_payment" ||
    value === "completed" ||
    value === "abandoned" ||
    value === "refunded"
  ) {
    return value;
  }
  throw new Error(`Unexpected order status: ${value}`);
}

export function parsePaymentStatus(value: string): PaymentStatus {
  if (value === "pending" || value === "paid" || value === "expired" || value === "refunded") {
    return value;
  }
  throw new Error(`Unexpected payment status: ${value}`);
}

export function parseConfirmationStatus(value: string): ConfirmationStatus {
  if (
    value === "queued" ||
    value === "retrying" ||
    value === "delivered" ||
    value === "undelivered"
  ) {
    return value;
  }
  throw new Error(`Unexpected confirmation status: ${value}`);
}
