import { Injector, OrderInterceptor } from '@vendure/core';

import { GiftCardService } from '../services/gift-card.service';

/** A gift card line needs the recipient's e-mail address, where its code is sent. */
export class GiftCardOrderInterceptor implements OrderInterceptor {
    private giftCardService: GiftCardService;

    init(injector: Injector) {
        this.giftCardService = injector.get(GiftCardService);
    }

    willAddItemToOrder: OrderInterceptor['willAddItemToOrder'] = (ctx, order, input) =>
        input.productVariant.customFields.isGiftCard ? this.giftCardService.validateRecipient(input.customFields) : undefined;

    willAdjustOrderLine: OrderInterceptor['willAdjustOrderLine'] = (ctx, order, input) =>
        input.orderLine.productVariant?.customFields.isGiftCard
            ? this.giftCardService.validateRecipient({ ...input.orderLine.customFields, ...input.customFields })
            : undefined;
}
