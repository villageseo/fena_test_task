import { AppError } from "./errors.js";
import { buildApp } from "./app.js";
import { createDb } from "./db/client.js";
import { coupons, customers, mailbox, products } from "./db/schema.js";
import { seedProducts } from "./db/seed-data.js";
import { seed } from "./db/seed.js";
import { deliverDueConfirmations } from "./delivery.js";
import { expireDueOrders, getOrder, placeOrder } from "./orders/service.js";
import type { OrderView, ProductView } from "./orders/service.js";
import { eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

const { db, queryClient } = createDb(process.env.DATABASE_URL);
const app = buildApp({ db });

beforeEach(async () => {
  await db.execute(
    sql`truncate table mailbox, confirmations, payment_attempts, order_lines, orders, coupons, products, customers restart identity cascade`,
  );
  await seed(db);
});

afterAll(async () => {
  await app.close();
  await queryClient.end();
});

describe("seed", () => {
  it("stays one row per email and product name when run twice", async () => {
    await seed(db);
    const customerRows = await db.select().from(customers);
    const productRows = await db.select().from(products);
    const couponRows = await db.select().from(coupons);
    expect(customerRows.filter((row) => row.email === "ada@example.com")).toHaveLength(1);
    expect(customerRows.filter((row) => row.email === "sean@example.com")).toHaveLength(1);
    expect(productRows.filter((row) => row.name === "Oak chair")).toHaveLength(1);
    expect(new Set(seedProducts.map((product) => product.name)).size).toBe(seedProducts.length);
    expect(productRows).toHaveLength(seedProducts.length);
    expect(seedProducts).toHaveLength(40);
    expect(couponRows).toHaveLength(4);
  });
});

describe("catalog", () => {
  it("returns a page of products and the total", async () => {
    const first = await app.inject({ method: "GET", url: "/products?page=1&pageSize=12" });
    expect(first.statusCode).toBe(200);
    const page = first.json<{ items: ProductView[]; page: number; pageSize: number; total: number }>();
    expect(page).toMatchObject({ page: 1, pageSize: 12, total: 40 });
    expect(page.items).toHaveLength(12);

    const second = await app.inject({ method: "GET", url: "/products?page=2&pageSize=12" });
    const next = second.json<typeof page>();
    const seen = new Set(page.items.map((product) => product.name));
    expect(next.items.every((product) => !seen.has(product.name))).toBe(true);

    const last = await app.inject({ method: "GET", url: "/products?page=4&pageSize=12" });
    expect(last.json<typeof page>().items).toHaveLength(4);
  });

  it("filters by category and keeps the full counts", async () => {
    const furnitureCount = seedProducts.filter((product) => product.category === "furniture").length;
    const electronicsCount = seedProducts.filter((product) => product.category === "electronics").length;
    const noneCount = seedProducts.filter((product) => product.category === null).length;
    const response = await app.inject({ method: "GET", url: "/products?category=furniture&pageSize=100" });
    const body = response.json<{
      items: ProductView[];
      total: number;
      counts: { all: number; furniture: number; electronics: number; none: number };
    }>();
    expect(body.total).toBe(furnitureCount);
    expect(body.counts).toEqual({
      all: seedProducts.length,
      furniture: furnitureCount,
      electronics: electronicsCount,
      none: noneCount,
    });
    expect(body.items.every((product) => product.category === "furniture")).toBe(true);

    const uncategorized = await app.inject({ method: "GET", url: "/products?category=none&pageSize=100" });
    const blank = uncategorized.json<typeof body>();
    expect(blank.total).toBe(noneCount);
    expect(blank.items.every((product) => product.category === null)).toBe(true);

    const second = await app.inject({ method: "GET", url: "/products?category=electronics&page=2&pageSize=12" });
    const page = second.json<typeof body>();
    expect(page.total).toBe(electronicsCount);
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items.every((product) => product.category === "electronics")).toBe(true);
  });
});

