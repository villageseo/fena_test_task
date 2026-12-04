# Pricing Specification

## Purpose

Turn placed lines, one optional coupon, and the delivery country's standard VAT rate into a reviewable amount payable in minor units.

## Requirements

### Requirement: Minor units exclude VAT
The system SHALL store and return every amount as an integer in minor currency units. Catalog prices SHALL be treated as exclusive of VAT.

#### Scenario: Reviewable breakdown
- **WHEN** a customer reviews an order
- **THEN** the review shows each line's ex-VAT amount, the discount, the VAT, and the amount payable
- **AND** every figure is an integer in minor units

### Requirement: Standard VAT by delivery country
The system SHALL apply the standard VAT rate of the order's delivery country to every discounted line. GB SHALL use 20 percent. IE SHALL use 23 percent.

#### Scenario: United Kingdom
- **WHEN** an order is delivered to GB and a line's discounted ex-VAT amount is 1000
- **THEN** the VAT on that line is 200
- **AND** the line's payable amount is 1200

#### Scenario: Ireland
- **WHEN** an order is delivered to IE and a line's discounted ex-VAT amount is 1000
- **THEN** the VAT on that line is 230
- **AND** the line's payable amount is 1230

### Requirement: Round half up per line
The system SHALL round each line's discount and VAT to the nearest minor unit, with a half rounding away from zero, and SHALL sum the rounded line amounts to produce the order total.

#### Scenario: Half-up discount and VAT
- **WHEN** a GB order has one line with an ex-VAT amount of 999 and a 10 percent discount
- **THEN** the discount is 100
- **AND** the discounted amount is 899
- **AND** the VAT is 180
- **AND** the amount payable is 1079

### Requirement: One customer coupon
The system SHALL accept at most one coupon on an order. The coupon SHALL belong to the customer and SHALL NOT be expired. A coupon with no category SHALL discount every line. A category coupon SHALL discount only lines in that category. The system SHALL reject a coupon that discounts no lines.

#### Scenario: Order-wide coupon
- **WHEN** a customer applies an unexpired coupon with no category and a 10 percent discount
- **THEN** every line's ex-VAT amount is reduced by 10 percent before VAT

#### Scenario: Category coupon on a mixed order
- **WHEN** a GB order contains a furniture line of 1000 and an electronics line of 500, and the customer applies a 10 percent furniture coupon
- **THEN** the furniture discount is 100 and the electronics discount is 0
- **AND** the amount payable is 1680

#### Scenario: Uncategorized line
- **WHEN** a furniture coupon is applied and a line has no category
- **THEN** that line is not discounted

#### Scenario: Expired coupon
- **WHEN** the customer applies a coupon marked expired
- **THEN** no order is created

#### Scenario: Coupon owned by someone else
- **WHEN** the submitted code is not among the customer's coupons
- **THEN** no order is created

#### Scenario: Category matches nothing
- **WHEN** the customer applies an electronics coupon and the order contains no electronics lines
- **THEN** no order is created

### Requirement: Coupon is consumed on payment
The system SHALL leave a coupon reusable until payment succeeds. A successful payment SHALL consume it. Abandoning an unpaid order SHALL NOT consume it. Refunding a paid order SHALL make its coupon usable again, unless another paid order still uses that coupon.

#### Scenario: Abandoned order keeps the coupon
- **WHEN** an order that used a coupon expires unpaid
- **THEN** that coupon can be applied to a new order

#### Scenario: Paid order consumes the coupon
- **WHEN** payment for an order that used a coupon succeeds
- **THEN** a later order cannot apply that same coupon

#### Scenario: Refund restores the coupon
- **WHEN** a paid order that used a coupon is refunded
- **AND** no other paid order uses that coupon
- **THEN** the customer can apply that coupon to a new order
