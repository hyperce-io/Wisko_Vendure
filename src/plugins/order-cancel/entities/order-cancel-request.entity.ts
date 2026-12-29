import { DeepPartial, Order, VendureEntity } from '@vendure/core';
import { Column, Entity, JoinColumn, OneToOne } from 'typeorm';

export enum OrderCancelRequestStatus {
    Requested = 'REQUESTED',
    Accepted = 'ACCEPTED',
    Rejected = 'REJECTED',
}

@Entity()
export class OrderCancelRequest extends VendureEntity {
    constructor(input?: DeepPartial<OrderCancelRequest>) {
        super(input);
    }

    @OneToOne(() => Order, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn()
    order: Order;

    @Column('text')
    reason: string;

    @Column({ type: 'varchar', default: OrderCancelRequestStatus.Requested })
    status: OrderCancelRequestStatus;

    @Column('text', { nullable: true })
    rejectionReason: string | null;
}
