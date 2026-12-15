import { Args, Mutation, Parent, Query, ResolveField, Resolver } from '@nestjs/graphql';
import { Allow, Ctx, ID, ListQueryOptions, PaginatedList, Permission, RequestContext, Transaction } from '@vendure/core';

import { GiftCard } from '../entities/gift-card.entity';
import { GiftCardTransaction } from '../entities/gift-card-transaction.entity';
import { GiftCardService } from '../services/gift-card.service';

@Resolver()
export class GiftCardAdminResolver {
    constructor(private giftCardService: GiftCardService) {}

    @Query()
    @Allow(Permission.ReadOrder)
    giftCards(
        @Ctx() ctx: RequestContext,
        @Args('options') options: ListQueryOptions<GiftCard>,
    ): Promise<PaginatedList<GiftCard>> {
        return this.giftCardService.findAll(ctx, options);
    }

    @Query()
    @Allow(Permission.ReadOrder)
    giftCard(@Ctx() ctx: RequestContext, @Args('id') id: ID): Promise<GiftCard | null> {
        return this.giftCardService.findOne(ctx, id);
    }

    @Transaction()
    @Mutation()
    @Allow(Permission.UpdateOrder)
    blockGiftCard(@Ctx() ctx: RequestContext, @Args('id') id: ID): Promise<GiftCard> {
        return this.giftCardService.setBlocked(ctx, id, true);
    }

    @Transaction()
    @Mutation()
    @Allow(Permission.UpdateOrder)
    unblockGiftCard(@Ctx() ctx: RequestContext, @Args('id') id: ID): Promise<GiftCard> {
        return this.giftCardService.setBlocked(ctx, id, false);
    }

    @Transaction()
    @Mutation()
    @Allow(Permission.UpdateOrder)
    replaceGiftCardCode(@Ctx() ctx: RequestContext, @Args('id') id: ID): Promise<GiftCard> {
        return this.giftCardService.replaceCode(ctx, id);
    }
}

@Resolver('GiftCard')
export class GiftCardEntityResolver {
    constructor(private giftCardService: GiftCardService) {}

    @ResolveField()
    transactions(@Ctx() ctx: RequestContext, @Parent() giftCard: GiftCard): Promise<GiftCardTransaction[]> {
        return this.giftCardService.findTransactions(ctx, giftCard.id);
    }
}
