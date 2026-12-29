import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { Ctx, Order, RequestContext } from '@vendure/core';

import { OrderCancelRequest } from '../entities/order-cancel-request.entity';
import { OrderCancelRequestService } from '../services/order-cancel-request.service';

@Resolver('Order')
export class OrderCancelRequestEntityResolver {
    constructor(private orderCancelRequestService: OrderCancelRequestService) {}

    @ResolveField()
    cancelRequest(@Ctx() ctx: RequestContext, @Parent() order: Order): Promise<OrderCancelRequest | null> {
        return this.orderCancelRequestService.findByOrder(ctx, order.id);
    }
}
