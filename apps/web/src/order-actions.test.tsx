import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { OrderActions } from "./order-actions";

describe("OrderActions", () => {
  it("offers both payment attempts while the order is awaiting payment", () => {
    render(<OrderActions orderStatus="awaiting_payment" paymentStatus="pending" />);
    expect(screen.getByRole("button", { name: "Simulate successful payment" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Simulate failed payment" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Request full refund" })).not.toBeInTheDocument();
  });

  it("offers a full refund after payment and hides payment attempts", () => {
    render(<OrderActions orderStatus="completed" paymentStatus="paid" />);
    expect(screen.getByRole("button", { name: "Request full refund" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Simulate successful payment" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Simulate failed payment" })).not.toBeInTheDocument();
  });

  it("offers no payment or refund action for an abandoned or refunded order", () => {
    const { rerender } = render(<OrderActions orderStatus="abandoned" paymentStatus="expired" />);
    expect(screen.queryByRole("button", { name: /payment|refund/i })).not.toBeInTheDocument();
    rerender(<OrderActions orderStatus="refunded" paymentStatus="refunded" />);
    expect(screen.queryByRole("button", { name: /payment|refund/i })).not.toBeInTheDocument();
  });
});
