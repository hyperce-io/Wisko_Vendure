import { Injectable } from '@nestjs/common';
import {
    Customer,
    CustomerService,
    EventBus,
    ForbiddenError,
    ID,
    isGraphQlErrorResult,
    ListQueryBuilder,
    Order,
    OrderService,
    PaginatedList,
    RequestContext,
    TransactionalConnection,
    UserInputError,
} from '@vendure/core';
import { FindOptionsWhere } from 'typeorm';

import {
    CancelWholeOrderInput,
    OrderCancelRequestListOptions,
    RejectOrderCancelRequestInput,
} from '../../../codegen/adminTypes';
import { RequestOrderCancelInput } from '../../../codegen/shopTypes';
import { lockOrderRow } from '../../shared/lock-order-row';
import { CANCELLABLE_ORDER_STATES } from '../constants';
import { OrderCancelRequest, OrderCancelRequestStatus } from '../entities/order-cancel-request.entity';
import { OrderCancelReviewedEvent } from '../events/order-cancel-reviewed.event';

@Injectable()
export class OrderCancelRequestService {
    constructor(
        private connection: TransactionalConnection,
        private customerService: CustomerService,
        private orderService: OrderService,
        private listQueryBuilder: ListQueryBuilder,
        private eventBus: EventBus,
    ) {}

    findAll(
        ctx: RequestContext,
        options?: OrderCancelRequestListOptions,
    ): Promise<PaginatedList<OrderCancelRequest>> {
        return this.listQueryBuilder
            .build(OrderCancelRequest, options, {
                relations: ['order', 'order.customer'],
                where: this.inActiveChannel(ctx),
                ctx,
            })
            .getManyAndCount()
            .then(([items, totalItems]) => ({ items, totalItems }));
    }

    findOne(ctx: RequestContext, id: ID): Promise<OrderCancelRequest> {
        return this.connection.getEntityOrThrow(ctx, OrderCancelRequest, id, {
            relations: ['order', 'order.customer', 'order.payments'],
            where: this.inActiveChannel(ctx),
        });
    }

    findByOrder(ctx: RequestContext, orderId: ID): Promise<OrderCancelRequest | null> {
        return this.connection.getRepository(ctx, OrderCancelRequest).findOne({
            where: { order: { id: orderId } },
            relations: ['order', 'order.customer'],
        });
    }

    async create(ctx: RequestContext, input: RequestOrderCancelInput): Promise<OrderCancelRequest> {
        let customer: Customer | undefined;
        if (ctx.activeUserId) {
            customer = await this.customerService.findOneByUserId(ctx, ctx.activeUserId);
        }
        if (!customer) {
            throw new ForbiddenError();
        }
        const reason = input.reason.trim();
        if (!reason) {
            throw new UserInputError('Please tell us why you want to cancel this order.');
        }
        await lockOrderRow(this.connection, ctx, input.orderId);
        const order = await this.connection.getEntityOrThrow(ctx, Order, input.orderId, {
            relations: ['customer'],
            where: { customer: { id: customer.id } },
            channelId: ctx.channelId,
        });
        this.assertCancellable(order);
        if (await this.findByOrder(ctx, order.id)) {
            throw new UserInputError('You have already asked to cancel this order.');
        }
        return this.connection
            .getRepository(ctx, OrderCancelRequest)
            .save(new OrderCancelRequest({ order, reason, status: OrderCancelRequestStatus.Requested }));
    }

    /** The request itself is marked accepted by the order process, in the same transaction. */
    async accept(ctx: RequestContext, id: ID): Promise<OrderCancelRequest> {
        const { order } = await this.findWaitingRequest(ctx, id);
        await this.cancelUnshippedOrder(ctx, order, 'Cancel request from the customer');
        return this.findOne(ctx, id);
    }

    async cancelWholeOrder(ctx: RequestContext, input: CancelWholeOrderInput): Promise<Order> {
        const reason = input.reason.trim();
        if (!reason) {
            throw new UserInputError('Give a reason for cancelling this order.');
        }
        await lockOrderRow(this.connection, ctx, input.orderId);
        const order = await this.connection.getEntityOrThrow(ctx, Order, input.orderId, {
            relations: ['payments'],
            channelId: ctx.channelId,
        });
        return this.cancelUnshippedOrder(ctx, order, reason);
    }

