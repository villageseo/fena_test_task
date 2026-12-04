import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, type Order } from "../api";
import { useCustomer } from "../customer";
import { Badge } from "../components/ui/badge";
import { Card } from "../components/ui/card";
import { Skeleton } from "../components/ui/skeleton";
import { Table } from "../components/ui/table";
import { formatDateTime, formatMinor, orderStatusLabel, paymentStatusLabel } from "../format";
import { SignInCard } from "./sign-in";

export function OrdersPage() {
  const { customer, loading } = useCustomer();
  const email = customer?.email ?? null;
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!email) return;
    let cancelled = false;
    setOrders(null);
    setError(null);
    api
      .orders()
      .then((rows) => {
        if (!cancelled) setOrders(rows.filter((order) => order.email === email));
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Could not load orders");
      });
    return () => {
      cancelled = true;
    };
  }, [email]);

  if (loading) {
    return (
      <Card>
        <Skeleton />
      </Card>
    );
  }
  if (!customer) return <SignInCard />;

  if (error) {
    return (
      <div className="stack">
        <BackToShop />
        <p className="error">{error}</p>
      </div>
    );
  }
  if (!orders) {
    return (
      <div className="stack">
        <BackToShop />
        <Card>
          <Skeleton />
        </Card>
      </div>
    );
  }
  if (orders.length === 0) {
    return (
      <div className="stack">
        <BackToShop />
        <Card>No orders yet.</Card>
      </div>
    );
  }

  return (
    <div className="stack">
    <BackToShop />
    <Card>
      <h2>Your orders</h2>
      <Table>
        <thead>
          <tr>
            <th>Order</th>
            <th>Created</th>
            <th>Customer</th>
            <th>Order status</th>
            <th>Payment status</th>
            <th>Amount payable</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              <td>
                <Link className="order-id" to={`/orders/${order.id}`}>
                  {order.id}
                </Link>
              </td>
              <td>
                <time className="created-at" dateTime={order.createdAt}>
                  {formatDateTime(order.createdAt)}
                </time>
              </td>
              <td>{order.email}</td>
              <td>
                <Badge status={order.orderStatus}>{orderStatusLabel[order.orderStatus]}</Badge>
              </td>
              <td>
                <Badge status={order.paymentStatus}>{paymentStatusLabel[order.paymentStatus]}</Badge>
              </td>
              <td>{formatMinor(order.payableMinor, order.currency)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Card>
    </div>
  );
}

function BackToShop() {
  return (
    <nav className="back-row" aria-label="Back">
      <Link className="back-link" to="/">
        ← Shop
      </Link>
    </nav>
  );
}
