# Security limitations

These are known limits of the local demo. They are written down so a reviewer can see them. Payment and email stay simulated until production. The sign-in screen is a customer picker, not an identity check.

## The API trusts the customer email, and it listens on every interface

`HOST` defaults to `0.0.0.0` in `apps/server/src/api.ts`. The storefront asks for a seeded customer and any non-empty password, then sends that email as `x-customer-email`. The password stays in the browser. The API does not check it. A caller who sets the header to another customer's email can list, pay, and refund that customer's orders. `POST /orders` and `POST /orders/quote` take the customer email in the body and do not require the header, so a caller can place or price an order for any seeded customer. `GET /customers` still returns every customer, including coupon codes, because the sign-in screen lists them. `POST /orders/:id/payment-attempts` takes `{ outcome: "succeeded" }` or `"failed"` from the caller, and `POST /orders/:id/refunds` refunds a paid order the same way.

The storefront itself only shows the signed-in customer's orders. The extra limit is the bind address and the unchecked header. On a shared network, another machine can reserve stock, mark an order paid, or refund it. CORS does not close this. The allow-list is the storefront origin and there are no cookies, so a random website cannot read the responses, but any program that can open port 3001 ignores CORS.

For this demo, bind to `127.0.0.1`. Before production, payment has to be a provider callback that checks the amount, and order routes need a checked customer identity and a staff role.

## Postgres is published with a known password

Compose maps port 5433 on all interfaces. The user and password are `fena` / `fena`, also written in `.env.example`. A host on the same network can change stock, coupons, and order status without going through the API.

For this demo, publish `127.0.0.1:5433:5432`. Before production, the database is hosted with backups and is not reachable with this password.

## One coupon can discount more than one paid order

Placement checks that the coupon belongs to the customer and is not yet consumed. Payment then sets `consumed_at` without requiring that the coupon is still unused. Two orders placed while the coupon is still free both keep the discount, and both payments succeed. A refund clears `consumed_at` only when no other paid order still uses that coupon. The tests cover both the overlapping payments and that restore rule.

The spec requires that a placement after a successful payment is rejected, and the tests cover that. Consumption should still be a conditional update (`consumed_at` is still null). If that update changes no row, that payment should be rejected.

## A quantity that does not fit the money columns becomes a server error

The request schema accepts any JSON number. A quantity that is not a positive whole number is rejected as `invalid_quantity`. Pricing then multiplies unit price by quantity, and the money and stock columns are 32-bit integers. An integer that does not fit those columns, on an oversell product such as the USB cable, still reaches Postgres. Postgres aborts the transaction and the client receives `internal_error` instead of `invalid_quantity`. Amounts that do fit in those columns stay exact. The gap is the missing cap, not a wrong total that gets stored.

Reject a quantity above a small maximum with `invalid_quantity` before pricing.
