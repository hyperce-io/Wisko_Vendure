import { VendureEvent } from '@vendure/core';

import { GatewayRefund } from './types';

/** The payment server reported how a refund ended. Its blocking handler must succeed, or the message is tried again. */
export class GatewayRefundResultEvent extends VendureEvent {
    constructor(public gatewayRefund: GatewayRefund) {
        super();
    }
}
