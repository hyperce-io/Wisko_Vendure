/** A payment as the payment server answers it (POST /payments, GET /payments/:id); only the fields read here. */
export interface GatewayPayment {
    payment_id: string;
    order_ref: string | null;
    status: 'created' | 'pending' | 'authorized' | 'captured' | 'partially_refunded' | 'refunded' | 'failed' | 'voided';
    /** What the storefront opens to take the money, e.g. { type: 'razorpay_checkout', key_id, order_id, ... }. */
    client_action: Record<string, unknown> | null;
    expires_at: string;
}

/** A refund as the payment server answers it (POST and GET /payments/:id/refunds); only the fields read here. */
export interface GatewayRefund {
    refund_id: string;
    status: 'requested' | 'pending' | 'succeeded' | 'failed';
    /** The Vendure refund's id. */
    caller_ref: string | null;
    provider_refund_ref: string | null;
    failure_reason: string | null;
}

/** A payment.* or refund.* message from the payment server's exchange; only the fields read here. */
export interface GatewayPaymentEvent {
    source: string;
    store_id: string;
    order_ref: string | null;
    payment_id: string;
    payment_method_code: string;
    amount_captured: number;
    currency: string;
    refund: GatewayRefund | null;
}

/** The service key file ZITADEL makes for the wisko-vendure-payments user. */
export interface ServiceKey {
    keyId: string;
    key: string;
    userId: string;
}
