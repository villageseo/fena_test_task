import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const customers = pgTable("customers", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  deliveryCountry: text("delivery_country").notNull(),
  orderCurrency: text("order_currency").notNull(),
  completedOrdersCount: integer("completed_orders_count").notNull(),
  abandonedOrdersCount: integer("abandoned_orders_count").notNull(),
});

export const coupons = pgTable(
  "coupons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id),
    code: text("code").notNull(),
    expired: boolean("expired").notNull(),
    discountPercentage: integer("discount_percentage").notNull(),
    category: text("category"),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("coupons_customer_code_idx").on(table.customerId, table.code)],
);

export const products = pgTable("products", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  shortDescription: text("short_description").notNull(),
  inStock: integer("in_stock").notNull(),
  allowSellingWhenOutOfStock: boolean("allow_selling_when_out_of_stock").notNull(),
  category: text("category"),
  gbpMinor: integer("gbp_minor"),
  eurMinor: integer("eur_minor"),
});

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id),
    email: text("email").notNull(),
    deliveryCountry: text("delivery_country").notNull(),
    currency: text("currency").notNull(),
    orderStatus: text("order_status").notNull(),
    paymentStatus: text("payment_status").notNull(),
    couponId: uuid("coupon_id").references(() => coupons.id),
    couponCode: text("coupon_code"),
    discountMinor: integer("discount_minor").notNull(),
    vatRatePercent: integer("vat_rate_percent").notNull(),
    vatMinor: integer("vat_minor").notNull(),
    payableMinor: integer("payable_minor").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    expiredAt: timestamp("expired_at", { withTimezone: true }),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
  },
  (table) => [index("orders_payment_due_idx").on(table.paymentStatus, table.createdAt)],
);

export const orderLines = pgTable("order_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id),
  productId: uuid("product_id")
    .notNull()
    .references(() => products.id),
  name: text("name").notNull(),
  category: text("category"),
  quantity: integer("quantity").notNull(),
  unitPriceMinor: integer("unit_price_minor").notNull(),
  exVatMinor: integer("ex_vat_minor").notNull(),
  discountMinor: integer("discount_minor").notNull(),
  vatMinor: integer("vat_minor").notNull(),
  payableMinor: integer("payable_minor").notNull(),
});

export const paymentAttempts = pgTable("payment_attempts", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id),
  outcome: text("outcome").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const confirmations = pgTable(
  "confirmations",
  {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id),
  kind: text("kind").notNull().default("confirmation"),
  status: text("status").notNull(),
  attempts: integer("attempts").notNull().default(0),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
  lastError: text("last_error"),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("confirmations_order_kind_idx").on(table.orderId, table.kind)],
);

export const mailbox = pgTable("mailbox", {
  id: uuid("id").primaryKey().defaultRandom(),
  confirmationId: uuid("confirmation_id")
    .notNull()
    .references(() => confirmations.id),
  toEmail: text("to_email").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
