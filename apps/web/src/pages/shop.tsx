import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, api, type Country, type Currency, type Product, type ProductPage, type Quote } from "../api";
import { useCustomer } from "../customer";
import { SignInCard } from "./sign-in";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { FieldRoot, Label } from "../components/ui/label";
import { Skeleton } from "../components/ui/skeleton";
import { useToast } from "../components/ui/toast";
import { formatMinor } from "../format";

type CartLine = { productId: string; quantity: number };

const categoryLabel = {
  furniture: "Furniture",
  electronics: "Electronics",
} as const;

const deliveryOptions = [
  { value: "IE", label: "Ireland", vat: "23% VAT" },
  { value: "GB", label: "United Kingdom", vat: "20% VAT" },
] as const satisfies readonly { value: Country; label: string; vat: string }[];

const currencyOptions = [
  { value: "EUR", label: "Euro" },
  { value: "GBP", label: "Pounds" },
] as const satisfies readonly { value: Currency; label: string }[];

function choiceKey(email: string) {
  return `fena.choice.${email}`;
}

function readChoice(email: string): { deliveryCountry: Country; currency: Currency } | null {
  const raw = sessionStorage.getItem(choiceKey(email));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { deliveryCountry?: string; currency?: string };
    const deliveryCountry = deliveryOptions.find((option) => option.value === parsed.deliveryCountry)?.value;
    const currency = currencyOptions.find((option) => option.value === parsed.currency)?.value;
    if (!deliveryCountry || !currency) return null;
    return { deliveryCountry, currency };
  } catch {
    return null;
  }
}

