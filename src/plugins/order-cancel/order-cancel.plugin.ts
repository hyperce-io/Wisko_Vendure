import { PluginCommonModule, VendurePlugin } from '@vendure/core';

import { adminApiExtensions, shopApiExtensions } from './api/api-extensions';
import { OrderCancelRequestAdminResolver } from './api/order-cancel-request-admin.resolver';
import { OrderCancelRequestEntityResolver } from './api/order-cancel-request-entity.resolver';
import { OrderCancelRequestShopResolver } from './api/order-cancel-request-shop.resolver';
import { orderCancelOrderProcess } from './config/order-cancel-order-process';
import { OrderCancelRequest } from './entities/order-cancel-request.entity';
import { OrderCancelRequestService } from './services/order-cancel-request.service';

/** Customers ask to cancel a placed order that has not shipped; the store's staff accept or reject it. */
@VendurePlugin({
    imports: [PluginCommonModule],
    entities: [OrderCancelRequest],
    providers: [OrderCancelRequestService],
    adminApiExtensions: {
        schema: adminApiExtensions,
        resolvers: [OrderCancelRequestAdminResolver, OrderCancelRequestEntityResolver],
    },
    shopApiExtensions: {
        schema: shopApiExtensions,
        resolvers: [OrderCancelRequestShopResolver, OrderCancelRequestEntityResolver],
    },
    configuration: config => {
        config.orderOptions.process = [...(config.orderOptions.process ?? []), orderCancelOrderProcess];
        return config;
    },
    dashboard: './dashboard/index.tsx',
    compatibility: '^3.0.0',
})
export class OrderCancelPlugin {}
