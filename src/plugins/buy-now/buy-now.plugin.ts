import { NATIVE_AUTH_STRATEGY_NAME, PluginCommonModule, VendurePlugin } from '@vendure/core';

import { PaymentGatewayPlugin } from '../payment-gateway/payment-gateway.plugin';
import { shopApiExtensions } from './api/api-extensions';
import { BuyNowShopResolver } from './api/buy-now-shop.resolver';
import { BuyNowActiveOrderStrategy } from './config/buy-now-active-order-strategy';
import { BuyNowNativeAuthenticationStrategy } from './config/buy-now-authentication-strategy';
import { BuyNowService } from './services/buy-now.service';
import './types';

/**
 * Buy Now checks out a single product without touching the cart: `buyNow` points the session at a new
 * one-item order, `cancelBuyNow` drops it and hands the cart back, and logging in drops it too.
 */
@VendurePlugin({
    imports: [PluginCommonModule, PaymentGatewayPlugin],
    providers: [BuyNowService],
    shopApiExtensions: {
        schema: shopApiExtensions,
        resolvers: [BuyNowShopResolver],
    },
    configuration: config => {
        config.customFields.Order.push({
            name: 'isBuyNow',
            type: 'boolean',
            defaultValue: false,
            nullable: false,
            internal: true,
        });
        config.orderOptions.activeOrderStrategy = new BuyNowActiveOrderStrategy();
        config.authOptions.shopAuthenticationStrategy = config.authOptions.shopAuthenticationStrategy.map(
            strategy =>
                strategy.name === NATIVE_AUTH_STRATEGY_NAME ? new BuyNowNativeAuthenticationStrategy() : strategy,
        );
        return config;
    },
    compatibility: '^3.0.0',
})
export class BuyNowPlugin {}