describe("placement", () => {
  it("rejects an unknown email and leaves stock unchanged", async () => {
    const before = await stock("Oak chair");
    const response = await postOrder(app, {
      email: "missing@example.com",
      lines: [{ productId: (await catalog()).get("Oak chair")!.id, quantity: 1 }],
    });
    expect(response.statusCode).toBe(422);
    expect(response.json()).toMatchObject({ code: "unknown_customer" });
    expect(await stock("Oak chair")).toBe(before);
  });

  it("rejects an empty order", async () => {
    const response = await postOrder(app, { email: "ada@example.com", lines: [] });
    expect(response.statusCode).toBe(422);
    expect(response.json()).toMatchObject({ code: "invalid_quantity" });
  });

  it("rejects a non-positive quantity", async () => {
    const chair = (await catalog()).get("Oak chair")!;
    const response = await postOrder(app, {
      email: "ada@example.com",
      lines: [{ productId: chair.id, quantity: 0 }],
    });
    expect(response.statusCode).toBe(422);
    expect(response.json()).toMatchObject({ code: "invalid_quantity" });
    expect(await stock("Oak chair")).toBe(5);
  });

  it("rejects a product with no price in the customer currency", async () => {
    const gadget = (await catalog()).get("UK-only gadget")!;
    const before = await stock("UK-only gadget");
    const response = await postOrder(app, {
      email: "sean@example.com",
      lines: [{ productId: gadget.id, quantity: 1 }],
    });
    expect(response.statusCode).toBe(422);
    expect(response.json()).toMatchObject({ code: "missing_price" });
    expect(await stock("UK-only gadget")).toBe(before);
  });

  it("rejects an expired coupon, someone else's coupon, and a coupon that matches nothing", async () => {
    const chair = (await catalog()).get("Oak chair")!;
    const before = await stock("Oak chair");
    const expired = await postOrder(app, {
      email: "ada@example.com",
      lines: [{ productId: chair.id, quantity: 1 }],
      couponCode: "OLD15",
    });
    const foreign = await postOrder(app, {
      email: "ada@example.com",
      lines: [{ productId: chair.id, quantity: 1 }],
      couponCode: "TECH5",
    });
    const mismatch = await postOrder(app, {
      email: "sean@example.com",
      lines: [{ productId: chair.id, quantity: 1 }],
      couponCode: "TECH5",
    });
    expect(expired.json()).toMatchObject({ code: "coupon_expired" });
    expect(foreign.json()).toMatchObject({ code: "unknown_coupon" });
    expect(mismatch.json()).toMatchObject({ code: "coupon_not_applicable" });
    expect(await stock("Oak chair")).toBe(before);
  });

  it("copies the customer country and currency, merges lines, and snapshots the price", async () => {
    const chair = (await catalog()).get("Oak chair")!;
    const response = await postOrder(app, {
      email: "ada@example.com",
      lines: [
        { productId: chair.id, quantity: 1 },
        { productId: chair.id, quantity: 2 },
      ],
      couponCode: "SAVE10",
    });
    expect(response.statusCode).toBe(201);
    const body = response.json<OrderView>();
    expect(body.deliveryCountry).toBe("GB");
    expect(body.currency).toBe("GBP");
    expect(body.orderStatus).toBe("awaiting_payment");
    expect(body.paymentStatus).toBe("pending");
    expect(body.lines).toHaveLength(1);
    expect(body.lines[0]).toMatchObject({ quantity: 3, unitPriceMinor: 4500 });
    expect(body.payableMinor).toBe(14580);
    expect(Number.isInteger(body.payableMinor)).toBe(true);
    expect(await stock("Oak chair")).toBe(2);

    await db.update(products).set({ gbpMinor: 1 }).where(eq(products.id, chair.id));
    const again = await app.inject({
      method: "GET",
      url: `/orders/${body.id}`,
      headers: customerHeader(),
    });
    expect(again.json<OrderView>().lines[0]?.unitPriceMinor).toBe(4500);
  });

  it("keeps a GB delivery when the customer is charged in EUR", async () => {
    await db.insert(customers).values({
      name: "Eur Brit",
      email: "eur@example.com",
      deliveryCountry: "GB",
      orderCurrency: "EUR",
      completedOrdersCount: 0,
      abandonedOrdersCount: 0,
    });
    const chair = (await catalog()).get("Oak chair")!;
    const response = await postOrder(app, {
      email: "eur@example.com",
      lines: [{ productId: chair.id, quantity: 1 }],
    });
    expect(response.statusCode).toBe(201);
    expect(response.json<OrderView>()).toMatchObject({
      deliveryCountry: "GB",
      currency: "EUR",
      vatRatePercent: 20,
      payableMinor: 6240,
    });
  });

  it("stores a chosen delivery country and currency without changing the customer", async () => {
    const chair = (await catalog()).get("Oak chair")!;
    const response = await postOrder(app, {
      email: "sean@example.com",
      lines: [{ productId: chair.id, quantity: 1 }],
      deliveryCountry: "GB",
      currency: "GBP",
    });
    expect(response.statusCode).toBe(201);
    expect(response.json<OrderView>()).toMatchObject({
      deliveryCountry: "GB",
      currency: "GBP",
      vatRatePercent: 20,
      payableMinor: 5400,
    });
    const rows = await app.inject({ method: "GET", url: "/customers" });
    const sean = rows.json<{ email: string; deliveryCountry: string; orderCurrency: string }[]>().find(
      (row) => row.email === "sean@example.com",
    );
    expect(sean).toMatchObject({ deliveryCountry: "IE", orderCurrency: "EUR" });
  });

  it("quotes without reserving stock", async () => {
    const chair = (await catalog()).get("Oak chair")!;
    const response = await app.inject({
      method: "POST",
      url: "/orders/quote",
      payload: { email: "sean@example.com", lines: [{ productId: chair.id, quantity: 1 }] },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ currency: "EUR", vatMinor: 1196, payableMinor: 6396 });
    expect(await stock("Oak chair")).toBe(5);
  });
});

