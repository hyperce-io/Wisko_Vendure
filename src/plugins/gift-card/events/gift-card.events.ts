import { RequestContext, VendureEvent } from '@vendure/core';

import { GiftCard } from '../entities/gift-card.entity';
import { GiftCardTransaction } from '../entities/gift-card-transaction.entity';

/** A card was issued, or its code replaced; `code` is the only copy of the code, for the recipient's e-mail. */
export class GiftCardIssuedEvent extends VendureEvent {
    constructor(
        public ctx: RequestContext,
        public giftCard: GiftCard,
        public code: string,
    ) {
        super();
    }
}

/** Money of a placed order was paid back onto a card. */
export class GiftCardRefundedEvent extends VendureEvent {
    constructor(
        public ctx: RequestContext,
        public giftCard: GiftCard,
        public transaction: GiftCardTransaction,
        public orderCode: string,
    ) {
        super();
    }
}

/** The balance left on a card was lost at its expiry date. */
export class GiftCardExpiredEvent extends VendureEvent {
    constructor(
        public ctx: RequestContext,
        public giftCard: GiftCard,
        public transaction: GiftCardTransaction,
    ) {
        super();
    }
}
