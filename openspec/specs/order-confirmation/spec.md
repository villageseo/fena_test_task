# Order Confirmation Specification

## Purpose

Send the customer a confirmation of a paid order without delaying the payment or undoing it when delivery fails.

## Requirements

### Requirement: Confirmation follows a successful payment
The system SHALL queue exactly one order confirmation when payment first succeeds. The confirmation SHALL include the lines, quantities, discount, VAT, and amount payable. The payment result SHALL be returned without waiting for delivery.

#### Scenario: Payment returns before delivery
- **WHEN** a successful payment is submitted
- **THEN** the caller receives the paid order before the confirmation is delivered
- **AND** one confirmation containing the lines, quantities, discount, VAT, and amount payable is queued

#### Scenario: Unpaid order sends nothing
- **WHEN** an order is awaiting payment or has expired unpaid
- **THEN** no confirmation is queued

### Requirement: Delivery failure does not affect the payment
A failed delivery attempt SHALL leave the order completed and paid. A temporary failure SHALL be retried. After retries are exhausted, the order SHALL stay completed and paid and the confirmation SHALL be recorded as undelivered.

#### Scenario: Temporary failure is retried
- **WHEN** the first delivery attempt fails and a later attempt succeeds
- **THEN** the order stays completed and paid
- **AND** the confirmation is recorded as delivered

#### Scenario: Delivery is given up
- **WHEN** every delivery attempt has failed
- **THEN** the order stays completed and paid
- **AND** the confirmation is recorded as undelivered

### Requirement: Confirmation is not lost on restart
A queued confirmation SHALL remain queued across an application restart until it is delivered or given up.

#### Scenario: Restart before delivery
- **WHEN** a confirmation is queued and the application restarts before delivery
- **THEN** delivery is still attempted after the restart
