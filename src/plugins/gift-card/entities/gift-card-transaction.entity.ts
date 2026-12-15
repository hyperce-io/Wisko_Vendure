import { DeepPartial, EntityId, ID, Money, Order, Payment, VendureEntity } from '@vendure/core';
import { Column, Entity, Index, ManyToOne } from 'typeorm';

import { GiftCardTransactionType } from '../types';
import { GiftCard } from './gift-card.entity';

/** One change to a card's balance: `amount` adds to it, or takes from it when negative. */
@Entity()
export class GiftCardTransaction extends VendureEntity {
    constructor(input?: DeepPartial<GiftCardTransaction>) {
        super(input);
    }

    @Index()
    @ManyToOne(() => GiftCard, giftCard => giftCard.transactions, { onDelete: 'CASCADE' })
    giftCard: GiftCard;

    @EntityId()
    giftCardId: ID;

    @Column('varchar')
    type: GiftCardTransactionType;

    @Money()
    amount: number;

    @Money()
    balanceAfter: number;

    @ManyToOne(() => Order, { nullable: true })
    order: Order | null;

    @EntityId({ nullable: true })
    orderId: ID | null;

    @ManyToOne(() => Payment, { nullable: true })
    payment: Payment | null;

    @EntityId({ nullable: true })
    paymentId: ID | null;

    @Column('text', { nullable: true })
    note: string | null;
}
