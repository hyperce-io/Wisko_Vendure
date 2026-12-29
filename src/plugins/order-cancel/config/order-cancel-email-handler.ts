import { EmailEventListener } from '@vendure/email-plugin';

import { OrderCancelRequestStatus } from '../entities/order-cancel-request.entity';
import { OrderCancelReviewedEvent } from '../events/order-cancel-reviewed.event';

export const orderCancelReviewedEmailHandler = new EmailEventListener('order-cancel-reviewed')
    .on(OrderCancelReviewedEvent)
    .filter(event => !!event.cancelRequest.order.customer?.emailAddress)
    .setRecipient(event => event.cancelRequest.order.customer?.emailAddress ?? '')
    .setFrom('{{ fromAddress }}')
    .setSubject('Your cancel request for order {{ orderCode }}')
    .setTemplateVars(({ cancelRequest }) => ({
        orderCode: cancelRequest.order.code,
        firstName: cancelRequest.order.customer?.firstName,
        isAccepted: cancelRequest.status === OrderCancelRequestStatus.Accepted,
        rejectionReason: cancelRequest.rejectionReason,
    }));
