import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { PaymentMetadata, Refund } from '@vendure/core';

@Resolver('Refund')
export class RefundShopEntityResolver {
    @ResolveField()
    metadata(@Parent() refund: Refund): PaymentMetadata {
        return { public: refund.metadata.public };
    }
}
