export const MESSAGES = {
  unknown_customer: "No customer exists with that email.",
  invalid_quantity: "Each product needs a whole-number quantity of at least 1.",
  missing_price: "A product has no price in this customer's currency.",
  insufficient_stock: "A product does not have enough stock.",
  unknown_coupon: "That coupon is not on this customer's account.",
  coupon_expired: "That coupon has expired.",
  coupon_not_applicable: "That coupon does not apply to any product in this order.",
  coupon_consumed: "That coupon has already been used.",
  unknown_product: "A selected product does not exist.",
  payment_not_allowed: "This order cannot take that payment attempt.",
  refund_not_allowed: "Only a paid order can be refunded.",
  not_found: "Order not found.",
  invalid_request: "The request is not valid.",
  sign_in_required: "Sign in as a customer first.",
} as const;

export type ErrorCode = keyof typeof MESSAGES;

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;

  constructor(code: ErrorCode, statusCode: number, message = MESSAGES[code]) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function fail(code: ErrorCode, statusCode = 422): never {
  throw new AppError(code, statusCode);
}
