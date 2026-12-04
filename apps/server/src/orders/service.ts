import {
  PricingError,
  isCategory,
  isCountry,
  isCurrency,
  parseConfirmationStatus,
  parseOrderStatus,
  parsePaymentStatus,
  payFailure,
  paySuccess,
  quoteOrder,
  refund,
  type Category,
  type ConfirmationStatus,
  type Country,
  type Currency,
  type OrderStatus,
  type PaymentStatus,
} from "@fena/domain";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { AppDb } from "../db/client.js";
import {
  confirmations,
  coupons,
  customers,
  orderLines,
  orders,
  paymentAttempts,
  products,
} from "../db/schema.js";
import { fail } from "../errors.js";
import { confirmationContent, refundContent } from "./confirmation.js";

type Executor = Pick<AppDb, "select" | "insert" | "update" | "delete">;

export type PlaceInput = {
  email: string;
  lines: { productId: string; quantity: number }[];
  couponCode?: string | null;
  deliveryCountry?: Country;
  currency?: Currency;
};

export type OrderLineView = {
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

export type OrderView = {
  id: string;
  email: string;
  deliveryCountry: Country;
  currency: Currency;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  couponCode: string | null;
  discountMinor: number;
  vatRatePercent: number;
  vatMinor: number;
  payableMinor: number;
  createdAt: string;
  lines: OrderLineView[];
  paymentAttempts: { outcome: "succeeded" | "failed"; createdAt: string }[];
  confirmation: { status: ConfirmationStatus; subject: string; body: string; createdAt: string } | null;
  refundNotice: { status: ConfirmationStatus; subject: string; body: string; createdAt: string } | null;
};

export type CustomerView = {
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

export type ProductView = {
  id: string;
  name: string;
  shortDescription: string;
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
  category: Category;
  gbpMinor: number | null;
  eurMinor: number | null;
};

type MergedLine = { productId: string; quantity: number };

function mergeLines(lines: PlaceInput["lines"]): MergedLine[] {
  if (lines.length === 0) fail("invalid_quantity");
  const quantities = new Map<string, number>();
  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) fail("invalid_quantity");
    quantities.set(line.productId, (quantities.get(line.productId) ?? 0) + line.quantity);
  }
  return [...quantities.entries()]
    .map(([productId, quantity]) => ({ productId, quantity }))
    .sort((left, right) => left.productId.localeCompare(right.productId));
}

function categoryOf(value: string | null): Category {
  if (!isCategory(value)) throw new Error(`Unexpected category: ${String(value)}`);
  return value;
}

function countryOf(value: string): Country {
  if (!isCountry(value)) throw new Error(`Unexpected country: ${value}`);
  return value;
}

function currencyOf(value: string): Currency {
  if (!isCurrency(value)) throw new Error(`Unexpected currency: ${value}`);
  return value;
}

async function loadDraft(db: Executor, input: PlaceInput & { lock: boolean }) {
  const email = input.email.trim();
  const couponCode = input.couponCode?.trim() || null;
  const merged = mergeLines(input.lines);

  const customerRows = await db.select().from(customers).where(eq(customers.email, email)).limit(1);
  const customer = customerRows[0];
  if (!customer) fail("unknown_customer");
  const country = input.deliveryCountry ?? countryOf(customer.deliveryCountry);
  const currency = input.currency ?? currencyOf(customer.orderCurrency);

  const ids = merged.map((line) => line.productId);
  const productQuery = db
    .select()
    .from(products)
    .where(inArray(products.id, ids))
    .orderBy(products.id);
  const productRows = input.lock ? await productQuery.for("update") : await productQuery;
  if (productRows.length !== ids.length) fail("unknown_product");
  const byId = new Map(productRows.map((product) => [product.id, product]));

  let coupon: {
    id: string;
    code: string;
    discountPercentage: number;
    category: Category;
  } | null = null;
  if (couponCode) {
    const couponRows = await db
      .select()
      .from(coupons)
      .where(and(eq(coupons.customerId, customer.id), eq(coupons.code, couponCode)))
      .limit(1);
    const row = couponRows[0];
    if (!row) fail("unknown_coupon");
    if (row.expired) fail("coupon_expired");
    if (row.consumedAt) fail("coupon_consumed");
    coupon = {
      id: row.id,
      code: row.code,
      discountPercentage: row.discountPercentage,
      category: categoryOf(row.category),
    };
  }

  const quoteLines = merged.map((line) => {
    const product = byId.get(line.productId);
    if (!product) fail("unknown_product");
    if (line.quantity > product.inStock && !product.allowSellingWhenOutOfStock) {
      fail("insufficient_stock");
    }
    const unitPriceMinor = currency === "GBP" ? product.gbpMinor : product.eurMinor;
    if (unitPriceMinor === null) fail("missing_price");
    return {
      productId: product.id,
      name: product.name,
      category: categoryOf(product.category),
      quantity: line.quantity,
      unitPriceMinor,
    };
  });

  let quote;
  try {
    quote = quoteOrder({
      country,
      lines: quoteLines,
      coupon: coupon
        ? {
            code: coupon.code,
            discountPercentage: coupon.discountPercentage,
            category: coupon.category,
          }
        : null,
    });
  } catch (error) {
    if (error instanceof PricingError) fail("coupon_not_applicable");
    throw error;
  }

  return { customer, country, currency, coupon, quote };
}

