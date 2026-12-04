# Spec Delta

## Purpose

Let a customer take back the full amount of a paid order, and return the reserved stock, without supporting a partial refund.

## ADDED Requirements

### Requirement: Full refund of a paid order
The system SHALL refund the full amount payable of an order that is completed and paid. The order status and payment status SHALL both become refunded. The refunded amount SHALL be the full amount payable.

#### Scenario: Refund a paid order
- **WHEN** a full refund is requested for a completed, paid order
- **THEN** the order status is refunded
- **AND** the payment status is refunded
- **AND** the refunded amount is the order's full amount payable

### Requirement: Refund is refused outside a paid order
The system SHALL reject a refund when the order is awaiting payment, abandoned, or already refunded.

#### Scenario: Unpaid order
- **WHEN** a refund is requested for an order awaiting payment
- **THEN** the order status does not change

#### Scenario: Abandoned order
- **WHEN** a refund is requested for an abandoned order
- **THEN** the order stays abandoned

#### Scenario: Second refund
- **WHEN** a refund is requested for an order that is already refunded
- **THEN** the order stays refunded
- **AND** stock is not increased a second time
