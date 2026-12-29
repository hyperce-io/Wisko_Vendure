import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { Ctx, Payment, RequestContext } from '@vendure/core';

import { PaymentRefundStatus } from '../../../codegen/adminTypes';
import { RefundListService } from '../services/refund-list.service';

@Resolver('RefundablePayment')
export class RefundablePaymentEntityResolver {
    constructor(private refundListService: RefundListService) {}

    @ResolveField()
    async methodName(@Ctx() ctx: RequestContext, @Parent() payment: Payment): Promise<string> {
        const methodNames = await this.refundListService.methodNamesByCode(ctx);
        return methodNames.get(payment.method) ?? payment.method;
    }

    @ResolveField()
    refundStatus(@Parent() payment: Payment): PaymentRefundStatus {
        return this.refundListService.statusOf(payment);
    }

    @ResolveField()
    refundableAmount(@Parent() payment: Payment): number {
        return this.refundListService.refundableAmountOf(payment);
    }
}
