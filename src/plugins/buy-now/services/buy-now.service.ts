import { Injectable } from '@nestjs/common';
import { UpdateOrderItemsResult } from '@vendure/common/lib/generated-shop-types';
import {
    ActiveOrderService,
    ErrorResultUnion,
    ForbiddenError,
    ID,
    isGraphQlErrorResult,
    Logger,
    Order,
    OrderService,
    RequestContext,
    SessionService,
    TransactionalConnection,
    UserInputError,
} from '@vendure/core';

import { PaymentGatewayService } from '../../payment-gateway/payment-gateway.service';
import { lockOrderRow } from '../../shared/lock-order-row';
import { BUY_NOW_CANCEL_FAILED_MESSAGE, loggerCtx } from '../constants';

/**
 * A Buy Now is a separate one-item order that the session points at instead of the cart, so the whole
 * checkout runs on it untouched. Once it is placed or cancelled the session falls back to the cart.
 */
@Injectable()
export class BuyNowService {
    constructor(
        private connection: TransactionalConnection,
        private orderService: OrderService,
        private sessionService: SessionService,
        private activeOrderService: ActiveOrderService,
        private paymentGatewayService: PaymentGatewayService,
    ) {}

    async buyNow(
        ctx: RequestContext,
        productVariantId: ID,
        quantity: number,
    ): Promise<ErrorResultUnion<UpdateOrderItemsResult, Order>> {
        const userId = ctx.activeUserId;
        const session = ctx.session;
        if (userId == null || !session) {
            throw new ForbiddenError();
        }
        await this.cancelBuyNowOrder(ctx, session.activeOrderId);

        const buyNowOrder = await this.orderService.create(ctx, userId);
        await this.orderService.updateCustomFields(ctx, buyNowOrder.id, { isBuyNow: true });
        const result = await this.orderService.addItemToOrder(
            ctx,
            buyNowOrder.id,
            productVariantId,
            quantity,
        );
        if (isGraphQlErrorResult(result)) {
            await this.orderService.deleteOrder(ctx, buyNowOrder.id);
            return result;
        }
        await this.sessionService.setActiveOrder(ctx, session, result);
        return result;
    }

    async cancelBuyNow(ctx: RequestContext): Promise<Order | undefined> {
        if (ctx.activeUserId == null || !ctx.session) {
            throw new ForbiddenError();
        }
        await this.cancelBuyNowOrder(ctx, ctx.session.activeOrderId);
        return this.activeOrderService.getActiveOrder(ctx, undefined);
    }

    async closeBuyNowOrdersForUser(ctx: RequestContext, userId: ID): Promise<void> {
        const buyNowOrders = await this.connection
            .getRepository(ctx, Order)
            .createQueryBuilder('order')
            .innerJoin('order.channels', 'channel', 'channel.id = :channelId', { channelId: ctx.channelId })
            .innerJoin('order.customer', 'customer')
            .innerJoin('customer.user', 'user')
            .where('order.active = :active', { active: true })
            .andWhere('user.id = :userId', { userId })
            .andWhere('order.customFields.isBuyNow = :isBuyNow', { isBuyNow: true })
            .getMany();
        for (const buyNowOrder of buyNowOrders) {
            try {
                await this.cancelBuyNowOrder(ctx, buyNowOrder.id);
            } catch (error) {
                // A failed cancel is already logged; the customer must still be able to log in.
                if (!(error instanceof UserInputError)) {
                    throw error;
                }
            }
        }
    }

    /**
     * Deleted so an abandoned Buy Now never shows up as an order anywhere. An order already holding a
     * payment cannot be deleted, so that one is cancelled instead.
     */
    private async cancelBuyNowOrder(ctx: RequestContext, orderId: ID | undefined): Promise<void> {
        if (orderId == null) {
            return;
        }
        await lockOrderRow(this.connection, ctx, orderId);
        const order = await this.orderService.findOne(ctx, orderId);
        if (!order?.active || !order.customFields.isBuyNow) {
            return;
        }
        const paymentProblem = await this.paymentGatewayService.cancellationProblem(ctx, order);
        if (paymentProblem) {
            throw new UserInputError(paymentProblem);
        }
        const payments = await this.orderService.getOrderPayments(ctx, order.id);
        if (payments.length === 0) {
            await this.orderService.deleteOrder(ctx, order.id);
            return;
        }
        const transition = await this.orderService.transitionToState(ctx, order.id, 'Cancelled');
        if (isGraphQlErrorResult(transition)) {
            Logger.error(
                `Could not cancel Buy Now order ${order.code}: ${transition.transitionError}`,
                loggerCtx,
            );
            throw new UserInputError(BUY_NOW_CANCEL_FAILED_MESSAGE);
        }
    }
}
