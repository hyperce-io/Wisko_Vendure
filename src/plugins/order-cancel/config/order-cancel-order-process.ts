import { Injector, OrderProcess, OrderState } from '@vendure/core';

import { OrderCancelRequestService } from '../services/order-cancel-request.service';

let orderCancelRequestService: OrderCancelRequestService;

/** However an order gets cancelled, a request still waiting on it is answered. */
export const orderCancelOrderProcess: OrderProcess<OrderState> = {
    init(injector: Injector) {
        orderCancelRequestService = injector.get(OrderCancelRequestService);
    },
    async onTransitionEnd(fromState, toState, { ctx, order }) {
        if (toState === 'Cancelled') {
            await orderCancelRequestService.markAccepted(ctx, order.id);
        }
    },
};
