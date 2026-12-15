import { Inject, Injectable } from '@nestjs/common';
import {
    Channel,
    EventBus,
    ID,
    ListQueryBuilder,
    ListQueryOptions,
    Logger,
    Order,
    OrderLine,
    OrderService,
    PaginatedList,
    Payment,
    RequestContext,
    RequestContextService,
    TransactionalConnection,
    UserInputError,
} from '@vendure/core';
import { createHash, randomInt } from 'crypto';
import { In, IsNull, LessThan } from 'typeorm';

import { GIFT_CARD_PAYMENT_METHOD_CODE, GIFT_CARD_PLUGIN_OPTIONS, loggerCtx } from '../constants';
import { GiftCard } from '../entities/gift-card.entity';
import { GiftCardTransaction } from '../entities/gift-card-transaction.entity';
import { GiftCardExpiredEvent, GiftCardIssuedEvent, GiftCardRefundedEvent } from '../events/gift-card.events';
import { GiftCardStatus, GiftCardTransactionType, PluginInitOptions } from '../types';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 16;
const MAX_FAILED_CODE_ATTEMPTS = 10;
const FAILED_CODE_WINDOW_MS = 15 * 60 * 1000;
const EXPIRY_BATCH_SIZE = 100;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_MESSAGE_LENGTH = 500;

interface FailedCodeAttempts {
    count: number;
    since: number;
}

@Injectable()
export class GiftCardService {
    /** Wrong codes per shopper session, so codes cannot be guessed. Kept per server process. */
    private failedCodeAttempts = new Map<string, FailedCodeAttempts>();

    constructor(
        private connection: TransactionalConnection,
        private listQueryBuilder: ListQueryBuilder,
        private eventBus: EventBus,
        private orderService: OrderService,
        private requestContextService: RequestContextService,
        @Inject(GIFT_CARD_PLUGIN_OPTIONS) private options: PluginInitOptions,
    ) {}

    findAll(ctx: RequestContext, options?: ListQueryOptions<GiftCard>): Promise<PaginatedList<GiftCard>> {
        return this.listQueryBuilder
            .build(GiftCard, options, {
                relations: ['order', 'purchaser'],
                where: { channelId: ctx.channelId },
                ctx,
            })
            .getManyAndCount()
            .then(([items, totalItems]) => ({ items, totalItems }));
    }

    findOne(ctx: RequestContext, id: ID): Promise<GiftCard | null> {
        return this.connection.getRepository(ctx, GiftCard).findOne({
            where: { id, channelId: ctx.channelId },
            relations: ['order', 'purchaser'],
        });
    }

    findTransactions(ctx: RequestContext, giftCardId: ID): Promise<GiftCardTransaction[]> {
        return this.connection.getRepository(ctx, GiftCardTransaction).find({
            where: { giftCardId },
            relations: ['order'],
            order: { id: 'ASC' },
        });
    }

    /** A shopper's own check of a code, before spending it. */
    async findByCodeForShopper(ctx: RequestContext, code: string): Promise<GiftCard> {
        this.assertNotLockedOut(ctx);
        const giftCard = await this.connection
            .getRepository(ctx, GiftCard)
            .findOne({ where: { codeHash: this.hashCode(code), channelId: ctx.channelId } });
        if (!giftCard) {
            this.recordFailedCode(ctx);
            throw new UserInputError('This gift card code is not valid.');
        }
        return giftCard;
    }

    validateRecipient(customFields?: { giftCardRecipientEmail?: string | null; giftCardMessage?: string | null } | null): string | undefined {
        if (!EMAIL_PATTERN.test(customFields?.giftCardRecipientEmail?.trim() ?? '')) {
            return 'A gift card needs the e-mail address of the person it is for.';
        }
        if ((customFields?.giftCardMessage ?? '').length > MAX_MESSAGE_LENGTH) {
            return `A gift card message can be at most ${MAX_MESSAGE_LENGTH} characters.`;
        }
    }

    async orderHasGiftCards(ctx: RequestContext, orderId: ID): Promise<boolean> {
        const count = await this.connection
            .getRepository(ctx, OrderLine)
            .createQueryBuilder('line')
            .innerJoin('line.productVariant', 'variant')
            .where('line.orderId = :orderId', { orderId })
            .andWhere('line.quantity > 0')
            .andWhere('variant.customFieldsIsgiftcard = :isGiftCard', { isGiftCard: true })
            .getCount();
        return count > 0;
    }

