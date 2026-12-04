# Spec Delta

## Purpose

Place an order for an existing customer, freezing the products, quantities, country, and currency that later payment, tax, and email steps rely on.

## ADDED Requirements

### Requirement: Existing customer identity
The system SHALL place an order only when the submitted email matches exactly one existing customer. The order SHALL use that customer's delivery country and order currency, and SHALL NOT accept a different country or currency on the order.

#### Scenario: Known email
- **WHEN** an order is submitted with the email of an existing customer
- **THEN** the order's delivery country is that customer's delivery country
- **AND** the order's currency is that customer's order currency

#### Scenario: Unknown email
- **WHEN** an order is submitted with an email that matches no customer
- **THEN** no order is created

#### Scenario: Country and currency differ
- **WHEN** an existing customer has delivery country GB and order currency EUR
- **THEN** an order for that customer is delivered to GB and charged in EUR

### Requirement: Order lines
The system SHALL require at least one line. Each line SHALL name one product and a positive whole-number quantity. Quantities for the same product SHALL be stored as one line.

#### Scenario: Empty submission
- **WHEN** an order is submitted with no lines
- **THEN** no order is created

#### Scenario: Same product twice
- **WHEN** an order includes the same product as two lines
- **THEN** the stored order has one line for that product
- **AND** its quantity is the sum of the submitted quantities

#### Scenario: Non-positive quantity
- **WHEN** a line quantity is zero or negative
- **THEN** no order is created

### Requirement: Placed order is immutable
The system SHALL store, on the order, the product name, category, ex-VAT unit price, quantity, and VAT rate used at placement. Later changes to the product or to the customer's coupons SHALL NOT change that order.

#### Scenario: Product price changes after placement
- **WHEN** an order has been placed and the product's price later changes
- **THEN** the order's stored unit price stays the price from placement

### Requirement: Missing currency price
The system SHALL reject an order that includes a product with no price in the customer's order currency.

#### Scenario: Product has no price in the order currency
- **WHEN** a customer's order currency is EUR and a selected product has no EUR price
- **THEN** no order is created
