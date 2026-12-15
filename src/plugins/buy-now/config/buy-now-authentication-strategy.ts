import {
    Injector,
    NativeAuthenticationData,
    NativeAuthenticationStrategy,
    RequestContext,
    User,
} from '@vendure/core';

import { BuyNowService } from '../services/buy-now.service';

/**
 * Vendure's native login, which first closes the customer's open Buy Now orders: right after this check
 * Vendure gives the new session the customer's newest open order and merges a guest cart into it, and
 * that order must be the cart.
 */
export class BuyNowNativeAuthenticationStrategy extends NativeAuthenticationStrategy {
    private buyNowService: BuyNowService;

    async init(injector: Injector): Promise<void> {
        await super.init(injector);
        this.buyNowService = injector.get(BuyNowService);
    }

    async authenticate(ctx: RequestContext, data: NativeAuthenticationData): Promise<User | false> {
        const user = await super.authenticate(ctx, data);
        if (user) {
            await this.buyNowService.closeBuyNowOrdersForUser(ctx, user.id);
        }
        return user;
    }
}
