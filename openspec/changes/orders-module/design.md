# Design

## Context

See `proposal.md` for why this change exists. The behavior contract is in `specs/`. This document records how to build it.

The brief supplies customer and product shapes and no seed rows. Customers have `deliveryCountry` (`GB` or `IE`), `orderCurrency` (`GBP` or `EUR`), order counts, and coupons (`code`, `expired`, `discountPercentage`, `category` of `furniture`, `electronics`, or null). Products have stock, `allowSellingWhenOutOfStock`, a category, and optional ex-VAT `gbpMinor` and `eurMinor` prices. Standard VAT is 20% in the UK and 23% in Ireland.

The application runs locally. The production shape is designed, not deployed.

## Goals / Non-Goals

**Goals:**

- Two operating-system processes share one Postgres database: an HTTP API and a worker.
- Successful payment, stock, coupon consumption, customer counters, and the confirmation row commit together.
- Expiry and confirmation delivery survive a process restart and stay correct if more than one worker runs.
- The storefront can complete the order-browsing scenarios with accessible components and plain CSS.
- Each spec scenario has a unit test, an integration test, or a named UI check in `tasks.md`.

**Non-Goals:**

- Authentication, customer administration, and product administration.
- Partial refunds, currency conversion, and editing an order after placement.
- A live payment provider or a live email provider.
- Tailwind, Redis, a separate queue product, and a microservice split.
- Playwright. API and domain tests carry the lifecycle; the storefront gets Testing Library plus a manual viewport pass.

## Decisions

### Two processes and a Postgres outbox

The API handles commands and queries. The worker polls for orders whose payment window has elapsed and for confirmations waiting to be delivered. Both can run as more than one instance.

A successful payment inserts the confirmation row in the same database transaction as the status change. The worker claims due rows with a conditional update, so two workers cannot both apply expiry or both send the same confirmation. Expiry uses the database clock: unpaid orders with `created_at` at least 10 minutes ago. Tests insert an order with `created_at` already 10 minutes in the past and run one worker pass. The shipped window stays 10 minutes.

Local email delivery appends to a mailbox table and a log line. The sender is a replaceable function. Tests fail it a fixed number of times. Delivery is attempted up to 5 times with backoff, then marked undelivered. The order stays paid.

**Alternative considered:** timers and email inside the API process. A restart drops both, and two instances can expire or send twice.

**Alternative considered:** Redis and BullMQ delayed jobs. That adds a service the assessment does not need. The production diagram shows a real queue in place of the outbox poll. The local processes already demonstrate the behavior.

Refunds stay on the request path. The brief does not ask for asynchronous refunds, and the confirmation path already proves that a side effect must not block or undo the money movement.

### Module layout

pnpm workspace:

- `packages/domain` — money, VAT, coupons, and allowed status transitions. No framework imports.
- `apps/server` — Fastify API (`src/api.ts`) and worker (`src/worker.ts`), Drizzle, Zod, and the use cases. One package, two processes, so the outbox code is not copied.
- `apps/web` — Vite and React.

**Alternative considered:** separate `apps/api` and `apps/worker` packages. The boundary looks cleaner and duplicates the database layer.

**Alternative considered:** NestJS. The module map would be familiar, and this feature is small enough that Fastify plus a domain package is easier to read in review.

**Alternative considered:** Prisma or Kysely. Drizzle keeps the conditional `UPDATE … WHERE status = 'pending'` in view, which is the statement the races depend on.

### Money

Amounts stay integers from the database to the API. The UI is the only place that formats them. Discount and VAT use integer half-away-from-zero rounding per line: for a positive amount, `(amount * percent + 50) / 100` with integer division. The numeric scenarios in the pricing spec are the rounding contract.

### HTTP shape

Business rejections use HTTP 422 and a stable `code`. An unknown order id uses 404.

| Method and path | Role |
| --- | --- |
| `GET /customers` | Picker data: email, country, currency, counts, coupons |
| `GET /products?page&pageSize&category` | One page of the catalog. Defaults to page 1 and 12 items. `category` is `furniture`, `electronics`, or `none`. Returns `items`, `page`, `pageSize`, `total` for the current filter, and `counts` for all, furniture, electronics, and none |
| `POST /orders` | `{ email, lines: [{ productId, quantity }], couponCode? }` |
| `GET /orders` | Orders for the customer named by `x-customer-email` |
| `GET /orders/:id` | That customer's order, or 404 |
| `POST /orders/:id/payment-attempts` | `{ outcome: "succeeded" \| "failed" }` for that customer, or 404 |
| `POST /orders/:id/refunds` | Full refund of that customer's paid order, or 404 |

A missing `x-customer-email` header on those four routes is HTTP 401 `sign_in_required`. The storefront sets the header from the signed-in customer. The password is checked only in the browser: any non-empty value is accepted, and the API does not verify it.

