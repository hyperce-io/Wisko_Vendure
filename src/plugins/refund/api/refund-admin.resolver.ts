import { Args, Query, Resolver } from '@nestjs/graphql';
import { Allow, Ctx, PaginatedList, Payment, Permission, RequestContext } from '@vendure/core';

import { QueryRefundablePaymentsArgs } from '../../../codegen/adminTypes';
import { RefundListService } from '../services/refund-list.service';

@Resolver()
export class RefundAdminResolver {
    constructor(private refundListService: RefundListService) {}

    @Query()
    @Allow(Permission.ReadOrder)
    async refundablePayments(
        @Ctx() ctx: RequestContext,
        @Args() args: QueryRefundablePaymentsArgs,
    ): Promise<PaginatedList<Payment>> {
        return this.refundListService.findAll(ctx, args.statuses ?? [], args.options);
    }
}