    /** One card per gift card unit of a paid order, worth what was paid for it. Idempotent per order. */
    async issueForOrder(ctx: RequestContext, order: Order): Promise<void> {
        const repository = this.connection.getRepository(ctx, GiftCard);
        if (await repository.count({ where: { orderId: order.id } })) {
            return;
        }
        const lines = await this.connection.getRepository(ctx, OrderLine).find({
            where: { order: { id: order.id } },
            relations: ['productVariant'],
        });
        const giftCardLines = lines.filter(line => line.productVariant.customFields.isGiftCard && line.quantity > 0);
        const expiresAt = new Date(Date.now() + this.options.validityDays * 24 * 60 * 60 * 1000);
        for (const line of giftCardLines) {
            for (let unit = 0; unit < line.quantity; unit++) {
                const code = this.generateCode();
                const giftCard = await repository.save(
                    new GiftCard({
                        codeHash: this.hashCode(code),
                        codeLast4: code.slice(-4),
                        channelId: ctx.channelId,
                        currencyCode: order.currencyCode,
                        initialValue: line.proratedUnitPriceWithTax,
                        balance: 0,
                        status: GiftCardStatus.Active,
                        expiresAt,
                        orderId: order.id,
                        orderLineId: line.id,
                        purchaser: order.customerId ? { id: order.customerId } : null,
                        recipientName: line.customFields.giftCardRecipientName?.trim() || null,
                        recipientEmail: line.customFields.giftCardRecipientEmail?.trim() ?? '',
                        message: line.customFields.giftCardMessage?.trim() || null,
                    }),
                );
                await this.addTransaction(ctx, giftCard, GiftCardTransactionType.Issued, giftCard.initialValue, { orderId: order.id });
                await this.eventBus.publish(new GiftCardIssuedEvent(ctx, giftCard, code));
            }
        }
    }

    /** Takes up to `amount` off the card for `order`, with the card row locked so two orders cannot spend the same money. */
    async redeem(ctx: RequestContext, order: Order, code: string, amount: number) {
        this.assertNotLockedOut(ctx);
        return this.connection.withTransaction(ctx, async txCtx => {
            const giftCard = await this.connection
                .getRepository(txCtx, GiftCard)
                .createQueryBuilder('giftCard')
                .setLock('pessimistic_write')
                .where('giftCard.codeHash = :codeHash', { codeHash: this.hashCode(code) })
                .andWhere('giftCard.channelId = :channelId', { channelId: txCtx.channelId })
                .getOne();
            if (!giftCard) {
                this.recordFailedCode(txCtx);
                throw new UserInputError('This gift card code is not valid.');
            }
            if (await this.orderHasGiftCards(txCtx, order.id)) {
                throw new UserInputError('A gift card cannot be bought with a gift card.');
            }
            this.assertSpendable(giftCard);
            if (giftCard.currencyCode !== order.currencyCode) {
                throw new UserInputError(`This gift card is in ${giftCard.currencyCode}, but the order is in ${order.currencyCode}.`);
            }
            const taken = Math.min(giftCard.balance, amount);
            const transaction = await this.addTransaction(txCtx, giftCard, GiftCardTransactionType.Redeemed, -taken, { orderId: order.id });
            return { giftCard, amount: taken, transaction };
        });
    }

    /** Puts a payment of an order that was never placed back on its card. Idempotent per payment. */
    async releasePayment(ctx: RequestContext, payment: Payment): Promise<void> {
        await this.connection.withTransaction(ctx, async txCtx => {
            const alreadyReleased = await this.connection.getRepository(txCtx, GiftCardTransaction).count({
                where: { paymentId: payment.id, type: GiftCardTransactionType.Released },
            });
            if (alreadyReleased) {
                return;
            }
            const giftCard = await this.lockCard(txCtx, payment);
            await this.addTransaction(txCtx, giftCard, GiftCardTransactionType.Released, payment.amount, {
                orderId: payment.order?.id,
                paymentId: payment.id,
            });
        });
    }

    /** Pays part or all of a placed order's gift card payment back onto the card. */
    async refundPayment(ctx: RequestContext, order: Order, payment: Payment, amount: number): Promise<GiftCardTransaction> {
        const { giftCard, transaction } = await this.connection.withTransaction(ctx, async txCtx => {
            const lockedCard = await this.lockCard(txCtx, payment);
            if (
                lockedCard.status === GiftCardStatus.Expired ||
                lockedCard.status === GiftCardStatus.Cancelled ||
                lockedCard.expiresAt < new Date()
            ) {
                throw new UserInputError('This gift card has expired or was cancelled: refund this payment another way.');
            }
            const refund = await this.addTransaction(txCtx, lockedCard, GiftCardTransactionType.Refunded, amount, {
                orderId: order.id,
                paymentId: payment.id,
            });
            return { giftCard: lockedCard, transaction: refund };
        });
        await this.eventBus.publish(new GiftCardRefundedEvent(ctx, giftCard, transaction, order.code));
        return transaction;
    }

