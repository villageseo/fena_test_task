import type { OrderStatus, PaymentStatus } from "./api";
import { Button } from "./components/ui/button";
import { ConfirmDialog } from "./components/ui/dialog";

export function OrderActions({
  orderStatus,
  paymentStatus,
  onPay,
  onRefund,
}: {
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  onPay?: (outcome: "succeeded" | "failed") => void;
  onRefund?: () => void;
}) {
  if (orderStatus === "awaiting_payment" && paymentStatus === "pending") {
    return (
      <div className="actions">
        <Button onClick={() => onPay?.("succeeded")}>Simulate successful payment</Button>
        <Button variant="quiet" onClick={() => onPay?.("failed")}>
          Simulate failed payment
        </Button>
      </div>
    );
  }

  if (orderStatus === "completed" && paymentStatus === "paid") {
    return (
      <div className="actions">
        <ConfirmDialog
          trigger="Request full refund"
          title="Refund this order?"
          description="This refunds the full amount payable. Partial refunds are not available."
          confirmLabel="Refund full amount"
          onConfirm={() => onRefund?.()}
        />
      </div>
    );
  }

  return null;
}
