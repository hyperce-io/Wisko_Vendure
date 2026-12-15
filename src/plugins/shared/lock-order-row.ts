import { ID, Order, RequestContext, TransactionalConnection } from '@vendure/core';

/**
 * Holds the order row until the surrounding transaction ends, so only one request at a time can act on
 * it. Must be called inside a transaction, or TypeORM throws `PessimisticLockTransactionRequiredError`.
 */
export async function lockOrderRow(
    connection: TransactionalConnection,
    ctx: RequestContext,
    orderId: ID,
): Promise<void> {
    await connection
        .getRepository(ctx, Order)
        .createQueryBuilder('order')
        .setLock('pessimistic_write')
        .where('order.id = :orderId', { orderId })
        .getOne();
}
