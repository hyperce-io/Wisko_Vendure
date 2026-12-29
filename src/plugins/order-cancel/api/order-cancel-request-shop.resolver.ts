import { Args, Mutation, Resolver } from '@nestjs/graphql';
import { Allow, Ctx, Permission, RequestContext, Transaction } from '@vendure/core';

import { MutationRequestOrderCancelArgs } from '../../../codegen/shopTypes';
import { OrderCancelRequest } from '../entities/order-cancel-request.entity';
import { OrderCancelRequestService } from '../services/order-cancel-request.service';

@Resolver()
export class OrderCancelRequestShopResolver {
    constructor(private orderCancelRequestService: OrderCancelRequestService) {}

    @Transaction()
    @Mutation()
    @Allow(Permission.Authenticated)
    async requestOrderCancel(
        @Ctx() ctx: RequestContext,
        @Args() args: MutationRequestOrderCancelArgs,
    ): Promise<OrderCancelRequest> {
        return this.orderCancelRequestService.create(ctx, args.input);
    }
}
