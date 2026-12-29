// payment.* and refund.* from the payment server, applied in the server process (src/index.ts), where OrderEventPublisher hears the settled order.
import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import {
    Channel,
    ConfigService,
    EventBus,
    isGraphQlErrorResult,
    Logger,
    OrderService,
    RequestContext,
    RequestContextService,
    TransactionalConnection,
    User,
} from '@vendure/core';
import amqp, { Channel as AmqpChannel, ChannelModel, ConsumeMessage, RecoveringChannelModel } from 'amqplib';

import { PAYMENT_EXCHANGE } from '../tenant/rabbitmq/rabbitmq.constants';
import {
    loggerCtx,
    PAYMENT_CAPTURED,
    PAYMENT_FAILED,
    PAYMENT_RESULT_DEAD_QUEUE,
    PAYMENT_RESULT_QUEUE,
    PAYMENT_RESULT_RETRY_DELAYS_SECONDS,
    REFUND_FAILED,
    REFUND_SUCCEEDED,
} from './constants';
import { GatewayRefundResultEvent } from './gateway-refund-result.event';
import { GatewayPaymentEvent } from './types';

const HEARTBEAT_SECONDS = 30;
const MAX_RECONNECT_DELAY_MS = 30000;

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const wait = (milliseconds: number) => new Promise(resolve => setTimeout(resolve, milliseconds));

@Injectable()
export class PaymentResultConsumer implements OnApplicationShutdown {
    private brokerConnection: RecoveringChannelModel | null = null;
    private superadmin: User | null = null;

    constructor(
        private connection: TransactionalConnection,
        private configService: ConfigService,
        private requestContextService: RequestContextService,
        private orderService: OrderService,
        private eventBus: EventBus,
    ) {}

    async startConsuming(): Promise<void> {
        const rabbitmqUrl = process.env.RABBITMQ_URL;
        if (!rabbitmqUrl) {
            Logger.error('RABBITMQ_URL is not set: gateway payments never settle their orders', loggerCtx);
            return;
        }
        const url = new URL(rabbitmqUrl);
        url.searchParams.set('heartbeat', String(HEARTBEAT_SECONDS));
        this.brokerConnection = await amqp.connect(url.toString(), {
            recovery: { maxDelay: MAX_RECONNECT_DELAY_MS, setup: (model: ChannelModel) => this.setupChannel(model) },
        });
        this.brokerConnection.on('disconnect', error => Logger.warn(`Disconnected from RabbitMQ: ${error.message}`, loggerCtx));
        this.brokerConnection.on('error', error => Logger.error(`RabbitMQ error: ${error.message}`, loggerCtx));
    }

    async onApplicationShutdown() {
        await this.brokerConnection?.close().catch(() => undefined);
        this.brokerConnection = null;
    }

    private async setupChannel(model: ChannelModel): Promise<void> {
        const channel = await model.createChannel();
        channel.on('error', error => Logger.error(`Channel error: ${error.message}`, loggerCtx));
        // Same declaration as the payment server's, so either side may start first.
        await channel.assertExchange(PAYMENT_EXCHANGE, 'topic', { durable: true });
        await channel.assertQueue(PAYMENT_RESULT_QUEUE, { durable: true });
        await channel.assertQueue(PAYMENT_RESULT_DEAD_QUEUE, { durable: true });
        await channel.bindQueue(PAYMENT_RESULT_QUEUE, PAYMENT_EXCHANGE, 'payment.*');
        await channel.bindQueue(PAYMENT_RESULT_QUEUE, PAYMENT_EXCHANGE, 'refund.*');
        await channel.prefetch(1);
        await channel.consume(PAYMENT_RESULT_QUEUE, message => {
            if (message) void this.processMessage(channel, message);
        });
        Logger.info(`Consuming "${PAYMENT_RESULT_QUEUE}"`, loggerCtx);
    }