describe("inventory", () => {
  it("reserves stock, rejects an empty shelf, and allows oversell", async () => {
    const items = await catalog();
    const reserved = await postOrder(app, {
      email: "ada@example.com",
      lines: [{ productId: items.get("Oak chair")!.id, quantity: 2 }],
    });
    expect(reserved.statusCode).toBe(201);
    expect(await stock("Oak chair")).toBe(3);

    const lampBefore = await stock("Desk lamp");
    const lamp = await postOrder(app, {
      email: "ada@example.com",
      lines: [{ productId: items.get("Desk lamp")!.id, quantity: 1 }],
    });
    expect(lamp.json()).toMatchObject({ code: "insufficient_stock" });
    expect(await stock("Desk lamp")).toBe(lampBefore);

    const cable = await postOrder(app, {
      email: "ada@example.com",
      lines: [{ productId: items.get("USB cable")!.id, quantity: 1 }],
    });
    expect(cable.statusCode).toBe(201);
    expect(await stock("USB cable")).toBe(-1);
  });

  it("lets only one of two simultaneous orders take the last unit", async () => {
    const chair = (await catalog()).get("Oak chair")!;
    await db.update(products).set({ inStock: 1 }).where(eq(products.id, chair.id));
    const attempts = await Promise.all(
      [0, 1].map(() =>
        placeOrder(db, {
          email: "ada@example.com",
          lines: [{ productId: chair.id, quantity: 1 }],
        }).then(
          () => "placed" as const,
          (error: unknown) => error,
        ),
      ),
    );
    const placed = attempts.filter((result) => result === "placed");
    const rejected = attempts.filter((result) => result instanceof AppError);
    expect(placed).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as AppError).code).toBe("insufficient_stock");
    expect(await stock("Oak chair")).toBe(0);
  });
});

