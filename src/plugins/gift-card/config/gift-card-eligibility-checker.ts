import { Injector, LanguageCode, PaymentMethodEligibilityChecker } from '@vendure/core';

import { GiftCardService } from '../services/gift-card.service';

let giftCardService: GiftCardService;

export const giftCardEligibilityChecker = new PaymentMethodEligibilityChecker({
    code: 'wisko-gift-card-eligibility',
    description: [{ languageCode: LanguageCode.en, value: 'Not for orders that buy a gift card' }],
    args: {},
    init(injector: Injector) {
        giftCardService = injector.get(GiftCardService);
    },
    check: async (ctx, order) =>
        (await giftCardService.orderHasGiftCards(ctx, order.id)) ? 'A gift card cannot be bought with a gift card.' : true,
});
