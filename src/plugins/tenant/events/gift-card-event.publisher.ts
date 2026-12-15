import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { EventBus, Logger, RequestContext, TransactionalConnection } from '@vendure/core';
import { merge } from 'rxjs';

import { GiftCard } from '../../gift-card/entities/gift-card.entity';
import { GiftCardTransaction } from '../../gift-card/entities/gift-card-transaction.entity';
import { GiftCardExpiredEvent, GiftCardRefundedEvent } from '../../gift-card/events/gift-card.events';
import { ROUTING_KEYS } from '../rabbitmq/rabbitmq.constants';
import { RabbitMQPublisher } from '../rabbitmq/rabbitmq.publisher';
import { resolveErpChannel } from './erp-channel.resolver';

/**
 * Tells the ERP about the gift card movements no order message carries: a refund of a placed order onto a card, and
 * the balance lost when a card expires (ERP gift_card_sync). Listens in the server and the worker alike: refunds happen
 * in the server, expiry in the worker's scheduled task, and each event only reaches its own process.
 */
@Injectable()
export class GiftCardEventPublisher implements OnApplicationBootstrap {
    constructor(
        private eventBus: EventBus,
        private connection: TransactionalConnection,
        private publisher: RabbitMQPublisher,
    ) {}

    onApplicationBootstrap() {
        merge(this.eventBus.ofType(GiftCardRefundedEvent), this.eventBus.ofType(GiftCardExpiredEvent)).subscribe(event => {
            const routingKey =
                event instanceof GiftCardRefundedEvent ? ROUTING_KEYS.GIFT_CARD_REFUNDED : ROUTING_KEYS.GIFT_CARD_EXPIRED;
            const orderCode = event instanceof GiftCardRefundedEvent ? event.orderCode : null;
            this.buildPayload(event.ctx, routingKey, event.giftCard, event.transaction, orderCode)
                .then(payload => this.publisher.publish(routingKey, payload))
                .catch(error => Logger.error(`Failed to publish ${routingKey}: ${error.message}`, 'GiftCardEventPublisher'));
        });
    }

    private async buildPayload(
        ctx: RequestContext,
        event: string,
        giftCard: GiftCard,
        transaction: GiftCardTransaction,
        orderCode: string | null,
    ) {
        return {
            event,
            timestamp: new Date().toISOString(),
            idempotency_key: `vendure:gift-card-transaction:${transaction.id}`,
            giftCard: {
                transactionId: String(transaction.id),
                last4: giftCard.codeLast4,
                amount: Math.abs(transaction.amount),
                currencyCode: giftCard.currencyCode,
                channel: await resolveErpChannel(this.connection, ctx, [{ id: giftCard.channelId }]),
                orderCode,
            },
        };
    }
}
