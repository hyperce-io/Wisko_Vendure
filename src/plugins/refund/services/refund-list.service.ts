import { Injectable } from '@nestjs/common';
import {
    ListQueryBuilder,
    Order,
    PaginatedList,
    Payment,
    PaymentMethodService,
    Refund,
    RequestContext,
    RequestContextCacheService,
} from '@vendure/core';
import { Brackets, SelectQueryBuilder } from 'typeorm';

import { PaymentRefundStatus, RefundablePaymentListOptions } from '../../../codegen/adminTypes';

type PaymentQuery = SelectQueryBuilder<Payment>;

const hasRefund = (query: PaymentQuery, state?: Refund['state']): string => {
    const refundQuery = query
        .subQuery()
        .select('1')
        .from(Refund, 'paymentRefund')
        .where(`paymentRefund.payment = ${query.alias}.id`);
    if (state) {
        refundQuery.andWhere(`paymentRefund.state = '${state}'`);
    }
    return `EXISTS ${refundQuery.getQuery()}`;
};

const statusCondition: Record<PaymentRefundStatus, (query: PaymentQuery) => string> = {
    [PaymentRefundStatus.WAITING]: query => `NOT ${hasRefund(query)}`,
    [PaymentRefundStatus.IN_PROGRESS]: query => hasRefund(query, 'Pending'),
    [PaymentRefundStatus.REFUNDED]: query => `NOT ${hasRefund(query, 'Pending')} AND ${hasRefund(query, 'Settled')}`,
    [PaymentRefundStatus.FAILED]: query =>
        `NOT ${hasRefund(query, 'Pending')} AND NOT ${hasRefund(query, 'Settled')} AND ${hasRefund(query, 'Failed')}`,
};

/** The payments a store has to give back, or has given back: those of cancelled orders and those with a refund. */
@Injectable()
export class RefundListService {
    constructor(
        private listQueryBuilder: ListQueryBuilder,
        private paymentMethodService: PaymentMethodService,
        private requestContextCache: RequestContextCacheService,
    ) {}

    async findAll(
        ctx: RequestContext,
        statuses: PaymentRefundStatus[],
        options?: RefundablePaymentListOptions,
    ): Promise<PaginatedList<Payment>> {
        const query = this.listQueryBuilder.build(Payment, options, {
            relations: ['order', 'order.customer', 'refunds'],
            where: { state: 'Settled', order: { channels: { id: ctx.channelId } } },
            customPropertyMap: { orderCode: 'order.code' },
            ctx,
        });
        const cancelledOrder = query
            .subQuery()
            .select('1')
            .from(Order, 'cancelledOrder')
            .where(`cancelledOrder.id = ${query.alias}.order AND cancelledOrder.state = 'Cancelled'`)
            .getQuery();
        query.andWhere(`(EXISTS ${cancelledOrder} OR ${hasRefund(query)})`);
        if (statuses.length) {
            query.andWhere(
                new Brackets(anyStatus => {
                    for (const status of statuses) {
                        anyStatus.orWhere(`(${statusCondition[status](query)})`);
                    }
                }),
            );
        }
        const [items, totalItems] = await query.getManyAndCount();
        return { items, totalItems };
    }

    methodNamesByCode(ctx: RequestContext): Promise<Map<string, string>> {
        return this.requestContextCache.get(ctx, 'RefundListService.methodNamesByCode', async () => {
            const { items: paymentMethods } = await this.paymentMethodService.findAll(ctx);
            return new Map(paymentMethods.map(({ code, name }) => [code, name]));
        });
    }

    statusOf({ refunds }: Payment): PaymentRefundStatus {
        if (refunds.some(({ state }) => state === 'Pending')) return PaymentRefundStatus.IN_PROGRESS;
        if (refunds.some(({ state }) => state === 'Settled')) return PaymentRefundStatus.REFUNDED;
        return refunds.length ? PaymentRefundStatus.FAILED : PaymentRefundStatus.WAITING;
    }

    refundableAmountOf({ amount, refunds }: Payment): number {
        return refunds
            .filter(({ state }) => state !== 'Failed')
            .reduce((refundableAmount, { total }) => refundableAmount - total, amount);
    }
}
