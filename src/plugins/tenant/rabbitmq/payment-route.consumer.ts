// payment_route.* from the payment server (wisko_payment), applied in the worker (src/index-worker.ts).
import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { Logger } from '@vendure/core';
import amqp, { Channel, ChannelModel, ConsumeMessage, RecoveringChannelModel } from 'amqplib';

import {
    PAYMENT_EXCHANGE,
    PAYMENT_ROUTE_DEAD_QUEUE,
    PAYMENT_ROUTE_QUEUE,
    PAYMENT_ROUTE_RETRY_DELAYS_SECONDS,
    ROUTING_KEYS,
} from './rabbitmq.constants';
import { RabbitMQMessageHandler } from './rabbitmq.handler';

const loggerCtx = 'PaymentRouteConsumer';
const HEARTBEAT_SECONDS = 30;
const MAX_RECONNECT_DELAY_MS = 30000;
const ROUTE_ROUTING_KEYS: string[] = [ROUTING_KEYS.PAYMENT_ROUTE_ACTIVATED, ROUTING_KEYS.PAYMENT_ROUTE_DEACTIVATED];

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

const wait = (milliseconds: number) => new Promise(resolve => setTimeout(resolve, milliseconds));

@Injectable()
export class PaymentRouteConsumer implements OnApplicationShutdown {
    private brokerConnection: RecoveringChannelModel | null = null;

    constructor(private messageHandler: RabbitMQMessageHandler) {}

    async startConsuming(): Promise<void> {
        const rabbitmqUrl = process.env.RABBITMQ_URL;
        if (!rabbitmqUrl) {
            Logger.error('RABBITMQ_URL is not set: payment routes from the payment server are not applied', loggerCtx);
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
        await channel.assertQueue(PAYMENT_ROUTE_QUEUE, { durable: true });
        await channel.assertQueue(PAYMENT_ROUTE_DEAD_QUEUE, { durable: true });
        await channel.bindQueue(PAYMENT_ROUTE_QUEUE, PAYMENT_EXCHANGE, 'payment_route.*');
        // One at a time keeps a store's activated/deactivated in the order the payment server sent them.
        await channel.prefetch(1);
        await channel.consume(PAYMENT_ROUTE_QUEUE, message => {
            if (message) void this.processMessage(channel, message);
        });
        Logger.info(`Consuming "${PAYMENT_ROUTE_QUEUE}"`, loggerCtx);
    }

    private async handleWithRetries(routingKey: string, payload: unknown): Promise<void> {
        for (const delaySeconds of PAYMENT_ROUTE_RETRY_DELAYS_SECONDS) {
            try {
                await this.messageHandler.handle(routingKey, payload);
                return;
            } catch (error) {
                Logger.warn(`${routingKey} failed (${errorText(error)}); retrying in ${delaySeconds} s`, loggerCtx);
                await wait(delaySeconds * 1000);
            }
        }
        await this.messageHandler.handle(routingKey, payload);
    }

    private async processMessage(channel: Channel, message: ConsumeMessage): Promise<void> {
        const { routingKey } = message.fields;
        try {
            try {
                const payload: unknown = JSON.parse(message.content.toString('utf8'));
                if (!ROUTE_ROUTING_KEYS.includes(routingKey)) {
                    this.deadLetter(channel, message, 'is not a payment route message');
                } else {
                    await this.handleWithRetries(routingKey, payload);
                }
            } catch (error) {
                this.deadLetter(channel, message, `failed after every retry (${errorText(error)})`);
            }
            channel.ack(message);
        } catch (error) {
            Logger.warn(`Could not finish ${routingKey}; it will be redelivered: ${errorText(error)}`, loggerCtx);
        }
    }

    private deadLetter(channel: Channel, message: ConsumeMessage, reason: string): void {
        const { routingKey } = message.fields;
        Logger.error(`${routingKey} ${reason}; moved to ${PAYMENT_ROUTE_DEAD_QUEUE}`, loggerCtx);
        channel.sendToQueue(PAYMENT_ROUTE_DEAD_QUEUE, message.content, {
            persistent: true,
            contentType: message.properties.contentType,
            messageId: message.properties.messageId,
            timestamp: message.properties.timestamp,
            headers: { ...message.properties.headers, 'x-wisko-routing-key': routingKey, 'x-wisko-error': reason },
        });
    }
}
