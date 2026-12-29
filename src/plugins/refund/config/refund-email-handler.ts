import { OrderService, RefundStateTransitionEvent } from '@vendure/core';
import { EmailEventListener } from '@vendure/email-plugin';

export const refundEmailHandler = new EmailEventListener('order-refunded')
    .on(RefundStateTransitionEvent)
    .filter(event => event.toState === 'Settled')
    .loadData(async ({ event, injector }) => {
        const order = await injector.get(OrderService).findOne(event.ctx, event.order.id, ['customer']);
        return { customer: order?.customer };
    })
    .setRecipient(event => event.data.customer?.emailAddress ?? '')
    .setFrom('{{ fromAddress }}')
    .setSubject('Your refund for order {{ orderCode }}')
    .setTemplateVars(event => ({
        orderCode: event.order.code,
        currencyCode: event.order.currencyCode,
        amount: event.refund.total,
        firstName: event.data.customer?.firstName,
    }));