describe("payment, expiry, confirmation, and refunds", () => {
  it("records a failed attempt without changing stock, counts, or confirmation", async () => {
    const created = await placeChair();
    const before = await customer("ada@example.com");
    const response = await pay(created.id, "failed");
    expect(response.statusCode).toBe(200);
    const body = response.json<OrderView>();
    expect(body.orderStatus).toBe("awaiting_payment");
    expect(body.paymentStatus).toBe("pending");
    expect(body.paymentAttempts.map((attempt) => attempt.outcome)).toEqual(["failed"]);
    expect(body.confirmation).toBeNull();
    expect(await stock("Oak chair")).toBe(4);
    expect(await customer("ada@example.com")).toMatchObject({
      completedOrdersCount: before.completedOrdersCount,
      abandonedOrdersCount: before.abandonedOrdersCount,
    });
  });

  it("pays once, queues one confirmation, and ignores a second success", async () => {
    const created = await placeChair("SAVE10");
    const response = await pay(created.id, "succeeded");
    expect(response.statusCode).toBe(200);
    const paid = response.json<OrderView>();
    expect(paid.orderStatus).toBe("completed");
    expect(paid.paymentStatus).toBe("paid");
    expect(paid.confirmation?.status).toBe("queued");
    expect(paid.confirmation?.body).toContain("Oak chair x1");
    expect(paid.confirmation?.body).toContain(`Discount: ${paid.discountMinor}`);
    expect(paid.confirmation?.body).toContain(`VAT (${paid.vatRatePercent}%): ${paid.vatMinor}`);
    expect(paid.confirmation?.body).toContain(`Amount payable: ${paid.payableMinor}`);
    expect(await db.select().from(mailbox)).toHaveLength(0);
    expect((await customer("ada@example.com")).completedOrdersCount).toBe(3);

    const stockAfterPay = await stock("Oak chair");
    const again = await pay(created.id, "succeeded");
    const repeat = again.json<OrderView>();
    expect(repeat.orderStatus).toBe("completed");
    expect(repeat.confirmation?.status).toBe("queued");
    expect(repeat.confirmation?.body).toBe(paid.confirmation?.body);
    expect(await stock("Oak chair")).toBe(stockAfterPay);
    expect((await customer("ada@example.com")).completedOrdersCount).toBe(3);

    const consumed = await postOrder(app, {
      email: "ada@example.com",
      lines: [{ productId: created.lines[0]!.productId, quantity: 1 }],
      couponCode: "SAVE10",
    });
    expect(consumed.json()).toMatchObject({ code: "coupon_consumed" });
  });

  it("rejects payment after expiry and leaves a paid order alone when the window elapses", async () => {
    const unpaid = await placeChair("SAVE10");
    await age(unpaid.id);
    await expireDueOrders(db);
    const expired = await getOrder(db, unpaid.id);
    expect(expired).toMatchObject({ orderStatus: "abandoned", paymentStatus: "expired", confirmation: null });
    expect(await stock("Oak chair")).toBe(5);
    expect((await customer("ada@example.com")).abandonedOrdersCount).toBe(2);
    const late = await pay(unpaid.id, "succeeded");
    expect(late.statusCode).toBe(422);
    expect(late.json()).toMatchObject({ code: "payment_not_allowed" });
    expect((await getOrder(db, unpaid.id)).paymentStatus).toBe("expired");

    const reusable = await placeChair("SAVE10");
    expect(reusable.couponCode).toBe("SAVE10");

    const paid = await placeChair();
    await pay(paid.id, "succeeded");
    await age(paid.id);
    await expireDueOrders(db);
    const stillPaid = await getOrder(db, paid.id);
    expect(stillPaid).toMatchObject({ orderStatus: "completed", paymentStatus: "paid" });
    expect(stillPaid.confirmation?.status).toBe("queued");
  });

  it("ends an overlapping expiry and payment in exactly one terminal state", async () => {
    const created = await placeChair();
    await age(created.id);
    await Promise.all([
      pay(created.id, "succeeded").then(
        () => undefined,
        () => undefined,
      ),
      expireDueOrders(db),
    ]);
    const view = await getOrder(db, created.id);
    const ada = await customer("ada@example.com");
    if (view.paymentStatus === "paid") {
      expect(view.orderStatus).toBe("completed");
      expect(view.confirmation?.status).toBe("queued");
      expect(await stock("Oak chair")).toBe(4);
      expect(ada.completedOrdersCount).toBe(3);
      expect(ada.abandonedOrdersCount).toBe(1);
    } else {
      expect(view).toMatchObject({ orderStatus: "abandoned", paymentStatus: "expired", confirmation: null });
      expect(await stock("Oak chair")).toBe(5);
      expect(ada.completedOrdersCount).toBe(2);
      expect(ada.abandonedOrdersCount).toBe(2);
    }
  });

  it("delivers after a restart, retries a temporary failure, and gives up without undoing payment", async () => {
    const created = await placeChair();
    await pay(created.id, "succeeded");
    expect((await getOrder(db, created.id)).confirmation?.status).toBe("queued");
    expect(await db.select().from(mailbox)).toHaveLength(0);

    await deliverDueConfirmations(db, async () => undefined, { backoffMs: () => 0 });
    expect((await getOrder(db, created.id)).confirmation?.status).toBe("delivered");
    expect((await getOrder(db, created.id)).orderStatus).toBe("completed");

    const retryOrder = await placeChair();
    await pay(retryOrder.id, "succeeded");
    let attempts = 0;
    await deliverDueConfirmations(
      db,
      async () => {
        attempts += 1;
        if (attempts === 1) throw new Error("temporary");
      },
      { backoffMs: () => 0 },
    );
    expect((await getOrder(db, retryOrder.id)).confirmation?.status).toBe("delivered");
    expect((await getOrder(db, retryOrder.id)).paymentStatus).toBe("paid");

    const doomed = await placeChair();
    await pay(doomed.id, "succeeded");
    await deliverDueConfirmations(
      db,
      async () => {
        throw new Error("down");
      },
      { backoffMs: () => 0 },
    );
    const givenUp = await getOrder(db, doomed.id);
    expect(givenUp.confirmation?.status).toBe("undelivered");
    expect(givenUp).toMatchObject({ orderStatus: "completed", paymentStatus: "paid" });
  });

  it("refunds a paid order once and refuses the other states", async () => {
    const created = await placeChair("SAVE10");
    await pay(created.id, "succeeded");
    const stockAfterPay = await stock("Oak chair");
    const refunded = await app.inject({
      method: "POST",
      url: `/orders/${created.id}/refunds`,
      headers: customerHeader(),
    });
    expect(refunded.statusCode).toBe(200);
    const body = refunded.json<OrderView>();
    expect(body).toMatchObject({
      orderStatus: "refunded",
      paymentStatus: "refunded",
      payableMinor: created.payableMinor,
    });
    expect(body.refundNotice).toMatchObject({ status: "queued", subject: `Refund ${created.id}` });
    expect(body.refundNotice?.body).toContain("Oak chair x1");
    expect(body.refundNotice?.body).toContain(`Amount refunded: ${body.payableMinor}`);
    expect(body.confirmation?.subject).toBe(`Order confirmation ${created.id}`);
    await deliverDueConfirmations(db, async () => {});
    const sent = await getOrder(db, created.id);
    expect(sent.refundNotice?.status).toBe("delivered");
    expect(sent.orderStatus).toBe("refunded");
    expect(await stock("Oak chair")).toBe(stockAfterPay + 1);
    expect((await customer("ada@example.com")).completedOrdersCount).toBe(3);

    const second = await app.inject({
      method: "POST",
      url: `/orders/${created.id}/refunds`,
      headers: customerHeader(),
    });
    expect(second.statusCode).toBe(422);
    expect((await getOrder(db, created.id)).refundNotice?.status).toBe("delivered");
    expect(await stock("Oak chair")).toBe(stockAfterPay + 1);
    const listed = await app.inject({ method: "GET", url: "/customers" });
    const ada = listed
      .json<{ email: string; coupons: { code: string; consumed: boolean }[] }[]>()
      .find((row) => row.email === "ada@example.com");
    expect(ada?.coupons.find((coupon) => coupon.code === "SAVE10")?.consumed).toBe(false);
    const reused = await placeChair("SAVE10");
    expect(reused.couponCode).toBe("SAVE10");

    const open = await placeChair();
    const unpaid = await app.inject({
      method: "POST",
      url: `/orders/${open.id}/refunds`,
      headers: customerHeader(),
    });
    expect(unpaid.statusCode).toBe(422);
    expect((await getOrder(db, open.id)).orderStatus).toBe("awaiting_payment");

    await age(open.id);
    await expireDueOrders(db);
    const abandoned = await app.inject({
      method: "POST",
      url: `/orders/${open.id}/refunds`,
      headers: customerHeader(),
    });
    expect(abandoned.statusCode).toBe(422);
    expect((await getOrder(db, open.id)).orderStatus).toBe("abandoned");
  });

  it("keeps a shared coupon used until every paid order that used it is refunded", async () => {
    const first = await placeChair("SAVE10");
    const second = await placeChair("SAVE10");
    expect((await pay(first.id, "succeeded")).statusCode).toBe(200);
    expect((await pay(second.id, "succeeded")).statusCode).toBe(200);

    const refundFirst = await app.inject({
      method: "POST",
      url: `/orders/${first.id}/refunds`,
      headers: customerHeader(),
    });
    expect(refundFirst.statusCode).toBe(200);
    const blocked = await postOrder(app, {
      email: "ada@example.com",
      lines: [{ productId: first.lines[0]!.productId, quantity: 1 }],
      couponCode: "SAVE10",
    });
    expect(blocked.statusCode).toBe(422);
    expect(blocked.json()).toMatchObject({ code: "coupon_consumed" });

    const refundSecond = await app.inject({
      method: "POST",
      url: `/orders/${second.id}/refunds`,
      headers: customerHeader(),
    });
    expect(refundSecond.statusCode).toBe(200);
    expect((await placeChair("SAVE10")).couponCode).toBe("SAVE10");
  });

  it("lists only the signed-in customer's orders", async () => {
    const created = await placeChair();
    const missing = await app.inject({ method: "GET", url: "/orders" });
    expect(missing.statusCode).toBe(401);
    expect(missing.json()).toMatchObject({ code: "sign_in_required" });

    const own = await app.inject({
      method: "GET",
      url: "/orders",
      headers: customerHeader("ada@example.com"),
    });
    expect(own.statusCode).toBe(200);
    const body = own.json<OrderView[]>();
    expect(body.some((order) => order.id === created.id)).toBe(true);
    expect(body.every((order) => order.email === "ada@example.com")).toBe(true);

    const other = await app.inject({
      method: "GET",
      url: "/orders",
      headers: customerHeader("sean@example.com"),
    });
    expect(other.statusCode).toBe(200);
    expect(other.json<OrderView[]>().some((order) => order.id === created.id)).toBe(false);

    const hidden = await app.inject({
      method: "GET",
      url: `/orders/${created.id}`,
      headers: customerHeader("sean@example.com"),
    });
    expect(hidden.statusCode).toBe(404);

    const blockedPay = await app.inject({
      method: "POST",
      url: `/orders/${created.id}/payment-attempts`,
      headers: customerHeader("sean@example.com"),
      payload: { outcome: "failed" },
    });
    expect(blockedPay.statusCode).toBe(404);
    expect((await getOrder(db, created.id)).paymentStatus).toBe("pending");

    const blockedRefund = await app.inject({
      method: "POST",
      url: `/orders/${created.id}/refunds`,
      headers: customerHeader("sean@example.com"),
    });
    expect(blockedRefund.statusCode).toBe(404);
  });
});

