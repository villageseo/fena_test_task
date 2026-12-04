# Proposal

## Why

The assessment asks for an Orders module on top of existing customers and products. Payment expiry and the confirmation email have to keep working when the browser is closed and when a process restarts.

## What Changes

- A customer places an order for one or more products and reviews quantities, discount, VAT, and the amount payable.
- An unpaid order expires 10 minutes after creation without any browser activity.
- A successful payment queues a confirmation that cannot delay or undo the payment. Temporary delivery failures are retried.
- A customer can request one full refund of a paid order.
- Past orders can be listed and opened, with only the actions the current status allows.

## Capabilities

### New Capabilities

- `order-placement`: Identify the customer by email, copy country and currency from that customer, and place an immutable order.
- `pricing`: Calculate discount, VAT, and the amount payable in minor currency units.
- `inventory`: Reserve stock when an order is placed, and release it when the order is abandoned or refunded.
- `payment`: Record simulated payment attempts, and expire unpaid orders after 10 minutes.
- `order-confirmation`: Queue and deliver a confirmation after payment without coupling delivery to the payment result.
- `refunds`: Perform one simulated full refund of a paid order.
- `order-browsing`: List orders, show both statuses, and offer only the actions that status allows.

### Modified Capabilities

None. The repository has no existing specs.

## Impact

- New local application: an HTTP API, a background worker, Postgres, and a React storefront. Customers and products are seeded and are not administered here.
- Customer completed-order and abandoned-order counts, coupon use, and stock change as orders move.
- Authentication, customer administration, product administration, partial refunds, and live payment or email providers are out of scope.
- Automated tests cover the pricing rules and the order lifecycle. The README will point at these specs for behavior and will describe setup, architecture, and production gaps.
