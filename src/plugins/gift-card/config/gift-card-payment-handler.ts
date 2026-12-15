import { Injector, LanguageCode, PaymentMethodHandler, UserInputError } from '@vendure/core';

import { GIFT_CARD_PAYMENT_METHOD_CODE } from '../constants';
import { GiftCardService } from '../services/gift-card.service';

let giftCardService: GiftCardService;

const messageOf = (error: unknown) =>
    error instanceof UserInputError ? error.message : 'The gift card could not be used. Try again.';

/**
 * Pays with a gift card: `addPaymentToOrder({ method: 'wisko-gift-card', metadata: { code } })`. It takes up to the
 * card's balance, so the rest of the order is paid another way. Before the order is placed the money goes back on the
 * card if the payment is cancelled; after, only by a refund, which the ERP books too.
 */
export const giftCardPaymentHandler = new PaymentMethodHandler({
    code: GIFT_CARD_PAYMENT_METHOD_CODE,
    description: [{ languageCode: LanguageCode.en, value: 'Gift card' }],
    args: {},
    init(injector: Injector) {
        giftCardService = injector.get(GiftCardService);
    },
    createPayment: async (ctx, order, amount, args, metadata) => {
        try {
            const redemption = await giftCardService.redeem(ctx, order, String(metadata.code ?? ''), amount);
            return {
                amount: redemption.amount,
                state: 'Settled' as const,
                transactionId: String(redemption.transaction.id),
                metadata: {
                    giftCardId: String(redemption.giftCard.id),
                    public: { giftCardLast4: redemption.giftCard.codeLast4, balanceLeft: redemption.giftCard.balance },
                },
            };
        } catch (error) {
            return { amount, state: 'Declined' as const, errorMessage: messageOf(error) };
        }
    },
    settlePayment: () => ({ success: true }),
    cancelPayment: async (ctx, order, payment) => {
        if (order.orderPlacedAt) {
            return { success: false, errorMessage: 'This order is placed: refund the gift card payment instead.' };
        }
        await giftCardService.releasePayment(ctx, payment);
        return { success: true };
    },
    createRefund: async (ctx, input, amount, order, payment) => {
        try {
            const refund = await giftCardService.refundPayment(ctx, order, payment, amount);
            return { state: 'Settled' as const, transactionId: String(refund.id) };
        } catch (error) {
            return { state: 'Failed' as const, metadata: { errorMessage: messageOf(error) } };
        }
    },
});
