import { Args, Query, Resolver } from '@nestjs/graphql';
import { Ctx, RequestContext } from '@vendure/core';

import { GiftCardService } from '../services/gift-card.service';

@Resolver()
export class GiftCardShopResolver {
    constructor(private giftCardService: GiftCardService) {}

    @Query()
    async giftCardBalance(@Ctx() ctx: RequestContext, @Args('code') code: string) {
        const giftCard = await this.giftCardService.findByCodeForShopper(ctx, code);
        return {
            last4: giftCard.codeLast4,
            balance: giftCard.balance,
            currencyCode: giftCard.currencyCode,
            expiresAt: giftCard.expiresAt,
            status: giftCard.status,
        };
    }
}
