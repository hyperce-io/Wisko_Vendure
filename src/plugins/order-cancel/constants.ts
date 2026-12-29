import { OrderState } from '@vendure/core';

/** Placed, and nothing has left the store yet. */
export const CANCELLABLE_ORDER_STATES: OrderState[] = ['PaymentAuthorized', 'PaymentSettled'];
