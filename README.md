# Fena orders

A local Orders module for an existing customer and product catalogue. Customers place an order, pay or let it expire, receive a simulated confirmation, and can request one full refund.

The current behavior contract is in [`openspec/specs/`](openspec/specs/). The archived change is [`openspec/changes/archive/2026-12-04-orders-module`](openspec/changes/archive/2026-12-04-orders-module).

## Setup

Requirements: Node.js 22 or newer, pnpm 10, and Docker.

Postgres is published on port **5433** so it does not collide with another Postgres already using 5432.

```bash
docker compose up -d
pnpm install
pnpm db:migrate
pnpm db:seed
pnpm dev
```

- Shop: http://localhost:5173
- API: http://localhost:3001
- Worker: started by `pnpm dev` in its own process

`pnpm db:seed` can be run again. It inserts a customer or product only when that email or name is new, so a second run does not reset stock, order counts, coupons, or orders.

Seeded customers:

| Email | Country | Currency |
| --- | --- | --- |
| ada@example.com | GB | GBP |
| sean@example.com | IE | EUR |

Copy `.env.example` if you want to override `DATABASE_URL`, `PORT`, `WEB_ORIGIN`, or `VITE_API_URL`. The code defaults match that file.

## Checks

```bash
pnpm test
pnpm typecheck
```

Domain tests cover VAT, rounding, coupons, and allowed status changes. API tests run against the Compose database (`fena_test`) and cover placement, stock, payment, the 10-minute expiry, confirmation retry, refunds, catalog paging and category filters, sign-in scoping, and restoring a coupon once every paid order that used it has been refunded.

## Architecture

Production:

```mermaid
flowchart TB
  Browser["Storefront: browse, place, review, refund"]
  API["API instances: quote, place, refund"]
  Expiry["Expiry workers: unpaid for 10 minutes, database clock"]
  Notify["Notification workers: send confirmation, retry"]
  DB[("Postgres: orders, stock, coupons, confirmation outbox")]
  PSP["Payment provider"]
  Queue["Queue"]
  Email["Email provider"]

  Browser -->|"place, list, refund"| API
  PSP -->|"paid or failed webhook"| API
  API -->|"one transaction: order, stock, outbox row"| DB
  Expiry -->|"expire pending orders, restore stock"| DB
  DB -->|"publish a due confirmation"| Queue
  Queue --> Notify
  Notify --> Email
  Notify -->|"delivered, retry, or undelivered"| DB
```

Refunds stay on the API. The storefront does not decide that a payment succeeded, and it does not expire orders. Expiry reads the database clock. The confirmation row is written in the same transaction as the paid order, then a queue hands it to the notification workers. A refund writes its email in that same way. A failed delivery retries. It does not change the paid or refunded order.

Locally, three of those links are different:

- Payment is `POST /orders/:id/payment-attempts` with a simulated outcome. There is no payment provider.
- One worker process, `apps/server/src/worker.ts`, polls Postgres about every 5 seconds. There is no queue. The outbox is the `confirmations` table. Expiry can lag the 10-minute mark by about one poll. Expiry and delivery claim rows with a conditional update, so two workers do not expire the same order or send the same confirmation twice.
- Email is a mailbox row and a log line, up to 5 attempts, then `undelivered`. There is no email provider.

The API is `apps/server/src/api.ts`. Both processes share the same Postgres.

| Piece | In this repo | Before production |
| --- | --- | --- |
| HTTP API | One process | More than one instance, health checks |
| Expiry and email | One worker, polling Postgres | Separate expiry and notification workers, plus a queue fed by the outbox |
| Postgres | Docker | Hosted, with backups |
| Payment | Simulated outcome on the order | Provider webhooks |
| Email | Mailbox row and a log line | Email provider |
| Order list | The signed-in customer's orders. Any non-empty password is accepted | A checked identity and a staff role |

The assessment asks the design to hold up when the same flow runs on more than one instance, under different workloads, and through restarts.

| Concern | How this solution handles it |
| --- | --- |
| More than one instance | The API keeps no order state of its own. Stock, payment, expiry, and refund use row locks and a conditional update, so a second API or a second worker does not apply the same change twice. Locally there is still one API process and one worker process. |
| Different workloads | The API serves browse, place, and refund. Expiry and confirmation delivery run in the worker. Production shows those as separate worker pools. Locally both share one pass every 5 seconds, so a slow email send delays the next expiry check. |
| Work outside a request | Expiry uses the database clock. The payment response returns after the confirmation row is stored, and the email goes out on a later pass. Closing the browser does not stop either. |
| Several customers at once | Placement locks product rows in id order. Payment and refund lock the order row. Two orders for the last unit cannot both take it. A coupon can still be used on two orders that were both placed before either payment. That limit is in [`docs/security-limitations.md`](docs/security-limitations.md). |
| Restarts and temporary failures | The confirmation row is committed with the payment, so a restart leaves it queued. A failed send is retried up to 5 times and the order stays paid. If the worker stops after the sender accepts the message and before the row is marked delivered, a later pass can send it again. |
| More load later | The outbox row is the handover point. Production puts a queue between that row and the notification workers. Nothing here autoscales. |