    async reject(ctx: RequestContext, input: RejectOrderCancelRequestInput): Promise<OrderCancelRequest> {
        const rejectionReason = input.rejectionReason.trim();
        if (!rejectionReason) {
            throw new UserInputError('Give the customer a reason for rejecting this request.');
        }
        const cancelRequest = await this.findWaitingRequest(ctx, input.id);
        return this.saveReview(ctx, cancelRequest, OrderCancelRequestStatus.Rejected, rejectionReason);
    }

    async markAccepted(ctx: RequestContext, orderId: ID): Promise<void> {
        const cancelRequest = await this.findByOrder(ctx, orderId);
        if (cancelRequest?.status === OrderCancelRequestStatus.Requested) {
            await this.saveReview(ctx, cancelRequest, OrderCancelRequestStatus.Accepted);
        }
    }

    private async saveReview(
        ctx: RequestContext,
        cancelRequest: OrderCancelRequest,
        status: OrderCancelRequestStatus,
        rejectionReason: string | null = null,
    ): Promise<OrderCancelRequest> {
        await this.connection
            .getRepository(ctx, OrderCancelRequest)
            .update(cancelRequest.id, { status, rejectionReason });
        const reviewed = Object.assign(cancelRequest, { status, rejectionReason });
        await this.eventBus.publish(new OrderCancelReviewedEvent(ctx, reviewed));
        return reviewed;
    }

    /** The order row is locked first, so of two staff answering at once the second sees the first one's answer. */
    private async findWaitingRequest(ctx: RequestContext, id: ID): Promise<OrderCancelRequest> {
        const { order } = await this.findOne(ctx, id);
        await lockOrderRow(this.connection, ctx, order.id);
        const cancelRequest = await this.findOne(ctx, id);
        if (cancelRequest.status !== OrderCancelRequestStatus.Requested) {
            throw new UserInputError(`This request was already ${cancelRequest.status.toLowerCase()}.`);
        }
        return cancelRequest;
    }

    private async cancelUnshippedOrder(ctx: RequestContext, order: Order, reason: string): Promise<Order> {
        this.assertCancellable(order);
        await this.cancelPreparedFulfillments(ctx, order);
        const cancelledOrder = await this.orderService.cancelOrder(ctx, {
            orderId: order.id,
            reason,
            cancelShipping: true,
        });
        if (isGraphQlErrorResult(cancelledOrder)) {
            throw new UserInputError(
                'transitionError' in cancelledOrder ? cancelledOrder.transitionError : cancelledOrder.message,
            );
        }
        await this.cancelUncollectedPayments(ctx, order);
        return cancelledOrder;
    }

    private assertCancellable(order: Order): void {
        if (!CANCELLABLE_ORDER_STATES.includes(order.state)) {
            throw new UserInputError('This order can no longer be cancelled.');
        }
    }

    /** Packed but not shipped yet: Vendure leaves these open when it cancels an order, so they could still be shipped. */
    private async cancelPreparedFulfillments(ctx: RequestContext, order: Order): Promise<void> {
        const fulfillments = await this.orderService.getOrderFulfillments(ctx, order);
        for (const fulfillment of fulfillments.filter(({ state }) => state !== 'Cancelled')) {
            const result = await this.orderService.transitionFulfillmentToState(ctx, fulfillment.id, 'Cancelled');
            if (isGraphQlErrorResult(result)) {
                throw new UserInputError(result.transitionError);
            }
        }
    }

    /** Cash on delivery that will never be collected. Money already taken has to be refunded instead. */
    private async cancelUncollectedPayments(ctx: RequestContext, order: Order): Promise<void> {
        for (const payment of order.payments.filter(({ state }) => state === 'Authorized')) {
            const result = await this.orderService.cancelPayment(ctx, payment.id);
            if (isGraphQlErrorResult(result)) {
                throw new UserInputError(result.message);
            }
        }
    }

    /** A store's admins see only requests on that store's orders; the default channel holds every order. */
    private inActiveChannel(ctx: RequestContext): FindOptionsWhere<OrderCancelRequest> {
        return { order: { channels: { id: ctx.channelId } } };
    }
}
