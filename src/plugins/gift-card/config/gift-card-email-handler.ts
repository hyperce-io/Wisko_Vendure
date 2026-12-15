import { EmailEventListener } from '@vendure/email-plugin';

import { GiftCardIssuedEvent } from '../events/gift-card.events';

export const giftCardEmailHandler = new EmailEventListener('gift-card')
    .on(GiftCardIssuedEvent)
    .setRecipient(event => event.giftCard.recipientEmail)
    .setFrom('{{ fromAddress }}')
    .setSubject('You have received a gift card')
    .setTemplateVars(event => ({
        code: event.code,
        value: event.giftCard.initialValue,
        balance: event.giftCard.balance,
        currencyCode: event.giftCard.currencyCode,
        expiresAt: event.giftCard.expiresAt,
        recipientName: event.giftCard.recipientName,
        message: event.giftCard.message,
    }));
