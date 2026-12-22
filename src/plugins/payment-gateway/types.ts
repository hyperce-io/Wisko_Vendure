/** A payment as the payment server answers it (POST /payments, GET /payments/:id); only the fields read here. */
export interface GatewayPayment {
    payment_id: string;
    status: 'created' | 'pending' | 'authorized' | 'captured' | 'partially_refunded' | 'refunded' | 'failed' | 'voided';
    /** What the storefront opens to take the money, e.g. { type: 'razorpay_checkout', key_id, order_id, ... }. */
    client_action: Record<string, unknown> | null;
    expires_at: string;
}

/** A payment.* message from the payment server's exchange; only the fields read here. */
export interface GatewayPaymentEvent {
    source: string;
    store_id: string;
    order_ref: string | null;
    payment_id: string;
    payment_method_code: string;
    amount_captured: number;
    currency: string;
}

/** The service key file ZITADEL makes for the wisko-vendure-payments user. */
export interface ServiceKey {
    keyId: string;
    key: string;
    userId: string;
}