export async function listCustomers(db: AppDb): Promise<CustomerView[]> {
  const rows = await db.select().from(customers).orderBy(customers.name);
  const couponRows = await db.select().from(coupons);
  return rows.map((customer) => ({
    id: customer.id,
    name: customer.name,
    email: customer.email,
    deliveryCountry: countryOf(customer.deliveryCountry),
    orderCurrency: currencyOf(customer.orderCurrency),
    completedOrdersCount: customer.completedOrdersCount,
    abandonedOrdersCount: customer.abandonedOrdersCount,
    coupons: couponRows
      .filter((coupon) => coupon.customerId === customer.id)
      .map((coupon) => ({
        code: coupon.code,
        expired: coupon.expired,
        discountPercentage: coupon.discountPercentage,
        category: categoryOf(coupon.category),
        consumed: coupon.consumedAt !== null,
      })),
  }));
}

export async function listProducts(
  db: AppDb,
  query: { page: number; pageSize: number; category?: "furniture" | "electronics" | "none" },
): Promise<{
  items: ProductView[];
  page: number;
  pageSize: number;
  total: number;
  counts: { all: number; furniture: number; electronics: number; none: number };
}> {
  const grouped = await db
    .select({
      category: products.category,
      total: sql<number>`cast(count(*) as int)`,
    })
    .from(products)
    .groupBy(products.category);
  const counts = { all: 0, furniture: 0, electronics: 0, none: 0 };
  for (const row of grouped) {
    const total = Number(row.total);
    counts.all += total;
    if (row.category === "furniture" || row.category === "electronics") counts[row.category] = total;
    if (row.category === null) counts.none = total;
  }
  const rows = await db
    .select()
    .from(products)
    .where(
      query.category === "none"
        ? isNull(products.category)
        : query.category
          ? eq(products.category, query.category)
          : undefined,
    )
    .orderBy(products.name)
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);
  return {
    items: rows.map((product) => ({
      id: product.id,
      name: product.name,
      shortDescription: product.shortDescription,
      inStock: product.inStock,
      allowSellingWhenOutOfStock: product.allowSellingWhenOutOfStock,
      category: categoryOf(product.category),
      gbpMinor: product.gbpMinor,
      eurMinor: product.eurMinor,
    })),
    page: query.page,
    pageSize: query.pageSize,
    total: query.category ? counts[query.category] : counts.all,
    counts,
  };
}

export async function quotePlacement(db: AppDb, input: PlaceInput) {
  const draft = await loadDraft(db, { ...input, lock: false });
  return {
    deliveryCountry: draft.country,
    currency: draft.currency,
    couponCode: draft.coupon?.code ?? null,
    discountMinor: draft.quote.discountMinor,
    vatRatePercent: draft.quote.vatRatePercent,
    vatMinor: draft.quote.vatMinor,
    payableMinor: draft.quote.payableMinor,
    lines: draft.quote.lines,
  };
}

