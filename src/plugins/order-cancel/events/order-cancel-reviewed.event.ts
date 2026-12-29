import { RequestContext, VendureEvent } from '@vendure/core';

import { OrderCancelRequest } from '../entities/order-cancel-request.entity';

/** A customer's cancel request was accepted or rejected. The request carries its order and customer. */
export class OrderCancelReviewedEvent extends VendureEvent {
    constructor(
        public ctx: RequestContext,
        public cancelRequest: OrderCancelRequest,
    ) {
        super();
    }
}
