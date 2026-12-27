import { Body, Controller, Post } from '@nestjs/common';
import {
    ActiveOrderService,
    Allow,
    Ctx,
    CustomerService,
    ForbiddenError,
    PaymentMethodService,
    Permission,
    RequestContext,
    UserInputError,
} from '@vendure/core';

import { WISKO_GATEWAY_PAYMENT_HANDLER_CODE } from '../tenant/payment/wisko-gateway-payment-handler';
import { PaymentServerClient } from './payment-server.client';

@Controller('payment-gateway')
export class PaymentGatewayController {
    constructor(
        private activeOrderService: ActiveOrderService,
        private paymentMethodService: PaymentMethodService,
        private paymentServer: PaymentServerClient,
        private customerService: CustomerService,
    ) {}

    @Post('pay')
    @Allow(Permission.Owner)
    async pay(@Ctx() ctx: RequestContext, @Body() body: { method_code?: unknown; return_url?: unknown }) {
        const methodCode = typeof body?.method_code === 'string' ? body.method_code.trim() : '';
        if (!methodCode) throw new UserInputError('method_code is required');
        const order = await this.activeOrderService.getActiveOrder(ctx, undefined);
        if (!order) throw new ForbiddenError();
        if (order.state !== 'ArrangingPayment') {
            throw new UserInputError(`Order ${order.code} is ${order.state}; move it to ArrangingPayment first`);
        }
        const { paymentMethod } = await this.paymentMethodService.getMethodAndOperations(ctx, methodCode);

        if (paymentMethod.handler.code !== WISKO_GATEWAY_PAYMENT_HANDLER_CODE) {
            throw new UserInputError(`${methodCode} is not an online gateway method`);
        }
        const returnUrl = typeof body.return_url === 'string' ? body.return_url.trim() : '';
        if (!returnUrl) throw new UserInputError('return_url is required for online payments');
        const storeId = ctx.channel.customFields.erpChannelId;
        if (!storeId) throw new UserInputError('This store is not linked to the ERP, so it cannot take online payments');
        const customer = order.customerId ? await this.customerService.findOne(ctx, order.customerId) : undefined;
        const payment = await this.paymentServer.createPayment({
            storeId,
            paymentMethodCode: methodCode,
            orderCode: order.code,
            amount: order.totalWithTax,
            currency: order.currencyCode,
            returnUrl,
            customer: customer
                ? {
                      name: `${customer.firstName} ${customer.lastName}`.trim(),
                      email: customer.emailAddress,
                      phone: customer.phoneNumber || order.shippingAddress?.phoneNumber || null,
                  }
                : null,
        });
        const paymentUrl = payment.client_action?.url;
        return {
            order_code: order.code,
            payment_id: payment.payment_id,
            status: payment.status,
            payment_url: typeof paymentUrl === 'string' ? paymentUrl : null,
            expires_at: payment.expires_at,
        };
    }
}
