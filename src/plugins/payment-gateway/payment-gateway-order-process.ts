import { Injector, OrderProcess, OrderState } from '@vendure/core';

import { PaymentGatewayService } from './payment-gateway.service';

let paymentGatewayService: PaymentGatewayService;

/** An unpaid order's payment link must not stay payable once the order is cancelled. */
export const paymentGatewayOrderProcess: OrderProcess<OrderState> = {
    init(injector: Injector) {
        paymentGatewayService = injector.get(PaymentGatewayService);
    },
    async onTransitionStart(fromState, toState, { ctx, order }) {
        if (toState === 'Cancelled') {
            return paymentGatewayService.cancellationProblem(ctx, order);
        }
    },
};