export async function placeOrder(db: AppDb, input: PlaceInput): Promise<OrderView> {
  return db.transaction(async (tx) => {
    const draft = await loadDraft(tx, { ...input, lock: true });
    for (const line of draft.quote.lines) {
      await tx
        .update(products)
        .set({ inStock: sql`${products.inStock} - ${line.quantity}` })
        .where(eq(products.id, line.productId));
    }

    const inserted = await tx
      .insert(orders)
      .values({
        customerId: draft.customer.id,
        email: draft.customer.email,
        deliveryCountry: draft.country,
        currency: draft.currency,
        orderStatus: "awaiting_payment",
        paymentStatus: "pending",
        couponId: draft.coupon?.id ?? null,
        couponCode: draft.coupon?.code ?? null,
        discountMinor: draft.quote.discountMinor,
        vatRatePercent: draft.quote.vatRatePercent,
        vatMinor: draft.quote.vatMinor,
        payableMinor: draft.quote.payableMinor,
      })
      .returning();
    const order = inserted[0];
    if (!order) throw new Error("Order insert returned no row");

    await tx.insert(orderLines).values(
      draft.quote.lines.map((line) => ({
        orderId: order.id,
        productId: line.productId,
        name: line.name,
        category: line.category,
        quantity: line.quantity,
        unitPriceMinor: line.unitPriceMinor,
        exVatMinor: line.exVatMinor,
        discountMinor: line.discountMinor,
        vatMinor: line.vatMinor,
        payableMinor: line.payableMinor,
      })),
    );

    return readOrder(tx, order.id);
  });
}

async function restoreStock(db: Executor, orderId: string) {
  const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, orderId));
  for (const line of lines) {
    await db
      .update(products)
      .set({ inStock: sql`${products.inStock} + ${line.quantity}` })
      .where(eq(products.id, line.productId));
  }
}

export async function attemptPayment(
  db: AppDb,
  orderId: string,
  outcome: "succeeded" | "failed",
): Promise<OrderView> {
  return db.transaction(async (tx) => {
    const locked = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update").limit(1);
    const order = locked[0];
    if (!order) fail("not_found", 404);
    const state = {
      orderStatus: parseOrderStatus(order.orderStatus),
      paymentStatus: parsePaymentStatus(order.paymentStatus),
    };

    if (outcome === "failed") {
      const decision = payFailure(state);
      if (!decision.ok) fail(decision.code);
      await tx.insert(paymentAttempts).values({ orderId, outcome: "failed" });
      return readOrder(tx, orderId);
    }

    const decision = paySuccess(state);
    if (!decision.ok) fail(decision.code);
    if (decision.effect === "idempotent") {
      await tx.insert(paymentAttempts).values({ orderId, outcome: "succeeded" });
      return readOrder(tx, orderId);
    }

    const updated = await tx
      .update(orders)
      .set({ orderStatus: "completed", paymentStatus: "paid", paidAt: sql`now()` })
      .where(and(eq(orders.id, orderId), eq(orders.paymentStatus, "pending")))
      .returning();
    if (updated.length === 0) {
      const fresh = await readOrder(tx, orderId);
      if (fresh.paymentStatus === "paid") return fresh;
      fail("payment_not_allowed");
    }

    await tx
      .update(customers)
      .set({ completedOrdersCount: sql`${customers.completedOrdersCount} + 1` })
      .where(eq(customers.id, order.customerId));
    if (order.couponId) {
      await tx
        .update(coupons)
        .set({ consumedAt: sql`now()` })
        .where(eq(coupons.id, order.couponId));
    }

    const view = await readOrder(tx, orderId);
    const content = confirmationContent(view);
    await tx.insert(confirmations).values({
      orderId,
      kind: "confirmation",
      status: "queued",
      attempts: 0,
      subject: content.subject,
      body: content.body,
    });
    await tx.insert(paymentAttempts).values({ orderId, outcome: "succeeded" });
    return readOrder(tx, orderId);
  });
}

