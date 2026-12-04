import type { OrderStatus, PaymentStatus } from "./money.js";

export type OrderState = {
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
};

export type Transition =
  | { ok: true; effect: "apply" | "idempotent" }
  | { ok: false; code: "payment_not_allowed" | "refund_not_allowed" };

function isAwaitingPayment(state: OrderState): boolean {
  return state.orderStatus === "awaiting_payment" && state.paymentStatus === "pending";
}

export function paySuccess(state: OrderState): Transition {
  if (isAwaitingPayment(state)) return { ok: true, effect: "apply" };
  if (state.orderStatus === "completed" && state.paymentStatus === "paid") {
    return { ok: true, effect: "idempotent" };
  }
  return { ok: false, code: "payment_not_allowed" };
}

export function payFailure(state: OrderState): Transition {
  if (isAwaitingPayment(state)) return { ok: true, effect: "apply" };
  return { ok: false, code: "payment_not_allowed" };
}

export function canExpire(state: OrderState): boolean {
  return isAwaitingPayment(state);
}

export function refund(state: OrderState): Transition {
  if (state.orderStatus === "completed" && state.paymentStatus === "paid") {
    return { ok: true, effect: "apply" };
  }
  return { ok: false, code: "refund_not_allowed" };
}