Rejection codes: `unknown_customer`, `invalid_quantity`, `missing_price`, `insufficient_stock`, `unknown_coupon`, `coupon_expired`, `coupon_not_applicable`, `coupon_consumed`, `payment_not_allowed`, `refund_not_allowed`, `sign_in_required`.

Status values stored and returned as text:

- Order: `awaiting_payment`, `completed`, `abandoned`, `refunded`
- Payment: `pending`, `paid`, `expired`, `refunded`
- Confirmation: `queued`, `retrying`, `delivered`, `undelivered`

### Transactions

Placement locks the product rows, checks stock, decrements it, and inserts the order and its snapshotted lines. A product that allows selling when out of stock may go negative. Payment success updates the order only while payment is `pending`, increments the completed-order count, consumes the coupon, and inserts the confirmation. Expiry updates the order only while payment is `pending`, increments the abandoned-order count, and restores stock. Refund updates the order only while it is `completed` and `paid`, restores stock, returns the coupon when no other paid order still uses it, and inserts one refund email in that same transaction. The completed-order count stays as it was after payment. The worker delivers the refund email with the same retry rules as the order confirmation.

### Seed data

The brief has shapes and no rows. Seed these, idempotently by email and product name.

| Customer | Email | Country | Currency | Counts (completed, abandoned) | Coupons |
| --- | --- | --- | --- | --- | --- |
| Ada Lovelace | ada@example.com | GB | GBP | 2, 1 | `SAVE10` 10% all lines; `CHAIR20` 20% furniture; `OLD15` 15% all lines, expired |
| Sean Murphy | sean@example.com | IE | EUR | 0, 0 | `TECH5` 5% electronics |

| Product | Category | GBP | EUR | Stock | Oversell |
| --- | --- | --- | --- | --- | --- |
| Oak chair | furniture | 4500 | 5200 | 5 | no |
| Desk lamp | furniture | 2500 | 2900 | 0 | no |
| USB cable | electronics | 800 | 900 | 0 | yes |
| UK-only gadget | electronics | 15000 | none | 10 | no |
| Plain crate | none | 1200 | 1400 | 4 | no |

Those five are the fixtures the tests rely on. The seed also inserts 35 more products, 40 in total, so the shop can page through a catalog. Two of the extra products have a price in only one currency.

### Storefront

The person signs in by choosing a seeded customer and typing any non-empty password. Delivery and prices start from that customer, and the shopper can switch country and currency before placing. The catalog uses the chosen currency and shows the customer's two counts. Orders, payment, and refund stay limited to that customer. Products with no price in that currency stay visible and cannot be added. Checkout shows the breakdown before placement. The order page shows both statuses as text, the confirmation state as text, and only the actions for that status. A refund asks for confirmation in a dialog. The detail view refetches while the confirmation is `queued` or `retrying`.

Components, and only these: Button, Input, Label, Card, Table, Badge, Dialog, Toast, Skeleton. They are built on `@base-ui/react` and styled from one CSS file using the usual shadcn token names (`--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--radius`). Layout is plain CSS, readable at a narrow width and a wide one.

**Why this and not the shadcn CLI:** the approved UI is shadcn/ui without Tailwind. The CLI's generated components are Tailwind class strings and `shadcn init` installs Tailwind. Base UI is the headless layer current shadcn uses, so the accessibility behavior is the same and Tailwind is not a dependency.

**Alternative considered:** Mantine, which is styled without Tailwind. It was set aside because the approved component set is shadcn's.

**Alternative considered:** official shadcn output plus Tailwind. Declined with the Tailwind decision.

### Local and production

The production diagram, and the three local differences (simulated payment, a polling worker, a mailbox instead of an email provider), are in the README. Postgres remains the source of truth for orders and stock. The queue, the payment provider, and the email provider are not built here.

## Risks / Trade-offs

- [Expiry can lag the 10-minute mark by one poll interval] → Poll about every 5 seconds locally, and document the lag. The predicate stays "created at least 10 minutes ago" on the database clock.
- [A plain-CSS component set can drift from Base UI] → Keep the nine components above and add no more without a spec change.
- [The sign-in password is not checked] → The storefront accepts any non-empty password and sends the customer email. Record that the API still trusts that header. A real identity check stays a production step.
- [Negative stock on oversell is surprising in a catalog] → Show those products as available to order, and show the numeric stock in the detail a reviewer can inspect.
- [The UI and the API could round differently] → The API returns the rounded figures. The UI displays them and does not recompute VAT.

## Migration Plan

Greenfield. Nothing to migrate or roll back.

Before a real deployment: host Postgres with backups, run the API and the worker as separate processes with health checks, publish the outbox to a queue, replace the payment endpoint with provider webhooks, replace the mailbox writer with an email provider, replace the simulated customer session with a checked identity and a staff role, and add metrics for expiry lag, failed deliveries, and stock conflicts.
