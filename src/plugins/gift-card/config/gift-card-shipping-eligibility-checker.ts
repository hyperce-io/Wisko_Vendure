import { LanguageCode, ShippingEligibilityChecker } from '@vendure/core';

/** E-mail delivery only fits an order of gift cards alone; anything else in the cart needs real shipping. */
export const giftCardOnlyShippingChecker = new ShippingEligibilityChecker({
    code: 'wisko-gift-card-only',
    description: [{ languageCode: LanguageCode.en, value: 'Only for orders of gift cards alone' }],
    args: {},
    check: (ctx, order) =>
        order.lines.length > 0 && order.lines.every(line => line.productVariant?.customFields.isGiftCard === true),
});
