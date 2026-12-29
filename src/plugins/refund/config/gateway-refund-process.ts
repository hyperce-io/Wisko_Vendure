import { PaymentOptions } from '@vendure/core';

/** A gateway refund starts as Pending until the gateway answers; Vendure's own process does not accept that. */
export const gatewayRefundProcess: NonNullable<PaymentOptions['refundProcess']>[number] = {
    transitions: { Pending: { to: ['Pending'] } },
};
