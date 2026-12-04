# Payment Specification

## Purpose

Accept simulated payment attempts for a limited time, and expire an unpaid order even when no customer is currently using the application.

## Requirements

### Requirement: Payment attempts while pending
An order SHALL be created awaiting payment, with payment status pending. A failed attempt SHALL be recorded and SHALL leave the order awaiting payment. A successful attempt SHALL be accepted only while payment is still pending, and SHALL mark the order completed and the payment paid.

#### Scenario: Failed attempt
- **WHEN** a failed payment attempt is submitted for an order awaiting payment
- **THEN** the attempt is recorded
- **AND** the order remains awaiting payment with payment status pending

#### Scenario: Successful attempt
- **WHEN** a successful payment attempt is submitted for an order awaiting payment
- **THEN** the order status is completed
- **AND** the payment status is paid

#### Scenario: Success after expiry
- **WHEN** a successful payment attempt is submitted for an order whose payment status is expired
- **THEN** the order stays abandoned
- **AND** the payment stays expired

### Requirement: Successful payment is applied once
Repeating a successful payment for an order that is already paid SHALL NOT change stock, customer counters, or the confirmation again.

#### Scenario: Second success
- **WHEN** a successful payment attempt is submitted for an order that is already paid
- **THEN** the order stays completed and paid
- **AND** stock, the customer's completed-order count, and the confirmation are unchanged

### Requirement: Unpaid orders expire without a customer request
The system SHALL set payment status to expired and order status to abandoned when an order is still unpaid 10 minutes after creation. This SHALL happen without a request from the customer's browser and SHALL still happen after an application restart. The system SHALL NOT expire an order that has already been paid.

#### Scenario: Window elapses
- **WHEN** 10 minutes have passed since creation and payment is still pending
- **THEN** the order status becomes abandoned
- **AND** the payment status becomes expired
- **AND** no customer request was required

#### Scenario: Paid order reaches the window
- **WHEN** 10 minutes have passed since creation and the order is already paid
- **THEN** the order stays completed
- **AND** the payment stays paid

### Requirement: Expiry and payment cannot both win
If the payment window elapses while a successful payment is being accepted, the order SHALL end as either completed and paid, or abandoned and expired. Stock, customer counters, and the confirmation SHALL match that single outcome.

#### Scenario: Overlapping expiry and payment
- **WHEN** the payment window elapses and a successful payment is accepted for the same order
- **THEN** the order is either completed and paid, or abandoned and expired
- **AND** it is not left in a mixture of those states

### Requirement: Customer counters follow the outcome
A successful payment SHALL increase the customer's completed-order count by one. Expiry of an unpaid order SHALL increase the customer's abandoned-order count by one. A failed attempt SHALL change neither count. A refund SHALL NOT decrease the completed-order count.

#### Scenario: Payment increments completed orders
- **WHEN** payment for an order succeeds
- **THEN** that customer's completed-order count is one higher than before the payment

#### Scenario: Expiry increments abandoned orders
- **WHEN** an unpaid order expires
- **THEN** that customer's abandoned-order count is one higher than before the expiry

#### Scenario: Failed attempt leaves counts unchanged
- **WHEN** a payment attempt fails
- **THEN** the customer's completed-order count and abandoned-order count stay unchanged

#### Scenario: Refund leaves the completed count
- **WHEN** a paid order is refunded
- **THEN** the customer's completed-order count stays the value it had after payment
