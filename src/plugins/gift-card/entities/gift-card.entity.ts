import { CurrencyCode } from '@vendure/common/lib/generated-types';
import { Channel, Customer, DeepPartial, EntityId, ID, Money, Order, OrderLine, VendureEntity } from '@vendure/core';
import { Column, Entity, Index, ManyToOne, OneToMany } from 'typeorm';

import { GiftCardStatus } from '../types';
import { GiftCardTransaction } from './gift-card-transaction.entity';

@Entity()
export class GiftCard extends VendureEntity {
    constructor(input?: DeepPartial<GiftCard>) {
        super(input);
    }

    /** SHA-256 of the code; the code itself is only ever e-mailed. */
    @Index({ unique: true })
    @Column('varchar')
    codeHash: string;

    @Column('varchar')
    codeLast4: string;

    @Index()
    @ManyToOne(() => Channel, { onDelete: 'CASCADE' })
    channel: Channel;

    @EntityId()
    channelId: ID;

    @Column('varchar')
    currencyCode: CurrencyCode;

    @Money()
    initialValue: number;

    @Money()
    balance: number;

    @Column('varchar')
    status: GiftCardStatus;

    @Column('timestamp')
    expiresAt: Date;

    @ManyToOne(() => Order, { nullable: true })
    order: Order | null;

    @EntityId({ nullable: true })
    orderId: ID | null;

    @ManyToOne(() => OrderLine, { nullable: true, onDelete: 'SET NULL' })
    orderLine: OrderLine | null;

    @EntityId({ nullable: true })
    orderLineId: ID | null;

    @ManyToOne(() => Customer, { nullable: true })
    purchaser: Customer | null;

    @Column('varchar', { nullable: true })
    recipientName: string | null;

    @Column('varchar')
    recipientEmail: string;

    @Column('text', { nullable: true })
    message: string | null;

    @OneToMany(() => GiftCardTransaction, transaction => transaction.giftCard)
    transactions: GiftCardTransaction[];
}
