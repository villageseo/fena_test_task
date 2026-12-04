# Tasks

## 1. Workspace

- [x] 1.1 Create a pnpm workspace with `packages/domain`, `apps/server`, and `apps/web`, a strict TypeScript baseline, and a `.gitignore`. Verify `pnpm install` completes and each package typechecks.
- [x] 1.2 Add Postgres through Docker Compose and Drizzle in `apps/server`. Verify Compose accepts a connection and the migration command runs.

## 2. Pricing and transitions

- [x] 2.1 Implement minor-unit discount, VAT, and totals in `packages/domain`. Verify unit tests for the GB 1000, IE 1000, half-up 999, mixed furniture coupon 1680, and uncategorized-line scenarios in the pricing spec.
- [x] 2.2 Implement allowed order and payment transitions in `packages/domain`. Verify unit tests reject success after expiry, expiry after payment, and a second refund.

## 3. Schema and seed

- [x] 3.1 Add tables for customers, coupons, products, orders, order lines, payment attempts, and confirmation deliveries. Verify a migration applies on a fresh database.
- [x] 3.2 Seed the customers and products from the design. Verify running the seed twice leaves one row per email and per product name.

## 4. Placement and inventory

- [x] 4.1 Implement order creation with customer lookup, merged lines, snapshots, and coupon checks. Verify integration tests for unknown email, empty lines, a non-positive quantity, a missing EUR price, an expired coupon, someone else's coupon, and a category coupon that matches nothing, and verify each rejection leaves stock unchanged.
- [x] 4.2 Reserve stock in the placement transaction, including oversell and the last unit. Verify the inventory scenarios, including two concurrent orders for the last unit.

## 5. Payment and expiry

- [x] 5.1 Implement payment attempts, coupon consumption, and the customer counters. Verify a failed attempt stays pending, success completes the order and consumes the coupon, a second success changes nothing, and success after expiry is rejected.
- [x] 5.2 Implement the worker expiry pass with the database clock and a 10-minute window. Verify an order created 10 minutes ago becomes abandoned, stock returns, the abandoned count increases, the coupon stays usable, a paid order is left alone, and no confirmation is queued.

## 6. Confirmation

- [x] 6.1 Write the confirmation in the same transaction as the first successful payment, and return that response without waiting for delivery. Verify the caller receives the paid order while delivery is still outstanding, and that a queued confirmation is still queued after a worker restart.
- [x] 6.2 Deliver through a replaceable sender with up to 5 attempts. Verify a temporary failure then success is recorded as delivered, exhausted retries are recorded as undelivered, and the order stays paid in both cases.

## 7. Refunds

- [x] 7.1 Implement the full refund. Verify a paid order is refunded for its full amount and its stock is restored, an unpaid or abandoned order is rejected, a second refund does not change stock, the coupon on that order can be used again, and the completed-order count is unchanged.

## 8. Storefront

- [x] 8.1 Add Button, Input, Label, Card, Table, Badge, Dialog, Toast, and Skeleton on Base UI, styled with one plain CSS file. Verify `apps/web/package.json` has no Tailwind dependency.
- [x] 8.2 Build customer selection, the catalog, the cart, and the checkout breakdown. Verify in the browser that Sean's catalog is in EUR, the UK-only gadget is visible and cannot be added, and the breakdown matches the API figures before placement.
- [x] 8.3 Build the order list and order detail, including confirmation text and status-specific actions. Verify with Testing Library that awaiting payment, paid, and closed orders expose the actions in the order-browsing spec, and verify on a narrow viewport that the amounts and those actions remain available.

## 9. Assessment write-up

- [x] 9.1 Write the README with setup, the local and production diagrams, what is simulated, known limitations, and a short note on how AI was used that points at this change. Verify the setup commands by running them.

## Workflow follow-up

- Archive `orders-module` after the tasks are done so `openspec/specs/` becomes the behavior contract.
- Re-run `openspec validate --all --strict` after archive.
