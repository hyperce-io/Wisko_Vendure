import { Args, Mutation, Resolver } from '@nestjs/graphql';
import { UpdateOrderItemsResult } from '@vendure/common/lib/generated-shop-types';
import { Allow, Ctx, ErrorResultUnion, Order, Permission, RequestContext, Transaction } from '@vendure/core';

import { MutationBuyNowArgs } from '../../../codegen/shopTypes';
import { BuyNowService } from '../services/buy-now.service';

@Resolver()
export class BuyNowShopResolver {
    constructor(private buyNowService: BuyNowService) {}

    @Mutation()
    @Allow(Permission.UpdateOrder, Permission.Owner)
    @Transaction()
    async buyNow(
        @Ctx() ctx: RequestContext,
        @Args() args: MutationBuyNowArgs,
    ): Promise<ErrorResultUnion<UpdateOrderItemsResult, Order>> {
        return this.buyNowService.buyNow(ctx, args.productVariantId, args.quantity);
    }

    @Mutation()
    @Allow(Permission.UpdateOrder, Permission.Owner)
    @Transaction()
    async cancelBuyNow(@Ctx() ctx: RequestContext): Promise<Order | undefined> {
        return this.buyNowService.cancelBuyNow(ctx);
    }
}
