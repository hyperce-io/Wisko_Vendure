export const loggerCtx = 'PaymentGateway';

/** Bound by the payment server to payment.* and refund.*; Vendure only reads it. */
export const PAYMENT_RESULT_QUEUE = 'wisko.payment.vendure';
export const PAYMENT_RESULT_DEAD_QUEUE = 'wisko.payment.vendure.dlq';
export const PAYMENT_RESULT_RETRY_DELAYS_SECONDS = [5, 30, 120];
export const PAYMENT_CAPTURED = 'payment.captured';
export const PAYMENT_FAILED = 'payment.failed';
export const REFUND_SUCCEEDED = 'refund.succeeded';
export const REFUND_FAILED = 'refund.failed';
