import { describe, expect, it } from "vitest";
import { canExpire, payFailure, paySuccess, refund } from "./transitions.js";

describe("payment and refund transitions", () => {
  it("rejects a successful payment after expiry", () => {
    expect(paySuccess({ orderStatus: "abandoned", paymentStatus: "expired" })).toEqual({
      ok: false,
      code: "payment_not_allowed",
    });
  });

  it("rejects expiry after the order is paid", () => {
    expect(canExpire({ orderStatus: "completed", paymentStatus: "paid" })).toBe(false);
  });

  it("rejects a second refund", () => {
    expect(refund({ orderStatus: "refunded", paymentStatus: "refunded" })).toEqual({
      ok: false,
      code: "refund_not_allowed",
    });
  });

  it("applies the first success and treats a repeat as idempotent", () => {
    expect(paySuccess({ orderStatus: "awaiting_payment", paymentStatus: "pending" })).toEqual({
      ok: true,
      effect: "apply",
    });
    expect(paySuccess({ orderStatus: "completed", paymentStatus: "paid" })).toEqual({
      ok: true,
      effect: "idempotent",
    });
  });

  it("allows a failed attempt only while payment is pending", () => {
    expect(payFailure({ orderStatus: "awaiting_payment", paymentStatus: "pending" }).ok).toBe(true);
    expect(payFailure({ orderStatus: "completed", paymentStatus: "paid" }).ok).toBe(false);
  });

  it("allows a refund only for a completed paid order", () => {
    expect(refund({ orderStatus: "completed", paymentStatus: "paid" })).toEqual({
      ok: true,
      effect: "apply",
    });
    expect(refund({ orderStatus: "awaiting_payment", paymentStatus: "pending" }).ok).toBe(false);
    expect(refund({ orderStatus: "abandoned", paymentStatus: "expired" }).ok).toBe(false);
  });
});