    /** Why the order that bought these cards cannot be cancelled, or undefined when it can. */
    async cancellationProblem(ctx: RequestContext, orderId: ID): Promise<string | undefined> {
        const giftCards = await this.connection.getRepository(ctx, GiftCard).find({ where: { orderId } });
        if (giftCards.some(giftCard => giftCard.balance < giftCard.initialValue)) {
            return 'A gift card bought in this order has already been spent, so the order cannot be cancelled.';
        }
    }

    /** The cards bought in a cancelled order stop working; the ERP reverses their sale with the invoice. */
    async cancelForOrder(ctx: RequestContext, orderId: ID): Promise<void> {
        const giftCards = await this.connection
            .getRepository(ctx, GiftCard)
            .createQueryBuilder('giftCard')
            .setLock('pessimistic_write')
            .where('giftCard.orderId = :orderId', { orderId })
            .andWhere('giftCard.status != :cancelled', { cancelled: GiftCardStatus.Cancelled })
            .getMany();
        for (const giftCard of giftCards) {
            if (giftCard.balance < giftCard.initialValue) {
                Logger.warn(`Gift card ${giftCard.id} of cancelled order ${orderId} was partly spent first`, loggerCtx);
            }
            await this.addTransaction(ctx, giftCard, GiftCardTransactionType.Cancelled, -giftCard.balance, { orderId }, GiftCardStatus.Cancelled);
        }
    }

    async setBlocked(ctx: RequestContext, id: ID, isBlocked: boolean): Promise<GiftCard> {
        const giftCard = await this.findOneOrThrow(ctx, id);
        if (giftCard.status === GiftCardStatus.Expired || giftCard.status === GiftCardStatus.Cancelled) {
            throw new UserInputError('An expired or cancelled gift card cannot be blocked or unblocked.');
        }
        giftCard.status = isBlocked ? GiftCardStatus.Blocked : this.statusForBalance(giftCard.balance);
        return this.connection.getRepository(ctx, GiftCard).save(giftCard);
    }

    /** Replaces a lost code: the old one stops working and the new one is e-mailed to the recipient. */
    async replaceCode(ctx: RequestContext, id: ID): Promise<GiftCard> {
        const giftCard = await this.findOneOrThrow(ctx, id);
        if (giftCard.status === GiftCardStatus.Expired || giftCard.status === GiftCardStatus.Cancelled) {
            throw new UserInputError('An expired or cancelled gift card has no code to replace.');
        }
        const code = this.generateCode();
        giftCard.codeHash = this.hashCode(code);
        giftCard.codeLast4 = code.slice(-4);
        const saved = await this.connection.getRepository(ctx, GiftCard).save(giftCard);
        await this.eventBus.publish(new GiftCardIssuedEvent(ctx, saved, code));
        return saved;
    }

    /** The balance left on cards past their date is lost, in batches; each expiry goes to the ERP as income. */
    async expireDue(ctx: RequestContext): Promise<number> {
        let expiredCount = 0;
        // Batching: each pass takes the next cards still due, until none are left.
        for (;;) {
            const dueCards = await this.connection.getRepository(ctx, GiftCard).find({
                where: {
                    status: In([GiftCardStatus.Active, GiftCardStatus.Used, GiftCardStatus.Blocked]),
                    expiresAt: LessThan(new Date()),
                },
                take: EXPIRY_BATCH_SIZE,
                order: { id: 'ASC' },
            });
            if (!dueCards.length) {
                return expiredCount;
            }
            for (const dueCard of dueCards) {
                const expiry = await this.connection.withTransaction(ctx, async txCtx => {
                    const giftCard = await this.lockCardById(txCtx, dueCard.id);
                    const transaction = await this.addTransaction(
                        txCtx,
                        giftCard,
                        GiftCardTransactionType.Expired,
                        -giftCard.balance,
                        {},
                        GiftCardStatus.Expired,
                    );
                    return { giftCard, transaction };
                });
                if (expiry.transaction.amount < 0) {
                    await this.eventBus.publish(new GiftCardExpiredEvent(ctx, expiry.giftCard, expiry.transaction));
                }
                expiredCount++;
            }
        }
    }

