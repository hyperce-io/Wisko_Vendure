import { OnApplicationBootstrap } from '@nestjs/common';
import {
    ChannelEvent,
    EventBus,
    LanguageCode,
    Logger,
    OrderService,
    OrderStateTransitionEvent,
    PluginCommonModule,
    ProcessContext,
    Type,
    VendurePlugin,
} from '@vendure/core';
import { filter } from 'rxjs/operators';

import { adminApiExtensions, shopApiExtensions } from './api/api-extensions';
import { GiftCardAdminResolver, GiftCardEntityResolver } from './api/gift-card-admin.resolver';
import { GiftCardShopResolver } from './api/gift-card-shop.resolver';
import { giftCardEligibilityChecker } from './config/gift-card-eligibility-checker';
import { GiftCardOrderInterceptor } from './config/gift-card-order-interceptor';
import { giftCardOrderProcess } from './config/gift-card-order-process';
import { giftCardPaymentHandler } from './config/gift-card-payment-handler';
import { giftCardOnlyShippingChecker } from './config/gift-card-shipping-eligibility-checker';
import { giftCardExpiryTask, giftCardHoldReleaseTask } from './config/gift-card-tasks';
import { GIFT_CARD_PAYMENT_METHOD_CODE, GIFT_CARD_PLUGIN_OPTIONS, loggerCtx } from './constants';
import { GiftCard } from './entities/gift-card.entity';
import { GiftCardTransaction } from './entities/gift-card-transaction.entity';
import { GiftCardChannelSetupService } from './services/gift-card-channel-setup.service';
import { GiftCardService } from './services/gift-card.service';
import { PluginInitOptions } from './types';

/**
 * Store gift cards (CX-005). A gift card is an ERP product flagged as one (`ProductVariant.isGiftCard`); paying for
 * it issues one card per unit, e-mailed to the recipient, worth what was paid and spendable only in the store that
 * sold it, through the `wisko-gift-card` payment method. The ERP books the sale and every spend, refund and expiry
 * against its gift card liability account.
 */
@VendurePlugin({
    imports: [PluginCommonModule],
    entities: [GiftCard, GiftCardTransaction],
    providers: [
        { provide: GIFT_CARD_PLUGIN_OPTIONS, useFactory: () => GiftCardPlugin.options },
        GiftCardService,
        GiftCardChannelSetupService,
    ],
    shopApiExtensions: {
        schema: shopApiExtensions,
        resolvers: [GiftCardShopResolver],
    },
    adminApiExtensions: {
        schema: adminApiExtensions,
        resolvers: [GiftCardAdminResolver, GiftCardEntityResolver],
    },
    configuration: config => {
        config.customFields.OrderLine.push(
            {
                name: 'giftCardRecipientName',
                type: 'string',
                nullable: true,
                public: true,
                label: [{ languageCode: LanguageCode.en, value: 'Gift card recipient name' }],
            },
            {
                name: 'giftCardRecipientEmail',
                type: 'string',
                nullable: true,
                public: true,
                label: [{ languageCode: LanguageCode.en, value: 'Gift card recipient e-mail' }],
            },
            {
                name: 'giftCardMessage',
                type: 'text',
                nullable: true,
                public: true,
                label: [{ languageCode: LanguageCode.en, value: 'Gift card message' }],
            },
        );
        config.paymentOptions.paymentMethodHandlers.push(giftCardPaymentHandler);
        config.paymentOptions.paymentMethodEligibilityCheckers = [
            ...(config.paymentOptions.paymentMethodEligibilityCheckers ?? []),
            giftCardEligibilityChecker,
        ];
        config.shippingOptions.shippingEligibilityCheckers.push(giftCardOnlyShippingChecker);
        config.orderOptions.process = [...(config.orderOptions.process ?? []), giftCardOrderProcess];
        config.orderOptions.orderInterceptors = [...(config.orderOptions.orderInterceptors ?? []), new GiftCardOrderInterceptor()];
        config.schedulerOptions.tasks.push(giftCardExpiryTask, giftCardHoldReleaseTask);
        return config;
    },
    dashboard: './dashboard/index.tsx',
    compatibility: '^3.0.0',
})
export class GiftCardPlugin implements OnApplicationBootstrap {
    static options: PluginInitOptions = { validityDays: 365, unplacedPaymentHoldHours: 24 };

    constructor(
        private eventBus: EventBus,
        private orderService: OrderService,
        private processContext: ProcessContext,
        private giftCardChannelSetupService: GiftCardChannelSetupService,
    ) {}

    static init(options: Partial<PluginInitOptions>): Type<GiftCardPlugin> {
        this.options = { ...this.options, ...options };
        return GiftCardPlugin;
    }

    async onApplicationBootstrap() {
        this.eventBus
            .ofType(OrderStateTransitionEvent)
            .pipe(filter(event => event.fromState === 'ArrangingPayment' && event.toState === 'AddingItems'))
            .subscribe(event => this.releaseCardPayments(event).catch(error => Logger.error(error.message, loggerCtx)));
        if (!this.processContext.isServer) {
            return;
        }
        await this.giftCardChannelSetupService.ensureInEveryChannel().catch(error => Logger.error(error.message, loggerCtx));
        this.eventBus
            .ofType(ChannelEvent)
            .pipe(filter(event => event.type === 'created'))
            .subscribe(() =>
                this.giftCardChannelSetupService.ensureInEveryChannel().catch(error => Logger.error(error.message, loggerCtx)),
            );
    }

    /** Going back to the cart puts the order's gift card payments back on their cards, to be applied again at checkout. */
    private async releaseCardPayments({ ctx, order }: OrderStateTransitionEvent) {
        const payments = await this.orderService.getOrderPayments(ctx, order.id);
        for (const payment of payments) {
            if (payment.method === GIFT_CARD_PAYMENT_METHOD_CODE && payment.state === 'Settled') {
                await this.orderService.cancelPayment(ctx, payment.id);
            }
        }
    }
}
