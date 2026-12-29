import { PluginCommonModule, VendurePlugin } from '@vendure/core';

import { PaymentGatewayPlugin } from '../payment-gateway/payment-gateway.plugin';
import { adminApiExtensions } from './api/api-extensions';
import { RefundAdminResolver } from './api/refund-admin.resolver';
import { RefundShopEntityResolver } from './api/refund-shop-entity.resolver';
import { RefundablePaymentEntityResolver } from './api/refundable-payment-entity.resolver';
import { gatewayRefundProcess } from './config/gateway-refund-process';
import { gatewayRefundTask } from './config/gateway-refund-task';
import { GatewayRefundService } from './services/gateway-refund.service';
import { RefundListService } from './services/refund-list.service';

/**
 * Staff refund order payments with Vendure's own refundOrder, from the Refunds page. Online gateway payments go back
 * through the payment server; gift cards and payments refunded by hand keep their own way.
 */
@VendurePlugin({
    imports: [PluginCommonModule, PaymentGatewayPlugin],
    providers: [GatewayRefundService, RefundListService],
    adminApiExtensions: {
        schema: adminApiExtensions,
        resolvers: [RefundAdminResolver, RefundablePaymentEntityResolver],
    },
    shopApiExtensions: { resolvers: [RefundShopEntityResolver] },
    configuration: config => {
        config.paymentOptions.refundProcess = [...(config.paymentOptions.refundProcess ?? []), gatewayRefundProcess];
        config.schedulerOptions.tasks = [...(config.schedulerOptions.tasks ?? []), gatewayRefundTask];
        return config;
    },
    dashboard: './dashboard/index.tsx',
    compatibility: '^3.0.0',
})
export class RefundPlugin {}
