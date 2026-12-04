export type Category = "furniture" | "electronics" | null;
export type Country = "GB" | "IE";
export type Currency = "GBP" | "EUR";
export type OrderStatus = "awaiting_payment" | "completed" | "abandoned" | "refunded";
export type PaymentStatus = "pending" | "paid" | "expired" | "refunded";
export type ConfirmationStatus = "queued" | "retrying" | "delivered" | "undelivered";

export type Customer = {
  id: string;
  name: string;
  email: string;
  deliveryCountry: Country;
  orderCurrency: Currency;
  completedOrdersCount: number;
  abandonedOrdersCount: number;
  coupons: {
    code: string;
    expired: boolean;
    discountPercentage: number;
    category: Category;
    consumed: boolean;
  }[];
};

export type Product = {
  id: string;
  name: string;
  shortDescription: string;
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
  category: Category;
  gbpMinor: number | null;
  eurMinor: number | null;
};

export type ProductPage = {
  items: Product[];
  page: number;
  pageSize: number;
  total: number;
  counts: { all: number; furniture: number; electronics: number; none: number };
};

export type OrderLine = {
  productId: string;
  name: string;
  category: Category;
  quantity: number;
  unitPriceMinor: number;
  exVatMinor: number;
  discountMinor: number;
  vatMinor: number;
  payableMinor: number;
};

export type Quote = {
  deliveryCountry: Country;
  currency: Currency;
  couponCode: string | null;
  discountMinor: number;
  vatRatePercent: number;
  vatMinor: number;
  payableMinor: number;
  lines: OrderLine[];
};

export type Order = Quote & {
  id: string;
  email: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  createdAt: string;
  paymentAttempts: { outcome: "succeeded" | "failed"; createdAt: string }[];
  confirmation: { status: ConfirmationStatus; subject: string; body: string; createdAt: string } | null;
  refundNotice: { status: ConfirmationStatus; subject: string; body: string; createdAt: string } | null;
};

export class ApiError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.code = code;
  }
}

const baseUrl = import.meta.env.VITE_API_URL ?? "http://localhost:3001";
const storageKey = "fena.customerEmail";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const email = sessionStorage.getItem(storageKey);
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      accept: "application/json",
      ...(email ? { "x-customer-email": email } : {}),
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const body = (await response.json()) as { code?: string; message?: string };
  if (!response.ok) {
    throw new ApiError(body.code ?? "request_failed", body.message ?? "Request failed");
  }
  return body as T;
}

export type PlaceBody = {
  email: string;
  lines: { productId: string; quantity: number }[];
  couponCode?: string | null;
  deliveryCountry?: Country;
  currency?: Currency;
};

export const api = {
  customers: () => request<Customer[]>("/customers"),
  products: (page = 1, pageSize = 12, category?: "furniture" | "electronics" | "none") => {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (category) params.set("category", category);
    return request<ProductPage>(`/products?${params}`);
  },
  quote: (body: PlaceBody) => request<Quote>("/orders/quote", { method: "POST", body: JSON.stringify(body) }),
  place: (body: PlaceBody) => request<Order>("/orders", { method: "POST", body: JSON.stringify(body) }),
  orders: () => request<Order[]>("/orders"),
  order: (id: string) => request<Order>(`/orders/${id}`),
  pay: (id: string, outcome: "succeeded" | "failed") =>
    request<Order>(`/orders/${id}/payment-attempts`, {
      method: "POST",
      body: JSON.stringify({ outcome }),
    }),
  refund: (id: string) => request<Order>(`/orders/${id}/refunds`, { method: "POST" }),
};
