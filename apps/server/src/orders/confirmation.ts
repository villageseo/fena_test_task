export type ConfirmationLine = {
  name: string;
  quantity: number;
  exVatMinor: number;
  discountMinor: number;
  vatMinor: number;
  payableMinor: number;
};

type ConfirmationOrder = {
  id: string;
  email: string;
  deliveryCountry: string;
  currency: string;
  discountMinor: number;
  vatRatePercent: number;
  vatMinor: number;
  payableMinor: number;
  lines: ConfirmationLine[];
};

function messageBody(order: ConfirmationOrder, title: string, amountLabel: string): string {
  const lines = order.lines
    .map((line) =>
      [
        `${line.name} x${line.quantity}`,
        `  Ex-VAT: ${line.exVatMinor}`,
        `  Discount: ${line.discountMinor}`,
        `  VAT: ${line.vatMinor}`,
        `  Payable: ${line.payableMinor}`,
      ].join("\n"),
    )
    .join("\n");

  return [
    title,
    `Email: ${order.email}`,
    `Delivery: ${order.deliveryCountry}`,
    `Currency: ${order.currency}`,
    "",
    lines,
    "",
    `Discount: ${order.discountMinor}`,
    `VAT (${order.vatRatePercent}%): ${order.vatMinor}`,
    `${amountLabel}: ${order.payableMinor}`,
  ].join("\n");
}

export function confirmationContent(order: ConfirmationOrder): { subject: string; body: string } {
  return {
    subject: `Order confirmation ${order.id}`,
    body: messageBody(order, `Order ${order.id}`, "Amount payable"),
  };
}

export function refundContent(order: ConfirmationOrder): { subject: string; body: string } {
  return {
    subject: `Refund ${order.id}`,
    body: messageBody(order, `Refund ${order.id}`, "Amount refunded"),
  };
}
