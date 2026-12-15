import { Injector, OrderProcess, OrderState } from '@vendure/core';

import { GiftCardService } from '../services/gift-card.service';

let giftCardService: GiftCardService;

/** Cards are issued once their order is paid, and stop working when it is cancelled, unless one was already spent. */
export const giftCardOrderProcess: OrderProcess<OrderState> = {
    init(injector: Injector) {
        giftCardService = injector.get(GiftCardService);
    },
    async onTransitionStart(fromState, toState, { ctx, order }) {
        if (toState === 'Cancelled') {
            return giftCardService.cancellationProblem(ctx, order.id);
        }
    },
    async onTransitionEnd(fromState, toState, { ctx, order }) {
        if (toState === 'PaymentSettled') {
            await giftCardService.issueForOrder(ctx, order);
        }
        if (toState === 'Cancelled') {
            await giftCardService.cancelForOrder(ctx, order.id);
        }
    },
};
