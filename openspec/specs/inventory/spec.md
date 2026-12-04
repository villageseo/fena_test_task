# Inventory Specification

## Purpose

Keep stock honest while an order is waiting for payment, and put it back when that order ends without a completed sale.

## Requirements

### Requirement: Reserve stock on placement
The system SHALL decrease a product's stock by the ordered quantity when the order is placed. The system SHALL reject the order when the quantity exceeds stock and the product does not allow selling when out of stock.

#### Scenario: Enough stock
- **WHEN** a product has 5 in stock and an order requests 2
- **THEN** the order is placed
- **AND** the product's stock is 3

#### Scenario: Not enough stock
- **WHEN** a product has 0 in stock, selling when out of stock is not allowed, and an order requests 1
- **THEN** no order is created
- **AND** the stock stays 0

#### Scenario: Selling when out of stock
- **WHEN** a product has 0 in stock, selling when out of stock is allowed, and an order requests 1
- **THEN** the order is placed
- **AND** the product's stock is -1

### Requirement: One unit cannot be sold twice
When selling when out of stock is not allowed, the system SHALL let only one of two simultaneous orders take the last available unit.

#### Scenario: Last unit
- **WHEN** two orders for the same last unit are placed at the same time and selling when out of stock is not allowed
- **THEN** one order is placed and the other is rejected
- **AND** stock does not become negative

### Requirement: Release stock when the sale does not complete
The system SHALL add the ordered quantity back when an unpaid order expires and when a paid order is refunded. A failed payment attempt SHALL NOT change stock.

#### Scenario: Expiry releases stock
- **WHEN** an unpaid order expires
- **THEN** each product's stock increases by that order's quantity

#### Scenario: Failed attempt keeps the reservation
- **WHEN** a payment attempt fails while the order is still awaiting payment
- **THEN** stock stays at the reserved level

#### Scenario: Refund restores stock
- **WHEN** a paid order is refunded
- **THEN** each product's stock increases by that order's quantity