export function ShopPage() {
  const { customer, loading, error, refresh } = useCustomer();
  const signedInEmail = customer?.email ?? null;
  const [catalog, setCatalog] = useState<ProductPage | null>(null);
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState<"furniture" | "electronics" | "none" | null>(null);
  const [knownProducts, setKnownProducts] = useState<Record<string, Product>>({});
  const [cart, setCart] = useState<CartLine[]>([]);
  const [couponDraft, setCouponDraft] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [quantityDrafts, setQuantityDrafts] = useState<Record<string, string>>({});
  const [deliveryCountry, setDeliveryCountry] = useState<Country>("IE");
  const [orderCurrency, setOrderCurrency] = useState<Currency>("EUR");
  const [choiceEmail, setChoiceEmail] = useState<string | null>(null);
  const [scopedEmail, setScopedEmail] = useState(signedInEmail);
  if (customer && customer.email !== choiceEmail) {
    const saved = readChoice(customer.email);
    setChoiceEmail(customer.email);
    setDeliveryCountry(saved?.deliveryCountry ?? customer.deliveryCountry);
    setOrderCurrency(saved?.currency ?? customer.orderCurrency);
  }
  if (signedInEmail !== scopedEmail) {
    setScopedEmail(signedInEmail);
    setCart([]);
    setCouponDraft("");
    setAppliedCoupon(null);
    setQuantityDrafts({});
    setQuote(null);
    setQuoteError(null);
  }
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    let cancelled = false;
    api
      .products(page, 12, category ?? undefined)
      .then((next) => {
        if (cancelled) return;
        setCatalog(next);
        setKnownProducts((current) => {
          const merged = { ...current };
          for (const product of next.items) merged[product.id] = product;
          return merged;
        });
      })
      .catch((caught: unknown) => {
        if (!cancelled) setQuoteError(caught instanceof Error ? caught.message : "Could not load products");
      });
    return () => {
      cancelled = true;
    };
  }, [page, category]);

  useEffect(() => {
    if (!customer || cart.length === 0) {
      setQuote(null);
      setQuoteError(null);
      return;
    }
    let cancelled = false;
    api
      .quote({
        email: customer.email,
        lines: cart,
        couponCode: appliedCoupon,
        deliveryCountry,
        currency: orderCurrency,
      })
      .then((next) => {
        if (!cancelled) {
          setQuote(next);
          setQuoteError(null);
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setQuote(null);
          setQuoteError(caught instanceof ApiError ? caught.message : "Could not price this order");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [customer, cart, appliedCoupon, deliveryCountry, orderCurrency]);

  if (loading) {
    return (
      <Card>
        <Skeleton width="40%" />
      </Card>
    );
  }

  if (error) return <p className="error">{error}</p>;

  if (!customer) return <SignInCard />;

  const signedIn = customer;
  const currency = orderCurrency;
  const activeCoupons = signedIn.coupons.filter((entry) => !entry.expired && !entry.consumed);

  function remember(nextCountry: Country, nextCurrency: Currency) {
    sessionStorage.setItem(
      choiceKey(signedIn.email),
      JSON.stringify({ deliveryCountry: nextCountry, currency: nextCurrency }),
    );
  }

  function chooseCountry(next: Country) {
    setDeliveryCountry(next);
    remember(next, orderCurrency);
  }

  function chooseCurrency(next: Currency) {
    setOrderCurrency(next);
    remember(deliveryCountry, next);
    setCart((current) =>
      current.filter((line) => {
        const product = knownProducts[line.productId];
        if (!product) return true;
        return (next === "GBP" ? product.gbpMinor : product.eurMinor) !== null;
      }),
    );
  }

  function add(product: Product) {
    setQuantityDrafts((current) => {
      if (!(product.id in current)) return current;
      const next = { ...current };
      delete next[product.id];
      return next;
    });
    setCart((current) => {
      const existing = current.find((line) => line.productId === product.id);
      if (!existing) return [...current, { productId: product.id, quantity: 1 }];
      return current.map((line) =>
        line.productId === product.id ? { ...line, quantity: line.quantity + 1 } : line,
      );
    });
  }

  function setQuantity(productId: string, quantity: number) {
    setQuantityDrafts((current) => {
      if (!(productId in current)) return current;
      const next = { ...current };
      delete next[productId];
      return next;
    });
    setCart((current) =>
      quantity < 1
        ? current.filter((line) => line.productId !== productId)
        : current.map((line) => (line.productId === productId ? { ...line, quantity } : line)),
    );
  }

  function editQuantity(productId: string, value: string) {
    if (value !== "" && !/^\d+$/.test(value)) return;
    setQuantityDrafts((current) => ({ ...current, [productId]: value }));
    const quantity = Number(value);
    if (!Number.isInteger(quantity) || quantity < 1) return;
    setCart((current) =>
      current.map((line) => (line.productId === productId ? { ...line, quantity } : line)),
    );
  }

  function applyCoupon() {
    const next = couponDraft.trim();
    setAppliedCoupon(next || null);
  }

  function removeCoupon() {
    setCouponDraft("");
    setAppliedCoupon(null);
  }

  function finishQuantityEdit(productId: string) {
    setQuantityDrafts((current) => {
      if (!(productId in current)) return current;
      const next = { ...current };
      delete next[productId];
      return next;
    });
  }

  async function place() {
    if (!customer || !quote) return;
    setPlacing(true);
    try {
      const order = await api.place({
        email: customer.email,
        lines: cart,
        couponCode: appliedCoupon,
        deliveryCountry,
        currency: orderCurrency,
      });
      setCart([]);
      setCouponDraft("");
      setAppliedCoupon(null);
      await refresh();
      navigate(`/orders/${order.id}`);
    } catch (caught) {
      toast.add({
        title: "Order was not placed",
        description: caught instanceof Error ? caught.message : "Try again",
      });
    } finally {
      setPlacing(false);
    }
  }

  return (
    <div className="stack">
      <Card className="customer-bar">
        <div className="customer-identity">
          <div className="customer-summary">
            <p className="customer-name">{customer.name}</p>
            <a className="order-email" href={`mailto:${customer.email}`}>
              {customer.email}
            </a>
          </div>
          <div className="customer-stats" aria-label="Order history">
            <p>
              <strong>{customer.completedOrdersCount}</strong>
              <span>Completed</span>
            </p>
            <p>
              <strong>{customer.abandonedOrdersCount}</strong>
              <span>Abandoned</span>
            </p>
          </div>
        </div>
        <div className="checkout-options">
          <fieldset>
            <legend>Deliver to</legend>
            <div className="segment" role="group" aria-label="Deliver to">
              {deliveryOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className="segment-option"
                  aria-pressed={deliveryCountry === option.value}
                  onClick={() => chooseCountry(option.value)}
                >
                  {option.label}
                  <span>{option.vat}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Prices in</legend>
            <div className="segment" role="group" aria-label="Prices in">
              {currencyOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className="segment-option"
                  aria-pressed={orderCurrency === option.value}
                  onClick={() => chooseCurrency(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        {activeCoupons.length > 0 ? (
          <div className="coupon-block">
            <p className="muted">Coupons</p>
            <ul className="coupon-list">
              {activeCoupons.map((entry) => (
                <li key={entry.code}>
                  <span className="coupon-code">{entry.code}</span>
                  <span>
                    {entry.discountPercentage}% off {entry.category ? categoryLabel[entry.category].toLowerCase() : "everything"}
                  </span>
                  {entry.category ? <Badge category={entry.category}>{categoryLabel[entry.category]}</Badge> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Card>

      <div className="split">
        <div className="catalog-tabs" role="tablist" aria-label="Product categories">
          {(
            [
              ["all", "All", null],
              ["furniture", "Furniture", "furniture"],
              ["electronics", "Electronics", "electronics"],
              ["none", "No category", "none"],
            ] as const
          ).map(([key, label, value]) => (
            <button
              key={key}
              type="button"
              role="tab"
              className="catalog-tab"
              aria-selected={category === value}
              onClick={() => {
                setCategory(value);
                setPage(1);
              }}
            >
              {label}
              {catalog ? <span>{catalog.counts[key]}</span> : null}
            </button>
          ))}
        </div>
        <div className="product-grid">
          {catalog === null ? (
            <Card>
              <Skeleton />
            </Card>
          ) : null}
          {(catalog?.items ?? []).map((product) => {
            const price = currency === "GBP" ? product.gbpMinor : product.eurMinor;
            const unavailable = price === null;
            const outOfStock = product.inStock <= 0 && !product.allowSellingWhenOutOfStock;
            return (
              <Card key={product.id} className="product-card">
                <p className="product-kicker">
                  {product.category ? (
                    <Badge category={product.category}>{categoryLabel[product.category]}</Badge>
                  ) : (
                    <Badge category="none">No category</Badge>
                  )}
                </p>
                <h2>{product.name}</h2>
                {unavailable ? (
                  <p>
                    <Badge status="unavailable">Unavailable</Badge>
                  </p>
                ) : (
                  <p className="price">{formatMinor(price, currency)}</p>
                )}
                <p className="muted product-desc">{product.shortDescription}</p>
                <p className="muted product-meta">
                  Stock {product.inStock}
                  {product.allowSellingWhenOutOfStock ? " · Available to order" : ""}
                  {outOfStock ? " · Out of stock" : ""}
                </p>
                <Button className="product-add" disabled={unavailable || outOfStock} onClick={() => add(product)}>
                  {unavailable ? "Cannot add" : "Add to order"}
                </Button>
              </Card>
            );
          })}
        </div>
        {catalog && catalog.total > catalog.pageSize ? (
          <nav className="pager" aria-label="Product pages">
            <Button
              variant="quiet"
              className="icon-button"
              aria-label="First page"
              disabled={page <= 1}
              onClick={() => setPage(1)}
            >
              <PageIcon>
                <path d="M6 5v14" />
                <path d="M18 6l-6 6 6 6" />
              </PageIcon>
            </Button>
            <Button
              variant="quiet"
              className="icon-button"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
            >
              <PageIcon>
                <path d="M15 6l-6 6 6 6" />
              </PageIcon>
            </Button>
            <p>
              {`${(page - 1) * catalog.pageSize + 1}–${Math.min(page * catalog.pageSize, catalog.total)} of ${catalog.total}`}
            </p>
            <Button
              variant="quiet"
              className="icon-button"
              aria-label="Next page"
              disabled={page * catalog.pageSize >= catalog.total}
              onClick={() => setPage((current) => current + 1)}
            >
              <PageIcon>
                <path d="M9 6l6 6-6 6" />
              </PageIcon>
            </Button>
            <Button
              variant="quiet"
              className="icon-button"
              aria-label="Last page"
              disabled={page * catalog.pageSize >= catalog.total}
              onClick={() => setPage(Math.ceil(catalog.total / catalog.pageSize))}
            >
              <PageIcon>
                <path d="M6 6l6 6-6 6" />
                <path d="M18 5v14" />
              </PageIcon>
            </Button>
          </nav>
        ) : null}

        <Card className="order-panel">
          <h2>Order</h2>
          {cart.length === 0 ? <p className="muted">Add a product to see the breakdown.</p> : null}
          <ul className="cart-lines">
            {cart.map((line) => {
              const product = knownProducts[line.productId];
              const name = product?.name ?? "Product";
              return (
                <li key={line.productId} className="cart-line">
                  <div className="cart-line-copy">
                    <p>{name}</p>
                    <Button variant="quiet" className="text-button" onClick={() => setQuantity(line.productId, 0)}>
                      Remove
                    </Button>
                  </div>
                  <div className="qty">
                    <Button
                      variant="quiet"
                      className="qty-step"
                      aria-label={`Decrease ${name} quantity`}
                      disabled={line.quantity <= 1}
                      onClick={() => setQuantity(line.productId, line.quantity - 1)}
                    >
                      −
                    </Button>
                    <Input
                      className="qty-input"
                      inputMode="numeric"
                      aria-label={`${name} quantity`}
                      value={quantityDrafts[line.productId] ?? String(line.quantity)}
                      onFocus={(event) => event.currentTarget.select()}
                      onBlur={() => finishQuantityEdit(line.productId)}
                      onValueChange={(value) => editQuantity(line.productId, value)}
                    />
                    <Button
                      variant="quiet"
                      className="qty-step"
                      aria-label={`Increase ${name} quantity`}
                      onClick={() => setQuantity(line.productId, line.quantity + 1)}
                    >
                      +
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          <FieldRoot>
            <Label>Coupon</Label>
            <div className="coupon-row">
              <Input
                value={appliedCoupon ?? couponDraft}
                readOnly={appliedCoupon !== null}
                onValueChange={setCouponDraft}
                placeholder="Optional code"
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !appliedCoupon) applyCoupon();
                }}
              />
              {appliedCoupon ? (
                <Button variant="quiet" className="coupon-remove" aria-label="Remove coupon" onClick={removeCoupon}>
                  ×
                </Button>
              ) : (
                <Button variant="quiet" className="coupon-check" aria-label="Check" onClick={applyCoupon}>
                  Check
                </Button>
              )}
            </div>
          </FieldRoot>
          {quoteError ? <p className="error">{quoteError}</p> : null}
          {quote ? <Breakdown quote={quote} /> : null}
          <Button disabled={!quote || placing} onClick={() => void place()}>
            Place order
          </Button>
        </Card>
      </div>
    </div>
  );
}

function PageIcon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

function Breakdown({ quote }: { quote: Quote }) {
  return (
    <dl className="totals">
      {quote.lines.map((line) => (
        <div key={line.productId}>
          <dt>
            {line.name} × {line.quantity} ex-VAT
          </dt>
          <dd>{formatMinor(line.exVatMinor, quote.currency)}</dd>
        </div>
      ))}
      <div>
        <dt>Discount</dt>
        <dd>{formatMinor(quote.discountMinor, quote.currency)}</dd>
      </div>
      <div>
        <dt>VAT {quote.vatRatePercent}%</dt>
        <dd>{formatMinor(quote.vatMinor, quote.currency)}</dd>
      </div>
      <div>
        <dt>Amount payable</dt>
        <dd data-payable={quote.payableMinor}>{formatMinor(quote.payableMinor, quote.currency)}</dd>
      </div>
    </dl>
  );
}
