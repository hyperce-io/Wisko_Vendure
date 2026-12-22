import { Injectable } from '@nestjs/common';
import { Logger, Order, RequestContext } from '@vendure/core';

import { loggerCtx } from './constants';
import { PaymentServerClient } from './payment-server.client';

const STATES_BEFORE_PAYMENT = ['AddingItems', 'ArrangingPayment'];

@Injectable()
export class PaymentGatewayService {
    constructor(private paymentServer: PaymentServerClient) {}

    /**
     * Before an unpaid order is cancelled or deleted: its waiting payment links are cancelled so they can no
     * longer be paid. A payment already made means the order is about to be settled, so it may not go.
     */
    async cancellationProblem(ctx: RequestContext, order: Order): Promise<string | undefined> {
        const storeId = ctx.channel.customFields.erpChannelId;
        if (!storeId || !this.paymentServer.isConfigured() || !STATES_BEFORE_PAYMENT.includes(order.state)) {
            return undefined;
        }
        try {
            const result = await this.paymentServer.cancelOpenPayments(storeId, order.code);
            if (result.paid_payment_ids.length > 0) {
                return 'We have already received your payment for this order. It will be confirmed shortly.';
            }
            if (result.cancelled_payment_ids.length > 0) {
                Logger.info(`Cancelled waiting payments ${result.cancelled_payment_ids.join(', ')} of order ${order.code}`, loggerCtx);
            }
            return undefined;
        } catch (error) {
            Logger.error(`Could not cancel the waiting payments of order ${order.code}: ${error instanceof Error ? error.message : String(error)}`, loggerCtx);
            return 'Could not check this order’s online payment right now. Please try again.';
        }
    }
}