export async function refundOrder(db: AppDb, orderId: string): Promise<OrderView> {
  return db.transaction(async (tx) => {
    const locked = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update").limit(1);
    const order = locked[0];
    if (!order) fail("not_found", 404);
    const decision = refund({
      orderStatus: parseOrderStatus(order.orderStatus),
      paymentStatus: parsePaymentStatus(order.paymentStatus),
    });
    if (!decision.ok) fail(decision.code);

    const updated = await tx
      .update(orders)
      .set({ orderStatus: "refunded", paymentStatus: "refunded", refundedAt: sql`now()` })
      .where(and(eq(orders.id, orderId), eq(orders.orderStatus, "completed"), eq(orders.paymentStatus, "paid")))
      .returning();
    if (updated.length === 0) fail("refund_not_allowed");
    await restoreStock(tx, orderId);
    if (order.couponId) {
      const stillPaid = await tx
        .select({ id: orders.id })
        .from(orders)
        .where(
          and(
            eq(orders.couponId, order.couponId),
            eq(orders.orderStatus, "completed"),
            eq(orders.paymentStatus, "paid"),
          ),
        )
        .limit(1);
      if (stillPaid.length === 0) {
        await tx.update(coupons).set({ consumedAt: null }).where(eq(coupons.id, order.couponId));
      }
    }
    const view = await readOrder(tx, orderId);
    const content = refundContent(view);
    await tx.insert(confirmations).values({
      orderId,
      kind: "refund",
      status: "queued",
      attempts: 0,
      subject: content.subject,
      body: content.body,
    });
    return readOrder(tx, orderId);
  });
}

export async function expireDueOrders(db: AppDb): Promise<number> {
  return db.transaction(async (tx) => {
    const due = await tx
      .select()
      .from(orders)
      .where(sql`${orders.paymentStatus} = 'pending' and ${orders.createdAt} <= now() - interval '10 minutes'`)
      .for("update", { skipLocked: true });

    let expired = 0;
    for (const order of due) {
      const updated = await tx
        .update(orders)
        .set({ orderStatus: "abandoned", paymentStatus: "expired", expiredAt: sql`now()` })
        .where(and(eq(orders.id, order.id), eq(orders.paymentStatus, "pending")))
        .returning({ id: orders.id });
      if (updated.length === 0) continue;
      await restoreStock(tx, order.id);
      await tx
        .update(customers)
        .set({ abandonedOrdersCount: sql`${customers.abandonedOrdersCount} + 1` })
        .where(eq(customers.id, order.customerId));
      expired += 1;
    }
    return expired;
  });
}

export async function listOrders(db: AppDb, email: string): Promise<OrderView[]> {
  const rows = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.email, email))
    .orderBy(desc(orders.createdAt));
  const views: OrderView[] = [];
  for (const row of rows) views.push(await readOrder(db, row.id));
  return views;
}

export async function getOrder(db: AppDb, orderId: string): Promise<OrderView> {
  return readOrder(db, orderId);
}

async function readOrder(db: Executor, orderId: string): Promise<OrderView> {
  const orderRows = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  const order = orderRows[0];
  if (!order) fail("not_found", 404);
  const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, orderId));
  const attempts = await db
    .select()
    .from(paymentAttempts)
    .where(eq(paymentAttempts.orderId, orderId))
    .orderBy(paymentAttempts.createdAt);
  const messageRows = await db.select().from(confirmations).where(eq(confirmations.orderId, orderId));
  const confirmation = messageRows.find((row) => row.kind === "confirmation") ?? null;
  const refundNotice = messageRows.find((row) => row.kind === "refund") ?? null;

  return {
    id: order.id,
    email: order.email,
    deliveryCountry: countryOf(order.deliveryCountry),
    currency: currencyOf(order.currency),
    orderStatus: parseOrderStatus(order.orderStatus),
    paymentStatus: parsePaymentStatus(order.paymentStatus),
    couponCode: order.couponCode,
    discountMinor: order.discountMinor,
    vatRatePercent: order.vatRatePercent,
    vatMinor: order.vatMinor,
    payableMinor: order.payableMinor,
    createdAt: order.createdAt.toISOString(),
    lines: lines.map((line) => ({
      productId: line.productId,
      name: line.name,
      category: categoryOf(line.category),
      quantity: line.quantity,
      unitPriceMinor: line.unitPriceMinor,
      exVatMinor: line.exVatMinor,
      discountMinor: line.discountMinor,
      vatMinor: line.vatMinor,
      payableMinor: line.payableMinor,
    })),
    paymentAttempts: attempts.map((attempt) => ({
      outcome: attempt.outcome === "failed" ? "failed" : "succeeded",
      createdAt: attempt.createdAt.toISOString(),
    })),
    confirmation: messageView(confirmation),
    refundNotice: messageView(refundNotice),
  };
}

function messageView(
  row: { status: string; subject: string; body: string; createdAt: Date } | null,
): OrderView["confirmation"] {
  if (!row) return null;
  return {
    status: parseConfirmationStatus(row.status),
    subject: row.subject,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
  };
}
