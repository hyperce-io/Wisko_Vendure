import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import {
    CreateRefundResult,
    EventBus,
    ID,
    Logger,
    OrderService,
    Payment,
    Refund,
    RefundEvent,
    RequestContext,
    RequestContextService,
    TransactionalConnection,
    UserInputError,
} from '@vendure/core';
import { LessThan } from 'typeorm';

import { GatewayRefundResultEvent } from '../../payment-gateway/gateway-refund-result.event';
import { PaymentServerClient, PaymentServerError } from '../../payment-gateway/payment-server.client';
import { GatewayRefund } from '../../payment-gateway/types';
import { lockOrderRow } from '../../shared/lock-order-row';
import { loggerCtx } from '../constants';

/** Answered before the payment server saves the refund, so nothing was sent to the gateway. */
const REFUSED_CODES = ['INVALID_INPUT', 'INVALID_STATE', 'NOT_FOUND', 'NOT_SUPPORTED', 'REFUND_EXCEEDS_CAPTURED'];
const RECHECK_AFTER_MS = 60_000;

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Refunds of online gateway payments. Vendure saves the refund as Pending first and only then asks the payment server,
 * so money never leaves without a refund on the order. The result settles or fails that refund.
 */
@Injectable()
export class GatewayRefundService implements OnApplicationBootstrap {
    constructor(
        private connection: TransactionalConnection,
        private eventBus: EventBus,
        private orderService: OrderService,
        private requestContextService: RequestContextService,
        private paymentServer: PaymentServerClient,
    ) {}

    onApplicationBootstrap(): void {
        // Runs once the refund is committed.
        this.eventBus.ofType(RefundEvent).subscribe(event => {
            this.sendForOrder(event.order.id, event.ctx.session?.user?.identifier ?? null).catch(error =>
                Logger.error(`Refunds of order ${event.order.code} were not sent: ${errorText(error)}`, loggerCtx),
            );
        });
        this.eventBus.registerBlockingEventHandler({
            event: GatewayRefundResultEvent,
            id: 'wisko-apply-gateway-refund-result',
            handler: async ({ gatewayRefund }) => {
                if (!gatewayRefund.caller_ref) {
                    Logger.error(`Gateway refund ${gatewayRefund.refund_id} was not made in Vendure`, loggerCtx);
                    return;
                }
                await this.applyResult(gatewayRefund.caller_ref, gatewayRefund);
            },
        });
    }

    /** A payment staff recorded by hand is unknown to the payment server, so it is also paid back by hand. */
    start(payment: Payment): CreateRefundResult {
        const gatewayPaymentId = payment.metadata.public?.paymentId;
        if (!gatewayPaymentId) {
            return { state: 'Pending' };
        }
        if (!this.paymentServer.isConfigured()) {
            throw new UserInputError('This payment cannot be refunded: the online payment server is not connected.');
        }
        return { state: 'Pending', metadata: { gatewayPaymentId } };
    }

    /** Refunds whose request or result got lost: asks how they stand, and sends the ones that never arrived. */
    async recheckPending(): Promise<number> {
        const pendingRefunds = await this.connection.rawConnection.getRepository(Refund).find({
            where: { state: 'Pending', updatedAt: LessThan(new Date(Date.now() - RECHECK_AFTER_MS)) },
            relations: ['payment', 'payment.order'],
        });
        const gatewayRefunds = pendingRefunds.filter(refund => refund.metadata.gatewayPaymentId);
        for (const refund of gatewayRefunds) {
            try {
                const sentRefunds = await this.paymentServer.listRefunds(refund.metadata.gatewayPaymentId);
                const sentRefund = sentRefunds.find(({ caller_ref }) => caller_ref === String(refund.id));
                if (sentRefund) {
                    await this.applyResult(refund.id, sentRefund);
                } else {
                    await this.send(refund, null);
                }
            } catch (error) {
                Logger.warn(`Refund ${refund.id} could not be checked; it will be tried again: ${errorText(error)}`, loggerCtx);
            }
        }
        return gatewayRefunds.length;
    }

    private async sendForOrder(orderId: ID, requestedBy: string | null): Promise<void> {
        const pendingRefunds = await this.connection.rawConnection.getRepository(Refund).find({
            where: { state: 'Pending', payment: { order: { id: orderId } } },
            relations: ['payment', 'payment.order'],
        });
        for (const refund of pendingRefunds.filter(({ metadata }) => metadata.gatewayPaymentId)) {
            await this.send(refund, requestedBy);
        }
    }

    private async send(refund: Refund, requestedBy: string | null): Promise<void> {
        let gatewayRefund: GatewayRefund;
        try {
            // Staff can type any payment id into a payment they record by hand.
            const gatewayPayment = await this.paymentServer.getPayment(refund.metadata.gatewayPaymentId);
            if (gatewayPayment.order_ref !== refund.payment.order.code) {
                await this.markFailed(refund.id, 'This online payment belongs to another order.');
                return;
            }
            gatewayRefund = await this.paymentServer.createRefund({
                refundId: String(refund.id),
                paymentId: refund.metadata.gatewayPaymentId,
                amount: refund.total,
                reason: refund.reason,
                requestedBy,
            });
        } catch (error) {
            if (error instanceof PaymentServerError && error.code && REFUSED_CODES.includes(error.code)) {
                await this.markFailed(refund.id, error.reason);
                return;
            }
            Logger.warn(`Refund ${refund.id} is not confirmed yet; it will be checked again: ${errorText(error)}`, loggerCtx);
            return;
        }
        await this.applyResult(refund.id, gatewayRefund);
    }

    private async applyResult(refundId: ID, gatewayRefund: GatewayRefund): Promise<void> {
        if (gatewayRefund.status === 'succeeded') {
            await this.markSettled(refundId, gatewayRefund.provider_refund_ref ?? gatewayRefund.refund_id);
        } else if (gatewayRefund.status === 'failed') {
            await this.markFailed(refundId, gatewayRefund.failure_reason);
        }
    }

    private async markSettled(refundId: ID, transactionId: string): Promise<void> {
        await this.finish(refundId, async ctx => {
            await this.orderService.settleRefund(ctx, { id: refundId, transactionId });
        });
    }

    private async markFailed(refundId: ID, reason: string | null): Promise<void> {
        await this.finish(refundId, async (ctx, refund) => {
            refund.metadata = { ...refund.metadata, errorMessage: reason ?? 'The payment gateway did not say why.' };
            await this.connection.getRepository(ctx, Refund).save(refund);
            await this.orderService.transitionRefundToState(ctx, refundId, 'Failed');
        });
    }

    /** The answer and the message can report the same result at once: the order row is locked and only the first applies. */
    private async finish(
        refundId: ID,
        applyState: (ctx: RequestContext, refund: Refund) => Promise<void>,
    ): Promise<void> {
        const adminCtx = await this.requestContextService.create({ apiType: 'admin' });
        await this.connection.withTransaction(adminCtx, async ctx => {
            const { payment } = await this.connection.getEntityOrThrow(ctx, Refund, refundId, {
                relations: ['payment', 'payment.order'],
            });
            await lockOrderRow(this.connection, ctx, payment.order.id);
            const refund = await this.connection.getEntityOrThrow(ctx, Refund, refundId);
            if (refund.state !== 'Pending') return;
            await applyState(ctx, refund);
            Logger.info(`Refund ${refundId} of order ${payment.order.code} is finished`, loggerCtx);
        });
    }
}
