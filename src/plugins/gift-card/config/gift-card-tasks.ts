import { ScheduledTask } from '@vendure/core';

import { GiftCardService } from '../services/gift-card.service';

export const giftCardExpiryTask = new ScheduledTask({
    id: 'wisko-gift-card-expiry',
    description: 'Expire gift cards past their date; the balance left goes to the ERP as income',
    schedule: cron => cron.everyDayAt(0, 30),
    async execute({ injector, scheduledContext }) {
        const expiredCount = await injector.get(GiftCardService).expireDue(scheduledContext);
        return { expiredCount };
    },
});

export const giftCardHoldReleaseTask = new ScheduledTask({
    id: 'wisko-gift-card-hold-release',
    description: 'Put gift card payments of orders never placed back on their cards',
    schedule: cron => cron.every(1).hours(),
    async execute({ injector, scheduledContext }) {
        const releasedCount = await injector.get(GiftCardService).releaseUnplacedPayments(scheduledContext);
        return { releasedCount };
    },
});