async function catalog(): Promise<Map<string, ProductView>> {
  const response = await app.inject({ method: "GET", url: "/products?pageSize=100" });
  const products = response.json<{ items: ProductView[] }>().items;
  return new Map(products.map((product) => [product.name, product]));
}

async function customer(email: string) {
  const response = await app.inject({ method: "GET", url: "/customers" });
  const rows = response.json<
    { email: string; completedOrdersCount: number; abandonedOrdersCount: number }[]
  >();
  const found = rows.find((row) => row.email === email);
  if (!found) throw new Error(`Missing customer ${email}`);
  return found;
}

function postOrder(
  server: FastifyInstance,
  payload: {
    email: string;
    lines: { productId: string; quantity: number }[];
    couponCode?: string;
    deliveryCountry?: "GB" | "IE";
    currency?: "GBP" | "EUR";
  },
) {
  return server.inject({ method: "POST", url: "/orders", payload });
}

async function placeChair(couponCode?: string): Promise<OrderView> {
  const chair = (await catalog()).get("Oak chair")!;
  const response = await postOrder(app, {
    email: "ada@example.com",
    lines: [{ productId: chair.id, quantity: 1 }],
    ...(couponCode ? { couponCode } : {}),
  });
  expect(response.statusCode).toBe(201);
  return response.json<OrderView>();
}

function customerHeader(email = "ada@example.com") {
  return { "x-customer-email": email };
}

function pay(id: string, outcome: "succeeded" | "failed") {
  return app.inject({
    method: "POST",
    url: `/orders/${id}/payment-attempts`,
    headers: customerHeader(),
    payload: { outcome },
  });
}

function age(id: string) {
  return db.execute(
    sql`update orders set created_at = now() - interval '10 minutes' - interval '1 second' where id = ${id}`,
  );
}

async function stock(name: string): Promise<number> {
  const [row] = await db.select({ inStock: products.inStock }).from(products).where(eq(products.name, name));
  if (!row) throw new Error(`Missing product ${name}`);
  return row.inStock;
}
