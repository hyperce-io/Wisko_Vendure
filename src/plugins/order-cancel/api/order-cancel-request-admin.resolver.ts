import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Allow, Ctx, Order, PaginatedList, Permission, RequestContext, Transaction } from '@vendure/core';

import {
    MutationAcceptOrderCancelRequestArgs,
    MutationCancelWholeOrderArgs,
    MutationRejectOrderCancelRequestArgs,
    QueryOrderCancelRequestArgs,
    QueryOrderCancelRequestsArgs,
} from '../../../codegen/adminTypes';
import { OrderCancelRequest } from '../entities/order-cancel-request.entity';
import { OrderCancelRequestService } from '../services/order-cancel-request.service';

@Resolver()
export class OrderCancelRequestAdminResolver {
    constructor(private orderCancelRequestService: OrderCancelRequestService) {}

    @Query()
    @Allow(Permission.ReadOrder)
    async orderCancelRequests(
        @Ctx() ctx: RequestContext,
        @Args() args: QueryOrderCancelRequestsArgs,
    ): Promise<PaginatedList<OrderCancelRequest>> {
        return this.orderCancelRequestService.findAll(ctx, args.options);
    }

    @Query()
    @Allow(Permission.ReadOrder)
    async orderCancelRequest(
        @Ctx() ctx: RequestContext,
        @Args() args: QueryOrderCancelRequestArgs,
    ): Promise<OrderCancelRequest> {
        return this.orderCancelRequestService.findOne(ctx, args.id);
    }

    @Transaction()
    @Mutation()
    @Allow(Permission.UpdateOrder)
    async acceptOrderCancelRequest(
        @Ctx() ctx: RequestContext,
        @Args() args: MutationAcceptOrderCancelRequestArgs,
    ): Promise<OrderCancelRequest> {
        return this.orderCancelRequestService.accept(ctx, args.id);
    }

    @Transaction()
    @Mutation()
    @Allow(Permission.UpdateOrder)
    async rejectOrderCancelRequest(
        @Ctx() ctx: RequestContext,
        @Args() args: MutationRejectOrderCancelRequestArgs,
    ): Promise<OrderCancelRequest> {
        return this.orderCancelRequestService.reject(ctx, args.input);
    }

    @Transaction()
    @Mutation()
    @Allow(Permission.UpdateOrder)
    async cancelWholeOrder(
        @Ctx() ctx: RequestContext,
        @Args() args: MutationCancelWholeOrderArgs,
    ): Promise<Order> {
        return this.orderCancelRequestService.cancelWholeOrder(ctx, args.input);
    }
}
