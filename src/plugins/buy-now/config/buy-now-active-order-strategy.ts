import {
    ActiveOrderStrategy,
    ID,
    Injector,
    InternalServerError,
    Order,
    OrderService,
    RequestContext,
    SessionService,
    TransactionalConnection,
} from '@vendure/core';

/**
 * Vendure's `DefaultActiveOrderStrategy`, except that the fallback to the customer's newest open order
 * skips Buy Now orders: only the session that started a Buy Now checks out on it, every other session
 * (another device, a fresh login) gets the cart.
 */
export class BuyNowActiveOrderStrategy implements ActiveOrderStrategy {
    readonly name = 'buy-now-active-order-strategy';

    private connection: TransactionalConnection;
    private orderService: OrderService;
    private sessionService: SessionService;

    init(injector: Injector) {
        this.connection = injector.get(TransactionalConnection);
        this.orderService = injector.get(OrderService);
        this.sessionService = injector.get(SessionService);
    }

    createActiveOrder(ctx: RequestContext): Promise<Order> {
        return this.orderService.create(ctx, ctx.activeUserId);
    }

    async determineActiveOrder(ctx: RequestContext): Promise<Order | undefined> {
        if (!ctx.session) {
            throw new InternalServerError('error.no-active-session');
        }
        const sessionOrder = ctx.session.activeOrderId
            ? await this.findSessionOrder(ctx, ctx.session.activeOrderId)
            : undefined;
        if (sessionOrder?.active) {
            return sessionOrder;
        }
        if (sessionOrder) {
            await this.sessionService.unsetActiveOrder(ctx, ctx.session);
        }
        if (ctx.activeUserId == null) {
            return undefined;
        }
        return this.findNewestCart(ctx, ctx.activeUserId);
    }

    private async findSessionOrder(ctx: RequestContext, orderId: ID): Promise<Order | null> {
        return this.connection
            .getRepository(ctx, Order)
            .createQueryBuilder('order')
            .innerJoin('order.channels', 'channel', 'channel.id = :channelId', { channelId: ctx.channelId })
            .where('order.id = :orderId', { orderId })
            .getOne();
    }

    private async findNewestCart(ctx: RequestContext, userId: ID): Promise<Order | undefined> {
        const cart = await this.connection
            .getRepository(ctx, Order)
            .createQueryBuilder('order')
            .innerJoin('order.channels', 'channel', 'channel.id = :channelId', { channelId: ctx.channelId })
            .innerJoin('order.customer', 'customer')
            .innerJoin('customer.user', 'user')
            .where('order.active = :active', { active: true })
            .andWhere('user.id = :userId', { userId })
            .andWhere('order.customFields.isBuyNow = :isBuyNow', { isBuyNow: false })
            .orderBy('order.createdAt', 'DESC')
            .getOne();
        return cart ? this.orderService.findOne(ctx, cart.id) : undefined;
    }
}
