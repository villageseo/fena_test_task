# Order Browsing Specification

## Purpose

Let a person review orders that have been placed and take the action the current order and payment status allows.

## Requirements

### Requirement: A customer sees only their own orders
The storefront SHALL ask the person to choose a seeded customer and enter a password before browsing or reviewing orders. Any non-empty password SHALL be accepted. An empty password SHALL leave the person signed out. The order list, order detail, payment attempts, and refunds SHALL include only orders for the signed-in customer. Another customer's order SHALL be omitted from the list, and opening, paying, or refunding it by id SHALL be rejected as not found.

#### Scenario: List after sign-in
- **WHEN** a customer has placed an order and signs in
- **THEN** that order appears in their order list

#### Scenario: Another customer
- **WHEN** a different customer is signed in
- **THEN** the first customer's order is absent from the list
- **AND** opening, paying, or refunding it by id is rejected as not found

#### Scenario: Empty password
- **WHEN** a person chooses a customer and submits an empty password
- **THEN** they stay signed out

### Requirement: List and detail
The system SHALL show each order's lines, quantities, discount, VAT, amount payable, order status, and payment status.

#### Scenario: Open an order from the list
- **WHEN** a person opens an order from the list
- **THEN** the detail shows the lines, quantities, discount, VAT, amount payable, order status, and payment status

### Requirement: Customer order counts are visible
The system SHALL show the selected customer's completed-order count and abandoned-order count.

#### Scenario: Counts after sign-in
- **WHEN** a person signs in as a customer
- **THEN** that customer's completed-order count and abandoned-order count are shown

### Requirement: Actions match status
While an order is awaiting payment, the system SHALL offer a successful payment attempt and a failed payment attempt. While an order is completed and paid, the system SHALL offer a full refund. While an order is abandoned or refunded, the system SHALL offer no payment or refund action.

#### Scenario: Awaiting payment
- **WHEN** an order is awaiting payment
- **THEN** successful and failed payment actions are available
- **AND** a refund action is not available

#### Scenario: Paid
- **WHEN** an order is completed and paid
- **THEN** a full refund action is available
- **AND** payment actions are not available

#### Scenario: Closed order
- **WHEN** an order is abandoned or refunded
- **THEN** no payment or refund action is available

### Requirement: Status is readable without color
The system SHALL show order status, payment status, and confirmation state as text. Color SHALL NOT be the only way to tell those states apart.

#### Scenario: Confirmation state is named
- **WHEN** a paid order's confirmation is queued, delivered, being retried, or undelivered
- **THEN** the order detail shows that state in text

### Requirement: Prices follow the selected customer
Before products can be added to an order, a person SHALL sign in as an existing customer. Displayed prices SHALL start in that customer's order currency. The shopper MAY switch the prices between GBP and EUR, and the delivery country between GB and IE. A product with no price in the chosen currency SHALL be shown as unavailable and SHALL NOT be added.

#### Scenario: Currency-specific catalog
- **WHEN** a person signs in as a customer whose order currency is EUR
- **THEN** product prices are shown in EUR
- **AND** a product with no EUR price is unavailable to add

#### Scenario: Shopper switches currency
- **WHEN** the shopper switches prices to GBP
- **THEN** product prices are shown in GBP
- **AND** a product with no GBP price is unavailable to add

### Requirement: The shop lists usable coupons
The signed-in customer's shop summary SHALL list only coupons that are neither expired nor already used.

#### Scenario: Used and expired coupons stay hidden
- **WHEN** a customer has one usable coupon, one expired coupon, and one used coupon
- **THEN** the shop summary shows only the usable coupon

### Requirement: The catalog is paged
The shop SHALL show products 12 at a time and SHALL let the shopper move to the next and previous page, and jump to the first and last page. A later page SHALL NOT repeat products from an earlier page.

#### Scenario: Next page
- **WHEN** the catalog has more products than fit on one page
- **THEN** the shopper can open the next page
- **AND** that page lists different products

### Requirement: The catalog can be filtered by category
The shop SHALL let the shopper show all products, only furniture, only electronics, or only products with no category. Each choice SHALL show how many products it includes. Paging SHALL apply to the products in the chosen filter.

#### Scenario: Furniture only
- **WHEN** the shopper chooses furniture
- **THEN** only furniture products are listed
- **AND** the furniture choice shows how many furniture products exist

#### Scenario: No category
- **WHEN** the shopper chooses products with no category
- **THEN** only those products are listed
- **AND** that choice shows how many products have no category

### Requirement: Same task on a narrow screen
The catalog, checkout breakdown, order list, and order actions SHALL remain available on a narrow viewport and on a wide one.

#### Scenario: Narrow viewport
- **WHEN** the order detail is viewed on a narrow viewport
- **THEN** the amounts and the actions allowed for that status are still available