    /** Gift card payments of orders left unplaced longer than the hold go back on their cards. */
    async releaseUnplacedPayments(ctx: RequestContext): Promise<number> {
        const cutoff = new Date(Date.now() - this.options.unplacedPaymentHoldHours * 60 * 60 * 1000);
        const heldPayments = await this.connection.getRepository(ctx, Payment).find({
            where: {
                method: GIFT_CARD_PAYMENT_METHOD_CODE,
                state: 'Settled',
                createdAt: LessThan(cutoff),
                order: { orderPlacedAt: IsNull() },
            },
            relations: ['order'],
        });
        for (const payment of heldPayments) {
            const giftCard = await this.connection.getEntityOrThrow(ctx, GiftCard, payment.metadata.giftCardId);
            const channel = await this.connection.getEntityOrThrow(ctx, Channel, giftCard.channelId);
            const channelCtx = await this.requestContextService.create({ apiType: 'admin', channelOrToken: channel });
            await this.orderService.cancelPayment(channelCtx, payment.id);
        }
        return heldPayments.length;
    }

    private async addTransaction(
        ctx: RequestContext,
        giftCard: GiftCard,
        type: GiftCardTransactionType,
        amount: number,
        links: { orderId?: ID; paymentId?: ID },
        status?: GiftCardStatus,
    ): Promise<GiftCardTransaction> {
        giftCard.balance += amount;
        giftCard.status = status ?? (giftCard.status === GiftCardStatus.Blocked ? GiftCardStatus.Blocked : this.statusForBalance(giftCard.balance));
        await this.connection.getRepository(ctx, GiftCard).save(giftCard);
        return this.connection.getRepository(ctx, GiftCardTransaction).save(
            new GiftCardTransaction({
                giftCardId: giftCard.id,
                type,
                amount,
                balanceAfter: giftCard.balance,
                orderId: links.orderId ?? null,
                paymentId: links.paymentId ?? null,
            }),
        );
    }

    private statusForBalance(balance: number): GiftCardStatus {
        return balance > 0 ? GiftCardStatus.Active : GiftCardStatus.Used;
    }

    private assertSpendable(giftCard: GiftCard): void {
        if (giftCard.status === GiftCardStatus.Blocked) {
            throw new UserInputError('This gift card is blocked.');
        }
        if (giftCard.status === GiftCardStatus.Cancelled) {
            throw new UserInputError('This gift card was cancelled.');
        }
        if (giftCard.status === GiftCardStatus.Expired || giftCard.expiresAt < new Date()) {
            throw new UserInputError('This gift card has expired.');
        }
        if (giftCard.balance <= 0) {
            throw new UserInputError('This gift card has no balance left.');
        }
    }

    private async findOneOrThrow(ctx: RequestContext, id: ID): Promise<GiftCard> {
        const giftCard = await this.findOne(ctx, id);
        if (!giftCard) {
            throw new UserInputError('Gift card not found.');
        }
        return giftCard;
    }

    private lockCard(ctx: RequestContext, payment: Payment): Promise<GiftCard> {
        const giftCardId = payment.metadata?.giftCardId;
        if (!giftCardId) {
            throw new UserInputError(`Payment ${payment.id} has no gift card.`);
        }
        return this.lockCardById(ctx, giftCardId);
    }

    private async lockCardById(ctx: RequestContext, id: ID): Promise<GiftCard> {
        const giftCard = await this.connection
            .getRepository(ctx, GiftCard)
            .createQueryBuilder('giftCard')
            .setLock('pessimistic_write')
            .where('giftCard.id = :id', { id })
            .getOne();
        if (!giftCard) {
            throw new UserInputError(`Gift card ${id} not found.`);
        }
        return giftCard;
    }

    private generateCode(): string {
        const characters = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]);
        return characters.join('').match(/.{4}/g)!.join('-');
    }

    private hashCode(code: string): string {
        const normalizedCode = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
        return createHash('sha256').update(normalizedCode).digest('hex');
    }

    private attemptsKey(ctx: RequestContext): string {
        return ctx.session?.token ?? ctx.req?.ip ?? 'unknown';
    }

    private assertNotLockedOut(ctx: RequestContext): void {
        const attempts = this.failedCodeAttempts.get(this.attemptsKey(ctx));
        if (attempts && Date.now() - attempts.since < FAILED_CODE_WINDOW_MS && attempts.count >= MAX_FAILED_CODE_ATTEMPTS) {
            throw new UserInputError('Too many wrong gift card codes. Try again in 15 minutes.');
        }
    }

    private recordFailedCode(ctx: RequestContext): void {
        const key = this.attemptsKey(ctx);
        const attempts = this.failedCodeAttempts.get(key);
        if (!attempts || Date.now() - attempts.since >= FAILED_CODE_WINDOW_MS) {
            this.failedCodeAttempts.set(key, { count: 1, since: Date.now() });
            return;
        }
        attempts.count++;
    }
}
