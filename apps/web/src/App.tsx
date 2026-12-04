import { NavLink, Route, Routes } from "react-router-dom";
import { useCustomer } from "./customer";
import { Button } from "./components/ui/button";
import { OrderDetailPage } from "./pages/order-detail";
import { OrdersPage } from "./pages/orders";
import { ShopPage } from "./pages/shop";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first) return "?";
  if (!last || parts.length === 1) return first.slice(0, 2).toUpperCase();
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase();
}

export function App() {
  const { customer, clear } = useCustomer();

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <div className="shell">
        <header className="header">
          <p className="brand">Fena orders</p>
          <div className="header-tools">
            <nav className="nav" aria-label="Main">
              <NavLink to="/" end>
                Shop
              </NavLink>
              <NavLink to="/orders">Orders</NavLink>
            </nav>
            {customer ? (
              <div className="session">
                <span className="avatar" title={customer.name} aria-label={customer.name}>
                  {initials(customer.name)}
                </span>
                <Button variant="quiet" onClick={clear}>
                  Sign out
                </Button>
              </div>
            ) : null}
          </div>
        </header>
        <main id="main">
          <Routes>
            <Route path="/" element={<ShopPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/orders/:id" element={<OrderDetailPage />} />
          </Routes>
        </main>
      </div>
    </>
  );
}
