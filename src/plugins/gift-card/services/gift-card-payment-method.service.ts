import { Injectable } from '@nestjs/common';
import {
    Channel,
    ConfigService,
    idsAreEqual,
    LanguageCode,
    Logger,
    PaymentMethod,
    PaymentMethodService,
    RequestContext,
    RequestContextService,
    TransactionalConnection,
    User,
} from '@vendure/core';

import { giftCardEligibilityChecker } from '../config/gift-card-eligibility-checker';
import { GIFT_CARD_PAYMENT_METHOD_CODE, loggerCtx } from '../constants';

/** Every store takes gift cards, and a card only works in the store that sold it, so the method is in every channel. */
@Injectable()
export class GiftCardPaymentMethodService {
    constructor(
        private connection: TransactionalConnection,
        private configService: ConfigService,
        private requestContextService: RequestContextService,
        private paymentMethodService: PaymentMethodService,
    ) {}

    async ensureInEveryChannel(): Promise<void> {
        const ctx = await this.superAdminCtx();
        const existing = await this.findMethod(ctx);
        const paymentMethod =
            existing ??
            (await this.paymentMethodService.create(ctx, {
                code: GIFT_CARD_PAYMENT_METHOD_CODE,
                enabled: true,
                handler: { code: GIFT_CARD_PAYMENT_METHOD_CODE, arguments: [] },
                checker: { code: giftCardEligibilityChecker.code, arguments: [] },
                translations: [{ languageCode: LanguageCode.en, name: 'Gift card', description: 'Pay with a gift card code' }],
            }));
        const assignedChannels = (await this.findMethod(ctx))?.channels ?? [];
        const channels = await this.connection.getRepository(ctx, Channel).find();
        const missingChannels = channels.filter(channel => !assignedChannels.some(assigned => idsAreEqual(assigned.id, channel.id)));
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

    private findMethod(ctx: RequestContext): Promise<PaymentMethod | null> {
        return this.connection
            .getRepository(ctx, PaymentMethod)
            .findOne({ where: { code: GIFT_CARD_PAYMENT_METHOD_CODE }, relations: { channels: true } });
    }

    private async superAdminCtx(): Promise<RequestContext> {
        const user = await this.connection.rawConnection.getRepository(User).findOneOrFail({
            where: { identifier: this.configService.authOptions.superadminCredentials.identifier },
            relations: { roles: { channels: true } },
        });
        return this.requestContextService.create({ apiType: 'admin', user });
    }
}
