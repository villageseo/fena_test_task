import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, type ConfirmationStatus, type Order } from "../api";
import { OrderActions } from "../order-actions";
import { Badge } from "../components/ui/badge";
import { Card } from "../components/ui/card";
import { Skeleton } from "../components/ui/skeleton";
import { Table } from "../components/ui/table";
import { useToast } from "../components/ui/toast";
import { confirmationLabel, formatDateTime, formatMinor, orderStatusLabel, paymentStatusLabel } from "../format";
import { useCustomer } from "../customer";
import { SignInCard } from "./sign-in";

export function OrderDetailPage() {
  const { id } = useParams();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const { refresh, customers, customer, loading } = useCustomer();
  const email = customer?.email ?? null;
  const showOrder = useRef<(next: Order) => void>(() => {});

  useEffect(() => {
    setOrder(null);
    setError(null);
    if (!id || !email) return;
    let cancelled = false;
    let timer = 0;
    const show = (next: Order) => {
      if (cancelled) return;
      if (next.email !== email) {
        setError("Order not found.");
        return;
      }
      setOrder(next);
      window.clearTimeout(timer);
      const waiting =
        next.orderStatus === "awaiting_payment" ||
        next.confirmation?.status === "queued" ||
        next.confirmation?.status === "retrying" ||
        next.refundNotice?.status === "queued" ||
        next.refundNotice?.status === "retrying";
      if (waiting) {
        timer = window.setTimeout(() => {
          api
            .order(id)
            .then(show)
            .catch((caught: unknown) => {
              if (!cancelled) setError(caught instanceof Error ? caught.message : "Could not load the order");
            });
        }, 2000);
      }
    };
    showOrder.current = show;
    api
      .order(id)
      .then(show)
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Could not load the order");
      });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      showOrder.current = () => {};
    };
  }, [id, email]);

  if (loading) {
    return (
      <Card>
        <Skeleton width="50%" />
      </Card>
    );
  }
  if (!customer) return <SignInCard />;

  if (error) {
    return (
      <div className="stack">
        <BackRow />
        <p className="error">{error}</p>
      </div>
    );
  }
  if (!order) {
    return (
      <div className="stack">
        <BackRow />
        <Card>
          <Skeleton width="50%" />
        </Card>
      </div>
    );
  }

  const confirmation = order.confirmation?.status;
  const customerName = customers.find((row) => row.email === order.email)?.name;

  async function pay(outcome: "succeeded" | "failed") {
    if (!order) return;
    try {
      const next = await api.pay(order.id, outcome);
      showOrder.current(next);
      await refresh();
      toast.add({
        title: outcome === "succeeded" ? "Payment succeeded" : "Payment failed",
        description: outcome === "succeeded" ? "Confirmation is queued." : "The order is still awaiting payment.",
      });
    } catch (caught) {
      toast.add({
        title: "Payment was not accepted",
        description: caught instanceof Error ? caught.message : "Try again",
      });
    }
  }

  async function refund() {
    if (!order) return;
    try {
      const next = await api.refund(order.id);
      showOrder.current(next);
      await refresh();
      toast.add({ title: "Order refunded", description: "The full amount was refunded. A refund email is queued." });
    } catch (caught) {
      toast.add({
        title: "Refund was not accepted",
        description: caught instanceof Error ? caught.message : "Try again",
      });
    }
  }

  return (
    <div className="stack">
    <BackRow />
    <Card>
      <h2>Order</h2>
      <div className="order-customer">
        <p className="muted">Customer</p>
        {customerName ? <p className="order-customer-name">{customerName}</p> : null}
        <a className="order-email" href={`mailto:${order.email}`}>
          {order.email}
        </a>
      </div>
      <p>
        Order status <Badge status={order.orderStatus}>{orderStatusLabel[order.orderStatus]}</Badge>
      </p>
      <p>
        Payment status <Badge status={order.paymentStatus}>{paymentStatusLabel[order.paymentStatus]}</Badge>
      </p>
      <p>
        Confirmation{" "}
        <Badge status={confirmation ?? "none"}>{confirmation ? confirmationLabel[confirmation] : "Not sent"}</Badge>
      </p>
      <Table>
        <thead>
          <tr>
            <th>Product</th>
            <th>Quantity</th>
            <th>Ex-VAT</th>
            <th>Discount</th>
            <th>VAT</th>
            <th>Payable</th>
          </tr>
        </thead>
        <tbody>
          {order.lines.map((line) => (
            <tr key={line.productId}>
              <td>{line.name}</td>
              <td>{line.quantity}</td>
              <td>{formatMinor(line.exVatMinor, order.currency)}</td>
              <td>{formatMinor(line.discountMinor, order.currency)}</td>
              <td>{formatMinor(line.vatMinor, order.currency)}</td>
              <td>{formatMinor(line.payableMinor, order.currency)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      <dl className="totals">
        <div>
          <dt>Discount</dt>
          <dd>{formatMinor(order.discountMinor, order.currency)}</dd>
        </div>
        <div>
          <dt>VAT {order.vatRatePercent}%</dt>
          <dd>{formatMinor(order.vatMinor, order.currency)}</dd>
        </div>
        <div>
          <dt>Amount payable</dt>
          <dd data-payable={order.payableMinor}>{formatMinor(order.payableMinor, order.currency)}</dd>
        </div>
      </dl>
      {order.paymentAttempts.length > 0 ? (
        <ul>
          {order.paymentAttempts.map((attempt) => (
            <li key={attempt.createdAt}>
              Payment attempt {attempt.outcome === "succeeded" ? "succeeded" : "failed"}
            </li>
          ))}
        </ul>
      ) : null}
      {order.refundNotice ? (
        <p>
          Refund email{" "}
          <Badge status={order.refundNotice.status}>{confirmationLabel[order.refundNotice.status]}</Badge>
        </p>
      ) : null}
      {order.confirmation ? (
        <CustomerEmail
          kicker="Confirmation email"
          intro="Here is the confirmation for your order."
          pendingNote="This confirmation is waiting to be sent."
          failedNote="This confirmation could not be delivered."
          amountLabel="Amount payable"
          order={order}
          customerName={customerName}
          status={order.confirmation.status}
          subject={order.confirmation.subject}
          createdAt={order.confirmation.createdAt}
        />
      ) : null}
      {order.refundNotice ? (
        <CustomerEmail
          kicker="Refund email"
          intro="Your payment has been refunded in full."
          pendingNote="This refund email is waiting to be sent."
          failedNote="This refund email could not be delivered."
          amountLabel="Amount refunded"
          order={order}
          customerName={customerName}
          status={order.refundNotice.status}
          subject={order.refundNotice.subject}
          createdAt={order.refundNotice.createdAt}
        />
      ) : null}
      <OrderActions orderStatus={order.orderStatus} paymentStatus={order.paymentStatus} onPay={pay} onRefund={refund} />
    </Card>
    </div>
  );
}

function BackRow() {
  return (
    <nav className="back-row" aria-label="Back">
      <Link className="back-link" to="/">
        ← Shop
      </Link>
      <Link className="back-link" to="/orders">
        ← Orders
      </Link>
    </nav>
  );
}

function CustomerEmail({
  kicker,
  intro,
  pendingNote,
  failedNote,
  amountLabel,
  order,
  customerName,
  status,
  subject,
  createdAt,
}: {
  kicker: string;
  intro: string;
  pendingNote: string;
  failedNote: string;
  amountLabel: string;
  order: Order;
  customerName: string | undefined;
  status: ConfirmationStatus;
  subject: string;
  createdAt: string;
}) {
  const note = status === "delivered" ? "Sent to the customer." : status === "undelivered" ? failedNote : pendingNote;
  const greeting = customerName ? `Hello ${customerName.split(" ")[0]},` : "Hello,";

  return (
    <article className="email">
      <header className="email-kicker">
        <p className="muted">{kicker}</p>
        <Badge status={status}>{note}</Badge>
      </header>
      <dl className="email-meta">
        <div>
          <dt>To</dt>
          <dd>
            {customerName ? `${customerName} ` : null}
            <a className="order-email" href={`mailto:${order.email}`}>
              {order.email}
            </a>
          </dd>
        </div>
        <div>
          <dt>Subject</dt>
          <dd>{subject}</dd>
        </div>
        <div>
          <dt>Date</dt>
          <dd>
            <time dateTime={createdAt}>{formatDateTime(createdAt)}</time>
          </dd>
        </div>
      </dl>
      <p>{greeting}</p>
      <p>{intro}</p>
      <ul className="email-lines">
        {order.lines.map((line) => (
          <li key={line.productId}>
            <span>
              {line.name} × {line.quantity}
            </span>
            <span>{formatMinor(line.payableMinor, order.currency)}</span>
          </li>
        ))}
      </ul>
      <dl className="totals">
        <div>
          <dt>Discount</dt>
          <dd>{formatMinor(order.discountMinor, order.currency)}</dd>
        </div>
        <div>
          <dt>VAT {order.vatRatePercent}%</dt>
          <dd>{formatMinor(order.vatMinor, order.currency)}</dd>
        </div>
        <div>
          <dt>{amountLabel}</dt>
          <dd>{formatMinor(order.payableMinor, order.currency)}</dd>
        </div>
      </dl>
      <p className="muted">
        Delivery {order.deliveryCountry} · Prices in {order.currency}
      </p>
    </article>
  );
}
