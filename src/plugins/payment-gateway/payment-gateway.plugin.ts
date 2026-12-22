import { PluginCommonModule, VendurePlugin } from '@vendure/core';

import { paymentGatewayOrderProcess } from './payment-gateway-order-process';
import { PaymentGatewayController } from './payment-gateway.controller';
import { PaymentGatewayService } from './payment-gateway.service';
import { PaymentResultConsumer } from './payment-result.consumer';
import { PaymentServerClient } from './payment-server.client';

/**
 * Online payment through the Wisko payment server, for every gateway it supports: POST /payment-gateway/pay starts
 * the payment and returns its payment page, and PaymentResultConsumer settles the order once the
 * payment server reports the money captured.
 */
@VendurePlugin({
    imports: [PluginCommonModule],
    providers: [PaymentServerClient, PaymentResultConsumer, PaymentGatewayService],
    controllers: [PaymentGatewayController],
    exports: [PaymentServerClient, PaymentGatewayService],
    configuration: config => {
        config.orderOptions.process = [...(config.orderOptions.process ?? []), paymentGatewayOrderProcess];
        return config;
    },
    compatibility: '^3.0.0',
})
export class PaymentGatewayPlugin {}
