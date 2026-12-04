import type { Currency } from "./api";

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

export function formatMinor(amount: number, currency: Currency): string {
  return new Intl.NumberFormat(currency === "EUR" ? "en-IE" : "en-GB", {
    style: "currency",
    currency,
  }).format(amount / 100);
}

export const orderStatusLabel = {
  awaiting_payment: "Awaiting payment",
  completed: "Completed",
  abandoned: "Abandoned",
  refunded: "Refunded",
} as const;

export const paymentStatusLabel = {
  pending: "Pending",
  paid: "Paid",
  expired: "Expired",
  refunded: "Refunded",
} as const;

export const confirmationLabel = {
  queued: "Queued",
  retrying: "Retrying",
  delivered: "Delivered",
  undelivered: "Undelivered",
} as const;

export function statusTone(status: string): "good" | "wait" | "bad" | "neutral" {
  if (status === "completed" || status === "paid" || status === "delivered") return "good";
  if (status === "awaiting_payment" || status === "pending" || status === "queued" || status === "retrying") {
    return "wait";
  }
  if (status === "abandoned" || status === "expired" || status === "undelivered") return "bad";
  return "neutral";
}
