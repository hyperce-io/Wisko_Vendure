export interface PluginInitOptions {
    /** Days a new gift card can be spent for. */
    validityDays: number;
    /** Hours a gift card payment on an order that was never placed keeps its money before it goes back on the card. */
    unplacedPaymentHoldHours: number;
}

export enum GiftCardStatus {
    Active = 'ACTIVE',
    Blocked = 'BLOCKED',
    Used = 'USED',
    Expired = 'EXPIRED',
    Cancelled = 'CANCELLED',
}

export enum GiftCardTransactionType {
    Issued = 'ISSUED',
    Redeemed = 'REDEEMED',
    Released = 'RELEASED',
    Refunded = 'REFUNDED',
    Expired = 'EXPIRED',
    Cancelled = 'CANCELLED',
}

declare module '@vendure/core/dist/entity/custom-entity-fields' {
    interface CustomOrderLineFields {
        giftCardRecipientName: string | null;
        giftCardRecipientEmail: string | null;
        giftCardMessage: string | null;
    }
}
