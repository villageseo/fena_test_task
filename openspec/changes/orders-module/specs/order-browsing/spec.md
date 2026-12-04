# Spec Delta

## Purpose

Let a person review orders that have been placed and take the action the current order and payment status allows.

## ADDED Requirements

### Requirement: Orders are visible without signing in
The system SHALL list previously created orders without requiring a signed-in user.

#### Scenario: List after placement
- **WHEN** an order has been created
- **THEN** it appears in the order list without a sign-in step

### Requirement: List and detail
The system SHALL show each order's lines, quantities, discount, VAT, amount payable, order status, and payment status.

#### Scenario: Open an order from the list
- **WHEN** a person opens an order from the list
- **THEN** the detail shows the lines, quantities, discount, VAT, amount payable, order status, and payment status

### Requirement: Customer order counts are visible
The system SHALL show the selected customer's completed-order count and abandoned-order count.

#### Scenario: Counts after selection
- **WHEN** a person selects a customer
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
Before products can be added to an order, a person SHALL select an existing customer by email. Displayed prices SHALL use that customer's order currency. A product with no price in that currency SHALL be shown as unavailable and SHALL NOT be added.

#### Scenario: Currency-specific catalog
- **WHEN** a person selects a customer whose order currency is EUR
- **THEN** product prices are shown in EUR
- **AND** a product with no EUR price is unavailable to add

### Requirement: Same task on a narrow screen
The catalog, checkout breakdown, order list, and order actions SHALL remain available on a narrow viewport and on a wide one.

#### Scenario: Narrow viewport
- **WHEN** the order detail is viewed on a narrow viewport
- **THEN** the amounts and the actions allowed for that status are still available