    private async processMessage(channel: AmqpChannel, message: ConsumeMessage): Promise<void> {
        const { routingKey } = message.fields;
        try {
            try {
                const event = JSON.parse(message.content.toString('utf8')) as GatewayPaymentEvent;
                if (routingKey === PAYMENT_CAPTURED && event.source === 'vendure') {
                    await this.withRetries(() => this.settleOrder(event));
                } else if (routingKey === PAYMENT_FAILED && event.source === 'vendure') {
                    Logger.info(`Payment ${event.payment_id} for order ${event.order_ref} failed; the order waits for another try`, loggerCtx);
                } else if ([REFUND_SUCCEEDED, REFUND_FAILED].includes(routingKey) && event.source === 'vendure' && event.refund) {
                    const refundResult = new GatewayRefundResultEvent(event.refund);
                    await this.withRetries(() => this.eventBus.publish(refundResult));
                }
            } catch (error) {
                this.deadLetter(channel, message, `failed after every retry (${errorText(error)})`);
            }
            channel.ack(message);
        } catch (error) {
            Logger.warn(`Could not finish ${routingKey}; it will be redelivered: ${errorText(error)}`, loggerCtx);
        }
    }

    private async withRetries(work: () => Promise<void>): Promise<void> {
        for (const delaySeconds of PAYMENT_RESULT_RETRY_DELAYS_SECONDS) {
            try {
                return await work();
            } catch (error) {
                Logger.warn(`Applying the result failed (${errorText(error)}); retrying in ${delaySeconds} s`, loggerCtx);
                await wait(delaySeconds * 1000);
            }
        }
        await work();
    }

    /** The only place a gateway payment is recorded on its order: Settled, which moves the order to PaymentSettled. */
    private async settleOrder(event: GatewayPaymentEvent): Promise<void> {
        if (!event.order_ref) return;
        const store = await this.connection
            .getRepository(Channel)
            .findOne({ where: { customFields: { erpChannelId: event.store_id } } });
        if (!store) throw new Error(`No channel for store ${event.store_id}`);
        const ctx = await this.requestContextService.create({
            apiType: 'admin',
            channelOrToken: store.token,
            user: await this.superadminUser(),
        });
        const result = await this.connection.withTransaction(ctx, async txCtx => {
            const order = await this.orderService.findOneByCode(txCtx, event.order_ref ?? '', []);
            if (!order) throw new Error(`Order ${event.order_ref} not found in ${store.code}`);
            const payments = await this.orderService.getOrderPayments(txCtx, order.id);
            if (payments.some(payment => payment.transactionId === event.payment_id)) {
                Logger.info(`Payment ${event.payment_id} is already on order ${order.code}`, loggerCtx);
                return undefined;
            }
            if (order.state !== 'ArrangingPayment') {
                Logger.error(`Payment ${event.payment_id} captured but order ${order.code} is ${order.state}; refund it`, loggerCtx);
                return undefined;
            }
            if (event.amount_captured !== order.totalWithTax || event.currency !== order.currencyCode) {
                Logger.error(
                    `Payment ${event.payment_id} captured ${event.amount_captured} ${event.currency} but order ${order.code} is ${order.totalWithTax} ${order.currencyCode}; refund it`,
                    loggerCtx,
                );
                return undefined;
            }
            return this.orderService.addManualPaymentToOrder(txCtx, {
                orderId: order.id,
                method: event.payment_method_code,
                transactionId: event.payment_id,
                metadata: { public: { paymentId: event.payment_id } },
            });
        });
        if (!result) return;
        if (isGraphQlErrorResult(result)) throw new Error(`Order ${event.order_ref}: ${result.message}`);
        Logger.info(`Order ${result.code} is ${result.state} with payment ${event.payment_id}`, loggerCtx);
    }

    private async superadminUser(): Promise<User> {
        this.superadmin ??= await this.connection.rawConnection.getRepository(User).findOneOrFail({
            where: { identifier: this.configService.authOptions.superadminCredentials.identifier },
            relations: { roles: { channels: true } },
        });
        return this.superadmin;
    }

    private deadLetter(channel: AmqpChannel, message: ConsumeMessage, reason: string): void {
        const { routingKey } = message.fields;
        Logger.error(`${routingKey} ${reason}; moved to ${PAYMENT_RESULT_DEAD_QUEUE}`, loggerCtx);
        channel.sendToQueue(PAYMENT_RESULT_DEAD_QUEUE, message.content, {
            persistent: true,
            contentType: message.properties.contentType,
            messageId: message.properties.messageId,
            timestamp: message.properties.timestamp,
            headers: { ...message.properties.headers, 'x-wisko-routing-key': routingKey, 'x-wisko-error': reason },
        });
    }
}
