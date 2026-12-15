import { Injectable } from '@nestjs/common';
import {
    Channel,
    ConfigService,
    defaultShippingCalculator,
    ID,
    idsAreEqual,
    LanguageCode,
    Logger,
    manualFulfillmentHandler,
    PaymentMethod,
    PaymentMethodService,
    RequestContext,
    RequestContextService,
    ShippingMethod,
    ShippingMethodService,
    TransactionalConnection,
    User,
} from '@vendure/core';

import { giftCardEligibilityChecker } from '../config/gift-card-eligibility-checker';
import { giftCardOnlyShippingChecker } from '../config/gift-card-shipping-eligibility-checker';
import { GIFT_CARD_EMAIL_DELIVERY_CODE, GIFT_CARD_PAYMENT_METHOD_CODE, loggerCtx } from '../constants';

/**
 * Every store sells and takes gift cards, and a card only works in the store that sold it, so the gift card payment
 * method and the free e-mail delivery for gift-card-only orders are in every channel.
 */
@Injectable()
export class GiftCardChannelSetupService {
    constructor(
        private connection: TransactionalConnection,
        private configService: ConfigService,
        private requestContextService: RequestContextService,
        private paymentMethodService: PaymentMethodService,
        private shippingMethodService: ShippingMethodService,
    ) {}

    async ensureInEveryChannel(): Promise<void> {
        const ctx = await this.superAdminCtx();
        const channels = await this.connection.getRepository(ctx, Channel).find();
        await this.ensurePaymentMethod(ctx, channels);
        await this.ensureEmailDelivery(ctx, channels);
    }

    private async ensurePaymentMethod(ctx: RequestContext, channels: Channel[]): Promise<void> {
        const paymentMethod =
            (await this.findPaymentMethod(ctx)) ??
            (await this.paymentMethodService.create(ctx, {
                code: GIFT_CARD_PAYMENT_METHOD_CODE,
                enabled: true,
                handler: { code: GIFT_CARD_PAYMENT_METHOD_CODE, arguments: [] },
                checker: { code: giftCardEligibilityChecker.code, arguments: [] },
                translations: [{ languageCode: LanguageCode.en, name: 'Gift card', description: 'Pay with a gift card code' }],
            }));
        const assignedChannels = (await this.findPaymentMethod(ctx))?.channels ?? [];
        const missingChannels = this.missingChannels(channels, assignedChannels);
        for (const channel of missingChannels) {
            await this.paymentMethodService.assignPaymentMethodsToChannel(ctx, {
                paymentMethodIds: [paymentMethod.id],
                channelId: channel.id,
            });
        }
        if (missingChannels.length) {
            Logger.info(`Gift card payment method is in ${missingChannels.length} more channel(s)`, loggerCtx);
        }
    }

    private async ensureEmailDelivery(ctx: RequestContext, channels: Channel[]): Promise<void> {
        const shippingMethod =
            (await this.findEmailDelivery(ctx)) ??
            (await this.shippingMethodService.create(ctx, {
                code: GIFT_CARD_EMAIL_DELIVERY_CODE,
                fulfillmentHandler: manualFulfillmentHandler.code,
                checker: { code: giftCardOnlyShippingChecker.code, arguments: [] },
                calculator: {
                    code: defaultShippingCalculator.code,
                    arguments: [
                        { name: 'rate', value: '0' },
                        { name: 'includesTax', value: 'auto' },
                        { name: 'taxRate', value: '0' },
                    ],
                },
                translations: [
                    {
                        languageCode: LanguageCode.en,
                        name: 'E-mail delivery',
                        description: 'Gift cards are sent by e-mail to the person they are for',
                    },
                ],
            }));
        const assignedChannels = (await this.findEmailDelivery(ctx))?.channels ?? [];
        const missingChannels = this.missingChannels(channels, assignedChannels);
        for (const channel of missingChannels) {
            await this.shippingMethodService.assignShippingMethodsToChannel(ctx, {
                shippingMethodIds: [shippingMethod.id],
                channelId: channel.id,
            });
        }
        if (missingChannels.length) {
            Logger.info(`Gift card e-mail delivery is in ${missingChannels.length} more channel(s)`, loggerCtx);
        }
    }

    private missingChannels(channels: Channel[], assignedChannels: Array<{ id: ID }>): Channel[] {
        return channels.filter(channel => !assignedChannels.some(assigned => idsAreEqual(assigned.id, channel.id)));
    }

    private findPaymentMethod(ctx: RequestContext): Promise<PaymentMethod | null> {
        return this.connection
            .getRepository(ctx, PaymentMethod)
            .findOne({ where: { code: GIFT_CARD_PAYMENT_METHOD_CODE }, relations: { channels: true } });
    }

    private findEmailDelivery(ctx: RequestContext): Promise<ShippingMethod | null> {
        return this.connection
            .getRepository(ctx, ShippingMethod)
            .findOne({ where: { code: GIFT_CARD_EMAIL_DELIVERY_CODE }, relations: { channels: true } });
    }

    private async superAdminCtx(): Promise<RequestContext> {
        const user = await this.connection.rawConnection.getRepository(User).findOneOrFail({
            where: { identifier: this.configService.authOptions.superadminCredentials.identifier },
            relations: { roles: { channels: true } },
        });
        return this.requestContextService.create({ apiType: 'admin', user });
    }
}