The worker and the 10-minute rule are real. The queue is the outbox claim (`FOR UPDATE SKIP LOCKED` on due `confirmations` rows). The payment provider and the email provider are the simulated outcome and the mailbox log.

## Decisions

The longer version is [`openspec/changes/archive/2026-12-04-orders-module/design.md`](openspec/changes/archive/2026-12-04-orders-module/design.md).

- Money stays in integer minor units. Discount and VAT round half away from zero per line: `(amount * percent + 50) / 100`.
- VAT is 20% for GB delivery and 23% for IE delivery, applied after the discount. The UI displays the API figures and does not recompute them.
- Delivery and prices start from the signed-in customer. Before placing, the shopper can switch between Ireland and the United Kingdom, and between euro and pounds. The order stores that choice. There is no conversion: a product without a price in the chosen currency cannot be added. The customer's saved country and currency stay as seeded.
- Stock is reserved when the order is placed and returned on expiry or refund. A product that allows selling when out of stock may go negative.
- A coupon is consumed only when payment succeeds. Expiry does not consume it. A refund gives it back, unless another paid order still uses it.
- The storefront uses Base UI for buttons, inputs, labels, dialogs, and toasts, styled from `apps/web/src/styles.css`. Tailwind is not a dependency.
- Sign-in lists the seeded customers. Any non-empty password is accepted. The order list, detail, payment, and refund then stay with that customer.

## Limitations

- No customer administration, product administration, partial refunds, currency conversion, or edits after placement.
- An unknown product id is rejected with `unknown_product`. That case is not in the assessment brief; the order cannot be priced without a product.
- Expiry can lag the 10-minute mark by about one 5-second poll, and longer while a delivery attempt is still running.
- Security limits of this demo, including a sign-in password that is not checked, the open bind addresses, and coupon consumption, are in [docs/security-limitations.md](docs/security-limitations.md).

## How AI was used

I used Cursor's agent as a pair. I set the questions and picked the direction. The agent drafted the options, the OpenSpec change, and the code. I reviewed the plan before implementation, and I reviewed the shop in the browser afterward.

I started by asking for a read of the assessment and a comparison of architectures, with no code. I chose a modular monolith: an HTTP API and a worker as two processes, with Postgres as the source of truth and a transactional outbox for confirmation. I turned down in-process timers, because a restart would drop expiry and email, and two API instances could expire or send twice. I turned down Redis and BullMQ for the local run. The assessment does not need a second infrastructure service. A real queue replaces the outbox poll in production, and it is drawn in the diagram above rather than run here.

I chose what stays real and what stays mocked. Postgres, stock, pricing, coupons, and order state are real. Payment stays a simulated success or failure on the order until a provider webhook exists. Email stays a replaceable sender that logs and writes a mailbox row, with up to five attempts, until an email provider exists. Customer and product administration, and partial refunds, stay out of this module. Sign-in is a simulated session: the person picks a seeded customer and types any non-empty password. The API trusts the customer email the storefront sends.

For the storefront I asked for a strong accessible React set, and I looked at Tailwind as an option. I decided against Tailwind. The components follow the shadcn inventory — button, input, label, card, table, badge, dialog, toast, and skeleton — built on Base UI and styled from one plain CSS file. The checkout breakdown shows the amounts returned by the API. The UI does not recompute VAT.

I asked for OpenSpec so the behavior stayed a written contract instead of a chat log. Specs describe behavior only. Library and process choices went into the design. I kept the process small: one change, lite specs, no custom workflow. The business rules I locked before coding were: the email selects a seeded customer, delivery country and currency come from that customer with no conversion, VAT is GB 20% or IE 23% on the discounted ex-VAT amount, a coupon is consumed only when payment succeeds, stock is reserved at placement, and a refund is full, gives that order's coupon back, and does not change the completed-order count.

After the first build I used the shop and sent back UI corrections: quantity had to be editable, the page needed clearer spacing, product cards had to be smaller, the order panel had to be visually separate, and furniture and electronics had to be chips. I then asked for a security pass and for those limits to be recorded in [docs/security-limitations.md](docs/security-limitations.md). I also asked for a basic sign-in, because a global order list let one customer open another customer's orders.

I kept polishing from the screen after that. I asked for the order id as the first link in the list, a coupon that applies only after Check and can then be removed, and back links on the order page. I asked for the confirmation and refund emails to read like a short message, with the date and a small chip for whether it had been sent. I reworked the customer summary so the next order can use a different delivery country and currency, and I asked for the signed-in name to show as initials. I also asked for a 40-product catalog, paged with icon buttons and filtered by furniture, electronics, or no category, with the order panel lined up to the product cards and only usable coupons listed above them. The order list shows when each order was created.

The OpenSpec change is the planning record. The prompts above are the decision points, not a transcript.
